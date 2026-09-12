"""
MuseTalk avatar service on Modal.

MuseTalk is CUDA-only (Python 3.10 / torch 2.0.1 / CUDA 11.8), so it cannot run
on an Apple Silicon machine at all. This wraps it in a Modal app that scales to
zero between visitors.

Deploy order — each step is independently verifiable, so failures are cheap:

    modal run modal_app.py::check_env        # does the image even assemble?
    modal run modal_app.py::fetch_weights    # ~10GB into a persistent volume
    modal run modal_app.py::prepare_avatar   # once per source video (slow)
    modal deploy modal_app.py                # serve the warm inference path

Cost note: the image build runs on CPU and is effectively free. `check_env` and
everything after it allocate a GPU and bill against your credits — seconds and
minutes respectively, not hours.
"""

import os

import modal

APP_NAME = "portfolio-avatar"
MUSETALK_REPO = "https://github.com/TMElyralab/MuseTalk"
MUSETALK_DIR = "/root/MuseTalk"

# A10G is the cheapest card that comfortably clears real-time. The published
# "30+ fps" figure is measured on a V100 — benchmark before trusting it here.
GPU_TYPE = "A10G"

# Mount points for the persistent volumes.
MODELS_DIR = "/models"
MEDIA_DIR = "/media"

# The mmlab packages must be installed in this order and at these exact pins.
# mmcv is famously intolerant of version drift against torch/CUDA — do not
# "upgrade" these without re-running check_env.
image = (
    modal.Image.from_registry(
        "nvidia/cuda:11.8.0-cudnn8-devel-ubuntu22.04", add_python="3.10"
    )
    .apt_install("git", "ffmpeg", "libgl1", "libglib2.0-0", "wget", "curl")
    # torch 2.0.1 pulls triton 2.0.0, which builds `lit` from an sdist. That
    # build runs in an isolated env that inherits `index_url` below — and the
    # PyTorch index does not host `wheel`, so the build dies resolving it.
    # Satisfying triton's build deps from PyPI first means nothing has to
    # compile during the torch install at all.
    .pip_install("wheel", "setuptools", "cmake", "lit")
    .pip_install(
        "torch==2.0.1",
        "torchvision==0.15.2",
        "torchaudio==2.0.2",
        index_url="https://download.pytorch.org/whl/cu118",
    )
    .run_commands(
        f"git clone --depth 1 {MUSETALK_REPO} {MUSETALK_DIR}",
        f"pip install -r {MUSETALK_DIR}/requirements.txt",
        "pip install --no-cache-dir -U openmim",
        "mim install mmengine",
        'mim install "mmcv==2.0.1"',
        'mim install "mmdet==3.1.0"',
        'mim install "mmpose==1.1.0"',
    )
    .pip_install("huggingface_hub", "gdown", "fastapi[standard]")
    .env({"FFMPEG_PATH": "/usr/bin/ffmpeg", "PYTHONPATH": MUSETALK_DIR})
)

# Weights are ~10GB and the prepared latents are regenerated rarely — both
# belong on volumes rather than baked into the image.
models_volume = modal.Volume.from_name("musetalk-models", create_if_missing=True)
media_volume = modal.Volume.from_name("avatar-media", create_if_missing=True)

app = modal.App(APP_NAME, image=image)


@app.function(gpu=GPU_TYPE, timeout=600)
def check_env() -> dict:
    """Prove the environment assembles and the GPU is visible.

    Run this first. The mmcv/mmpose pins against CUDA 11.8 are the single most
    likely thing to break, and finding out here costs seconds instead of after
    a 10GB weight download.
    """
    import torch

    # Every value is coerced to a plain str/bool. `torch.__version__` is a
    # TorchVersion instance, and returning it unwrapped forces the *caller* to
    # have torch installed just to deserialize the result.
    report = {
        "torch": str(torch.__version__),
        "cuda_available": bool(torch.cuda.is_available()),
        "cuda_version": str(torch.version.cuda),
        "device": str(torch.cuda.get_device_name(0))
        if torch.cuda.is_available()
        else None,
    }

    # Import the brittle bits explicitly so a broken pin surfaces as a clear
    # failure here rather than deep inside an inference call later.
    import mmcv
    import mmpose

    report["mmcv"] = str(mmcv.__version__)
    report["mmpose"] = str(mmpose.__version__)

    print(report)
    return report


