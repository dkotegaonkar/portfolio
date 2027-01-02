"""
Ditto avatar service on Modal: one photo in, a talking head out.

Replaces the MuseTalk service in modal_app.py. Ditto (Ant Group, Apache-2.0,
github.com/antgroup/ditto-talkinghead) animates a single still: head motion,
blinks and lips all come from the audio. So there is no source video, no
per-avatar preparation step and no volume of prepared latents. The avatar is
`source/dhruv-beach-photo.png`, baked into the image.

The HTTP contract is the one the gateway already speaks to MuseTalk
(backend/src/avatar/avatar.client.ts), so the gateway changes only to pass a
session id and a final flag:

    POST /warm                                  -> 200 once the models are loaded
    POST /generate?offset=&session=&final=      body: WAV, PCM16 mono @24kHz

Ditto repaints the whole picture rather than a mouth patch, so every frame is
sent as a "patch" covering the full 512px box, over a one-frame frames.bin.
The browser's compositor needs no change.

Ditto is a streaming model: motion is generated with context from the audio
before it, so it cannot be run statelessly per chunk the way MuseTalk was. The
container keeps one stream per agent turn. A request with offset 0 starts a
new stream, later chunks feed it in order, and `final=1` drains it.

Every look-and-feel setting (framing, emotion, expression and head-motion
strength, idle sway, ...) lives in `ditto_config.json`, described by CONFIG_FIELDS
below. Tune it with previews in the browser:

    ./.venv/bin/python tune.py

Deploy by hand:
    modal run    ditto_app.py::check_env     # image assembles, GPU sees TensorRT
    modal run    ditto_app.py::make_assets   # poster, frames.bin, idle loop -> frontend/public/avatar
    modal deploy ditto_app.py

Cost: everything here bills against Modal's monthly free credit, and only while
a container is up. One container at most, gone 60s after the last request.
"""

import os
import pathlib

import modal

APP_NAME = "portfolio-avatar-ditto"

# Ada (L40S) runs the Ampere_Plus TensorRT engines. Ditto's paper measured live
# mode at 0.895x realtime on an A100, so the A10G the MuseTalk service used is
# too slow, and L4/T4 are slower still.
GPU_TYPE = "L40S"

DITTO_REPO = "https://github.com/antgroup/ditto-talkinghead"
DITTO_COMMIT = "c3e47eee2e626500017a0556b470d6d4182f85e8"
DITTO_DIR = "/root/ditto"
HF_REPO = "digital-avatar/ditto-talkinghead"
HF_REVISION = "e4a2f60328ee7c32af585ac4b3cce299e4c8e254"
CHECKPOINTS = "/root/checkpoints"
CFG_PKL = f"{CHECKPOINTS}/ditto_cfg/v0.4_hubert_cfg_trt_online.pkl"
DATA_ROOT = f"{CHECKPOINTS}/ditto_trt_Ampere_Plus"

HERE = pathlib.Path(__file__).parent
PHOTO_LOCAL = HERE / "source" / "dhruv-beach-photo.png"
PHOTO = "/root/avatar/photo.png"
CONFIG_LOCAL = HERE / "ditto_config.json"
CONFIG_REMOTE = "/root/avatar/ditto_config.json"

VIEW_SIZE = 512  # frames.bin, poster and the box frames are drawn into

# Avatars the site can ask for with ?avatar=<name>. "dhruv" is the default and
# uses ditto_config.json as tuned. Another avatar is its own photo plus the
# settings that differ from that config. "lenient" marks a drawn face: Ditto's
# face detector (trained on photos) scores it below its 0.5 cut-off, and
# MediaPipe finds no eyes in it, so such an avatar is detected at a lower
# threshold and gets neutral eye values, with Ditto's eye motion off.
DEFAULT_AVATAR = "dhruv"
AVATARS = {
    "dhruv": {"local": PHOTO_LOCAL, "photo": PHOTO, "overrides": {}, "lenient": False},
    "bakugo": {
        "local": HERE / "source" / "bakugo.jpeg",
        "photo": "/root/avatar/bakugo.jpeg",
        "overrides": {
            "source_x": 0, "source_y": 0, "source_side": 554,
            "view_x": 0, "view_y": 0, "view_side": 554,
            "drive_eye": "off",
        },
        "lenient": True,
    },
}
LENIENT_DET_THRESH = 0.05


def avatar_config(base: dict, name: str) -> dict:
    """The config for one avatar: the tuned config, its photo and its overrides."""
    spec = AVATARS.get(name) or AVATARS[DEFAULT_AVATAR]
    cfg = dict(base)
    cfg.update(spec["overrides"])
    cfg["avatar"] = name if name in AVATARS else DEFAULT_AVATAR
    cfg["photo"] = spec["photo"]
    cfg["lenient"] = spec["lenient"]
    return cfg

