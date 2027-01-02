"""WebRTC through the Cloudflare Realtime SFU, for Pipecat on Cloud Run.

Why not Daily or plain SmallWebRTC: on Cloud Run a container only has
link-local IPv4 addresses (169.254.x.x). Daily's libwebrtc refuses to use
those, so its media never flows. aiortc (Python WebRTC) does use them, and
Google's NAT carries the traffic out. Talking to an SFU means both the agent
and the visitor only ever connect *out* to Cloudflare, which is all Cloud
Run allows.

    browser ──push "mic"──▶ Cloudflare SFU ──pull "mic"──▶ agent
    browser ◀─pull voice/face── Cloudflare SFU ◀─push "voice", "face"── agent

Each direction is its own RTCPeerConnection, negotiated once, so neither side
has to handle renegotiation.

CloudflareConnection stands in for Pipecat's SmallWebRTCConnection: it has the
methods and events SmallWebRTCClient uses, so SmallWebRTCTransport (audio
pacing, resampling, video track) works on top of it unchanged. App messages
(the JSON events the page needs) are handed to `on_message`, which the
/session endpoint streams to the browser.
"""

import asyncio
import os
import socket
import time
import uuid

import aiohttp
import aioice.ice
import numpy as np
from aiortc import (
    RTCConfiguration,
    RTCIceServer,
    RTCPeerConnection,
    RTCSessionDescription,
    VideoStreamTrack,
)
from aiortc.mediastreams import VIDEO_CLOCK_RATE, VIDEO_TIME_BASE
from av import VideoFrame
from loguru import logger
from pipecat.transports.smallwebrtc.connection import SmallWebRTCTrack
from pipecat.utils.base_object import BaseObject

API = "https://rtc.live.cloudflare.com/v1/apps"
FACE_FPS = 25  # Ditto's frame rate
ICE_SERVERS = [RTCIceServer(urls="stun:stun.cloudflare.com:3478")]


def _default_route_address() -> str | None:
    """The local address traffic to the internet leaves from."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("1.1.1.1", 53))
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


_all_host_addresses = aioice.ice.get_host_addresses


def _internet_host_addresses(use_ipv4: bool, use_ipv6: bool) -> list[str]:
    # aioice gathers a STUN candidate on every interface and waits for each.
    # On Cloud Run most of them (metadata server, VPC, private IPv6) never
    # answer, which held up every connection by ~5 s. Only the interface
    # with the default route can reach Cloudflare.
    address = _default_route_address()
    return [address] if address else _all_host_addresses(use_ipv4, use_ipv6)


aioice.ice.get_host_addresses = _internet_host_addresses


# Flow (17, 69): the agent's face track. A frame every 40 ms from the start (black until Ditto's first frame), encoded as VP8 by aiortc.
class FaceTrack(VideoStreamTrack):
    """The agent's video track, sending a frame every tick from the start.

    Pipecat's RawVideoTrack only yields a frame when the avatar speaks, so
    until the first reply the "face" track sends nothing. Cloudflare leaves a
    track that has never sent a packet out of the visitor's pull offer, and
    the visitor never gets the face. This track sends the newest lip-sync
    frame when one is waiting and repeats the last one otherwise (blank before
    the first), so the face is live on Cloudflare before the visitor pulls it.
    """

    def __init__(self, width: int, height: int):
        super().__init__()
        self._width, self._height = width, height
        self._source = None
        self._last = np.zeros((height, width, 3), dtype=np.uint8)
        self._start: float | None = None
        self._timestamp = 0

    def set_source(self, track) -> None:
        """Pipecat's RawVideoTrack, whose queued frames are shown."""
        self._source = track

    async def next_timestamp(self):
        # aiortc's default paces at 30 fps; Ditto makes 25. Sending at 30
        # repeated every fifth frame, a visible judder.
        if self._start is None:
            self._start = time.time()
            self._timestamp = 0
        else:
            self._timestamp += VIDEO_CLOCK_RATE // FACE_FPS
            await asyncio.sleep(self._start + self._timestamp / VIDEO_CLOCK_RATE - time.time())
        return self._timestamp, VIDEO_TIME_BASE

    async def recv(self):
        pts, time_base = await self.next_timestamp()
        # One frame per tick, in order. Frames come in at 25 fps in step with
        # the voice Pipecat is playing; if a few pile up (a slow tick), skip
        # to the newest but one, so the face never falls behind the voice.
        queue = getattr(self._source, "_video_buffer", None)
        raw = None
        if queue is not None:
            while queue.qsize() > 2:
                queue.get_nowait()
            if not queue.empty():
                raw = queue.get_nowait()
        if raw is not None:
            w, h = raw.size
            if (w, h) == (self._width, self._height):
                self._last = np.frombuffer(raw.image, dtype=np.uint8).reshape((h, w, 3))
        frame = VideoFrame.from_ndarray(self._last, format="rgb24")
        frame.pts, frame.time_base = pts, time_base
        return frame