@app.function(
    # No GPU: this is a ~10GB network transfer, and renting an A10 to run wget
    # bills accelerator rates for something a CPU container does identically.
    volumes={MODELS_DIR: models_volume},
    timeout=3600,
)
def fetch_weights() -> dict:
    """Download MuseTalk checkpoints into the persistent models volume.

    Deliberately does NOT call the upstream `download_weights.sh`. That script
    shells out to `curl` (absent from this image), passes `--id` to gdown (a
    flag removed in current versions), and — critically — never checks an exit
    code, so it prints "All weights have been downloaded successfully!" and
    exits 0 even when every download failed. It produced a tree of empty
    directories on the first run here.

    This does the same downloads through huggingface_hub and then *verifies*,
    raising if anything is missing or suspiciously small.

    Skips syncnet: it is only used for training and evaluation, not inference.

    Idempotent — hf_hub_download is cached, and re-running is safe.
    """
    import pathlib
    import shutil
    import urllib.request

    from huggingface_hub import hf_hub_download

    root = pathlib.Path(MODELS_DIR)

    # (repo_id, filename in repo, destination relative to models/)
    hf_files = [
        ("TMElyralab/MuseTalk", "musetalk/musetalk.json", "musetalk/musetalk.json"),
        (
            "TMElyralab/MuseTalk",
            "musetalk/pytorch_model.bin",
            "musetalk/pytorch_model.bin",
        ),
        ("TMElyralab/MuseTalk", "musetalkV15/musetalk.json", "musetalkV15/musetalk.json"),
        ("TMElyralab/MuseTalk", "musetalkV15/unet.pth", "musetalkV15/unet.pth"),
        ("stabilityai/sd-vae-ft-mse", "config.json", "sd-vae/config.json"),
        (
            "stabilityai/sd-vae-ft-mse",
            "diffusion_pytorch_model.bin",
            "sd-vae/diffusion_pytorch_model.bin",
        ),
        ("openai/whisper-tiny", "config.json", "whisper/config.json"),
        ("openai/whisper-tiny", "pytorch_model.bin", "whisper/pytorch_model.bin"),
        (
            "openai/whisper-tiny",
            "preprocessor_config.json",
            "whisper/preprocessor_config.json",
        ),
        ("yzd-v/DWPose", "dw-ll_ucoco_384.pth", "dwpose/dw-ll_ucoco_384.pth"),
    ]

    for repo_id, filename, target in hf_files:
        destination = root / target
        if destination.exists():
            print(f"  = {target}")
            continue
        destination.parent.mkdir(parents=True, exist_ok=True)
        cached = hf_hub_download(repo_id=repo_id, filename=filename)
        shutil.copyfile(cached, destination)
        print(f"  + {target}")

    # ResNet18 backbone for face parsing — a plain URL, no hub involved.
    resnet = root / "face-parse-bisent/resnet18-5c106cde.pth"
    if not resnet.exists():
        resnet.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(
            "https://download.pytorch.org/models/resnet18-5c106cde.pth", resnet
        )
        print("  + face-parse-bisent/resnet18-5c106cde.pth")

    # BiSeNet face-parsing weights live on Google Drive only.
    bisenet = root / "face-parse-bisent/79999_iter.pth"
    if not bisenet.exists():
        import gdown

        # Modern gdown takes id= as a keyword; the script's `--id` flag is gone.
        gdown.download(
            id="154JgKpzCPW82qINcVieuPH3fZ2e0P812",
            output=str(bisenet),
            quiet=False,
        )
        print("  + face-parse-bisent/79999_iter.pth")

    models_volume.commit()

    # Verify rather than trust. Sizes are floors, not exact — they only need to
    # catch an HTML error page or a truncated download masquerading as a model.
    expected_min_bytes = {
        "musetalkV15/unet.pth": 1_000_000_000,
        "musetalkV15/musetalk.json": 100,
        "sd-vae/diffusion_pytorch_model.bin": 100_000_000,
        "sd-vae/config.json": 100,
        "whisper/pytorch_model.bin": 10_000_000,
        "dwpose/dw-ll_ucoco_384.pth": 100_000_000,
        "face-parse-bisent/79999_iter.pth": 10_000_000,
        "face-parse-bisent/resnet18-5c106cde.pth": 10_000_000,
    }

    report = {}
    problems = []
    for relative, minimum in expected_min_bytes.items():
        path = root / relative
        size = path.stat().st_size if path.exists() else 0
        report[relative] = size
        if size < minimum:
            problems.append(f"{relative}: {size} bytes (expected >= {minimum})")

    for relative, size in sorted(report.items()):
        print(f"  {size / 1e6:10.1f} MB  {relative}")

    if problems:
        raise RuntimeError("Incomplete weights:\n  " + "\n  ".join(problems))

    print("\n✅ all weights present and plausibly sized")
    return report


# Everything the serving path needs to load a prepared avatar. `tmp` and
# `vid_output` are preparation debris and are deliberately left out.
BUNDLE_NAME = "bundle.tar"
BUNDLE_MEMBERS = (
    "avator_info.json",
    "latents.pt",
    "coords.pkl",
    "mask_coords.pkl",
    "full_imgs",
    "mask",
)


@app.function(
    volumes={MEDIA_DIR: media_volume},
    timeout=1800,
)
def pack_avatar(avatar_id: str = "dhruv") -> dict:
    """Collapse a prepared avatar into one tar so cold start is not I/O bound.

    MuseTalk's `read_imgs` walks the cached frames and masks with one
    `cv2.imread` per file. That is fine on local disk and pathological on a
    network volume: measured at ~4 files/sec, a 1904-frame cycle spent about
    eight minutes per directory, so a serving container took ~16 minutes to
    become useful and `warm()` gave up long before — which looks exactly like
    lip sync being silently broken.

    One sequential read of a single tar replaces ~3800 round trips. Extraction
    lands on the container's local disk, where `read_imgs` is fast again.

    CPU only and idempotent, so re-running costs nothing but a little wall
    clock — no GPU is allocated and no inference happens.
    """
    import pathlib
    import shutil
    import tarfile
    import time

    root = pathlib.Path(MEDIA_DIR) / "avatars" / avatar_id
    if not root.is_dir():
        raise FileNotFoundError(f"{root} does not exist — run prepare_avatar first")

    bundle = root / BUNDLE_NAME
    staging = pathlib.Path("/tmp") / f"{avatar_id}-{BUNDLE_NAME}"
    started = time.time()

    members = [(root / name, name) for name in BUNDLE_MEMBERS]
    missing = [name for path, name in members if not path.exists()]
    if missing:
        raise FileNotFoundError(f"{root} is incomplete, missing: {missing}")

    # Written to local disk first, then moved onto the volume: building a tar
    # in place would stream every small write back over the network and give
    # up most of the benefit.
    files = 0
    with tarfile.open(staging, "w") as tf:
        for path, name in members:
            tf.add(path, arcname=name)
            files += 1 if path.is_file() else sum(1 for _ in path.rglob("*"))

    shutil.move(str(staging), str(bundle))
    media_volume.commit()

    size_mb = bundle.stat().st_size / 1e6
    elapsed = time.time() - started
    print(f"✅ packed '{avatar_id}': {files} files -> {size_mb:.0f}MB in {elapsed:.0f}s")
    return {"avatar_id": avatar_id, "files": files, "megabytes": round(size_mb, 1)}