# Every tunable setting. tune.py builds its form from this list, so a field
# added here shows up in the browser with no other change.
#
#   key, group, label, kind, default, extra
#
# Ditto's own options are passed to StreamSDK.setup(); see setup_kwargs().
EMOTIONS = ["Angry", "Disgust", "Fear", "Happy", "Neutral", "Sad", "Surprise", "Contempt"]
CONFIG_FIELDS = [
    # Framing, in pixels of the original photo.
    ("source_x", "Framing", "Ditto crop: left", "int", 43, {"min": 0, "max": 2000, "help": "Ditto animates this square of the photo. Keep it wide so a turning head never meets the edge."}),
    ("source_y", "Framing", "Ditto crop: top", "int", 0, {"min": 0, "max": 2000}),
    ("source_side", "Framing", "Ditto crop: size", "int", 1000, {"min": 256, "max": 2000}),
    ("ditto_size", "Framing", "Ditto working size (px)", "int", 640, {"min": 384, "max": 1024, "step": 64, "help": "Resolution Ditto renders at. Larger is sharper and slower."}),
    ("view_x", "Framing", "Visible crop: left", "int", 130, {"min": 0, "max": 2000, "help": "The square visitors see, inside the Ditto crop."}),
    ("view_y", "Framing", "Visible crop: top", "int", 30, {"min": 0, "max": 2000}),
    ("view_side", "Framing", "Visible crop: size", "int", 760, {"min": 128, "max": 2000}),
    # Expression and motion.
    ("emo", "Expression", "Emotion mix", "emotions", [], {"help": "Emotions the face is steered toward, mixed equally. None ticked = Ditto's default."}),
    ("expression_scale", "Expression", "Expression strength", "float", 1.0, {"min": 0.0, "max": 2.0, "step": 0.05, "help": "Mouth, brows and eyes. 1 = as generated. Too high distorts lips and teeth."}),
    ("lip_strength", "Expression", "Lip motion", "float", 1.0, {"min": 0.0, "max": 1.0, "step": 0.05, "help": "Blends lip movement toward the still photo. 1 = full, 0 = closed."}),
    ("head_scale", "Head", "Head motion strength", "float", 1.0, {"min": 0.0, "max": 2.0, "step": 0.05, "help": "Nods and turns. 1 = as generated, 0 = head still."}),
    ("translation_scale", "Head", "Head drift strength", "float", 1.0, {"min": 0.0, "max": 2.0, "step": 0.05, "help": "Side-to-side and up-down movement of the whole head."}),
    ("head_pitch", "Head", "Head tilt up/down (deg)", "float", 2.0, {"min": -15.0, "max": 15.0, "step": 0.5, "help": "Constant offset. Ditto's default is 2."}),
    ("head_yaw", "Head", "Head turn left/right (deg)", "float", 0.0, {"min": -20.0, "max": 20.0, "step": 0.5}),
    ("head_roll", "Head", "Head roll (deg)", "float", 0.0, {"min": -15.0, "max": 15.0, "step": 0.5}),
    ("idle_sway", "Head", "Idle sway (deg)", "float", 0.0, {"min": 0.0, "max": 5.0, "step": 0.1, "help": "Slow natural sway added to every frame, so the head is never frozen. 0 = off."}),
    ("drive_eye", "Eyes", "Eye motion", "choice", "auto", {"choices": ["auto", "on", "off"], "help": "Blinks and gaze from Ditto ('auto' = on for a photo)."}),
    ("delta_eye_open_n", "Eyes", "Blink spacing", "int", 0, {"min": -1, "max": 100, "help": "Frames of open eyes between Ditto's blink patterns. 0 = Ditto default."}),
    # Generation.
    ("sampling_timesteps", "Generation", "Diffusion steps", "int", 10, {"min": 2, "max": 50, "help": "More steps = more considered motion, but slower. Watch the realtime factor: above 1.0 live lip sync falls behind."}),
    ("smo_k_d", "Generation", "Motion smoothing", "int", 3, {"min": 1, "max": 15, "step": 2, "help": "Smoothing window over generated motion (odd). Higher = calmer, less crisp."}),
    ("fix_kp_cond", "Generation", "Keypoint conditioning", "int", 1, {"min": 0, "max": 1, "help": "Ditto's default 1 anchors motion to the photo's face."}),
    ("relative_d", "Generation", "Relative motion", "bool", True, {"help": "Apply motion relative to the photo's pose (default) rather than absolute."}),
    ("flag_stitching", "Generation", "Stitching", "bool", True, {"help": "Blend the animated face back into the shoulders and background."}),
    ("fade_type", "Generation", "Fade target", "choice", "d0", {"choices": ["d0", "s", ""], "help": "What fades resolve toward: first generated frame (d0), the photo (s), or none."}),
    # Face registration.
    ("crop_scale", "Face detection", "Face crop scale", "float", 2.3, {"min": 1.5, "max": 3.5, "step": 0.05, "help": "How much around the face Ditto animates. Larger includes more hair and neck."}),
    ("crop_vx_ratio", "Face detection", "Face crop shift x", "float", 0.0, {"min": -0.5, "max": 0.5, "step": 0.005}),
    ("crop_vy_ratio", "Face detection", "Face crop shift y", "float", -0.125, {"min": -0.5, "max": 0.5, "step": 0.005}),
    ("crop_flag_do_rot", "Face detection", "Correct face rotation", "bool", True, {}),
    # What visitors download.
    ("transport_size", "Streaming", "Frame size sent (px)", "int", 384, {"min": 256, "max": 512, "step": 32, "help": "Bandwidth. Cloud Run's free egress is 1 GiB a month."}),
    ("jpeg_quality", "Streaming", "JPEG quality", "int", 70, {"min": 40, "max": 95, "help": "Bandwidth again: ~15KB a frame at 384px / 70."}),
]
DEFAULT_CONFIG = {key: default for key, _g, _l, _k, default, _e in CONFIG_FIELDS}


def load_config(path=None) -> dict:
    """The saved config over the defaults. Unknown keys are dropped."""
    import json

    cfg = dict(DEFAULT_CONFIG)
    for candidate in ([path] if path else [CONFIG_REMOTE, CONFIG_LOCAL]):
        p = pathlib.Path(candidate)
        if p.exists():
            saved = json.loads(p.read_text())
            cfg.update({k: v for k, v in saved.items() if k in DEFAULT_CONFIG})
            break
    return cfg


