"""Cloned-voice TTS service: Maya 2 Native on Modal.

The gateway sends each sentence of the agent's reply here and streams back
PCM16 mono @24kHz in Dhruv's cloned voice. That audio replaces Gemini's own
speech: it goes to the browser and to Ditto for lip sync.

Measured on an L4 (Dec 2026): ~40ms to first audio, 0.39x real time,
8.8GB of the L4's 24GB.

Cold start: a plain load takes ~86s (weights, Mimi codec, speaker encoder,
CUDA init). A GPU memory snapshot restores the model already loaded, voice
registered and warmed up, so the visitor never pays that.

The reference recording is Dhruv's voice: keep it OUT of git. It lives in the
Modal volume below. Upload or replace it with:

    modal volume put portfolio-voice ref.wav /ref.wav --force
    modal deploy voice_app.py        # rebuilds the snapshot

ref.wav: 3-10s, clean, single speaker, mono 24kHz, and REF_TEXT must be its
exact transcript.

Endpoints, all requiring the same x-avatar-token header as Ditto:
    POST /warm                          -> {"status": "warm"} once it can serve
    POST /speak {text, language, speed} -> streamed raw PCM16 LE mono @24kHz

language is a Maya code (en, hi, mr, ...; default en). The clone is recorded
in English and Maya carries it across languages.

speed is a pace multiplier (default DEFAULT_SPEED). Maya has no speed control
of its own (its server rejects anything but 1.0), so the audio is sped up here
with WSOLA, which keeps the pitch: the voice gets quicker, not higher. It runs
on the stream chunk by chunk, so it adds no wait before the first word.
"""

import os
import time

import modal

app = modal.App("portfolio-voice-maya")

GPU_TYPE = "L4"
VOICE = "dhruv"
REF_TEXT = (
    "Hi, I'm Dhruv. I'm a software engineer in Mumbai, and I build real-time "
    "voice AI systems that people can actually talk to."
)
MAYA_REPO = "maya-research/maya2-native"
LANGUAGES = {"as", "bn", "en", "gu", "hi", "kn", "ml", "mr", "or", "pa", "ta", "te"}
DEFAULT_SPEED = 1.05

auth = modal.Secret.from_name("avatar-auth")
voice_ref = modal.Volume.from_name("portfolio-voice", create_if_missing=True)

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("git", "libsndfile1")
    .pip_install(
        "maya3[server] @ git+https://github.com/MayaResearch/maya2-native",
        "soundfile",
        "numpy",
        "fastapi",
        "audiotsm",
        extra_index_url="https://download.pytorch.org/whl/cu128",
    )
    .env({"HF_HOME": "/models/hf"})
    # Bake the weights into the image. One real load on a GPU at build time
    # also fetches the Mimi codec and the speaker encoder, which a plain
    # snapshot_download of the main repo would miss.
    .run_commands(
        "python -c \"from maya3 import Maya3TTS; "
        f"t=Maya3TTS.from_pretrained('{MAYA_REPO}', max_seats=1); t.close()\"",
        gpu=GPU_TYPE,
    )
    .env({"HF_HUB_OFFLINE": "1"})
)


@app.cls(
    gpu=GPU_TYPE,
    image=image,
    secrets=[auth],
    volumes={"/voice": voice_ref},
    # One GPU, ever, and only while someone is talking.
    max_containers=1,
    scaledown_window=60,
    timeout=900,
    enable_memory_snapshot=True,
    experimental_options={"enable_gpu_snapshot": True},
)
@modal.concurrent(max_inputs=4)
class Voice:
    @modal.enter(snap=True)
    def load(self):
        started = time.monotonic()
        from maya3 import Maya3TTS

        self.tts = Maya3TTS.from_pretrained(MAYA_REPO, max_seats=1)
        self.tts.register_voice(
            VOICE, ref_audio="/voice/ref.wav", ref_text=REF_TEXT, lang="en"
        )
        # A throwaway generation, so first-inference costs land in the
        # snapshot and not on the visitor's first sentence.
        list(self.tts.stream("Okay, ready.", lang="en", voice=VOICE, normalize=True))
        print(f"[voice] loaded and warmed in {time.monotonic() - started:.1f}s")

    @modal.enter(snap=False)
    def after_restore(self):
        # Measured: the first sentence after a snapshot restore took ~1.3s to
        # start instead of ~50ms. Pay that here, during the warm-up the
        # gateway already waits for, instead of on the greeting.
        started = time.monotonic()
        list(self.tts.stream("Okay.", lang="en", voice=VOICE, normalize=True))
        print(f"[voice] post-restore warm-up {time.monotonic() - started:.2f}s")

    @modal.asgi_app()
    def web(self):
        import numpy as np
        from fastapi import FastAPI, HTTPException, Request
        from fastapi.responses import StreamingResponse

        api = FastAPI(docs_url=None, redoc_url=None)

        def authorize(request: Request) -> None:
            expected = os.environ.get("AVATAR_TOKEN")
            if not expected:
                raise HTTPException(500, "AVATAR_TOKEN not configured")
            if request.headers.get("x-avatar-token") != expected:
                raise HTTPException(401, "bad token")

        @api.post("/warm")
        async def warm_route(request: Request):
            authorize(request)
            return {"status": "warm", "model": "maya2-native", "voice": VOICE}

        @api.post("/speak")
        async def speak_route(request: Request):
            authorize(request)
            body = await request.json()
            text = str(body.get("text", "")).strip()[:1000]
            if not text:
                raise HTTPException(400, "text is required")
            language = str(body.get("language", "en"))
            if language not in LANGUAGES:
                raise HTTPException(400, f"language must be one of {sorted(LANGUAGES)}")
            try:
                speed = float(body.get("speed", DEFAULT_SPEED))
            except (TypeError, ValueError):
                raise HTTPException(400, "speed must be a number")
            speed = min(max(speed, 0.8), 1.4)

            def to_pcm16(samples) -> bytes:
                return (np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes()

            async def pcm():
                from audiotsm import wsola
                from audiotsm.io.array import ArrayReader, ArrayWriter

                tsm = wsola(channels=1, speed=speed) if speed != 1.0 else None
                # Closing this generator when the gateway aborts (barge-in,
                # turn reset) stops generation instead of finishing a
                # sentence nobody will hear.
                async for chunk in self.tts.astream(
                    text, lang=language, voice=VOICE, normalize=True
                ):
                    chunk = np.asarray(chunk, dtype=np.int16)
                    if tsm is None:
                        yield chunk.astype("<i2").tobytes()
                        continue
                    reader = ArrayReader((chunk.astype(np.float32) / 32768)[None, :])
                    writer = ArrayWriter(channels=1)
                    while not reader.empty:
                        tsm.read_from(reader)
                        tsm.write_to(writer)
                    if writer.data.shape[1]:
                        yield to_pcm16(writer.data[0])
                if tsm is not None:
                    writer = ArrayWriter(channels=1)
                    finished = False
                    while not finished:
                        _, finished = tsm.flush_to(writer)
                    if writer.data.shape[1]:
                        yield to_pcm16(writer.data[0])

            return StreamingResponse(pcm(), media_type="application/octet-stream")

        return api