@app.function(
    gpu=GPU_TYPE,
    volumes={MODELS_DIR: models_volume, MEDIA_DIR: media_volume},
    timeout=3600,
)
def prepare_avatar(
    source_name: str = "idle.mp4",
    avatar_id: str = "dhruv",
    bbox_shift: int = 0,
) -> list[str]:
    """One-off encode of the source video into cached latents and face crops.

    MuseTalk's realtime mode splits into an expensive `preparation: True` pass
    that runs once per source video, and a cheap `preparation: False` path that
    reuses the cache. Only the cheap path can hit real-time, so this has to run
    before the service is useful.

    Driven through the upstream `scripts.realtime_inference` entrypoint rather
    than by constructing their Avatar class directly: the class reads a module
    level argparse namespace, so calling it out of context is far more fragile
    than just invoking the script the way the project documents.

    `bbox_shift` is accepted for v1 compatibility and is INERT on v15, which is
    what we run. Upstream `realtime_inference.py` does:

        if args.version == "v15":
            bbox_shift = 0          # config value discarded
        else:
            bbox_shift = inference_config[avatar_id]["bbox_shift"]

    so anything passed here is silently replaced with 0 before it reaches face
    detection — which is why avator_info.json always reads back 0. Do not spend
    a GPU run tuning it. On v15 the levers that actually move mouth quality are
    the source video itself and FRAME_SIZE/JPEG_QUALITY on the way out.
    """
    if bbox_shift:
        print(
            f"⚠️  bbox_shift={bbox_shift} ignored: v15 hard-codes it to 0 upstream. "
            "Preparing with 0."
        )
    import pathlib
    import shutil
    import subprocess

    import yaml

    source = pathlib.Path(MEDIA_DIR) / source_name
    if not source.exists():
        raise FileNotFoundError(
            f"{source} missing. Upload it first:\n"
            f"  modal volume put avatar-media source/idle.mp4 {source_name}"
        )

    repo = pathlib.Path(MUSETALK_DIR)

    # The scripts resolve weights relative to the repo, so point that path at
    # the volume instead of copying ~10GB into the container on every run.
    models_link = repo / "models"
    if models_link.is_symlink() or models_link.exists():
        if not models_link.is_symlink():
            shutil.rmtree(models_link)
        else:
            models_link.unlink()
    models_link.symlink_to(MODELS_DIR)

    # Preparation needs at least one audio clip in the config even though it
    # only encodes the video, so hand it a short silent wav.
    silence = repo / "data/audio/_silence.wav"
    silence.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i",
         "anullsrc=r=16000:cl=mono", "-t", "1", str(silence)],
        check=True,
    )

    config_path = repo / "configs/inference/portfolio_realtime.yaml"
    config_path.write_text(
        yaml.safe_dump(
            {
                avatar_id: {
                    "preparation": True,
                    "bbox_shift": bbox_shift,
                    "video_path": str(source),
                    "audio_clips": {"silence": str(silence)},
                }
            }
        )
    )
    print(f"config:\n{config_path.read_text()}")

    # Clear any half-finished attempt. MuseTalk's init() prompts for
    # confirmation when an avatar directory already exists, and an interactive
    # prompt inside a container with no stdin hangs forever.
    for stale in (repo / "results", pathlib.Path(MEDIA_DIR) / "avatars" / avatar_id):
        if stale.exists():
            shutil.rmtree(stale)
            print(f"removed stale {stale}")

    # Output is deliberately NOT captured: this runs for many minutes and
    # buffering it into a pipe means no progress is visible anywhere until it
    # exits. Letting it inherit stdout puts progress in the Modal logs live.
    # stdin is /dev/null so any unexpected prompt fails fast instead of hanging.
    result = subprocess.run(
        [
            "python", "-m", "scripts.realtime_inference",
            "--inference_config", str(config_path),
            "--version", "v15",
            "--fps", "25",
            "--batch_size", "8",
            "--skip_save_images",
        ],
        cwd=repo,
        stdin=subprocess.DEVNULL,
    )
    if result.returncode != 0:
        raise RuntimeError(f"realtime_inference failed ({result.returncode})")

    # Persist the prepared avatar so later containers skip this entirely.
    produced = repo / f"results/v15/avatars/{avatar_id}"
    if not produced.exists():
        raise RuntimeError(f"expected prepared avatar at {produced}, not found")

    destination = pathlib.Path(MEDIA_DIR) / "avatars" / avatar_id
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.exists():
        shutil.rmtree(destination)
    shutil.copytree(produced, destination)
    media_volume.commit()

    contents = sorted(p.name for p in destination.iterdir())
    print(f"\n✅ prepared avatar '{avatar_id}': {contents}")
    return contents


# Frames are sent to the browser at this size. The source video is already
# cropped square by prepare-source.sh with the same framing as the web idle
# loop, so this is a plain downscale.
#
# 384, not 256. The widget renders into a ~288px box, which is ~576 device
# pixels on a retina screen, and the idle loop it alternates with is a full
# 512x512 video. At 256 the live frames carried a fifth of the idle loop's
# pixels, so the avatar visibly softened the instant the agent spoke and
# snapped back when it stopped — which reads as the lip sync being broken.
#
# The ceiling is the source: MuseTalk pastes its 256x256 face back into the
# 512x512 frame, so the face box is ~220px there. Emitting 384 keeps ~165px of
# that instead of ~110px. 512 would preserve all of it and is a one-line
# change below, at ~2x this payload.
# Which prepared avatar the service serves. Preparation is the expensive GPU
# step, so each new source video is prepared under a NEW id rather than
# overwriting the working one. Switching is then free and reverting costs no
# GPU at all — change this default and redeploy.
#
#   dhruv      original recording, silent take
#   dhruv-hg   HeyGen export via Canva, letterboxed, talks throughout
#   dhruv-sr   HeyGen screen recording, idle segment only
#   dhruv-hg2  HeyGen export, full-frame 1946x1064, 19.7s, talks throughout
#   dhruv-sil  silent take, 15s, mouth closed and blinking throughout, the
#              footage letterboxed inside a 2880x1578 screen recording
#   dhruv-beach  beach take, 1209x1576 portrait inside a 2880x1578 screen
#              recording. Only 6.6s-12.2s is usable: it opens on a frozen
#              frame and starts speaking at 12.24s — current
#
# `modal volume ls avatar-media avatars` lists what is prepared. The env var is
# only read locally; Modal containers do not inherit the shell environment, so
# the default is what actually takes effect in the deployment.
AVATAR_ID = os.environ.get("AVATAR_ID", "dhruv-beach")

