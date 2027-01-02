"""Speech in and out, both served by the voice app on Modal (avatar/voice_app.py).

WhisperSTT : POST /transcribe, a WAV of one visitor utterance -> text
MayaTTS    : POST /speak {text, language, speed} -> streamed PCM16 @24kHz,
             in Dhruv's cloned voice

The LLM writes pacing into its replies the way Gemini 3.8 Flash TTS reads it:
<short pause> and <long pause> become real silence here, and a few sound tags
([laughs], [sighs]) pass through to Maya, which performs them.
"""

import re
from collections.abc import AsyncGenerator

import aiohttp
from loguru import logger
from pipecat.frames.frames import ErrorFrame, Frame, TranscriptionFrame, TTSAudioRawFrame
from pipecat.services.settings import TTSSettings
from pipecat.services.stt_service import SegmentedSTTService
from pipecat.services.tts_service import TTSService
from pipecat.utils.time import time_now_iso8601

from language import detect_language

SAMPLE_RATE = 24_000
PAUSES = {"short pause": 0.25, "pause": 0.4, "long pause": 0.7}
# Tags Maya performs; any other tag the LLM invents is dropped, never read out.
SOUND_TAGS = {"laughs", "sighs", "chuckles", "clears throat"}
TAG = re.compile(r"<\s*([a-z ]+?)\s*>|\[\s*([a-z ]+?)\s*\]", re.IGNORECASE)


def split_speech(text: str) -> list[tuple[str, str | float]]:
    """Split LLM text into ("say", text) and ("pause", seconds) parts."""
    parts: list[tuple[str, str | float]] = []
    pending, cursor = "", 0
    for match in TAG.finditer(text):
        pending += text[cursor : match.start()]
        cursor = match.end()
        angle, square = match.group(1), match.group(2)
        name = (angle or square or "").lower().strip()
        if angle is not None and name in PAUSES:
            if pending.strip():
                parts.append(("say", pending.strip()))
            pending = ""
            parts.append(("pause", PAUSES[name]))
        elif square is not None and name in SOUND_TAGS:
            pending += f" [{'laughs' if name == 'chuckles' else name}] "
        # Anything else is dropped.
    pending += text[cursor:]
    if pending.strip():
        parts.append(("say", pending.strip()))
    return [(kind, re.sub(r"\s{2,}", " ", value) if kind == "say" else value) for kind, value in parts]


def strip_tags(text: str) -> str:
    """Text as the visitor should read it in the transcript."""
    return re.sub(r"\s{2,}", " ", TAG.sub("", text)).strip()


class WhisperSTT(SegmentedSTTService):
    def __init__(self, *, endpoint: str, token: str, session: aiohttp.ClientSession, **kwargs):
        super().__init__(**kwargs)
        self._endpoint = endpoint
        self._token = token
        self._session = session

    def can_generate_metrics(self) -> bool:
        return True

    # Flow (58): one visitor utterance as a WAV -> Modal /transcribe (voice_app.py, Flow 59) -> text for the LLM.
    async def run_stt(self, audio: bytes) -> AsyncGenerator[Frame, None]:
        try:
            async with self._session.post(
                f"{self._endpoint}/transcribe",
                data=audio,
                headers={"x-avatar-token": self._token, "content-type": "audio/wav"},
                timeout=aiohttp.ClientTimeout(total=20),
            ) as response:
                if response.status != 200:
                    yield ErrorFrame(error=f"transcribe failed: HTTP {response.status}")
                    return
                result = await response.json()
        except Exception as error:  # network, timeout
            yield ErrorFrame(error=f"transcribe failed: {error}")
            return

        text = str(result.get("text", "")).strip()
        logger.info(f"Heard ({result.get('language')}, {result.get('seconds')}s): {text!r}")
        if text:
            yield TranscriptionFrame(text, self._user_id, time_now_iso8601())


class MayaTTS(TTSService):
    def __init__(
        self,
        *,
        endpoint: str,
        token: str,
        session: aiohttp.ClientSession,
        speed: float | None = None,
        **kwargs,
    ):
        super().__init__(
            push_start_frame=True,
            push_stop_frames=True,
            sample_rate=SAMPLE_RATE,
            settings=TTSSettings(model="maya2-native", voice="dhruv", language=None),
            **kwargs,
        )
        self._endpoint = endpoint
        self._token = token
        self._session = session
        self._speed = speed
        self._language: str | None = None

    def can_generate_metrics(self) -> bool:
        return True

    def new_reply(self) -> None:
        """Forget the last reply's language: the visitor may have switched."""
        self._language = None

    # Flow (61): each sentence of the reply -> Modal /speak (Flow 62) -> streamed PCM 24 kHz, passed on to Ditto.
    async def run_tts(self, text: str, context_id: str) -> AsyncGenerator[Frame, None]:
        self._language = detect_language(strip_tags(text), self._language)
        for kind, value in split_speech(text):
            if kind == "pause":
                silence = b"\x00\x00" * int(SAMPLE_RATE * float(value))
                yield TTSAudioRawFrame(
                    audio=silence, sample_rate=SAMPLE_RATE, num_channels=1, context_id=context_id
                )
                continue
            async for frame in self._speak(str(value), context_id):
                yield frame

    async def _speak(self, text: str, context_id: str) -> AsyncGenerator[Frame, None]:
        body = {"text": text, "language": self._language or "en"}
        if self._speed:
            body["speed"] = self._speed
        try:
            async with self._session.post(
                f"{self._endpoint}/speak",
                json=body,
                headers={"x-avatar-token": self._token},
                timeout=aiohttp.ClientTimeout(total=60, sock_read=15),
            ) as response:
                if response.status != 200:
                    yield ErrorFrame(error=f"speak failed: HTTP {response.status}")
                    return
                await self.start_tts_usage_metrics(text)
                async for frame in self._stream_audio_frames_from_iterator(
                    response.content.iter_any(),
                    in_sample_rate=SAMPLE_RATE,
                    context_id=context_id,
                ):
                    await self.stop_ttfb_metrics()
                    yield frame
        except Exception as error:
            yield ErrorFrame(error=f"speak failed: {error}")