# Flow (16): the only code that calls Cloudflare's API; the token comes from the environment and never reaches the browser.
class CloudflareSFU:
    """The few Cloudflare Realtime SFU calls this needs."""

    def __init__(self, http: aiohttp.ClientSession):
        app_id = os.environ["CLOUDFLARE_APP_ID"]
        self._base = f"{API}/{app_id}"
        self._headers = {"Authorization": f"Bearer {os.environ['CLOUDFLARE_API_TOKEN']}"}
        self._http = http

    async def _call(self, method: str, path: str, body: dict | None = None) -> dict:
        async with self._http.request(
            method, f"{self._base}{path}", json=body, headers=self._headers,
            timeout=aiohttp.ClientTimeout(total=15),
        ) as response:
            data = await response.json(content_type=None)
            if response.status >= 300 or (isinstance(data, dict) and data.get("errorCode")):
                raise RuntimeError(f"Cloudflare SFU {path}: HTTP {response.status} {data}")
            return data

    async def new_session(self) -> str:
        return (await self._call("POST", "/sessions/new"))["sessionId"]

    async def push(self, session: str, offer_sdp: str, tracks: list[tuple[str, str]]) -> str:
        """Publish local tracks [(mid, name)]; returns Cloudflare's SDP answer."""
        data = await self._call("POST", f"/sessions/{session}/tracks/new", {
            "sessionDescription": {"type": "offer", "sdp": offer_sdp},
            "tracks": [{"location": "local", "mid": mid, "trackName": name} for mid, name in tracks],
        })
        return data["sessionDescription"]["sdp"]

    async def pull(self, session: str, remote_session: str, names: list[str]) -> str:
        """Subscribe to another session's tracks; returns Cloudflare's SDP offer."""
        data = await self._call("POST", f"/sessions/{session}/tracks/new", {
            "tracks": [
                {"location": "remote", "sessionId": remote_session, "trackName": name}
                for name in names
            ],
        })
        return data["sessionDescription"]["sdp"]

    async def answer(self, session: str, answer_sdp: str) -> None:
        await self._call("PUT", f"/sessions/{session}/renegotiate", {
            "sessionDescription": {"type": "answer", "sdp": answer_sdp},
        })


