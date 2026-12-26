"""Lip sync: sends the reply's voice to Ditto on Modal and streams the
mouth patches it returns to the browser.

Same behaviour as the NestJS gateway (backend/src/avatar/avatar.client.ts):
audio goes to the browser at once and video catches up. Late frames are
dropped by the browser rather than played out of place, so the mouth can lag
but never desync. A reply is one "turn": it starts with the first voice audio
and ends at the LLM's end-of-response, which the TTS service passes on only
after every audio chunk of that reply.
"""

import asyncio
import struct
import time
import uuid

import aiohttp
from loguru import logger
from pipecat.frames.frames import (
    Frame,
    InterruptionFrame,
    LLMFullResponseEndFrame,
    TTSAudioRawFrame,
)
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor

from protocol import OUTPUT_SAMPLE_RATE, AvatarVideoFrame, ClientEvent, video_packet

CHUNK_SECONDS = 0.4
CHUNK_BYTES = round(OUTPUT_SAMPLE_RATE * CHUNK_SECONDS) * 2
WARM_TIMEOUT_S = 150


def wav(pcm: bytes, sample_rate: int = OUTPUT_SAMPLE_RATE) -> bytes:
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF", 36 + len(pcm), b"WAVE", b"fmt ", 16, 1, 1,
        sample_rate, sample_rate * 2, 2, 16, b"data", len(pcm),
    )
    return header + pcm


class DittoAvatar(FrameProcessor):
    def __init__(self, *, endpoint: str | None, token: str | None,
                 session: aiohttp.ClientSession, on_turn_end=None, **kwargs):
        super().__init__(**kwargs)
        self._endpoint = endpoint
        self._token = token
        self._session = session
        self._on_turn_end = on_turn_end
        self._id = str(uuid.uuid4())
        self.enabled = bool(endpoint and token)
        self._turn = 0
        self._speaking = False
        self._tasks: set[asyncio.Task] = set()
        self._reset_buffer()

    def _reset_buffer(self) -> None:
        self._pending: list[bytes] = []
        self._pending_bytes = 0
        self._pending_offset = 0
        self._next_offset = 0

    async def warm(self) -> bool:
        if not self.enabled:
            logger.warning("Lip sync disabled: AVATAR_ENDPOINT / AVATAR_TOKEN not set")
            return False
        started = time.monotonic()
        try:
            async with self._session.post(
                f"{self._endpoint}/warm",
                headers={"x-avatar-token": self._token},
                timeout=aiohttp.ClientTimeout(total=WARM_TIMEOUT_S),
            ) as response:
                ok = response.status == 200
        except Exception as error:
            logger.warning(f"Avatar warm failed ({error}); continuing without lip sync")
            self.enabled = False
            return False
        elapsed = round((time.monotonic() - started) * 1000)
        if not ok:
            logger.error(f"Avatar warm failed: HTTP {response.status} after {elapsed}ms")
            self.enabled = False
            return False
        logger.info(f"Avatar ready in {elapsed}ms")
        return True

    # Pipeline ----------------------------------------------------------------

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)

        if isinstance(frame, TTSAudioRawFrame) and direction == FrameDirection.DOWNSTREAM:
            if not self._speaking:
                await self._start_turn()
            await self.push_frame(frame, direction)
            self._feed(frame.audio)
            return

        if isinstance(frame, LLMFullResponseEndFrame):
            await self.push_frame(frame, direction)
            if self._speaking:
                await self._end_turn()
            return

        if isinstance(frame, InterruptionFrame):
            self._abort()
            self._speaking = False
            self._turn = (self._turn + 1) % 256

        await self.push_frame(frame, direction)

    async def cleanup(self):
        self._abort()
        await super().cleanup()

    # Turns -------------------------------------------------------------------

    async def _start_turn(self) -> None:
        self._abort()
        self._turn = (self._turn + 1) % 256
        self._speaking = True
        await self.push_frame(ClientEvent(message={"type": "state", "state": "speaking", "turn": self._turn}))

    async def _end_turn(self) -> None:
        self._speaking = False
        if self.enabled and self._next_offset > 0:
            audio = b"".join(self._pending)
            offset = self._pending_offset if self._pending_bytes else self._next_offset
            self._pending, self._pending_bytes = [], 0
            self._spawn(self._generate(audio, offset, self._turn, final=True))
        # Ordered behind the reply's audio, like the gateway's endTurn().
        await self.push_frame(ClientEvent(message={"type": "state", "state": "listening", "turn": self._turn}))
        if self._on_turn_end:
            self._on_turn_end()

    def _feed(self, pcm: bytes) -> None:
        if not self.enabled:
            return
        if self._pending_bytes == 0:
            self._pending_offset = self._next_offset
        self._pending.append(pcm)
        self._pending_bytes += len(pcm)
        self._next_offset += len(pcm) // 2
        if self._pending_bytes < CHUNK_BYTES:
            return
        audio = b"".join(self._pending)
        offset = self._pending_offset
        self._pending, self._pending_bytes = [], 0
        self._spawn(self._generate(audio, offset, self._turn))

    def _abort(self) -> None:
        for task in self._tasks:
            task.cancel()
        self._tasks.clear()
        self._reset_buffer()

    def _spawn(self, coroutine) -> None:
        task = asyncio.get_running_loop().create_task(coroutine)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    # Ditto -------------------------------------------------------------------

    async def _generate(self, pcm: bytes, offset: int, turn: int, final: bool = False) -> None:
        started = time.monotonic()
        result = await ditto_generate(
            self._session, self._endpoint, self._token, self._id, pcm, offset, final
        )
        if result is None or turn != self._turn:
            return
        echoed, fps, inference_ms, patches = result
        samples_per_frame = OUTPUT_SAMPLE_RATE / max(fps, 1)
        for index, (cycle, x, y, width, height, jpeg) in enumerate(patches):
            frame_offset = echoed + round(index * samples_per_frame)
            await self.push_frame(
                AvatarVideoFrame(message=video_packet(turn, frame_offset, cycle, x, y, width, height, jpeg))
            )
        total = round((time.monotonic() - started) * 1000)
        logger.debug(
            f"{'flush ' if final else ''}{len(patches)} patches @{offset}: {total}ms (gpu {inference_ms}ms)"
        )


