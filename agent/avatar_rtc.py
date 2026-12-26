"""Lip sync for the WebRTC (Daily) transport.

Over the WebSocket the browser holds each video patch until the audio sample
it belongs to plays. Over WebRTC the browser just plays an audio track and a
video track, so the matching has to happen here, before anything is sent:

    voice from Maya ──▶ chunks ──▶ Ditto (requests overlap)
          │                          │ frames, each numbered: frame k
          ▼                          ▼  belongs to voice samples k*960..
    one reply ("turn") ──▶ sent in order as
          [frame 0][40 ms of voice][frame 1][40 ms of voice] ...

Images are OutputImageRawFrames with sync_with_audio set, so Pipecat's output
transport queues them with the audio and shows each one exactly when the voice
before it has gone out. Daily carries both tracks with timestamps, and the
browser lines them up like any video call.

Ditto answers a chunk with the frames it has finished so far; it keeps ~80 ms
of lookahead and returns those frames with the next chunk (or the final
flush). So the voice for frame k is released once frame k exists. If Ditto is
slow or down the voice goes out without new frames after FRAME_GRACE_S: the
visitor may see a still face, never silence.
"""

import asyncio
import io
import time
import uuid
from dataclasses import dataclass, field

import aiohttp
from loguru import logger
from PIL import Image
from pipecat.frames.frames import (
    Frame,
    InterruptionFrame,
    LLMFullResponseEndFrame,
    OutputImageRawFrame,
    StartFrame,
    SystemFrame,
    TTSAudioRawFrame,
)
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor

from avatar import WARM_TIMEOUT_S, ditto_generate
from protocol import OUTPUT_SAMPLE_RATE, ClientEvent

FPS = 25
SAMPLES_PER_FRAME = OUTPUT_SAMPLE_RATE // FPS  # 960
LOOKAHEAD_FRAMES = 3  # Ditto needs ~2 frames of voice past frame k to draw it
FIRST_CHUNK_SAMPLES = round(OUTPUT_SAMPLE_RATE * 0.2)  # first chunk short: voice starts sooner
CHUNK_SAMPLES = round(OUTPUT_SAMPLE_RATE * 0.4)
IDLE_FLUSH_S = 0.15  # send a part chunk if Maya pauses (between sentences)
FRAME_GRACE_S = 2.0  # wait this long past submitting the voice for its frame
AUDIO_WAIT_S = 0.4  # voice not even made yet: play on without video after this


@dataclass
class Turn:
    number: int
    video: bool
    audio: bytearray = field(default_factory=bytearray)
    submitted: int = 0  # samples sent to Ditto
    submit_times: list = field(default_factory=list)  # (samples submitted, when)
    frames: dict = field(default_factory=dict)  # frame index -> jpeg
    markers: list = field(default_factory=list)  # (sample offset, frame, direction)
    closed: bool = False  # no more voice will come
    final_done: bool = False  # Ditto's final flush answered (or failed)
    changed: asyncio.Event = field(default_factory=asyncio.Event)

    @property
    def samples(self) -> int:
        return len(self.audio) // 2

    def submitted_at(self, samples: int) -> float | None:
        for total, when in self.submit_times:
            if total >= samples:
                return when
        return None