def setup_kwargs(cfg: dict) -> dict:
    """Translate the config into StreamSDK.setup() keyword arguments."""
    kw = {
        "crop_scale": float(cfg["crop_scale"]),
        "crop_vx_ratio": float(cfg["crop_vx_ratio"]),
        "crop_vy_ratio": float(cfg["crop_vy_ratio"]),
        "crop_flag_do_rot": bool(cfg["crop_flag_do_rot"]),
        "sampling_timesteps": int(cfg["sampling_timesteps"]),
        "smo_k_d": int(cfg["smo_k_d"]),
        "fix_kp_cond": int(cfg["fix_kp_cond"]),
        "relative_d": bool(cfg["relative_d"]),
        "flag_stitching": bool(cfg["flag_stitching"]),
        "fade_type": str(cfg["fade_type"]),
    }
    if int(cfg["delta_eye_open_n"]) != 0:
        kw["delta_eye_open_n"] = int(cfg["delta_eye_open_n"])

    emo = sorted({int(e) for e in cfg["emo"] if 0 <= int(e) < 8})
    if len(emo) == 1:
        kw["emo"] = emo[0]
    elif 1 < len(emo) < 8:
        kw["emo"] = emo

    if cfg["drive_eye"] in ("on", "off"):
        kw["drive_eye"] = cfg["drive_eye"] == "on"

    # Motion strength, relative to the photo's own pose.
    e, h, t = float(cfg["expression_scale"]), float(cfg["head_scale"]), float(cfg["translation_scale"])
    if (e, h, t) != (1.0, 1.0, 1.0):
        kw["use_d_keys"] = {"exp": e, "pitch": h, "yaw": h, "roll": h, "t": t}

    overall = {"delta_pitch": float(cfg["head_pitch"])}
    if float(cfg["head_yaw"]):
        overall["delta_yaw"] = float(cfg["head_yaw"])
    if float(cfg["head_roll"]):
        overall["delta_roll"] = float(cfg["head_roll"])
    if float(cfg["lip_strength"]) < 1.0:
        overall["vad_alpha"] = float(cfg["lip_strength"])
    kw["overall_ctrl_info"] = overall

    sway = float(cfg["idle_sway"])
    if sway > 0:
        kw["ctrl_info"] = _sway(sway, overall)
    return kw


def _sway(amplitude: float, overall: dict, seconds: int = 600) -> dict:
    """Per-frame pose offsets: three slow sines at unrelated periods.

    Per-frame entries replace the overall ones key by key, so the constant
    offsets are folded in here rather than lost.
    """
    import math

    base_p = overall.get("delta_pitch", 0.0)
    base_y = overall.get("delta_yaw", 0.0)
    base_r = overall.get("delta_roll", 0.0)
    out = {}
    for f in range(seconds * FPS):
        t = f / FPS
        out[f] = {
            "delta_yaw": base_y + amplitude * math.sin(2 * math.pi * t / 7.3),
            "delta_pitch": base_p + 0.5 * amplitude * math.sin(2 * math.pi * t / 5.1 + 1.0),
            "delta_roll": base_r + 0.3 * amplitude * math.sin(2 * math.pi * t / 9.7 + 2.0),
        }
    return out


def view_box(cfg: dict):
    """The visible crop expressed in Ditto-render pixels, as (x, y, side)."""
    k = cfg["ditto_size"] / cfg["source_side"]
    return (
        round((cfg["view_x"] - cfg["source_x"]) * k),
        round((cfg["view_y"] - cfg["source_y"]) * k),
        round(cfg["view_side"] * k),
    )


def source_image(cfg: dict) -> str:
    """Crop and scale the photo for Ditto, once per distinct framing."""
    import cv2

    photo = cfg.get("photo", PHOTO)
    name = cfg.get("avatar", DEFAULT_AVATAR)
    key = f"{cfg['source_x']}-{cfg['source_y']}-{cfg['source_side']}-{cfg['ditto_size']}"
    # A lenient avatar's file name carries "-lenient-": _load_sdk's
    # registration reads it to relax face detection for that photo only.
    tag = "-lenient-" if cfg.get("lenient") else "-"
    path = f"/tmp/ditto-source-{name}{tag}{key}.png"
    if not os.path.exists(path):
        im = cv2.imread(photo)
        x, y, side = cfg["source_x"], cfg["source_y"], cfg["source_side"]
        crop = im[y : y + side, x : x + side]
        if crop.shape[0] != side or crop.shape[1] != side:
            raise ValueError(f"Ditto crop {x},{y} size {side} runs off the {im.shape[1]}x{im.shape[0]} photo")
        size = int(cfg["ditto_size"])
        cv2.imwrite(path, cv2.resize(crop, (size, size), interpolation=cv2.INTER_AREA))
    return path


def encode_frame(rgb, cfg: dict, size: int, quality: int) -> bytes:
    import cv2

    x, y, side = view_box(cfg)
    view = rgb[y : y + side, x : x + side]
    interp = cv2.INTER_AREA if size < side else cv2.INTER_CUBIC
    small = cv2.resize(view, (size, size), interpolation=interp)
    ok, jpeg = cv2.imencode(".jpg", cv2.cvtColor(small, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, quality])
    return jpeg.tobytes() if ok else b""


FPS = 25
SAMPLES_24K_PER_FRAME = 24_000 // FPS  # 960
# Ditto's online chunking, in 25fps frames of 16kHz audio: 3 of past context,
# 5 new, 2 of lookahead. See inference.py upstream.
CHUNKSIZE = (3, 5, 2)
HOP_16K = CHUNKSIZE[1] * 640  # 3200 samples = 200ms
SPLIT_LEN = int(sum(CHUNKSIZE) * 0.04 * 16000) + 80  # 6480

