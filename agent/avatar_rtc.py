"""Lip sync for the WebRTC (Cloudflare) transport.

Over the WebSocket the browser holds each video patch until the audio sample
it belongs to plays. Over WebRTC the browser just plays an audio track and a
video track, so the matching has to happen here, before anything is sent:

    voice from Maya ──▶ one WebSocket ──▶ Ditto
          │                                │ frames, each numbered: frame k
          ▼                                ▼  belongs to voice samples k*960..
    one reply ("turn") ──▶ sent in order as
          [frame 0][40 ms of voice][frame 1][40 ms of voice] ...

Images are OutputImageRawFrames with sync_with_audio set, so Pipecat's output
transport queues them with the audio and hands each one over as the voice
before it goes out.

The voice streams to Ditto in order over one WebSocket per conversation, and
each frame comes back as soon as it is drawn. (Separate requests per chunk
reached Ditto late and out of order, and since it draws in order one late
request froze the face for seconds.)

Maya makes the voice faster than real time and the transport buffers it, so
the sender runs ahead of what the visitor hears. It waits for frame k until
shortly before that frame's voice actually plays; a frame that misses that is
skipped, so the visitor may see a still face but never a stalled voice. Only
the first frame of a reply, or the first after a pause in the voice, may hold
the voice back, briefly.
"""

import asyncio
import io
import json
import struct
import time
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

from avatar import WARM_TIMEOUT_S
from protocol import OUTPUT_SAMPLE_RATE, ClientEvent

FPS = 25
SAMPLES_PER_FRAME = OUTPUT_SAMPLE_RATE // FPS  # 960
# Ditto draws in real time but returns frame k ~1.2-2.1 s after the voice for
# it went in (its lookahead plus the trip to Modal). Frame k may hold its voice
# back until this long after that voice came from Maya; in practice a reply
# starts ~1.5-2 s later and then plays in step.
DITTO_LAG_S = 2.2
PLAY_MARGIN_S = 0.15  # hand a frame over at least this long before its voice plays


@dataclass
class Turn:
    number: int
    video: bool
    audio: bytearray = field(default_factory=bytearray)
    frames: dict = field(default_factory=dict)  # frame index -> jpeg
    arrivals: list = field(default_factory=list)  # (samples received so far, when)
    lags: list = field(default_factory=list)  # seconds from a frame's voice arriving to the frame
    markers: list = field(default_factory=list)  # (sample offset, frame, direction)
    closed: bool = False  # no more voice will come
    final_done: bool = False  # Ditto sent every frame of this reply (or can't)
    changed: asyncio.Event = field(default_factory=asyncio.Event)

    @property
    def samples(self) -> int:
        return len(self.audio) // 2

    def arrived_at(self, samples: int) -> float | None:
        """When the voice up to `samples` had come from Maya."""
        for total, when in self.arrivals:
            if total >= samples:
                return when
        return None


