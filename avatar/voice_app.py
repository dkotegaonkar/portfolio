"""Speech in and out for the agent, on one Modal L4: Whisper STT and Maya TTS.

Whisper (large-v3-turbo) turns the visitor's speech into text for the
Pipecat gateway (agent/). Maya 2 Native speaks the reply in Dhruv's cloned
voice. Both share the GPU: a visitor and the agent rarely talk at once, and
together they use well under half of the L4's memory.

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
    POST /transcribe  (WAV body)        -> {"text", "language", "seconds"}

/transcribe takes one utterance (up to 30s) as a WAV file at any rate. The
language is detected, but only among STT_LANGUAGES: left free, Whisper often
labels Hindi speech as Urdu and writes it in Urdu script.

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
    "Hi, I'm excited you're here. This is your voice clone preview. Take a "
    "quick listen. A great voice clone should sound clear, energetic, and just "
    "like you."
)
MAYA_REPO = "maya-research/maya2-native"
LANGUAGES = {"as", "bn", "en", "gu", "hi", "kn", "ml", "mr", "or", "pa", "ta", "te"}
DEFAULT_SPEED = 1.05
WHISPER_REPO = "openai/whisper-large-v3-turbo"
# Every Maya language Whisper knows (it has no Odia).
STT_LANGUAGES = ("en", "hi", "mr", "bn", "as", "gu", "pa", "ta", "te", "kn", "ml")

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
    .run_commands(
        "python -c \"from huggingface_hub import snapshot_download; "
        f"snapshot_download('{WHISPER_REPO}', allow_patterns=['*.json', '*.safetensors', '*.txt'])\""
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
    # Requests take seconds; 5 minutes means something is stuck.
    timeout=300,
    enable_memory_snapshot=True,
    experimental_options={"enable_gpu_snapshot": True},
)
@modal.concurrent(max_inputs=4)
class Voice:
    # Flow (52): loads Whisper and Maya; Modal restores this from a GPU snapshot (~11-17 s instead of ~86 s).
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

        import numpy as np
        import torch
        from transformers import WhisperForConditionalGeneration, WhisperProcessor

        self.stt_processor = WhisperProcessor.from_pretrained(WHISPER_REPO)
        self.stt = (
            WhisperForConditionalGeneration.from_pretrained(WHISPER_REPO, torch_dtype=torch.float16)
            .to("cuda")
            .eval()
        )
        tokenizer = self.stt_processor.tokenizer
        self.stt_language_ids = {
            lang: tokenizer.convert_tokens_to_ids(f"<|{lang}|>") for lang in STT_LANGUAGES
        }
        self._transcribe(np.zeros(16_000, dtype=np.float32))  # warm-up, into the snapshot
        print(f"[voice] loaded and warmed in {time.monotonic() - started:.1f}s")

    def _transcribe(self, audio16k) -> dict:
        """Transcribe one utterance (float32 mono @16kHz)."""
        import torch

        started = time.monotonic()
        features = self.stt_processor(
            audio16k, sampling_rate=16_000, return_tensors="pt"
        ).input_features.to("cuda", torch.float16)
        with torch.inference_mode():
            # Pick the language from the decoder's first step, among the
            # allowed ones only.
            start = torch.tensor(
                [[self.stt.generation_config.decoder_start_token_id]], device="cuda"
            )
            logits = self.stt(input_features=features, decoder_input_ids=start).logits[0, -1]
            language = max(self.stt_language_ids, key=lambda l: logits[self.stt_language_ids[l]])
            tokens = self.stt.generate(
                features, language=language, task="transcribe", max_new_tokens=220
            )
        text = self.stt_processor.batch_decode(tokens, skip_special_tokens=True)[0].strip()
        return {"text": text, "language": language, "seconds": round(time.monotonic() - started, 3)}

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

        # Flow (52): called by bot.py warm_voice() (Flow 51): answers once the models can serve.
        @api.post("/warm")
        async def warm_route(request: Request):
            authorize(request)
            return {"status": "warm", "model": "maya2-native", "voice": VOICE}

        # Flow (59): speech-to-text for WhisperSTT (speech.py, Flow 58).
        @api.post("/transcribe")
        async def transcribe_route(request: Request):
            import asyncio
            import io

            import soundfile as sf
            from scipy.signal import resample_poly

            authorize(request)
            body = await request.body()
            if not body:
                raise HTTPException(400, "WAV body is required")
            try:
                audio, rate = sf.read(io.BytesIO(body), dtype="float32", always_2d=True)
            except Exception:
                raise HTTPException(400, "body must be a WAV file")
            audio = audio.mean(axis=1)
            if rate != 16_000:
                audio = resample_poly(audio, 16_000, rate).astype(np.float32)
            audio = audio[: 16_000 * 30]
            # The GPU work runs in a thread so speech generation keeps streaming.
            return await asyncio.to_thread(self._transcribe, audio)

        # Flow (62): the cloned voice for MayaTTS (speech.py, Flow 61), streamed as PCM16 24 kHz.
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
