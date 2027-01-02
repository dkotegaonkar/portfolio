"""One visitor's conversation: a Pipecat pipeline of

    mic -> Whisper (STT) -> turn detection -> Gemini (LLM) -> Maya (TTS) -> Ditto -> browser

Session flow, as with the NestJS gateway: "preparing" while the GPUs wake,
"ready" once they can serve, then the agent greets the visitor. The session
ends after MAX_SESSION_SECONDS, or IDLE_TIMEOUT_SECONDS of silence.
"""

import asyncio
import os
import time

import aiohttp
from fastapi import WebSocket
from loguru import logger
from pipecat.audio.vad.silero import SileroVADAnalyzer
from pipecat.frames.frames import (
    BotStartedSpeakingFrame,
    BotStoppedSpeakingFrame,
    EndFrame,
    ErrorFrame,
    Frame,
    LLMFullResponseEndFrame,
    LLMFullResponseStartFrame,
    LLMMessagesAppendFrame,
    LLMTextFrame,
    InputAudioRawFrame,
    TranscriptionFrame,
)
from pipecat.pipeline.llm_switcher import LLMSwitcher
from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.service_switcher import ServiceSwitcherStrategyFailover
from pipecat.pipeline.runner import PipelineRunner
from pipecat.pipeline.task import PipelineParams, PipelineTask
from pipecat.processors.aggregators.llm_context import LLMContext
from pipecat.processors.aggregators.llm_response_universal import (
    LLMContextAggregatorPair,
    LLMUserAggregatorParams,
)
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor
from pipecat.services.google.llm import GoogleLLMService
from pipecat.services.groq.llm import GroqLLMService
from pipecat.transports.websocket.fastapi import (
    FastAPIWebsocketParams,
    FastAPIWebsocketTransport,
)

from avatar import DittoAvatar
from avatar_rtc import DittoAvatarRTC
from persona import GREETING_PROMPT, SYSTEM_INSTRUCTION
from protocol import INPUT_SAMPLE_RATE, OUTPUT_SAMPLE_RATE, ClientEventUrgent, PortfolioSerializer
from speech import MayaTTS, WhisperSTT, strip_tags

# Groq answers first (fast, free tier); Gemini takes over if Groq fails.
GROQ_MODEL = os.getenv("GROQ_MODEL", "qwen/qwen3.8-27b")
LLM_MODEL = os.getenv("LLM_MODEL", "gemini-3.5-flash-lite")
MAX_SESSION_SECONDS = float(os.getenv("MAX_SESSION_SECONDS", 300))
IDLE_TIMEOUT_SECONDS = float(os.getenv("IDLE_TIMEOUT_SECONDS", 45))
MIC_GONE_S = 8.0  # WebRTC: no mic packets this long means the visitor left
VOICE_SPEED = float(os.getenv("VOICE_SPEED", 0) or 0) or None
BUSY_MESSAGE = "Dhruv's AI is busy right now. Please try again in a minute."


class Transcripts(FrameProcessor):
    """Relays what the visitor said and what the agent replied to the page,
    and lets the session know the conversation is still alive."""

    def __init__(self, on_activity, on_reply_start=None, **kwargs):
        super().__init__(**kwargs)
        self._on_activity = on_activity
        self._on_reply_start = on_reply_start
        self._reply: list[str] = []

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if isinstance(frame, TranscriptionFrame):
            self._on_activity()
            await self.push_frame(ClientEventUrgent(message={"type": "transcript", "role": "user", "text": frame.text}))
        elif isinstance(frame, LLMFullResponseStartFrame):
            self._reply = []
            if self._on_reply_start:
                self._on_reply_start()
        elif isinstance(frame, LLMTextFrame):
            self._reply.append(frame.text)
        elif isinstance(frame, LLMFullResponseEndFrame):
            text = strip_tags("".join(self._reply))
            self._reply = []
            if text:
                logger.info(f"Agent: {text!r}")
                await self.push_frame(ClientEventUrgent(message={"type": "transcript", "role": "agent", "text": text}))
        await self.push_frame(frame, direction)


