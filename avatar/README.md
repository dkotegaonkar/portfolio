# Avatar service — Ditto on Modal

> **The live service is now `ditto_app.py`** (Ditto, one photo, L40S). Deploy
> steps are in [DEPLOY.md](../DEPLOY.md). The rest of this file documents the
> previous MuseTalk service in `modal_app.py`, kept for reference.

## MuseTalk (previous)

Lip-syncs a source video of me against the agent's audio stream, and returns
frames the site renders.

**Status: scaffold.** Nothing here has been run yet. It is blocked on two things
you have to supply — a source video and a Modal account — and on the gateway,
which produces the audio this service consumes.

## Why this runs on Modal and not your laptop

MuseTalk needs **Python 3.10, PyTorch 2.0.1, CUDA 11.8**. It is CUDA-only.
An Apple Silicon Mac cannot run it at all, at any speed.

Inference itself is cheap — it has been run on a 4GB RTX 3050 Ti in fp16. (The
~85GB figure in the README is for *training* stage 2, not inference; ignore it.)
Modal's free credits cover a portfolio's traffic comfortably, and it scales to
zero between visitors.

**Benchmark before trusting the frame rate.** The published "30+ fps" is on a
Tesla V100. Measure on whatever GPU class you actually pick — the latency budget
for the whole conversation depends on it.

## What you need to provide

### 1. The source video

This is the long pole and it needs no code. Everything downstream inherits its
quality, so it is worth several takes.

- **60–90 seconds**, sitting still, neutral expression
- Look into the lens; blink naturally; small head movement only
- **Do not talk** — this is the idle base the mouth gets painted onto
- Mouth **closed** at the first and last frame so the loop cycles seamlessly
- Even, soft, front-on lighting; plain background
- 25fps, 1080p, face centred and filling roughly a third of the frame

Then run `prepare-source.sh`, which produces **both** artifacts the avatar
needs from one input, using an identical crop for each:

| Output | Purpose |
| --- | --- |
| `avatar/source/idle.mp4` | 512x512, 25fps, no audio — the MuseTalk source |
| `frontend/public/avatar/idle.mp4` | 512x512, 12s, faststart — the widget's idle loop, never touches the GPU |

The identical crop is the point. The widget alternates between the idle loop
and MuseTalk's live frames, so any difference in framing shows up as a visible
jump the instant the agent starts speaking.

```bash
./prepare-source.sh ~/Downloads/take-3.mov          # centre crop
ZOOM=0.5 ./prepare-source.sh ~/Downloads/take-3.mov # tighter framing
```

**If the footage is letterboxed inside a larger canvas** — a Canva or HeyGen
export, where most of the file is padding — the automatic centre-crop will
frame the padding instead of the face. Find the real content bounds first, then
override the crop and trim the dead air:

```bash
# locate the footage inside the padding
ffmpeg -ss 12 -i input.mp4 -vf cropdetect=limit=0.12:round=2 -frames:v 30 -f null -

CROP=320:320:765:384 SRC_START=0 SRC_DURATION=38 \
  WEB_START=14.2 WEB_DURATION=12 ./prepare-source.sh input.mp4
```

Those exact values are the current HeyGen source: its usable footage is a
636x362 strip inside an 1820x1138 file, and the content goes blank after 38.4s.

A caveat that no amount of cropping fixes: if the source shows you **talking**,
the idle loop will show you silently mouthing words whenever the agent is not
speaking, and MuseTalk has to paint its generated mouth over a jaw that is
already moving to different words. A silent, mouth-closed take is materially
better input.

### 2. A Modal account

```bash
pip install modal
modal setup
```

## Setup

Everything runs through `modal_app.py` — there is no local install, because
nothing here can execute on macOS.

```bash
pip install modal
modal setup                              # one-time browser auth
```

Then work through the steps in order. Each is independently verifiable, so a
failure costs seconds rather than a full build cycle:

```bash
modal run modal_app.py::check_env        # 1. does the image assemble?
modal run modal_app.py::fetch_weights    # 2. ~10GB into a persistent volume
modal volume put avatar-media source/idle.mp4 idle.mp4
modal run modal_app.py::prepare_avatar   # 3. once per source video (slow)
modal deploy modal_app.py                # 4. serve the warm path
```

**Run `check_env` first.** The `mmcv==2.0.1` / `mmdet==3.1.0` / `mmpose==1.1.0`
pins against CUDA 11.8 are by far the most fragile part of the stack; that
function imports them explicitly so a bad pin fails loudly and cheaply, before
you spend a 10GB download finding out.

The image build itself runs on CPU and is effectively free. Everything from
`check_env` onward allocates a GPU and bills credits — seconds for the check,
minutes for preparation.

Weights land on the `musetalk-models` volume as `musetalkV15/`, `sd-vae/`,
`whisper/`, `dwpose/`, `face-parse-bisent/`, `syncnet/`. They are gitignored and
belong on the volume, never in the repo.

### Verified so far

`check_env` has been run successfully on an A10:

```
{'torch': '2.0.1+cu118', 'cuda_available': True, 'cuda_version': '11.8',
 'device': 'NVIDIA A10', 'mmcv': '2.0.1', 'mmpose': '1.1.0'}
```

So the image assembles and the fragile mmlab chain builds against CUDA 11.8.

Two build issues were hit and fixed getting there — both are load-bearing, so
don't undo them:

1. `index_url` applies to **build dependencies too**. torch 2.0.1 pulls triton
   2.0.0, which builds `lit` from an sdist, and that isolated build looked for
   `wheel` on the PyTorch index — which doesn't host it. Fixed by installing
   `wheel setuptools cmake lit` from PyPI in an earlier layer.
2. `torch.__version__` is a `TorchVersion`, not a `str`. Returning it unwrapped
   makes the *caller* need torch installed just to deserialize the result.

Still unverified: `fetch_weights`, `prepare_avatar`, and the inference path.

## How real-time mode works

MuseTalk splits into a one-off **preparation** pass and then cheap per-audio
generation, driven by `configs/inference/realtime.yaml`:

- `preparation: True` — run **once per source video**. Encodes it to latents and
  caches face crops. Slow.
- `preparation: False` — every run after that. Reuses the cache and only does
  mouth inference, which is what makes real-time possible.

So the deploy shape is: prepare once at build/volume-seed time, then keep a warm
container that only ever runs the cheap path.

## Architecture

```
gateway (Node)                    avatar (Modal, GPU)
  Gemini 24kHz PCM ──{sampleOffset, pcm}──▶ MuseTalk
                   ◀──{sampleOffset, jpeg}── frames
  ──▶ browser: audio + frames, both tagged with sampleOffset
```

The browser locks video to audio using those offsets — see
`frontend/src/lib/avatarSync.ts`. Late frames are dropped rather than played, so
the mouth can stall but can never drift out of sync.

**Frames are 256×256.** The face region is generated at that size and composited
back. Keep the avatar around 320px on the page; scaling it to hero size shows
the softness. `AvatarStage` already caps it.

## Order of work

1. Gateway — produces the audio stream (nothing to lip-sync without it)
2. Record and normalise the source video (can happen in parallel — no code)
3. This service
4. Wire `AvatarStage`'s `frameBuffer` prop to the live socket

## License

MuseTalk is MIT, with no restriction on academic or commercial use, models
included.