image = (
    modal.Image.from_registry("pytorch/pytorch:2.5.1-cuda12.1-cudnn9-runtime")
    .apt_install("git", "build-essential", "ffmpeg", "libgl1", "libglib2.0-0")
    .env({"NVIDIA_TENSORRT_DISABLE_INTERNAL_PIP": "1"})
    # TensorRT 8.6.1 is the version the published engines were built with;
    # engines do not load across TensorRT versions.
    .pip_install(
        "numpy==2.0.1",
        "tensorrt-libs==8.6.1",
        "tensorrt-bindings==8.6.1",
        "tensorrt==8.6.1.post1",
        "cuda-python==12.6.2.post1",
        "cython",
        "scipy",
        "scikit-image",
        "librosa",
        "filetype",
        "imageio",
        "imageio-ffmpeg",
        "opencv-python-headless",
        "tqdm",
        "colored",
        "huggingface_hub",
        "fastapi[standard]",
        extra_index_url="https://pypi.nvidia.com",
    )
    # TensorRT 8.6 links against cuDNN 8; the torch base image ships cuDNN 9.
    .run_commands(
        "pip install --no-cache-dir --no-deps --target /opt/cudnn8 nvidia-cudnn-cu12==8.9.7.29",
        "echo /opt/cudnn8/nvidia/cudnn/lib > /etc/ld.so.conf.d/cudnn8.conf && ldconfig",
    )
    .run_commands(
        f"git clone {DITTO_REPO} {DITTO_DIR}",
        f"cd {DITTO_DIR} && git checkout {DITTO_COMMIT}",
        # The blend extension compiles at image build, on a different CPU from
        # the GPU worker that runs it, so it must not target the build CPU.
        f"sed -i 's/, *\"-march=native\"//' {DITTO_DIR}/core/utils/blend/blend.pyxbld",
    )
    .run_commands(
        "python -c \"from huggingface_hub import snapshot_download; "
        f"snapshot_download('{HF_REPO}', revision='{HF_REVISION}', local_dir='{CHECKPOINTS}', "
        "allow_patterns=['ditto_cfg/v0.4_hubert_cfg_trt_online.pkl', "
        "'ditto_trt_Ampere_Plus/*.engine', 'ditto_onnx/libgrid_sample_3d_plugin.so'])\"",
        f"rm -rf {CHECKPOINTS}/.cache",
    )
    # Build the Cython blend extension now, not on the first request.
    .run_commands(f"cd {DITTO_DIR} && python -c 'import core.utils.blend'")
    .env({"PYTHONUNBUFFERED": "1", "CUDA_MODULE_LOADING": "LAZY"})
    .add_local_file(PHOTO_LOCAL, PHOTO, copy=True)
    .add_local_file(AVATARS["bakugo"]["local"], AVATARS["bakugo"]["photo"], copy=True)
    # Last, so saving a new config rebuilds one tiny layer.
    .add_local_file(CONFIG_LOCAL, CONFIG_REMOTE, copy=True)
)

app = modal.App(APP_NAME, image=image)
auth = modal.Secret.from_name("avatar-auth")


def _load_sdk():
    """Load Ditto once per container. Every turn reuses this one instance.

    StreamSDK's constructor loads all the TensorRT engines (seconds); its
    setup() only starts a run. So turns call setup() again on the same object,
    never construct a new one.
    """
    import contextlib
    import io
    import queue
    import sys

    os.chdir(DITTO_DIR)
    if DITTO_DIR not in sys.path:
        sys.path.insert(0, DITTO_DIR)
    from stream_pipeline_online import StreamSDK

    class LiveSDK(StreamSDK):
        """StreamSDK that hands frames to a queue instead of an mp4 writer."""

        frame_sink = None

        def _writer_worker(self):
            while not self.stop_event.is_set():
                try:
                    item = self.writer_queue.get(timeout=1)
                except queue.Empty:
                    continue
                if item is None:
                    break
                self.frame_sink.put(item)

        def setup(self, *args, **kwargs):
            # Upstream prints ~40 lines of settings on every setup.
            with contextlib.redirect_stdout(io.StringIO()):
                super().setup(*args, **kwargs)

    sdk = LiveSDK(cfg_pkl=CFG_PKL, data_root=DATA_ROOT)

    # A drawn face (a "lenient" avatar) needs a lower detection threshold and
    # neutral eye values: see AVATARS. Both apply only while such a photo is
    # being registered, so the default avatar is detected exactly as before.
    import numpy as np
    import core.aux_models.insightface_det as det_module
    import core.atomic_components.source2info as s2i_module

    lenient = {"on": False}
    detector = next(c for c in vars(det_module).values() if isinstance(c, type) and hasattr(c, "detect"))
    detect = detector.detect

    def lenient_detect(self, img, input_size=None, max_num=0, metric="default", det_thresh=None):
        if lenient["on"] and det_thresh is None:
            det_thresh = LENIENT_DET_THRESH
        return detect(self, img, input_size, max_num, metric, det_thresh)

    detector.detect = lenient_detect
    source2info = next(c for c in vars(s2i_module).values() if isinstance(c, type) and hasattr(c, "_get_eye_info"))
    eye_info = source2info._get_eye_info

    def lenient_eye_info(self, img):
        if not lenient["on"]:
            return eye_info(self, img)
        try:
            return eye_info(self, img)
        except Exception:
            return [np.array([[0.3, 0.3]], dtype=np.float32), np.zeros((1, 6), dtype=np.float32)]

    source2info._get_eye_info = lenient_eye_info

    # Face detection, landmarks and appearance features of the photo are the
    # same every turn, so compute them once.
    register = sdk.avatar_registrar
    cache = {}

    def registered(path, **kwargs):
        key = (path, tuple(sorted((k, repr(v)) for k, v in kwargs.items())))
        if key not in cache:
            lenient["on"] = "-lenient-" in str(path)
            try:
                cache[key] = register(path, **kwargs)
            finally:
                lenient["on"] = False
        return cache[key]

    sdk.avatar_registrar = registered
    return sdk