async def ditto_generate(session: aiohttp.ClientSession, endpoint: str, token: str,
                         avatar_session: str, pcm: bytes, offset: int, final: bool = False):
    """POST one chunk of voice to Ditto. Returns (echoed offset, fps, gpu ms,
    [(cycle, x, y, w, h, jpeg), ...]), or None if Ditto failed or the chunk
    was stale. Shared by the WebSocket and WebRTC avatars."""
    url = f"{endpoint}/generate?offset={offset}&session={avatar_session}"
    if final:
        url += "&final=1"
    try:
        async with session.post(
            url,
            data=wav(pcm),
            headers={"x-avatar-token": token, "content-type": "audio/wav"},
            timeout=aiohttp.ClientTimeout(total=30),
        ) as response:
            if response.status == 409:  # stale chunk from an old turn
                return None
            if response.status != 200:
                logger.warning(f"Avatar generate failed: HTTP {response.status}")
                return None
            body = await response.read()
    except asyncio.CancelledError:
        raise
    except Exception as error:
        logger.warning(f"Avatar generate failed: {error}")
        return None

    echoed, fps, count, inference_ms, _, _ = struct.unpack_from("<IHHIHH", body, 0)
    patches = []
    cursor = 16
    for _ in range(count):
        cycle, x, y, width, height, length = struct.unpack_from("<HHHHHI", body, cursor)
        cursor += 14
        patches.append((cycle, x, y, width, height, body[cursor : cursor + length]))
        cursor += length
    return echoed, fps, inference_ms, patches