FRAME_SIZE = int(os.environ.get("AVATAR_FRAME_SIZE", 320))

# Patch mode: send only the region MuseTalk actually repaints, and let the
# browser composite it over a source frame it already holds.
#
# MuseTalk changes nothing outside the face-blend box — measured at 297x297
# inside a 512x512 frame. Shipping whole frames therefore re-sends ~66% of
# identical pixels twelve times a second, and to afford that we had to
# downscale to 320, which left the avatar visibly softer while speaking than
# the 512 idle loop sitting next to it.
#
# Sending the 297px patch at native scale costs about what a 320px whole frame
# cost, but the mouth arrives at 297px instead of 186px and everything around
# it stays a full 512. The browser preloads the source frames once (see
# frontend/public/avatar/frames.bin) and keys them by cycle index.
PATCH_MODE = os.environ.get("AVATAR_PATCH_MODE", "1") == "1"

# Patch bitrate, tuned against MEASURED bandwidth rather than taste.
#
# Throughput from the gateway to Modal measured 189 KB/s with six concurrent
# requests in flight — which is what a real turn looks like. At 296px/q86 and
# 12fps the video alone wanted 201 KB/s, i.e. more than the entire link, on top
# of 48 KB/s of raw PCM audio. The backlog then grew without bound: observed
# transport climbing 7.3s -> 11.3s across a single turn while GPU stayed at
# ~410ms. No amount of buffering fixes an over-subscribed link.
#
#   296px q86 @12fps = 201 KB/s   (over the whole link)
#   222px q76 @10fps =  83 KB/s   (~44% of it, leaving room for audio)
#
# Downscaling beats lowering quality — the same thing held when tuning whole
# frames — and at the size the mouth occupies on screen, 222px upscaled back to
# the 296px box is not distinguishable from native.
PATCH_SCALE = float(os.environ.get("AVATAR_PATCH_SCALE", 0.75))
PATCH_QUALITY = int(os.environ.get("AVATAR_PATCH_QUALITY", 76))

# 12fps, not 25. MuseTalk runs one UNet pass per output frame, so framerate
# sets both GPU time and payload size almost linearly — halving it roughly
# halves both. A mouth at 12fps in a 320px bubble reads fine; a mouth that
# arrives after the sentence ended does not.
OUTPUT_FPS = int(os.environ.get("AVATAR_FPS", 10))

# Gemini Live emits 24kHz PCM16 and every sample offset on the wire counts at
# this rate. Must match OUTPUT_SAMPLE_RATE in backend/src/gemini/gemini-session.ts.
OUTPUT_SAMPLE_RATE = 24_000

# Audio samples covered by one output frame. Frame offsets on the wire are
# multiples of this, so it also converts an offset back to a cycle position.
SAMPLES_PER_FRAME = OUTPUT_SAMPLE_RATE // OUTPUT_FPS
# 320/q76, tuned against the real screen-recording source rather than guessed.
# That source is sharp, so it compresses far worse than the soft one it
# replaced: at 384/q82 a 2s turn was 650KB and took 5.4s round trip, which is
# longer than the client's sync lead — the frames arrive after the audio they
# belong to and get dropped as stale, so the mouth never moves.
#
# Compared side by side at the widget's real display size, 320/q76 (399KB) is
# visibly SHARPER than 384/q60 (376KB) despite having fewer pixels: at q60 the
# JPEG artifacts smear more detail than the extra resolution recovers. Cutting
# resolution beats cutting quality here.
#
# Old note, still true in principle:
# Payload is ~15K/frame vs ~7K, so a 2s turn goes ~160K -> ~370K.
# That is affordable because the round trip is latency-bound, not
# bandwidth-bound: a bare request to Modal costs ~800ms (250ms RTT + TLS)
# before any GPU work. Chunks are 2s apart and undici's default keep-alive is
# 4s, so the gateway reuses one socket for the whole turn and the extra bytes
# ride a congestion window that is already open rather than paying slow start.
JPEG_QUALITY = int(os.environ.get("AVATAR_JPEG_QUALITY", 76))


# Shared bearer token between the Node gateway and this endpoint. Create with:
#   modal secret create avatar-auth AVATAR_TOKEN=$(openssl rand -hex 24)
auth = modal.Secret.from_name("avatar-auth")