class _Stream:
    """One agent turn: audio in at 16kHz, RGB frames out, in order."""

    def __init__(self, sdk, session: str, cfg: dict):
        import queue

        import numpy as np

        self.session = session
        self.frames: "queue.Queue" = queue.Queue()
        self.sdk = sdk
        self.sdk.frame_sink = self.frames
        self.sdk.setup(source_image(cfg), f"/tmp/ditto-{session}.mp4", **setup_kwargs(cfg))
        # Upstream prepends past context as silence before the first hop.
        self.audio = np.zeros((CHUNKSIZE[0] * 640,), dtype=np.float32)
        self.cursor = 0  # next hop start in self.audio
        self.expected_offset = 0  # next 24kHz sample offset to accept
        self.produced = 0  # frames taken off the queue
        self.returned = 0  # frames already sent back
        self.pending: list = []  # frames taken but not yet sent back
        self.closed = False

    def feed(self, pcm16_24k: bytes) -> None:
        import numpy as np
        from scipy.signal import resample_poly

        if pcm16_24k:
            x = np.frombuffer(pcm16_24k, dtype=np.int16).astype(np.float32) / 32768.0
            self.audio = np.concatenate([self.audio, resample_poly(x, 2, 3).astype(np.float32)])
        while self.cursor + SPLIT_LEN <= len(self.audio):
            self.sdk.run_chunk(self.audio[self.cursor : self.cursor + SPLIT_LEN], CHUNKSIZE)
            self.cursor += HOP_16K

    def finish(self) -> None:
        """Run the tail exactly as upstream's offline loop does, then drain."""
        import numpy as np

        while self.cursor < len(self.audio):
            chunk = self.audio[self.cursor : self.cursor + SPLIT_LEN]
            if len(chunk) < SPLIT_LEN:
                chunk = np.pad(chunk, (0, SPLIT_LEN - len(chunk)))
            self.sdk.run_chunk(chunk, CHUNKSIZE)
            self.cursor += HOP_16K
        self.sdk.close()
        self.closed = True

    def abort(self) -> None:
        """Stop this turn's worker threads, and wait until they are gone.

        They must be gone, not just told to stop: the next setup() replaces
        the stop event and queues on the same SDK object, and a straggler
        would read the new ones and steal the next turn's frames.
        """
        import queue
        import time

        if self.closed:
            return
        self.closed = True
        sdk = self.sdk
        sdk.stop_event.set()
        queues = (sdk.audio2motion_queue, sdk.motion_stitch_queue, sdk.warp_f3d_queue,
                  sdk.decode_f3d_queue, sdk.putback_queue, sdk.writer_queue)
        # Upstream's workers put() into the next stage's bounded queue without
        # a timeout. Cut off mid-reply, a worker can sit forever on a full
        # queue whose reader already stopped, and a plain join() then hung
        # this container (and with it every later request) for good. So keep
        # emptying the queues, which frees any blocked put(), and wake idle
        # readers with None, until every worker is gone.
        deadline = time.monotonic() + 20
        while any(t.is_alive() for t in sdk.thread_list):
            for q in queues:
                try:
                    while True:
                        q.get_nowait()
                except queue.Empty:
                    pass
                try:
                    q.put_nowait(None)
                except queue.Full:
                    pass
            for thread in sdk.thread_list:
                thread.join(timeout=0.05)
            if time.monotonic() > deadline:
                print("abort: worker threads still alive after 20s", flush=True)
                break

    def drain(self) -> None:
        """Move frames the pipeline has finished into `pending`."""
        import queue

        while True:
            try:
                self.pending.append(self.frames.get_nowait())
                self.produced += 1
            except queue.Empty:
                break

    def collect(self) -> list:
        """Everything produced so far that has not been sent back yet."""
        self.drain()
        out, self.pending = self.pending, []
        return out


