"""The browser wire protocol, unchanged from the NestJS gateway.

Browser -> server
    binary : PCM16 LE mono @16kHz microphone audio
    text   : JSON control messages (ignored here: the mic is muted while the
             avatar speaks, so there is no barge-in to handle)

Server -> browser
    0x01 audio : [tag][uint32 LE sampleOffset][PCM16 LE mono @24kHz]
    0x02 video : [tag][uint8 turn][uint32 LE sampleOffset][uint16 LE cycleIdx]
                 [uint16 x][uint16 y][uint16 w][uint16 h][JPEG]
    text       : JSON events: preparing, ready, state, transcript, error, closed

sampleOffset counts samples from the start of the current reply ("turn"), so
the browser can place every audio chunk and video frame on one clock.
"""

import json
import struct
from dataclasses import dataclass

from pipecat.frames.frames import (
    Frame,
    InputAudioRawFrame,
    OutputAudioRawFrame,
    OutputTransportMessageFrame,
    OutputTransportMessageUrgentFrame,
)
from pipecat.serializers.base_serializer import FrameSerializer

INPUT_SAMPLE_RATE = 16_000
OUTPUT_SAMPLE_RATE = 24_000
TAG_AUDIO = 0x01
TAG_VIDEO = 0x02


@dataclass
class ClientEvent(OutputTransportMessageFrame):
    """A JSON event sent in order with the audio (e.g. state changes)."""


@dataclass
class ClientEventUrgent(OutputTransportMessageUrgentFrame):
    """A JSON event sent at once, ahead of any queued audio."""


@dataclass
class AvatarVideoFrame(OutputTransportMessageUrgentFrame):
    """One already-framed 0x02 video patch. Video is sent the moment Ditto
    returns it; the browser holds each frame until its sampleOffset plays."""


def video_packet(turn: int, offset: int, cycle_idx: int, x: int, y: int,
                 width: int, height: int, jpeg: bytes) -> bytes:
    return struct.pack(
        "<BBIHHHHH", TAG_VIDEO, turn, offset, cycle_idx, x, y, width, height
    ) + jpeg


class PortfolioSerializer(FrameSerializer):
    def __init__(self):
        super().__init__(
            FrameSerializer.InputParams(
                audio_in_sample_rate=INPUT_SAMPLE_RATE,
                audio_out_sample_rate=OUTPUT_SAMPLE_RATE,
            )
        )
        self._offset = 0
        # Mic audio is dropped until the session is "ready", so a visitor
        # talking over the loading screen doesn't start a turn early.
        self._listening = False

    async def serialize(self, frame: Frame) -> list[str | bytes]:
        if isinstance(frame, OutputAudioRawFrame):
            pcm = await self._resample_audio_out(frame)
            if not pcm:
                return []
            packet = struct.pack("<BI", TAG_AUDIO, self._offset) + pcm
            self._offset += len(pcm) // 2
            return [packet]

        if isinstance(frame, (OutputTransportMessageFrame, OutputTransportMessageUrgentFrame)):
            message = frame.message
            if isinstance(message, (bytes, bytearray)):
                return [bytes(message)]
            if not isinstance(message, dict) or message.get("label") == "rtvi-ai":
                return []
            if message.get("type") == "state" and message.get("state") == "speaking":
                self._offset = 0
            elif message.get("type") == "ready":
                self._listening = True
            return [json.dumps(message, ensure_ascii=False)]

        return []

    async def deserialize(self, data: str | bytes) -> list[Frame]:
        if not isinstance(data, (bytes, bytearray)) or not self._listening:
            return []
        if len(data) % 2:
            data = data[:-1]
        if not data:
            return []
        pcm = await self._resample_audio_in(bytes(data))
        return [InputAudioRawFrame(audio=pcm, sample_rate=self._sample_rate, num_channels=1)]