@app.cls(
    gpu=GPU_TYPE,
    volumes={MODELS_DIR: models_volume, MEDIA_DIR: media_volume},
    secrets=[auth],
    # Exactly one GPU container, ever. Modal scales out on concurrent requests
    # by default, and the gateway fires chunks in parallel — which quietly span
    # four A10s for a single conversation. Serial queueing on one container is
    # both cheaper and what the pipeline actually wants, since inference is
    # already faster than realtime.
    max_containers=1,
    # Keep the container warm between visitors. Cold start is ~20s (model load
    # plus reading 3030 prepared frames) versus 1.5s warm, so a cold container
    # mid-conversation is fatal. The gateway also pre-warms on page load.
    scaledown_window=300,
    timeout=900,
    # Snapshot the container once `load()` has finished, so a cold start
    # restores that memory image rather than re-running it. Everything the
    # inference path touches — the fp16 weights on the GPU, and the decoded
    # source frames and latents `_make_capturing_avatar` holds — lives in
    # memory by then, which is exactly what a snapshot captures.
    #
    # The GPU half is alpha and only works because this is a single CUDA
    # device with no `torch.compile`. Without it the snapshot would have to
    # stop short of `.to(device)` and a restore would still pay the upload.
    #
    # Two things invalidate a snapshot and force a fresh one on the next cold
    # start, both of which are just a slow first request: redeploying, and
    # changing AVATAR_ID. Deleting the prepared avatar off `avatar-media`
    # while a snapshot references it does NOT self-heal — it fails the
    # restore — so retire an old id only after a redeploy has moved off it.
    enable_memory_snapshot=True,
    experimental_options={"enable_gpu_snapshot": True},
)
class Avatar:
    """Warm inference path: audio in, lip-synced frames out.

    MuseTalk's `scripts/realtime_inference` keeps its argparse and model
    loading behind `if __name__ == "__main__"`, so the module imports cleanly
    and its `Avatar` class is reusable. The class does however read a dozen
    module-level globals that only exist under that guard, so `load()` builds
    them and injects them back into the module. That is far less fragile than
    reimplementing their inference loop, and it tracks upstream changes.
    """

    @modal.enter(snap=True)
    def load(self):
        import os
        import pathlib
        import sys
        from types import SimpleNamespace

        import torch

        repo = pathlib.Path(MUSETALK_DIR)
        os.chdir(repo)
        sys.path.insert(0, str(repo))

        # Weights are ~10GB and read once, so a symlink to the volume is fine.
        self._link(repo / "models", MODELS_DIR)

        # Prepared frames are NOT fine as a symlink. MuseTalk reads them one
        # file at a time, which on a network volume cost ~16 minutes of cold
        # start. Unpack the bundle onto local disk instead — see pack_avatar.
        prepared = repo / f"results/v15/avatars/{AVATAR_ID}"
        prepared.parent.mkdir(parents=True, exist_ok=True)
        bundle = pathlib.Path(MEDIA_DIR) / "avatars" / AVATAR_ID / BUNDLE_NAME

        if bundle.exists():
            import tarfile
            import time

            started = time.time()
            if prepared.is_symlink():
                prepared.unlink()
            prepared.mkdir(parents=True, exist_ok=True)
            with tarfile.open(bundle) as tf:
                tf.extractall(prepared)
            print(f"unpacked {AVATAR_ID} bundle in {time.time() - started:.1f}s")
        else:
            # No bundle yet: correct, just slow. Run pack_avatar to fix.
            print(
                f"⚠️  no {BUNDLE_NAME} for '{AVATAR_ID}' — falling back to the "
                "volume symlink, which makes cold start many minutes long. "
                f"Run: modal run modal_app.py::pack_avatar --avatar-id {AVATAR_ID}"
            )
            self._link(prepared, f"{MEDIA_DIR}/avatars/{AVATAR_ID}")

        import scripts.realtime_inference as ri

        # Note the explicit V15 paths: the script's own defaults point at the
        # v1 UNet even when --version v15 is passed.
        ri.args = SimpleNamespace(
            version="v15",
            gpu_id=0,
            vae_type="sd-vae",
            unet_config="./models/musetalkV15/musetalk.json",
            unet_model_path="./models/musetalkV15/unet.pth",
            whisper_dir="./models/whisper",
            result_dir="./results",
            extra_margin=10,
            fps=25,
            audio_padding_length_left=2,
            audio_padding_length_right=2,
            batch_size=8,
            bbox_shift=5,
            parsing_mode="jaw",
            left_cheek_width=90,
            right_cheek_width=90,
            skip_save_images=True,
            output_vid_name=None,
        )

        device = torch.device("cuda")
        vae, unet, pe = ri.load_all_model(
            unet_model_path=ri.args.unet_model_path,
            vae_type=ri.args.vae_type,
            unet_config=ri.args.unet_config,
            device=device,
        )
        # fp16 throughout — this is the difference between real-time and not.
        pe = pe.half().to(device)
        vae.vae = vae.vae.half().to(device)
        unet.model = unet.model.half().to(device)

        ri.device = device
        ri.vae, ri.unet, ri.pe = vae, unet, pe
        ri.timesteps = torch.tensor([0], device=device)
        ri.weight_dtype = unet.model.dtype
        ri.audio_processor = ri.AudioProcessor(
            feature_extractor_path=ri.args.whisper_dir
        )
        whisper = ri.WhisperModel.from_pretrained(ri.args.whisper_dir)
        ri.whisper = whisper.to(device=device, dtype=ri.weight_dtype).eval()
        ri.whisper.requires_grad_(False)
        ri.fp = ri.FaceParsing(
            left_cheek_width=ri.args.left_cheek_width,
            right_cheek_width=ri.args.right_cheek_width,
        )

        self.ri = ri
        self.avatar = _make_capturing_avatar(ri)
        # Deliberately NOT primed here. Priming before the snapshot would be
        # captured as "already primed", and a restored container would then
        # skip the work while still owing it — see _prime.
        self._primed = False
        print("✅ models loaded and avatar materialised")

    @staticmethod
    def _link(link_path, target):
        import pathlib
        import shutil

        link = pathlib.Path(link_path)
        if link.is_symlink():
            link.unlink()
        elif link.exists():
            shutil.rmtree(link)
        link.symlink_to(target)

    @modal.asgi_app()
    def web(self):
        """HTTP entry point the Node gateway calls, one chunk of speech per request.

        A full ASGI app rather than `@modal.fastapi_endpoint` on a method:
        decorating a method leaves `self` in the signature, and FastAPI then
        reads the un-annotated `request` as a *query parameter* and rejects
        every call with 422. Routes defined inside a closure have clean
        signatures and behave like ordinary FastAPI.

        POST /generate — body is a WAV of agent speech, `offset` is the sample
        position (at 24kHz) it starts at. Frames come back tagged with the same
        offset so the browser can lock video to the audio clock.

        HTTP rather than a WebSocket on purpose: inference is ~1.5s per chunk,
        so per-request overhead is noise, and a stateless endpoint has far
        fewer failure modes than a long-lived socket to a scaling container.
        """
        import os
        import struct

        from fastapi import FastAPI, HTTPException, Request
        from fastapi.responses import Response

        api = FastAPI(docs_url=None, redoc_url=None)

        def authorize(request: Request) -> None:
            expected = os.environ.get("AVATAR_TOKEN")
            if not expected:
                raise HTTPException(500, "AVATAR_TOKEN not configured")
            if request.headers.get("x-avatar-token") != expected:
                raise HTTPException(401, "bad token")

        @api.post("/warm")
        async def warm_route(request: Request):
            """Spin the container up AND make it ready to answer quickly."""
            authorize(request)
            primed = self._prime()
            return {"status": "warm", "primed": primed}

        @api.post("/generate")
        async def generate_route(request: Request):
            authorize(request)
            offset = int(request.query_params.get("offset", 0))
            wav_bytes = await request.body()

            # Blocking GPU work in an async handler is fine here: the container
            # serves one request at a time, so there is no loop to starve.
            result = self._generate(wav_bytes, offset)

            # Binary rather than base64-in-JSON. Encoding ~400KB of JPEG as
            # base64 inflates it by a third and forces a large string
            # serialize/parse on both ends; measured, that was costing more
            # than the GPU inference itself.
            #
            # Layout:
            #   uint32 sampleOffset | uint16 fps      | uint16 frameCount |
            #   uint32 inferenceMs  | uint16 srcSize  | uint16 srcFrames  |
            #   then per frame:
            #     uint16 cycleIdx | uint16 x | uint16 y | uint16 w | uint16 h |
            #     uint32 length   | JPEG
            #
            # srcSize/srcFrames let the browser validate that the frame pack it
            # preloaded belongs to the avatar currently deployed. A silent
            # mismatch there would composite patches onto the wrong face.
            header = struct.pack(
                "<IHHIHH",
                result["sample_offset"],
                result["fps"],
                len(result["frames"]),
                int(result["inference_seconds"] * 1000),
                result["source_size"],
                result["source_frames"],
            )
            body = b"".join(
                struct.pack(
                    "<HHHHHI",
                    frame["cycle_idx"],
                    frame["box"][0],
                    frame["box"][1],
                    frame["box"][2],
                    frame["box"][3],
                    len(frame["jpeg"]),
                )
                + frame["jpeg"]
                for frame in result["frames"]
            )
            return Response(
                content=header + body,
                media_type="application/octet-stream",
            )

        return api

    @modal.method()
    def warm(self) -> str:
        """Spin a container up and take it all the way to answering quickly.

        The gateway fires this when a visitor opens the widget, so the cold
        start happens while they are reading the page rather than after they
        press the button.
        """
        self._prime()
        return "warm"

    def _prime(self) -> bool:
        """Pay the first-inference cost before the visitor's first sentence.

        Having the models loaded is not the same as being able to run them.
        The first real call additionally pays CUDA kernel autotuning and
        Whisper's first forward pass — measured at ~18s for 2s of audio here,
        against ~0.6s steady state. `benchmark` has documented that number all
        along; the mistake was that `warm` returned before paying it.

        The consequence was specific and bad. The gateway holds the greeting
        until `warm()` resolves, so it resolved instantly, the agent greeted
        into a container that had never run inference, and the greeting's
        frames arrived ~18s late. Late frames are dropped rather than played,
        so the first reply — the one that sets the impression — was the only
        one with audio and no lip sync, and every turn after it was fine.

        Runs once per container, and returns whether it did any work. A memory
        snapshot restore does NOT count as primed: the restored process pays
        the autotuning again, which is why `load` leaves the flag False.
        """
        if getattr(self, "_primed", False):
            return False

        import subprocess
        import time

        started = time.time()
        # Pink noise, not a tone: MuseTalk keys off Whisper features, and this
        # has to exercise the same path a real utterance would.
        wav = subprocess.run(
            [
                "ffmpeg", "-v", "error", "-f", "lavfi",
                "-i", "anoisesrc=d=1:c=pink:r=16000:a=0.3",
                "-ac", "1", "-ar", "16000", "-f", "wav", "pipe:1",
            ],
            capture_output=True,
            check=True,
        ).stdout

        self._generate(wav, 0)
        self._primed = True
        print(f"✅ primed in {time.time() - started:.1f}s — ready to answer")
        return True

    @modal.method()
    def generate(self, wav_bytes: bytes, sample_offset: int = 0) -> dict:
        return self._generate(wav_bytes, sample_offset)

    def _generate(self, wav_bytes: bytes, sample_offset: int = 0) -> dict:
        """Lip-sync one chunk of speech.

        Returns JPEG frames tagged with the sample offset they belong to, so
        the browser can lock video to the audio clock rather than to wall time.
        See frontend/src/lib/avatarSync.ts for the consuming side.
        """
        import tempfile
        import time

        started = time.time()

        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as handle:
            handle.write(wav_bytes)
            wav_path = handle.name

        self.avatar.captured = []
        self.avatar.idx = 0

        # Where this chunk sits in the source cycle, derived from the audio
        # position rather than accumulated across requests.
        #
        # An accumulated counter is wrong here: the gateway fires chunks
        # concurrently and they complete OUT OF ORDER (a later offset can
        # return before an earlier one), so a mutable counter drifts and the
        # pose becomes nondeterministic. sample_offset is authoritative and
        # order-independent — the same chunk always maps to the same frames,
        # however many requests are in flight.
        cycle_len = len(self.avatar.pristine_cycles["frame_list_cycle"])
        base = (sample_offset // SAMPLES_PER_FRAME) % cycle_len
        self.avatar.cycle_base = base

        # Rotate every cycle list by the same amount. input_latent_list_cycle
        # drives the UNet inside inference(), while the others drive the blend
        # in process_frames; rotating only some of them would generate a mouth
        # for one head position and paste it onto another.
        for name, pristine in self.avatar.pristine_cycles.items():
            setattr(self.avatar, name, pristine[base:] + pristine[:base])

        self.avatar.inference(wav_path, None, OUTPUT_FPS, True)

        frames = self.avatar.captured
        elapsed = time.time() - started
        audio_seconds = len(frames) / OUTPUT_FPS if frames else 0

        print(
            f"{len(frames)} frames for {audio_seconds:.2f}s audio "
            f"in {elapsed:.2f}s  (realtime factor {(audio_seconds / elapsed) if elapsed else 0:.2f}x)"
        )

        # The browser needs both to key patches to its preloaded frame pack:
        # the cycle is frames + reversed(frames), so unique count is half.
        cycle_len = len(self.avatar.frame_list_cycle)
        source_size = int(self.avatar.frame_list_cycle[0].shape[0]) if cycle_len else 0

        return {
            "sample_offset": sample_offset,
            "fps": OUTPUT_FPS,
            "frames": frames,
            "inference_seconds": elapsed,
            "audio_seconds": audio_seconds,
            "source_size": source_size,
            "source_frames": cycle_len // 2,
        }


@app.local_entrypoint()
def benchmark(seconds: float = 2.0):
    """Time one inference chunk and save a sample frame locally.

    The realtime factor this prints is the number that matters: above 1.0 means
    MuseTalk generates faster than the audio plays, so the lag stays bounded to
    one chunk. Below 1.0 and video falls further behind with every turn.
    """
    import pathlib
    import subprocess

    # Speech-like rather than a pure tone: MuseTalk keys off Whisper features,
    # and a sine wave produces almost no mouth movement to measure.
    wav = subprocess.run(
        [
            "ffmpeg", "-v", "error", "-f", "lavfi",
            "-i", f"anoisesrc=d={seconds}:c=pink:r=16000:a=0.3",
            "-ac", "1", "-ar", "16000", "-f", "wav", "pipe:1",
        ],
        capture_output=True,
        check=True,
    ).stdout

    # Run several times against the SAME warm container. The first call pays
    # CUDA kernel autotuning and Whisper's first forward pass, which on the
    # cold path cost ~17s for 2s of audio — a number that says nothing about
    # steady state. Only runs after the first are meaningful.
    avatar = Avatar()
    results = []
    for attempt in range(3):
        result = avatar.generate.remote(wav, 0)
        results.append(result)
        label = "cold" if attempt == 0 else f"warm {attempt}"
        realtime = result["audio_seconds"] / result["inference_seconds"]
        print(
            f"{label:7s}: {result['inference_seconds']:6.2f}s for "
            f"{result['audio_seconds']:.2f}s audio  ({realtime:.2f}x realtime)"
        )

    steady = results[-1]
    frames = steady["frames"]
    realtime = steady["audio_seconds"] / steady["inference_seconds"]

    print(f"\n── steady state ──")
    print(f"frames    : {len(frames)}")
    if frames:
        print(f"avg frame : {sum(len(f) for f in frames) / len(frames) / 1024:.1f} KB")
        print(f"bandwidth : {sum(len(f) for f in frames) / steady['audio_seconds'] / 1024:.0f} KB/s of speech")
    print(
        f"realtime  : {realtime:.2f}x "
        f"{'✅ generates faster than it plays' if realtime > 1 else '⚠️ slower than playback'}"
    )

    if frames:
        out = pathlib.Path("bench-frame.jpg")
        out.write_bytes(frames[len(frames) // 2])
        print(f"\nsample frame → {out.resolve()}")


def _make_capturing_avatar(ri):
    """Build an Avatar that keeps frames in memory instead of writing PNGs.

    Upstream `process_frames` writes to disk, which is the wrong shape for
    streaming — we want bytes for a socket. The blending logic below is
    reproduced exactly; only the sink changes, plus a crop and resize so we
    ship 256px squares rather than 1080p frames.

    Implemented by binding a replacement method onto the instance rather than
    subclassing: MuseTalk decorates with `torch.no_grad()`, and deriving from
    the resulting class raises
    `TypeError: function() argument 'code' must be code, not str`.
    """
    import copy
    import types

    import cv2
    import numpy as np

    def process_frames(self, res_frame_queue, video_len, skip_save_images):
        import queue as queue_module

        # `< video_len`, not upstream's `< video_len - 1`. Upstream leaves the
        # last frame in the queue, so every chunk came back one frame short —
        # 12*seconds - 1 — and the mouth froze for the final 83ms of each one.
        # That is 4% of a 2s chunk but 17% of a 0.5s chunk, so it gets worse
        # the more we shorten chunks to cut latency.
        #
        # Upstream's -1 is presumably guarding against a producer that never
        # delivers the last frame; the empty-poll budget below does that job
        # without discarding a frame we paid the GPU for.
        empty_polls = 0
        while self.idx < video_len:
            try:
                res_frame = res_frame_queue.get(block=True, timeout=1)
                empty_polls = 0
            except queue_module.Empty:
                empty_polls += 1
                if empty_polls >= 3:
                    print(
                        f"⚠️  producer stalled at {self.idx}/{video_len} frames"
                    )
                    break
                continue

            bbox = self.coord_list_cycle[self.idx % len(self.coord_list_cycle)]
            ori_frame = copy.deepcopy(
                self.frame_list_cycle[self.idx % len(self.frame_list_cycle)]
            )
            x1, y1, x2, y2 = bbox
            try:
                res_frame = cv2.resize(res_frame.astype(np.uint8), (x2 - x1, y2 - y1))
            except Exception:
                # Upstream swallows this too: a degenerate bbox on one frame
                # should skip, not kill the whole turn.
                self.idx += 1
                continue

            mask = self.mask_list_cycle[self.idx % len(self.mask_list_cycle)]
            mask_box = self.mask_coords_list_cycle[
                self.idx % len(self.mask_coords_list_cycle)
            ]
            combined = ri.get_image_blending(ori_frame, res_frame, bbox, mask, mask_box)

            if PATCH_MODE:
                # The cycle lists were ROTATED by cycle_base before inference,
                # so local index `idx` refers to original position
                # `cycle_base + idx`. The browser holds only the unique source
                # frames and mirrors the reversed half itself.
                #
                # This must name the same frame the blend above actually used.
                # Reporting a different index than the one indexed into
                # frame_list_cycle composites the patch onto the wrong head
                # position, which shows up as the face sitting visibly offset
                # from the body.
                cycle_len = len(self.frame_list_cycle)
                cycle_idx = (self.cycle_base + self.idx) % cycle_len
                mx1, my1, mx2, my2 = (int(v) for v in mask_box)
                # Clamp: a mask box can run past the frame on an edge-of-frame
                # face, and a negative origin would silently wrap the slice.
                h, w = combined.shape[:2]
                mx1, my1 = max(0, mx1), max(0, my1)
                mx2, my2 = min(w, mx2), min(h, my2)
                if mx2 > mx1 and my2 > my1:
                    self.captured.append(
                        {
                            "cycle_idx": cycle_idx,
                            "box": (mx1, my1, mx2 - mx1, my2 - my1),
                            "jpeg": _encode_patch(combined[my1:my2, mx1:mx2]),
                        }
                    )
            else:
                self.captured.append(
                    {"cycle_idx": 0, "box": (0, 0, 0, 0), "jpeg": _encode(combined)}
                )
            self.idx += 1

    def _encode_patch(patch) -> bytes:
        """Encode the repainted region, downscaled to fit the link budget.

        The destination box travels on the wire, so the browser scales this
        back up when compositing. See PATCH_SCALE for why it is not native.
        """
        if PATCH_SCALE != 1.0:
            h, w = patch.shape[:2]
            patch = cv2.resize(
                patch,
                (max(1, int(w * PATCH_SCALE)), max(1, int(h * PATCH_SCALE))),
                interpolation=cv2.INTER_AREA,
            )
        ok, buffer = cv2.imencode(
            ".jpg",
            patch,
            [
                int(cv2.IMWRITE_JPEG_QUALITY), PATCH_QUALITY,
                int(cv2.IMWRITE_JPEG_OPTIMIZE), 1,
            ],
        )
        if not ok:
            raise RuntimeError("patch JPEG encode failed")
        return buffer.tobytes()

    def _encode(frame) -> bytes:
        # No cropping here: prepare-source.sh already cropped the source to a
        # square with the same framing as the web idle loop, so the composited
        # frame arrives correctly framed. Cropping again would zoom twice and
        # the switch between idle video and live frames would visibly jump.
        resized = cv2.resize(
            frame, (FRAME_SIZE, FRAME_SIZE), interpolation=cv2.INTER_AREA
        )
        # IMWRITE_JPEG_OPTIMIZE runs the Huffman table optimisation pass, which
        # is a few percent smaller for free and costs microseconds against a
        # ~750ms GPU budget. cv2 leaves it off by default.
        ok, buffer = cv2.imencode(
            ".jpg",
            resized,
            [
                int(cv2.IMWRITE_JPEG_QUALITY), JPEG_QUALITY,
                int(cv2.IMWRITE_JPEG_OPTIMIZE), 1,
            ],
        )
        if not ok:
            raise RuntimeError("JPEG encode failed")
        return buffer.tobytes()

    # bbox_shift must match what preparation baked in. MuseTalk compares the
    # two and, on a mismatch, calls input() to ask whether to re-create — which
    # in a container with no stdin dies with EOFError. Read the stored value
    # back rather than trusting a constant to stay in sync. On v15 this is
    # always 0 (see prepare_avatar), but reading it keeps the v1 path honest.
    import json
    import pathlib

    info_path = pathlib.Path(MEDIA_DIR) / f"avatars/{AVATAR_ID}/avator_info.json"
    stored = json.loads(info_path.read_text())
    bbox_shift = stored.get("bbox_shift", 0)
    print(f"using stored bbox_shift={bbox_shift} from {info_path.name}")

    avatar = ri.Avatar(
        avatar_id=AVATAR_ID,
        video_path=stored.get("video_path", ""),
        bbox_shift=bbox_shift,
        batch_size=8,
        preparation=False,
    )
    avatar.captured = []
    # Where in the source cycle this chunk starts. Set per request from the
    # sample offset — never accumulated, see _generate.
    avatar.cycle_base = 0
    # Pristine ordering. Rotation is always applied to these, never in place,
    # so repeated requests cannot compound the offset.
    avatar.pristine_cycles = {
        "frame_list_cycle": list(avatar.frame_list_cycle),
        "coord_list_cycle": list(avatar.coord_list_cycle),
        "input_latent_list_cycle": list(avatar.input_latent_list_cycle),
        "mask_list_cycle": list(avatar.mask_list_cycle),
        "mask_coords_list_cycle": list(avatar.mask_coords_list_cycle),
    }
    avatar.process_frames = types.MethodType(process_frames, avatar)
    return avatar