@app.cls(
    gpu=GPU_TYPE,
    # Pasting the face back into the photo and JPEG-encoding every frame run
    # on the CPU, in parallel with the GPU stages. On Modal's default CPU share
    # that capped Ditto at ~18 frames a second, below the 25 it must draw.
    cpu=4.0,
    secrets=[auth],
    # One GPU, ever: the cost ceiling is one L40S, and only while someone talks.
    max_containers=1,
    # Shut down a minute after the last request. A cold start costs a visitor
    # a wait; an idle minute costs credit. Portfolio traffic favours the wait.
    scaledown_window=60,
    # A request takes about a second; 5 minutes means something is stuck, and
    # Modal then restarts the container instead of billing for it.
    timeout=300,
)
@modal.concurrent(max_inputs=8)
class Avatar:
    @modal.enter()
    def load(self):
        import threading
        import time

        started = time.monotonic()
        base = load_config()
        self.cfgs = {name: avatar_config(base, name) for name in AVATARS}
        self.cfg = self.cfgs[DEFAULT_AVATAR]
        self.sdk = _load_sdk()
        self.lock = threading.Lock()
        self.stream: _Stream | None = None

        # A few seconds of voice-like sound, so TensorRT, CUDA and the face
        # registration are all paid for here and not on the visitor's first
        # reply. One second of silence was not enough: the first real reply
        # still drew at ~16 frames a second, below the 25 needed, then ~45.
        import numpy as np

        t = np.arange(24_000 * 5) / 24_000
        voice = np.sin(2 * np.pi * 180 * t) * (0.5 + 0.5 * np.sin(2 * np.pi * 3 * t)) * 8000
        s = _Stream(self.sdk, "boot", self.cfg)
        s.feed(voice.astype(np.int16).tobytes())
        s.finish()
        print(f"loaded in {time.monotonic() - started:.1f}s; warm-up turn made {len(s.collect())} frames")
        # Register every other avatar's photo now too (a second of sound
        # each), so a visitor's first reply doesn't pay for it.
        for name, cfg in self.cfgs.items():
            if name == DEFAULT_AVATAR:
                continue
            s = _Stream(self.sdk, f"boot-{name}", cfg)
            s.feed(voice[:24_000].astype(np.int16).tobytes())
            s.finish()
            print(f"avatar {name}: warm-up made {len(s.collect())} frames")

    def _encode(self, rgb, cfg: dict | None = None) -> bytes:
        cfg = cfg or self.cfg
        return encode_frame(rgb, cfg, int(cfg["transport_size"]), int(cfg["jpeg_quality"]))

    def _step(self, session: str, offset: int, pcm: bytes, final: bool):
        """Feed one chunk in order and return the frames ready so far."""
        import time

        with self.lock:
            s = self.stream
            if offset == 0 or s is None or s.session != session or s.closed:
                if offset != 0:
                    # A chunk for a turn this container never saw the start of,
                    # or one that already ended: nothing useful to do with it.
                    return None
                if s is not None:
                    s.abort()
                s = self.stream = _Stream(self.sdk, session, self.cfg)

        # Chunks can arrive out of order: the gateway does not wait for one
        # before sending the next. Feed strictly by offset.
        deadline = time.monotonic() + 5
        while True:
            with self.lock:
                if self.stream is not s or s.closed:
                    return None
                if s.expected_offset == offset:
                    started = time.monotonic()
                    s.feed(pcm)
                    s.expected_offset += len(pcm) // 2
                    if final:
                        s.finish()
                    break
            if time.monotonic() > deadline:
                return None
            time.sleep(0.01)

        if not final:
            # Give the pipeline a moment to turn this chunk into frames, up to
            # the 80ms of lookahead it is still waiting on. Short: anything not
            # ready yet goes back with the next chunk, and a long wait here is
            # heard as a slow reply, because the browser holds audio for video.
            target = max(0, (s.expected_offset - 2 * SAMPLES_24K_PER_FRAME)) // SAMPLES_24K_PER_FRAME
            wait_until = time.monotonic() + 0.4
            while time.monotonic() < wait_until:
                with self.lock:
                    s.drain()
                    if s.produced >= target:
                        break
                time.sleep(0.02)

        with self.lock:
            frames = s.collect()
            first = s.returned
            s.returned += len(frames)
        return {
            "sample_offset": first * SAMPLES_24K_PER_FRAME,
            "frames": [self._encode(f) for f in frames],
            "inference_seconds": time.monotonic() - started,
        }

    @modal.asgi_app()
    def web(self):
        import asyncio
        import io
        import json
        import struct
        import time
        import wave

        from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
        from fastapi.responses import Response

        api = FastAPI(docs_url=None, redoc_url=None)

        def authorize(request: Request) -> None:
            expected = os.environ.get("AVATAR_TOKEN")
            if not expected:
                raise HTTPException(500, "AVATAR_TOKEN not configured")
            if request.headers.get("x-avatar-token") != expected:
                raise HTTPException(401, "bad token")

        # Flow (53): called by avatar_rtc.py warm() (Flow 51): answers once the models are loaded and warmed up.
        @api.post("/warm")
        async def warm_route(request: Request):
            # Reaching this handler at all means @modal.enter has finished.
            authorize(request)
            return {"status": "warm", "model": "ditto"}

        @api.post("/generate")
        async def generate_route(request: Request):
            authorize(request)
            q = request.query_params
            offset = int(q.get("offset", 0))
            session = q.get("session", "default")
            final = q.get("final") == "1"
            body = await request.body()
            pcm = b""
            if body:
                with wave.open(io.BytesIO(body)) as w:
                    if w.getframerate() != 24_000 or w.getsampwidth() != 2 or w.getnchannels() != 1:
                        raise HTTPException(400, "expected PCM16 mono @24kHz")
                    pcm = w.readframes(w.getnframes())

            # Blocking GPU work goes to a thread so concurrent chunks can queue
            # up behind it in order instead of stalling the event loop.
            result = await asyncio.to_thread(self._step, session, offset, pcm, final)
            if result is None:
                return Response(status_code=409, content=b"stale chunk")

            # Same binary layout as the MuseTalk service, so the gateway parser
            # is unchanged. Every frame is a full-box "patch" over source frame 0.
            header = struct.pack(
                "<IHHIHH",
                result["sample_offset"],
                FPS,
                len(result["frames"]),
                int(result["inference_seconds"] * 1000),
                VIEW_SIZE,
                1,
            )
            body = b"".join(
                struct.pack("<HHHHHI", 0, 0, 0, VIEW_SIZE, VIEW_SIZE, len(jpeg)) + jpeg
                for jpeg in result["frames"]
            )
            return Response(content=header + body, media_type="application/octet-stream")

        # Flow (65): one per conversation (avatar_rtc.py, Flow 64): voice in, numbered JPEG frames out, {type: done} per reply.
        @api.websocket("/stream")
        async def stream_route(ws: WebSocket):
            """One connection per conversation, for the WebRTC agent.

            /generate takes the voice in separate requests, which reach this
            container late and out of order, and Ditto must draw in order: one
            late request held up every frame after it. Here the voice arrives
            in order on one connection, and each frame is sent back as soon as
            it is drawn.

            In:  text {"type": "turn", "turn": n}  starts a reply (ends any other)
                 binary                             PCM16 mono 24 kHz voice
                 text {"type": "end", "turn": n}    no more voice for this reply
            Out: binary <HI turn, frame index> + JPEG, per frame
                 text {"type": "done", "turn": n}   every frame of that reply sent

            ?avatar=<name> picks the face (AVATARS); unknown or missing = dhruv.
            """
            expected = os.environ.get("AVATAR_TOKEN")
            if not expected or ws.headers.get("x-avatar-token") != expected:
                await ws.close(code=4401)
                return
            await ws.accept()
            cfg = self.cfgs.get(ws.query_params.get("avatar") or DEFAULT_AVATAR, self.cfg)

            current: dict = {"turn": None, "stream": None}
            work: asyncio.Queue = asyncio.Queue()
            sending = asyncio.Lock()  # pump and "end" both take frames

            def start_turn(turn: int):
                with self.lock:
                    if self.stream is not None:
                        self.stream.abort()
                    s = self.stream = _Stream(self.sdk, f"ws-{turn}", cfg)
                return s

            def take(s):
                s.drain()
                frames, s.pending = s.pending, []
                first = s.returned
                s.returned += len(frames)
                return first, [self._encode(f, cfg) for f in frames]

            async def send_frames(turn: int, s) -> None:
                async with sending:
                    first, jpegs = await asyncio.to_thread(take, s)
                    for i, jpeg in enumerate(jpegs):
                        await ws.send_bytes(struct.pack("<HI", turn, first + i) + jpeg)
                        current["bytes"] = current.get("bytes", 0) + len(jpeg)

            async def worker():
                try:
                    await _worker()
                except Exception as error:  # noqa: BLE001 - logged, connection closed
                    print(f"stream worker failed: {error!r}", flush=True)
                    await ws.close(code=1011)

            async def _worker():
                # Feeding, finishing and starting run one at a time, in order.
                while True:
                    kind, turn, data = await work.get()
                    if kind == "turn":
                        current["stream"] = await asyncio.to_thread(start_turn, turn)
                        current["turn"] = turn
                        current["started"] = time.monotonic()
                        current["bytes"] = 0
                        continue
                    s = current["stream"]
                    if s is None or turn != current["turn"] or self.stream is not s or s.closed:
                        continue
                    if kind == "audio":
                        await asyncio.to_thread(s.feed, data)
                    elif kind == "end":
                        await asyncio.to_thread(s.finish)
                        drawn = time.monotonic() - current["started"]
                        await send_frames(turn, s)
                        await ws.send_text(json.dumps({
                            "type": "done", "turn": turn, "frames": s.returned,
                            "drawn_s": round(drawn, 2),
                            "sent_s": round(time.monotonic() - current["started"], 2),
                            "kb": current["bytes"] // 1024,
                        }))

            async def pump():
                # Frames go out as soon as they are drawn.
                while True:
                    await asyncio.sleep(0.02)
                    s, turn = current["stream"], current["turn"]
                    if s is not None and self.stream is s and not s.closed:
                        await send_frames(turn, s)

            tasks = [asyncio.create_task(worker()), asyncio.create_task(pump())]
            try:
                while True:
                    message = await ws.receive()
                    if message["type"] == "websocket.disconnect":
                        break
                    if message.get("bytes"):
                        work.put_nowait(("audio", current.get("next_turn"), message["bytes"]))
                    elif message.get("text"):
                        event = json.loads(message["text"])
                        turn = int(event.get("turn", 0))
                        if event.get("type") == "turn":
                            current["next_turn"] = turn
                            work.put_nowait(("turn", turn, None))
                        elif event.get("type") == "end":
                            work.put_nowait(("end", turn, None))
            except WebSocketDisconnect:
                pass
            finally:
                for task in tasks:
                    task.cancel()
                s = current["stream"]
                if s is not None:
                    def stop():
                        with self.lock:
                            if self.stream is s:
                                s.abort()
                    await asyncio.to_thread(stop)

        return api