class DittoAvatarRTC(FrameProcessor):
    def __init__(self, *, endpoint: str | None, token: str | None,
                 session: aiohttp.ClientSession, on_turn_end=None, on_reply=None, **kwargs):
        super().__init__(**kwargs)
        self._on_reply = on_reply  # on_reply(True) when a reply starts, (False) once all of it is sent
        self._endpoint = endpoint
        self._token = token
        self._session = session
        self._on_turn_end = on_turn_end
        self._id = str(uuid.uuid4())
        self.enabled = bool(endpoint and token)
        self._number = 0
        self._turn: Turn | None = None  # the turn receiving voice
        self._queue: asyncio.Queue = asyncio.Queue()
        self._sender: asyncio.Task | None = None
        self._requests: set[asyncio.Task] = set()
        self._idle_flush: asyncio.TimerHandle | None = None
        self._context_id: str | None = None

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
        if not ok:
            logger.error(f"Avatar warm failed: HTTP {response.status}")
            self.enabled = False
            return False
        logger.info(f"Avatar ready in {round((time.monotonic() - started) * 1000)}ms")
        return True

    # Pipeline ----------------------------------------------------------------

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)

        if isinstance(frame, StartFrame):
            await self.push_frame(frame, direction)
            self._start_sender()
            return

        if isinstance(frame, InterruptionFrame):
            await self._abort()
            await self.push_frame(frame, direction)
            return

        # System frames and anything going upstream are never held back.
        if isinstance(frame, SystemFrame) or direction == FrameDirection.UPSTREAM:
            await self.push_frame(frame, direction)
            return

        if isinstance(frame, TTSAudioRawFrame):
            self._context_id = frame.context_id
            self._feed(frame.audio)
            return

        turn = self._turn
        if isinstance(frame, LLMFullResponseEndFrame) and turn:
            self._submit(turn, final=True)
            turn.closed = True
            turn.markers.append((turn.samples, frame, direction))
            turn.markers.append((turn.samples, ClientEvent(
                message={"type": "state", "state": "listening", "turn": turn.number}
            ), FrameDirection.DOWNSTREAM))
            turn.markers.append((turn.samples, self._on_turn_end, None))
            if self._on_reply:
                turn.markers.append((turn.samples, lambda: self._on_reply(False), None))
            turn.changed.set()
            self._turn = None
            return

        # Text, TTS start/stop, EndFrame...: keep them behind the voice that
        # came before them, so e.g. TTSStoppedFrame ends the bot's speech only
        # after its audio has actually gone out.
        if turn:
            turn.markers.append((turn.samples, frame, direction))
            turn.changed.set()
        else:
            self._queue.put_nowait(("frame", frame, direction))

    async def cleanup(self):
        await self._abort(restart=False)
        await super().cleanup()

    # Voice in ----------------------------------------------------------------

    def _feed(self, pcm: bytes) -> None:
        turn = self._turn
        if turn is None:
            self._number = (self._number + 1) % 256
            turn = self._turn = Turn(number=self._number, video=self.enabled)
            turn.markers.append((0, ClientEvent(
                message={"type": "state", "state": "speaking", "turn": turn.number, "video": turn.video}
            ), FrameDirection.DOWNSTREAM))
            self._queue.put_nowait(("turn", turn))
            if self._on_reply:
                self._on_reply(True)
        turn.audio.extend(pcm)
        turn.changed.set()
        if not turn.video:
            return
        pending = turn.samples - turn.submitted
        limit = FIRST_CHUNK_SAMPLES if turn.submitted == 0 else CHUNK_SAMPLES
        if pending >= limit:
            self._submit(turn)
        else:
            if self._idle_flush:
                self._idle_flush.cancel()
            self._idle_flush = asyncio.get_running_loop().call_later(
                IDLE_FLUSH_S, self._flush_idle, turn
            )

    def _flush_idle(self, turn: Turn) -> None:
        if turn is self._turn and turn.samples > turn.submitted:
            self._submit(turn)

    def _submit(self, turn: Turn, final: bool = False) -> None:
        if self._idle_flush:
            self._idle_flush.cancel()
            self._idle_flush = None
        if not turn.video:
            turn.final_done = True
            return
        start, end = turn.submitted, turn.samples
        if start == end and not final:
            return
        pcm = bytes(turn.audio[start * 2 : end * 2])
        turn.submitted = end
        turn.submit_times.append((end, time.monotonic()))
        request = asyncio.get_running_loop().create_task(self._request(turn, pcm, start, final))
        self._requests.add(request)
        request.add_done_callback(self._requests.discard)

    async def _request(self, turn: Turn, pcm: bytes, offset: int, final: bool) -> None:
        try:
            result = await ditto_generate(
                self._session, self._endpoint, self._token, self._id, pcm, offset, final
            )
            if result:
                echoed, _, _, patches = result
                first = echoed // SAMPLES_PER_FRAME
                for index, patch in enumerate(patches):
                    turn.frames[first + index] = patch[-1]
        finally:
            if final:
                turn.final_done = True
            turn.changed.set()

    # Sending -----------------------------------------------------------------

    def _start_sender(self) -> None:
        if not self._sender:
            self._sender = self.create_task(self._send_loop())

    async def _abort(self, restart: bool = True) -> None:
        for request in list(self._requests):
            request.cancel()
        self._requests.clear()
        if self._idle_flush:
            self._idle_flush.cancel()
            self._idle_flush = None
        self._turn = None
        self._queue = asyncio.Queue()
        if self._on_reply:
            self._on_reply(False)
        if self._sender:
            await self.cancel_task(self._sender)
            self._sender = None
        if restart:
            self._start_sender()

    async def _send_loop(self) -> None:
        while True:
            item = await self._queue.get()
            if item[0] == "frame":
                await self.push_frame(item[1], item[2])
            elif item[0] == "turn":
                await self._play(item[1])

    async def _emit_markers(self, turn: Turn, upto: int) -> None:
        while turn.markers and turn.markers[0][0] <= upto:
            _, frame, direction = turn.markers.pop(0)
            if direction is None:
                if frame:
                    frame()
            else:
                await self.push_frame(frame, direction)

    async def _wait(self, turn: Turn, timeout: float | None) -> bool:
        turn.changed.clear()
        try:
            await asyncio.wait_for(turn.changed.wait(), timeout)
            return True
        except asyncio.TimeoutError:
            return False

    async def _play(self, turn: Turn) -> None:
        cursor = 0  # samples sent
        index = 0  # frame index
        started = time.monotonic()
        without_video = 0
        while True:
            await self._emit_markers(turn, cursor)
            if cursor >= turn.samples:
                if turn.closed:
                    await self._emit_markers(turn, 1 << 62)
                    break
                await self._wait(turn, None)
                continue

            jpeg = None
            if turn.video:
                jpeg = await self._frame(turn, index)
                if jpeg is None:
                    without_video += 1
            if jpeg is not None:
                await self.push_frame(await asyncio.to_thread(_decode, jpeg))
            end = min(cursor + SAMPLES_PER_FRAME, turn.samples)
            await self.push_frame(TTSAudioRawFrame(
                audio=bytes(turn.audio[cursor * 2 : end * 2]),
                sample_rate=OUTPUT_SAMPLE_RATE, num_channels=1, context_id=self._context_id,
            ))
            cursor = end
            index += 1
        logger.debug(
            f"Turn {turn.number}: {index} frames, {without_video} without video, "
            f"sent in {time.monotonic() - started:.1f}s"
        )

    async def _frame(self, turn: Turn, index: int) -> bytes | None:
        """Wait for frame `index`, within reason."""
        need = (index + LOOKAHEAD_FRAMES) * SAMPLES_PER_FRAME
        while index not in turn.frames and not turn.final_done:
            target = min(need, turn.samples) if turn.closed else need
            when = turn.submitted_at(target)
            if when is not None:
                left = when + FRAME_GRACE_S - time.monotonic()
                if left <= 0 or not await self._wait(turn, left):
                    break
            elif not await self._wait(turn, AUDIO_WAIT_S):
                break  # Maya has not made the voice Ditto needs yet
        return turn.frames.pop(index, None)


def _decode(jpeg: bytes) -> OutputImageRawFrame:
    with Image.open(io.BytesIO(jpeg)) as image:
        rgb = image.convert("RGB")
    frame = OutputImageRawFrame(image=rgb.tobytes(), size=rgb.size, format="RGB")
    frame.sync_with_audio = True
    return frame