class CloudflareConnection(BaseObject):
    """The agent's side: pushes "voice" and "face", pulls the visitor's "mic"."""

    VOICE = "voice"
    FACE = "face"

    def __init__(self, sfu: CloudflareSFU, on_message, width: int = 384, height: int = 384):
        super().__init__()
        self._face = FaceTrack(width, height)
        self._push_connected = asyncio.Event()
        self._sfu = sfu
        self._on_message = on_message
        self._pc_id = f"cf-{uuid.uuid4().hex}"
        self._push = RTCPeerConnection(RTCConfiguration(iceServers=ICE_SERVERS))
        self._pull = RTCPeerConnection(RTCConfiguration(iceServers=ICE_SERVERS))
        self._audio_sender = None
        self._video_sender = None
        self._mic: SmallWebRTCTrack | None = None
        self._connect_invoked = False
        self._announced = False
        self._closed = False
        self.push_session: str | None = None
        self.pull_session: str | None = None
        for name in ("app-message", "track-started", "track-ended", "track-status",
                     "connecting", "connected", "disconnected", "closed", "failed", "new"):
            self._register_event_handler(name)

        for pc in (self._push, self._pull):
            pc.on("connectionstatechange", self._state_changed)

    # What SmallWebRTCClient uses -------------------------------------------------

    @property
    def pc_id(self) -> str:
        return self._pc_id

    @property
    def pc(self) -> RTCPeerConnection:
        return self._push

    def is_connected(self) -> bool:
        return (
            self._connect_invoked
            and self._push.connectionState == "connected"
            and self._pull.connectionState == "connected"
        )

    async def connect(self):
        self._connect_invoked = True
        await self._maybe_announce()

    async def disconnect(self):
        await self.close()

    def audio_input_track(self):
        return self._mic

    def video_input_track(self):
        return None

    def screen_video_input_track(self):
        return None

    def replace_audio_track(self, track):
        if self._audio_sender:
            self._audio_sender.replaceTrack(track)

    def replace_video_track(self, track):
        # The sender keeps sending FaceTrack; it shows this track's frames.
        self._face.set_source(track)

    def send_app_message(self, message):
        if not self._closed:
            self._on_message(message)

    # Cloudflare negotiation ------------------------------------------------------

    # Flow (15): Cloudflare session 1: the agent's voice + face (called from POST /session).
    async def publish(self) -> str:
        """Push the agent's voice and face. Returns the session id the
        visitor pulls them from."""
        audio = self._push.addTransceiver("audio", direction="sendonly")
        video = self._push.addTransceiver(self._face, direction="sendonly")
        self._audio_sender, self._video_sender = audio.sender, video.sender
        await self._push.setLocalDescription(await self._push.createOffer())
        self.push_session = await self._sfu.new_session()
        answer = await self._sfu.push(self.push_session, self._push.localDescription.sdp, [
            (audio.mid, self.VOICE), (video.mid, self.FACE),
        ])
        await self._push.setRemoteDescription(RTCSessionDescription(sdp=answer, type="answer"))
        return self.push_session

    # Flow (33): the visitor's pull must wait until the face is flowing, or Cloudflare leaves it out.
    async def wait_published(self, timeout: float = 10.0) -> None:
        """Wait until the voice and face are flowing into Cloudflare: a
        visitor pulling earlier would get an offer without the face."""
        try:
            await asyncio.wait_for(self._push_connected.wait(), timeout)
            await asyncio.sleep(0.3)  # let the first packets land
        except asyncio.TimeoutError:
            logger.warning("Cloudflare push not connected yet; visitor pulls anyway")

    # Flow (30): Cloudflare session 3: the agent pulls the visitor's mic and hands it to Pipecat's input.
    async def subscribe_mic(self, visitor_session: str, track: str = "mic") -> None:
        """Pull the visitor's microphone once they have published it."""
        # Cloudflare leaves a track that has not sent anything yet out of the
        # offer. The page only asks once its mic is connected, but retry a
        # few times in case the first packets are still on their way.
        for attempt in range(6):
            session = await self._sfu.new_session()
            offer = await self._sfu.pull(session, visitor_session, [track])
            if "m=audio" in offer:
                break
            logger.info(f"Visitor's mic not live on Cloudflare yet (attempt {attempt + 1})")
            await asyncio.sleep(0.5)
        else:
            logger.error("Visitor's mic never reached Cloudflare")
            return
        self.pull_session = session
        await self._pull.setRemoteDescription(RTCSessionDescription(sdp=offer, type="offer"))
        receivers = [
            t.receiver for t in self._pull.getTransceivers()
            if t.kind == "audio" and t.receiver.track is not None
        ]
        if receivers:
            self._mic = SmallWebRTCTrack(receivers[0])
        else:
            logger.error("Cloudflare's offer had no microphone track")
        await self._pull.setLocalDescription(await self._pull.createAnswer())
        await self._sfu.answer(self.pull_session, self._pull.localDescription.sdp)

    # State -------------------------------------------------------------------------

    async def _state_changed(self):
        states = (self._push.connectionState, self._pull.connectionState)
        logger.debug(f"Cloudflare push {states[0]}, pull {states[1]}")
        if states[0] == "connected":
            self._push_connected.set()
        if "failed" in states:
            await self._call_event_handler("failed")
            await self.close()
        elif "closed" in states and not self._closed:
            await self.close()
        else:
            await self._maybe_announce()

    # Flow (49): the agent's push and mic pull are both connected -> "connected" -> bot.py on_connected (Flow 50).
    async def _maybe_announce(self):
        if not self._announced and self.is_connected():
            self._announced = True
            logger.info("Cloudflare media connected")
            await self._call_event_handler("connected")

    async def close(self):
        if self._closed:
            return
        self._closed = True
        for pc in (self._push, self._pull):
            await pc.close()
        await self._call_event_handler("closed")


# Flow (24): Cloudflare session 2: the visitor's mic, pushed with the browser's own offer.
async def publish_visitor(sfu: CloudflareSFU, offer_sdp: str, mid: str, track: str = "mic") -> tuple[str, str]:
    """The visitor's push, done on their behalf (the API token stays here).
    Returns (session id, SDP answer)."""
    session = await sfu.new_session()
    answer = await sfu.push(session, offer_sdp, [(mid, track)])
    return session, answer


# Flow (34): Cloudflare session 4: the visitor pulls the agent's voice + face.
async def subscribe_visitor(sfu: CloudflareSFU, agent_session: str) -> tuple[str, str]:
    """Start the visitor's pull of the agent's voice and face. Returns
    (session id, SDP offer); the browser answers via sfu.answer()."""
    session = await sfu.new_session()
    offer = await sfu.pull(session, agent_session, [CloudflareConnection.VOICE, CloudflareConnection.FACE])
    return session, offer