@app.function(gpu=GPU_TYPE, timeout=600)
def check_env() -> dict:
    import subprocess

    import tensorrt

    gpu = subprocess.run(
        ["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"],
        capture_output=True,
        text=True,
    ).stdout.strip()
    engines = sorted(p.name for p in pathlib.Path(DATA_ROOT).glob("*.engine"))
    return {"gpu": gpu, "tensorrt": tensorrt.__version__, "engines": len(engines)}


def _render(sdk, cfg: dict, pcm24k: bytes, size: int, quality: int, session: str) -> dict:
    """Run one whole clip through the streaming pipeline, as a live turn would."""
    import time

    started = time.monotonic()
    s = _Stream(sdk, session, cfg)
    setup_seconds = time.monotonic() - started
    hop = 24_000 * 2 // 5  # feed in 200ms pieces, like live audio arriving
    for i in range(0, len(pcm24k), hop):
        s.feed(pcm24k[i : i + hop])
    s.finish()
    frames = s.collect()
    elapsed = time.monotonic() - started - setup_seconds
    seconds = len(pcm24k) / 48_000
    return {
        "frames": [encode_frame(f, cfg, size, quality) for f in frames],
        "fps": FPS,
        "seconds_audio": seconds,
        "seconds_render": elapsed,
        "seconds_setup": setup_seconds,
        "realtime_factor": elapsed / seconds if seconds else 0.0,
    }