class FailoverOnAnyError(ServiceSwitcherStrategyFailover):
    """Fail over on any error from the active LLM, not only permanent ones.

    Pipecat's own failover waits for an error that leaves a service unusable;
    a Groq rate limit or 503 is "temporary", so the visitor's question would
    go unanswered. Here the failing LLM is set aside for the rest of the
    session and the backup answers the same question (retry_on_failover).
    Each new session starts on the primary again.
    """

    async def handle_error(self, error: ErrorFrame):
        failed = error.processor or self._active_service
        if failed is self._active_service and failed.is_usable:
            await failed.set_usable(False)
        switched = await super().handle_error(error)
        if switched:
            logger.warning(f"LLM failover: {failed.name} -> {switched.name}")
        return switched


class ErrorWatch(FrameProcessor):
    """Sits first in the pipeline, where every service's ErrorFrame passes
    on its way upstream. A failed LLM call (e.g. the free-tier quota) ends
    the session with a message instead of leaving the visitor waiting."""

    def __init__(self, on_fatal, fatal_from: tuple[type, ...], **kwargs):
        super().__init__(**kwargs)
        self._on_fatal = on_fatal
        self._fatal_from = fatal_from

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if isinstance(frame, ErrorFrame) and direction == FrameDirection.UPSTREAM:
            logger.error(f"Pipeline error: {frame.error}")
            # The LLM failing (quota, outage) leaves nothing to say. A lost
            # sentence of speech or a missed transcription does not.
            if frame.fatal or isinstance(frame.processor, self._fatal_from):
                self._on_fatal()
        await self.push_frame(frame, direction)


# Flow (47): no mic audio reaches Whisper until "ready", or while the agent speaks.
class MicGate(FrameProcessor):
    """For WebRTC, where the browser sends its microphone as a track and
    cannot hold it shut itself: replaces the visitor's audio with silence
    until the session is ready and while the avatar is talking (plus a short
    tail for the last of its voice to leave the speakers). Same behaviour as
    the WebSocket page, which stops sending the mic while the avatar speaks.
    Silence rather than nothing, so voice detection keeps a steady stream."""

    TAIL_S = 0.5

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.ready = False
        # A connected page sends its mic nonstop, silence included, so this
        # going stale means the visitor is gone (see run_session's watchdog).
        self.last_audio = time.monotonic()
        self._speaking = False
        self._replying = False
        self._closed_until = 0.0

    def replying(self, active: bool) -> None:
        """From the avatar: a reply is being prepared or sent. Covers the
        gaps between sentences, where the bot briefly stops speaking."""
        self._replying = active

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if isinstance(frame, BotStartedSpeakingFrame):
            self._speaking = True
        elif isinstance(frame, BotStoppedSpeakingFrame):
            self._speaking = False
            self._closed_until = time.monotonic() + self.TAIL_S
        if isinstance(frame, InputAudioRawFrame):
            self.last_audio = time.monotonic()
        if isinstance(frame, InputAudioRawFrame) and (
            not self.ready or self._replying or self._speaking
            or time.monotonic() < self._closed_until
        ):
            frame = InputAudioRawFrame(
                audio=bytes(len(frame.audio)), sample_rate=frame.sample_rate,
                num_channels=frame.num_channels,
            )
        await self.push_frame(frame, direction)


async def run_bot(websocket: WebSocket) -> None:
    """One conversation over the browser WebSocket (the live site)."""
    transport = FastAPIWebsocketTransport(
        websocket=websocket,
        params=FastAPIWebsocketParams(
            audio_in_enabled=True,
            audio_in_sample_rate=INPUT_SAMPLE_RATE,
            audio_out_enabled=True,
            audio_out_sample_rate=OUTPUT_SAMPLE_RATE,
            # Send the voice as fast as it is made, like the old gateway: the
            # browser schedules playback by sampleOffset, and a buffer ahead
            # rides out network jitter between the US and the visitor.
            audio_out_skip_pacing=True,
            audio_out_auto_silence=False,
            audio_out_end_silence_secs=0,
            serializer=PortfolioSerializer(),
            session_timeout=MAX_SESSION_SECONDS + 15,
        ),
    )
    await run_session(
        transport, rtc=False,
        connect_event="on_client_connected", disconnect_event="on_client_disconnected",
    )