class DittoAvatarRTC(FrameProcessor):
    def __init__(self, *, endpoint: str | None, token: str | None,
                 session: aiohttp.ClientSession, on_turn_end=None, on_reply=None,
                 avatar: str = "", **kwargs):
        super().__init__(**kwargs)
        self._avatar = avatar  # which face Ditto animates; "" = its default
        self._on_reply = on_reply  # on_reply(True) when a reply starts, (False) once all of it is sent
        self._endpoint = endpoint
        self._token = token
        self._session = session
        self._on_turn_end = on_turn_end
        self.enabled = bool(endpoint and token)
        self._number = 0
        self._turn: Turn | None = None  # the turn receiving voice
        self._queue: asyncio.Queue = asyncio.Queue()
        self._sender: asyncio.Task | None = None
        self._ws: aiohttp.ClientWebSocketResponse | None = None
        self._reader: asyncio.Task | None = None
        self._turns: dict[int, Turn] = {}  # replies Ditto may still send frames for
        self._context_id: str | None = None

    # Flow (51): wake the Ditto container (ditto_app.py /warm, Flow 53).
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
        await self._connect()
        logger.info(f"Avatar ready in {round((time.monotonic() - started) * 1000)}ms")
        return True

    # Flow (64): one WebSocket to Ditto's /stream for the whole conversation.
    async def _connect(self) -> bool:
        """One WebSocket to Ditto for the whole conversation (see ditto_app.py
        stream_route): the voice goes in order, frames come back as drawn."""
        if self._ws is not None and not self._ws.closed:
            return True
        url = self._endpoint.replace("https://", "wss://").replace("http://", "ws://") + "/stream"
        if self._avatar:
            url += f"?avatar={self._avatar}"
        try:
            self._ws = await self._session.ws_connect(
                url, headers={"x-avatar-token": self._token}, heartbeat=20,
                max_msg_size=0, timeout=aiohttp.ClientWSTimeout(ws_close=5),
            )
        except Exception as error:
            logger.warning(f"Avatar stream failed to connect ({error}); this reply has no lip sync")
            self._ws = None
            return False
        self._reader = asyncio.get_running_loop().create_task(self._read(self._ws))
        return True

    # Flow (66): numbered JPEG frames from Ditto, filed by turn and frame number.
    async def _read(self, ws: aiohttp.ClientWebSocketResponse) -> None:
        try:
            async for message in ws:
                if message.type == aiohttp.WSMsgType.BINARY:
                    number, index = struct.unpack_from("<HI", message.data, 0)
                    turn = self._turns.get(number)
                    if turn is not None:
                        turn.frames[index] = message.data[6:]
                        voiced = turn.arrived_at((index + 1) * SAMPLES_PER_FRAME)
                        if voiced is not None:
                            turn.lags.append(time.monotonic() - voiced)
                        turn.changed.set()
                elif message.type == aiohttp.WSMsgType.TEXT:
                    event = json.loads(message.data)
                    turn = self._turns.pop(int(event.get("turn", -1)), None)
                    if event.get("type") == "done" and turn is not None:
                        turn.final_done = True
                        turn.changed.set()
        finally:
            logger.info("Avatar stream closed")
            for turn in self._turns.values():  # no more frames will come
                turn.final_done = True
                turn.changed.set()
            self._turns.clear()

    async def _send(self, turn: Turn, data: bytes | dict) -> None:
        ws = self._ws
        if ws is None or ws.closed:
            turn.final_done = True
            return
        try:
            if isinstance(data, dict):
                await ws.send_str(json.dumps(data))
            else:
                await ws.send_bytes(data)
        except Exception as error:
            logger.warning(f"Avatar stream send failed: {error}")
            turn.final_done = True
            turn.changed.set()

    # Pipeline ----------------------------------------------------------------

    # Flow (63): Maya's voice arrives here and is held back until its face frames are drawn.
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
            await self._feed(frame.audio)
            return

        turn = self._turn
        if isinstance(frame, LLMFullResponseEndFrame) and turn:
            if turn.video:
                await self._send(turn, {"type": "end", "turn": turn.number})
            else:
                turn.final_done = True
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
        if self._ws is not None:
            await self._ws.close()
        if self._reader is not None:
            self._reader.cancel()
        await super().cleanup()

    # Voice in ----------------------------------------------------------------

    # Flow (64): send the voice to Ditto: {type: turn} once per reply, then the audio.
    async def _feed(self, pcm: bytes) -> None:
        turn = self._turn
        if turn is None:
            self._number = (self._number + 1) % 256
            video = self.enabled and await self._connect()
            turn = self._turn = Turn(number=self._number, video=video)
            turn.markers.append((0, ClientEvent(
                message={"type": "state", "state": "speaking", "turn": turn.number, "video": turn.video}
            ), FrameDirection.DOWNSTREAM))
            self._queue.put_nowait(("turn", turn))
            if self._on_reply:
                self._on_reply(True)
            if video:
                self._turns[turn.number] = turn
                await self._send(turn, {"type": "turn", "turn": turn.number})
        turn.audio.extend(pcm)
        turn.arrivals.append((turn.samples, time.monotonic()))
        turn.changed.set()
        if turn.video and not turn.final_done:
            await self._send(turn, pcm)

    # Sending -----------------------------------------------------------------

    def _start_sender(self) -> None:
        if not self._sender:
            self._sender = self.create_task(self._send_loop())

    async def _abort(self, restart: bool = True) -> None:
        # Ditto drops the cut-off reply when the next one starts.
        self._turns.clear()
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

    # Flow (67): out in order: frame k, then its 40 ms of voice. A frame later than 2.2 s is skipped; the voice never waits.
    async def _play(self, turn: Turn) -> None:
        cursor = 0  # samples sent
        index = 0  # frame index
        started = time.monotonic()
        without_video = 0
        # When the voice handed over next will start playing for the visitor:
        # the transport plays in real time, so it is the end of what is
        # already buffered, or now if the buffer ran dry.
        playhead: float | None = None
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
                now = time.monotonic()
                end = min(cursor + SAMPLES_PER_FRAME, turn.samples)
                deadline = (turn.arrived_at(end) or now) + DITTO_LAG_S
                if playhead is not None:
                    deadline = max(deadline, playhead - PLAY_MARGIN_S)
                jpeg = await self._frame(turn, index, deadline)
                if jpeg is None:
                    without_video += 1
            if jpeg is not None:
                await self.push_frame(await asyncio.to_thread(_decode, jpeg))
            end = min(cursor + SAMPLES_PER_FRAME, turn.samples)
            await self.push_frame(TTSAudioRawFrame(
                audio=bytes(turn.audio[cursor * 2 : end * 2]),
                sample_rate=OUTPUT_SAMPLE_RATE, num_channels=1, context_id=self._context_id,
            ))
            now = time.monotonic()
            playhead = max(playhead or now, now) + (end - cursor) / OUTPUT_SAMPLE_RATE
            cursor = end
            index += 1
        lags = sorted(turn.lags) or [0.0]
        logger.info(
            f"Turn {turn.number}: {index} frames ({index / FPS:.1f}s), {without_video} without video, "
            f"sent in {time.monotonic() - started:.1f}s; Ditto lag p50 {lags[len(lags) // 2]:.2f}s "
            f"p90 {lags[int(len(lags) * 0.9)]:.2f}s max {lags[-1]:.2f}s"
        )

    async def _frame(self, turn: Turn, index: int, deadline: float) -> bytes | None:
        """Wait for frame `index` until `deadline`."""
        while index not in turn.frames and not turn.final_done:
            left = deadline - time.monotonic()
            if left <= 0 or not await self._wait(turn, left):
                break
        # Frames that arrived after their moment are of no use any more.
        for stale in [k for k in turn.frames if k < index]:
            del turn.frames[stale]
        return turn.frames.pop(index, None)


# Flow (68): JPEG -> image frame for FaceTrack (cf_transport.py, Flow 69).
def _decode(jpeg: bytes) -> OutputImageRawFrame:
    with Image.open(io.BytesIO(jpeg)) as image:
        rgb = image.convert("RGB")
    frame = OutputImageRawFrame(image=rgb.tobytes(), size=rgb.size, format="RGB")
    frame.sync_with_audio = True
    return frame