@app.function(gpu=GPU_TYPE, timeout=900)
def render_idle(cfg: dict, seconds: float = 4.0) -> dict:
    """Silent Ditto take of the photo, for the widget's idle loop and stills."""
    sdk = _load_sdk()
    _render(sdk, cfg, b"\x00\x00" * 24_000, 64, 50, "warm")  # pay TensorRT warm-up first
    return _render(sdk, cfg, b"\x00\x00" * int(24_000 * seconds), VIEW_SIZE, 92, "idle")


@app.cls(gpu=GPU_TYPE, max_containers=1, scaledown_window=60, timeout=300)
class Previewer:
    """Renders preview clips for tune.py. Separate from the live service, so
    tuning never disturbs a visitor's conversation and vice versa."""

    @modal.enter()
    def load(self):
        self.sdk = _load_sdk()
        _render(self.sdk, DEFAULT_CONFIG, b"\x00\x00" * 24_000, 64, 50, "warm")

    @modal.method()
    def render(self, cfg: dict, pcm24k: bytes) -> dict:
        """An mp4 of exactly what a visitor would see: transport-size JPEGs,
        scaled back up to the widget's 512px, with the audio muxed in."""
        import subprocess
        import tempfile
        import wave

        cfg = {**DEFAULT_CONFIG, **{k: v for k, v in cfg.items() if k in DEFAULT_CONFIG}}
        result = _render(self.sdk, cfg, pcm24k, int(cfg["transport_size"]), int(cfg["jpeg_quality"]), "preview")
        with tempfile.TemporaryDirectory() as tmp:
            for i, jpeg in enumerate(result["frames"]):
                pathlib.Path(tmp, f"{i:05d}.jpg").write_bytes(jpeg)
            with wave.open(f"{tmp}/audio.wav", "wb") as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(24_000)
                w.writeframes(pcm24k)
            subprocess.run(
                ["ffmpeg", "-loglevel", "error", "-y", "-framerate", str(FPS), "-i", f"{tmp}/%05d.jpg",
                 "-i", f"{tmp}/audio.wav", "-vf", f"scale={VIEW_SIZE}:{VIEW_SIZE}:flags=bicubic",
                 "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-c:a", "aac", "-shortest",
                 "-movflags", "+faststart", f"{tmp}/out.mp4"],
                check=True,
            )
            mp4 = pathlib.Path(tmp, "out.mp4").read_bytes()
        kb = sum(len(f) for f in result["frames"]) / 1024
        return {
            "mp4": mp4,
            "frames": len(result["frames"]),
            "seconds_audio": result["seconds_audio"],
            "seconds_render": result["seconds_render"],
            "realtime_factor": result["realtime_factor"],
            "kb_per_second": kb / result["seconds_audio"] if result["seconds_audio"] else 0.0,
        }


@app.local_entrypoint()
def make_assets(seconds: float = 4.0, avatar: str = DEFAULT_AVATAR):
    cfg = avatar_config(load_config(CONFIG_LOCAL), avatar)
    _make_assets(cfg, seconds)


def _make_assets(cfg: dict, seconds: float = 4.0):
    """Write poster.png, frames.bin and idle.mp4 into frontend/public/avatar
    (frontend/public/avatar/<name> for an avatar other than the default).

    The poster comes straight from the photo; the idle loop is Ditto's own
    silent take, played forward then backward so it loops without a seam.
    """
    import struct
    import subprocess
    import tempfile

    name = cfg.get("avatar", DEFAULT_AVATAR)
    out = HERE.parent / "frontend" / "public" / "avatar"
    if name != DEFAULT_AVATAR:
        out = out / name
    out.mkdir(parents=True, exist_ok=True)
    photo_local = (AVATARS.get(name) or AVATARS[DEFAULT_AVATAR])["local"]

    vx, vy, vs = cfg["view_x"], cfg["view_y"], cfg["view_side"]
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-y", "-i", str(photo_local),
         "-vf", f"crop={vs}:{vs}:{vx}:{vy},scale={VIEW_SIZE}:{VIEW_SIZE}:flags=lanczos",
         str(out / "poster.png")],
        check=True,
    )

    result = render_idle.remote(cfg, seconds)
    frames = result["frames"]
    print(
        f"idle: {len(frames)} frames, {result['seconds_render']:.1f}s for "
        f"{result['seconds_audio']:.1f}s audio (x{result['realtime_factor']:.2f} realtime)"
    )

    # frames.bin: one source frame. Every live frame covers the whole box, so
    # this is only ever visible for the instant before the first one decodes.
    first = frames[0]
    with open(out / "frames.bin", "wb") as f:
        f.write(b"AVF1" + struct.pack("<HH", 1, VIEW_SIZE) + struct.pack("<I", len(first)) + first)

    with tempfile.TemporaryDirectory() as tmp:
        seq = frames + frames[-2:0:-1]  # ping-pong, no doubled end frames
        for i, jpeg in enumerate(seq):
            pathlib.Path(tmp, f"{i:05d}.jpg").write_bytes(jpeg)
        subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-y", "-framerate", str(FPS),
             "-i", f"{tmp}/%05d.jpg", "-c:v", "libx264", "-pix_fmt", "yuv420p",
             "-crf", "23", "-movflags", "+faststart", "-an", str(out / "idle.mp4")],
            check=True,
        )
    print(f"wrote {out}/poster.png, frames.bin, idle.mp4")