# Flow (39): started by POST /session (app.py, Flow 19): Pipecat's WebRTC transport on top of the Cloudflare connection.
async def run_cf_bot(connection, avatar: str = "") -> None:
    """One conversation over WebRTC through the Cloudflare Realtime SFU
    (cf_transport.py). The connection is already published; the visitor's
    mic is pulled once they publish it."""
    from pipecat.transports.base_transport import TransportParams
    from pipecat.transports.smallwebrtc.transport import SmallWebRTCTransport

    transport = SmallWebRTCTransport(
        webrtc_connection=connection,
        params=TransportParams(
            audio_in_enabled=True,
            audio_in_sample_rate=INPUT_SAMPLE_RATE,
            audio_out_enabled=True,
            audio_out_sample_rate=OUTPUT_SAMPLE_RATE,
            video_out_enabled=True,
            video_out_is_live=False,
            video_out_width=384,
            video_out_height=384,
            video_out_framerate=25,
        ),
    )
    await run_session(
        transport, rtc=True, avatar=avatar,
        connect_event="on_client_connected", disconnect_event="on_client_disconnected",
    )


# Flow (40): builds the services and the pipeline, then runs it until the session ends.
async def run_session(transport, *, rtc: bool, connect_event: str, disconnect_event: str, avatar: str = "") -> None:
    started = time.monotonic()
    http = aiohttp.ClientSession()
    voice_endpoint = os.environ["VOICE_ENDPOINT"].rstrip("/")
    token = os.environ["AVATAR_TOKEN"]

    # Flow (41): speech-to-text: Whisper on the Modal voice app.
    stt = WhisperSTT(endpoint=voice_endpoint, token=token, session=http)
    gemini = GoogleLLMService(
        api_key=os.environ["GEMINI_API_KEY"],
        settings=GoogleLLMService.Settings(
            model=LLM_MODEL, system_instruction=SYSTEM_INSTRUCTION, temperature=0.8
        ),
    )
    llms = [gemini]
    if os.getenv("GROQ_API_KEY"):
        groq = GroqLLMService(
            api_key=os.environ["GROQ_API_KEY"],
            settings=GroqLLMService.Settings(
                model=GROQ_MODEL,
                system_instruction=SYSTEM_INSTRUCTION,
                temperature=0.8,
                # Qwen otherwise thinks out loud in <think> tags before answering.
                reasoning_effort="none",
                # Groq's free tier refuses requests that may write over 1,000
                # tokens. Replies are two to four sentences; 400 leaves room for
                # Hindi and Marathi, which take more tokens per word.
                max_completion_tokens=400,
            ),
        )
        llms.insert(0, groq)
    # Flow (42): Groq first; Gemini answers the same question whenever Groq fails.
    llm = LLMSwitcher(llms=llms, strategy_type=FailoverOnAnyError, retry_on_failover=True)
    # Flow (43): text-to-speech: Maya, the cloned voice, on the Modal voice app.
    tts = MayaTTS(endpoint=voice_endpoint, token=token, session=http, speed=VOICE_SPEED)

    idle_timer: asyncio.TimerHandle | None = None
    limit_timer: asyncio.TimerHandle | None = None
    watchdog: asyncio.Task | None = None
    ending = False
    task: PipelineTask | None = None

    # Flow (71): ends the session: time limit, idle, mic gone, or both LLMs failing.
    async def finish(reason: str, error: str | None = None) -> None:
        nonlocal ending
        if ending or task is None:
            return
        ending = True
        logger.info(f"Session closing: {reason} after {time.monotonic() - started:.0f}s")
        if error:
            await task.queue_frame(ClientEventUrgent(message={"type": "error", "message": error}))
        await task.queue_frame(ClientEventUrgent(message={"type": "closed", "reason": reason}))
        await task.queue_frame(EndFrame())

    def later(reason: str, error: str | None = None) -> None:
        asyncio.get_running_loop().create_task(finish(reason, error))

    def touch() -> None:
        nonlocal idle_timer
        if idle_timer:
            idle_timer.cancel()
        idle_timer = asyncio.get_running_loop().call_later(IDLE_TIMEOUT_SECONDS, later, "idle")

    def reply_started() -> None:
        tts.new_reply()
        if idle_timer:
            idle_timer.cancel()

    gate = MicGate() if rtc else None
    if rtc:
        # Flow (44): lip sync: Ditto on Modal, one WebSocket per conversation.
        avatar = DittoAvatarRTC(
            endpoint=os.getenv("AVATAR_ENDPOINT"), token=token, session=http,
            on_turn_end=touch, on_reply=gate.replying, avatar=avatar,
        )
    else:
        avatar = DittoAvatar(
            endpoint=os.getenv("AVATAR_ENDPOINT"), token=token, session=http, on_turn_end=touch
        )

    context = LLMContext()
    # Flow (45): Silero VAD decides when the visitor's turn is over; the context keeps the conversation history.
    aggregators = LLMContextAggregatorPair(
        context, user_params=LLMUserAggregatorParams(vad_analyzer=SileroVADAnalyzer())
    )

    # Flow (46): input -> MicGate -> STT -> LLM -> TTS -> avatar -> output (Cloudflare).
    pipeline = Pipeline(
        [
            transport.input(),
            *([gate] if gate else []),
            ErrorWatch(lambda: later("agent error", BUSY_MESSAGE), fatal_from=(GoogleLLMService,)),
            stt,
            Transcripts(on_activity=touch, name="user-transcripts"),
            aggregators.user(),
            llm,
            Transcripts(on_activity=touch, on_reply_start=reply_started, name="agent-transcripts"),
            tts,
            avatar,
            transport.output(),
            aggregators.assistant(),
        ]
    )
    task = PipelineTask(
        pipeline,
        params=PipelineParams(enable_metrics=True),
        enable_rtvi=False,
        idle_timeout_secs=None,
    )

    @transport.event_handler(connect_event)
    # Flow (50): both Cloudflare connections are up (cf_transport.py, Flow 49): tell the browser "preparing".
    async def on_connected(*_args):
        await task.queue_frame(ClientEventUrgent(message={"type": "preparing"}))
        # Flow (51): wake both Modal GPUs in parallel (voice_app.py and ditto_app.py, Flow 52-53).
        voice_ok, _ = await asyncio.gather(warm_voice(http, voice_endpoint, token), avatar.warm())
        if not voice_ok:
            await finish("agent unavailable", BUSY_MESSAGE)
            return
        logger.info(f"Ready after {time.monotonic() - started:.1f}s")
        # Flow (54): GPUs ready: the browser switches to listening.
        await task.queue_frame(ClientEventUrgent(message={"type": "ready"}))
        nonlocal limit_timer, watchdog
        if gate:
            gate.ready = True
            watchdog = asyncio.get_running_loop().create_task(watch_mic(gate))
        # Flow (56): the 5-minute limit; the mic watchdog (watch_mic) starts just above.
        limit_timer = asyncio.get_running_loop().call_later(
            MAX_SESSION_SECONDS, later, "time limit reached"
        )
        touch()
        await task.queue_frame(
            # Flow (57): the agent speaks first: the greeting runs through LLM -> Maya -> Ditto (Flow 61-69).
            LLMMessagesAppendFrame(messages=[{"role": "user", "content": GREETING_PROMPT}], run_llm=True)
        )

    async def watch_mic(gate: MicGate) -> None:
        # Over WebRTC, Cloud Run's front end does not always pass on a closed
        # tab to the /session stream, so the agent (and the one Ditto stream)
        # would wait for the idle timeout. The mic going quiet is the sign.
        gate.last_audio = time.monotonic()
        while True:
            await asyncio.sleep(2)
            if time.monotonic() - gate.last_audio > MIC_GONE_S:
                logger.info(f"Visitor's microphone stopped for {MIC_GONE_S:.0f}s; ending the session")
                await task.cancel()
                return

    @transport.event_handler(disconnect_event)
    # Flow (72): the WebRTC connection closed: stop the pipeline.
    async def on_disconnected(*_args):
        logger.info(f"Client disconnected after {time.monotonic() - started:.0f}s")
        await task.cancel()

    try:
        runner = PipelineRunner(handle_sigint=False)
        await runner.add_workers(task)
        # Flow (48): the pipeline runs here until the session ends.
        await runner.run()
    finally:
        for timer in (idle_timer, limit_timer):
            if timer:
                timer.cancel()
        if watchdog:
            watchdog.cancel()
        await http.close()


async def warm_voice(http: aiohttp.ClientSession, endpoint: str, token: str) -> bool:
    started = time.monotonic()
    try:
        async with http.post(
            f"{endpoint}/warm",
            headers={"x-avatar-token": token},
            timeout=aiohttp.ClientTimeout(total=150),
        ) as response:
            ok = response.status == 200
    except Exception as error:
        logger.error(f"Voice warm failed: {error}")
        return False
    logger.info(f"Voice {'ready' if ok else 'FAILED'} in {time.monotonic() - started:.1f}s")
    return ok
