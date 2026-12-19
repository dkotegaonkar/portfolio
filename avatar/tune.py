#!/usr/bin/env python3
"""
Avatar tuner: change Ditto's look in the browser, preview it, then apply it.

    cd avatar
    ./.venv/bin/python tune.py            # opens http://127.0.0.1:8765

Ditto is not trained per person: it animates one photo with pretrained
weights, and every setting here is applied while it renders. So "applying" a
config means saving it, re-rendering the widget's idle loop and poster, and
redeploying the live service with it. No training run is involved.

Previews run on their own Modal GPU (the Previewer class in ditto_app.py),
from an ephemeral copy of the app, so tuning never touches a visitor's
conversation. That GPU bills Modal credit while you preview and shuts down
two minutes after the last one.

The form is built from CONFIG_FIELDS in ditto_app.py; the saved result is
ditto_config.json next to this file.
"""

from __future__ import annotations

import base64
import json
import os
import pathlib
import shutil
import struct
import subprocess
import sys
import tempfile
import threading
import time
import uuid
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

HERE = pathlib.Path(__file__).resolve().parent
os.chdir(HERE)
sys.path.insert(0, str(HERE))

import modal  # noqa: E402

import ditto_app  # noqa: E402

HOST, PORT = "127.0.0.1", int(os.environ.get("TUNE_PORT", 8765))
MODAL = str(HERE / ".venv" / "bin" / "modal") if (HERE / ".venv" / "bin" / "modal").exists() else "modal"
MAX_PREVIEW_SECONDS = 20

videos: dict[str, bytes] = {}
preview_lock = threading.Lock()
apply_state = {"running": False, "lines": [], "ok": None}


# ── audio ───────────────────────────────────────────────────────────────────


def to_pcm24k(src: str) -> bytes:
    """Any audio file ffmpeg can read -> PCM16 mono @24kHz, capped in length."""
    out = subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-i", src, "-t", str(MAX_PREVIEW_SECONDS),
         "-ar", "24000", "-ac", "1", "-f", "s16le", "-"],
        capture_output=True, check=True,
    )
    return out.stdout


def speech_from_text(text: str, voice: str | None) -> bytes:
    if not shutil.which("say"):
        raise RuntimeError("Text-to-speech uses macOS `say`. Upload or record audio instead.")
    with tempfile.TemporaryDirectory() as tmp:
        aiff = f"{tmp}/speech.aiff"
        cmd = ["say", "-o", aiff] + (["-v", voice] if voice else []) + [text]
        subprocess.run(cmd, check=True)
        return to_pcm24k(aiff)


def speech_from_upload(data_url: str) -> bytes:
    payload = data_url.split(",", 1)[1] if "," in data_url else data_url
    with tempfile.TemporaryDirectory() as tmp:
        src = f"{tmp}/upload"
        pathlib.Path(src).write_bytes(base64.b64decode(payload))
        return to_pcm24k(src)


def english_voices() -> list[str]:
    if not shutil.which("say"):
        return []
    out = subprocess.run(["say", "-v", "?"], capture_output=True, text=True).stdout
    voices = []
    for line in out.splitlines():
        parts = line.split()
        locale = next((p for p in parts if "_" in p and p[:2].isalpha()), "")
        if locale.startswith("en_"):
            name = line.split(locale)[0].strip()
            label = f"{name} ({locale})"
            if label not in voices:
                voices.append(label)
    return voices


def photo_size() -> tuple[int, int]:
    with open(ditto_app.PHOTO_LOCAL, "rb") as f:
        head = f.read(24)
    if head[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", head[16:24])
    raise RuntimeError("source photo must be a PNG")


# ── actions ─────────────────────────────────────────────────────────────────


def clean(cfg: dict) -> dict:
    """Keep known keys, coerced to the type their default has."""
    out = dict(ditto_app.DEFAULT_CONFIG)
    for key, _group, _label, kind, default, _extra in ditto_app.CONFIG_FIELDS:
        if key not in cfg:
            continue
        v = cfg[key]
        if kind == "int":
            out[key] = int(round(float(v)))
        elif kind == "float":
            out[key] = float(v)
        elif kind == "bool":
            out[key] = bool(v)
        elif kind == "emotions":
            out[key] = sorted({int(e) for e in v if 0 <= int(e) < 8})
        else:
            out[key] = str(v)
    return out


def check_framing(cfg: dict) -> list[str]:
    w, h = photo_size()
    problems = []
    if cfg["source_x"] + cfg["source_side"] > w or cfg["source_y"] + cfg["source_side"] > h:
        problems.append(f"The Ditto crop runs off the {w}x{h} photo.")
    if (cfg["view_x"] < cfg["source_x"] or cfg["view_y"] < cfg["source_y"]
            or cfg["view_x"] + cfg["view_side"] > cfg["source_x"] + cfg["source_side"]
            or cfg["view_y"] + cfg["view_side"] > cfg["source_y"] + cfg["source_side"]):
        problems.append("The visible crop must sit inside the Ditto crop.")
    return problems


def preview(body: dict) -> dict:
    cfg = clean(body.get("config", {}))
    problems = check_framing(cfg)
    if problems:
        return {"error": " ".join(problems)}

    source = body.get("source", "text")
    if source == "silence":
        pcm = b"\x00\x00" * int(24_000 * min(float(body.get("seconds", 6)), MAX_PREVIEW_SECONDS))
    elif source == "audio":
        pcm = speech_from_upload(body["audio"])
    else:
        voice = (body.get("voice") or "").split(" (")[0] or None
        pcm = speech_from_text(body.get("text") or "Hello, I'm Dhruv.", voice)
    if len(pcm) < 48_000 * 0.5:
        return {"error": "Need at least half a second of audio."}

    started = time.monotonic()
    with preview_lock:
        result = ditto_app.Previewer().render.remote(cfg, pcm)
    vid = uuid.uuid4().hex[:10]
    videos[vid] = result["mp4"]
    return {
        "video": f"/video/{vid}.mp4",
        "frames": result["frames"],
        "seconds_audio": round(result["seconds_audio"], 2),
        "seconds_render": round(result["seconds_render"], 2),
        "realtime_factor": round(result["realtime_factor"], 2),
        "kb_per_second": round(result["kb_per_second"], 1),
        "seconds_total": round(time.monotonic() - started, 1),
    }


def save(cfg: dict) -> dict:
    cfg = clean(cfg)
    problems = check_framing(cfg)
    if problems:
        return {"error": " ".join(problems)}
    ditto_app.CONFIG_LOCAL.write_text(json.dumps(cfg, indent=2) + "\n")
    return {"saved": str(ditto_app.CONFIG_LOCAL)}


def run_apply() -> None:
    log = apply_state["lines"]
    steps = [
        ("Rendering the idle loop and poster", [MODAL, "run", "ditto_app.py::make_assets"]),
        ("Deploying the live avatar service", [MODAL, "deploy", "ditto_app.py"]),
    ]
    ok = True
    for title, cmd in steps:
        log.append(f"▶ {title}: {' '.join(cmd[1:])}")
        proc = subprocess.Popen(cmd, cwd=HERE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        for line in proc.stdout:
            line = line.rstrip()
            if line and not set(line) <= set("━─│┃┏┓┗┛ "):
                log.append(line)
        if proc.wait() != 0:
            log.append(f"✗ {title} failed (exit {proc.returncode})")
            ok = False
            break
        log.append(f"✓ {title}")
    if ok:
        log.append("Done. The live service uses the new settings from its next cold start "
                   "(within a minute of the last conversation). Redeploy the frontend to ship "
                   "the new idle loop and poster.")
    apply_state.update(running=False, ok=ok)


def apply(cfg: dict) -> dict:
    if apply_state["running"]:
        return {"error": "Already applying."}
    saved = save(cfg)
    if "error" in saved:
        return saved
    apply_state.update(running=True, lines=[], ok=None)
    threading.Thread(target=run_apply, daemon=True).start()
    return {"started": True}


# ── http ────────────────────────────────────────────────────────────────────


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):  # quiet
        pass

    def send(self, code: int, body: bytes, ctype: str) -> None:
        self.send_response(code)
        self.send_header("content-type", ctype)
        self.send_header("content-length", str(len(body)))
        self.send_header("cache-control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def json(self, obj, code: int = 200) -> None:
        self.send(code, json.dumps(obj).encode(), "application/json")

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/":
            self.send(200, PAGE.encode(), "text/html; charset=utf-8")
        elif url.path == "/photo":
            self.send(200, ditto_app.PHOTO_LOCAL.read_bytes(), "image/png")
        elif url.path == "/api/state":
            w, h = photo_size()
            self.json({
                "fields": [
                    {"key": k, "group": g, "label": l, "kind": kind, "default": d, **extra}
                    for k, g, l, kind, d, extra in ditto_app.CONFIG_FIELDS
                ],
                "saved": ditto_app.load_config(ditto_app.CONFIG_LOCAL),
                "emotions": ditto_app.EMOTIONS,
                "photo": {"width": w, "height": h},
                "voices": english_voices(),
            })
        elif url.path.startswith("/video/"):
            vid = url.path.split("/")[-1].removesuffix(".mp4")
            if vid in videos:
                self.send(200, videos[vid], "video/mp4")
            else:
                self.send(404, b"gone", "text/plain")
        elif url.path == "/api/apply/log":
            since = int(parse_qs(url.query).get("since", ["0"])[0])
            self.json({"lines": apply_state["lines"][since:], "running": apply_state["running"],
                       "ok": apply_state["ok"]})
        else:
            self.send(404, b"not found", "text/plain")

    def do_POST(self):
        length = int(self.headers.get("content-length", 0))
        body = json.loads(self.rfile.read(length) or b"{}")
        try:
            if self.path == "/api/preview":
                self.json(preview(body))
            elif self.path == "/api/save":
                self.json(save(body.get("config", {})))
            elif self.path == "/api/apply":
                self.json(apply(body.get("config", {})))
            else:
                self.json({"error": "not found"}, 404)
        except subprocess.CalledProcessError as e:
            self.json({"error": f"{e.cmd[0]} failed: {(e.stderr or b'').decode(errors='replace')[-400:]}"})
        except Exception as e:  # surface everything to the page, not a dead request
            self.json({"error": f"{type(e).__name__}: {e}"})


PAGE = r"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Avatar tuner</title>
<style>
  :root { --bg:#f6f5f2; --panel:#fff; --ink:#1d1d1f; --muted:#6b6b70; --line:#e3e1dc;
          --accent:#2f5fd0; --warn:#b4541a; --ok:#227a4b; --changed:#fff6d6; }
  * { box-sizing: border-box; }
  body { margin:0; font:14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color:var(--ink); background:var(--bg); }
  header { padding:14px 24px; border-bottom:1px solid var(--line); background:var(--panel); display:flex; align-items:center; gap:16px; position:sticky; top:0; z-index:2; }
  header h1 { font-size:16px; margin:0; }
  header .note { color:var(--muted); font-size:13px; }
  header .spacer { flex:1; }
  button { font:inherit; border:1px solid var(--line); background:var(--panel); padding:7px 14px; border-radius:8px; cursor:pointer; }
  button.primary { background:var(--accent); border-color:var(--accent); color:#fff; }
  button:disabled { opacity:.5; cursor:default; }
  main { display:grid; grid-template-columns: minmax(380px, 460px) 1fr; gap:20px; padding:20px 24px; align-items:start; }
  .panel { background:var(--panel); border:1px solid var(--line); border-radius:12px; padding:16px; }
  .controls { max-height: calc(100vh - 110px); overflow:auto; }
  details { border-bottom:1px solid var(--line); padding:8px 0; }
  details:last-child { border-bottom:0; }
  summary { font-weight:600; cursor:pointer; padding:4px 0; }
  .field { padding:7px 6px; border-radius:6px; }
  .field.changed { background:var(--changed); }
  .field label { display:flex; justify-content:space-between; gap:8px; font-weight:500; }
  .field .row { display:flex; gap:8px; align-items:center; margin-top:4px; }
  .field input[type=range] { flex:1; }
  .field input[type=number] { width:84px; font:inherit; padding:3px 6px; border:1px solid var(--line); border-radius:6px; }
  .field select { font:inherit; padding:3px 6px; }
  .help { color:var(--muted); font-size:12px; margin-top:3px; }
  .reset { color:var(--accent); font-size:12px; font-weight:400; cursor:pointer; visibility:hidden; }
  .changed .reset { visibility:visible; }
  .emos { display:grid; grid-template-columns:repeat(4, 1fr); gap:4px 10px; margin-top:6px; }
  .emos label { font-weight:400; justify-content:flex-start; }
  .right { display:grid; gap:20px; }
  .stage { display:grid; grid-template-columns: 1fr 1fr; gap:20px; }
  .stage h2, .history h2, .src h2 { font-size:14px; margin:0 0 10px; }
  canvas, video { width:100%; border-radius:10px; background:#ddd; display:block; }
  video { aspect-ratio:1; }
  .legend { color:var(--muted); font-size:12px; margin-top:6px; }
  .legend b.blue { color:#2f5fd0; } .legend b.orange { color:#d0702f; }
  .stats { font-size:13px; margin-top:8px; color:var(--muted); }
  .stats .bad { color:var(--warn); font-weight:600; } .stats .good { color:var(--ok); font-weight:600; }
  .src .tabs { display:flex; gap:6px; margin-bottom:10px; }
  .src .tabs button.on { background:var(--ink); color:#fff; border-color:var(--ink); }
  .src textarea { width:100%; min-height:64px; font:inherit; padding:8px; border:1px solid var(--line); border-radius:8px; }
  .src .pane { display:none; } .src .pane.on { display:block; }
  .actions { display:flex; gap:8px; margin-top:12px; align-items:center; flex-wrap:wrap; }
  .msg { font-size:13px; } .msg.err { color:var(--warn); }
  .history .list { display:grid; grid-template-columns:repeat(auto-fill, minmax(170px, 1fr)); gap:12px; }
  .history .item { font-size:12px; color:var(--muted); }
  .history .item video { margin-bottom:4px; }
  .history .item button { font-size:12px; padding:3px 8px; margin-top:4px; }
  pre.log { background:#111; color:#ddd; padding:10px; border-radius:8px; max-height:260px; overflow:auto; font-size:12px; white-space:pre-wrap; display:none; }
  .spinner { display:inline-block; width:14px; height:14px; border:2px solid #ccc; border-top-color:var(--accent); border-radius:50%; animation:spin .8s linear infinite; vertical-align:-2px; }
  @keyframes spin { to { transform:rotate(360deg); } }
</style>
</head>
<body>
<header>
  <h1>Avatar tuner</h1>
  <span class="note">Ditto animates one photo. Settings apply while it renders; nothing is retrained.</span>
  <span class="spacer"></span>
  <button id="btnDefaults">Ditto defaults</button>
  <button id="btnRevert">Revert to saved</button>
  <button id="btnSave">Save</button>
  <button id="btnApply" class="primary">Apply to live site</button>
</header>
<main>
  <section class="panel controls" id="controls"></section>
  <section class="right">
    <div class="panel src">
      <h2>Preview with</h2>
      <div class="tabs">
        <button data-src="text" class="on">Typed text</button>
        <button data-src="record">Record mic</button>
        <button data-src="audio">Audio file</button>
        <button data-src="silence">Silence (idle)</button>
      </div>
      <div class="pane on" data-pane="text">
        <textarea id="text">Hi, I'm Dhruv. I build real-time voice and video systems. Ask me anything about my work.</textarea>
        <div class="row" style="margin-top:6px">Voice <select id="voice"><option value="">System default</option></select></div>
      </div>
      <div class="pane" data-pane="record">
        <button id="btnRec">● Start recording</button> <span id="recInfo" class="msg"></span>
      </div>
      <div class="pane" data-pane="audio">
        <input type="file" id="file" accept="audio/*,video/*"> <span class="msg">Up to 20 seconds is used.</span>
      </div>
      <div class="pane" data-pane="silence">
        Seconds <input type="number" id="silence" value="6" min="1" max="20"> <span class="msg">Shows blinks, idle sway and resting expression.</span>
      </div>
      <div class="actions">
        <button id="btnPreview" class="primary">Render preview</button>
        <span id="previewMsg" class="msg"></span>
      </div>
    </div>
    <div class="stage">
      <div class="panel">
        <h2>Framing</h2>
        <canvas id="photo"></canvas>
        <div class="legend"><b class="orange">Orange</b>: what Ditto animates. <b class="blue">Blue</b>: what visitors see. Drag inside a box to move it.</div>
      </div>
      <div class="panel">
        <h2>Latest preview</h2>
        <video id="video" controls playsinline></video>
        <div class="stats" id="stats">Render a preview to see the avatar with these settings, exactly as visitors receive it.</div>
      </div>
    </div>
    <div class="panel history">
      <h2>Earlier previews</h2>
      <div class="list" id="history"><span class="msg">Each preview is kept here with what changed, so you can compare.</span></div>
    </div>
    <div class="panel" id="applyPanel" style="display:none">
      <h2 style="font-size:14px;margin:0 0 10px">Applying</h2>
      <pre class="log" id="log"></pre>
    </div>
  </section>
</main>
<script>
let FIELDS = [], SAVED = {}, DEFAULTS = {}, EMOTIONS = [], PHOTO = {}, cfg = {};
let source = "text", recorded = null, uploaded = null;
const $ = (id) => document.getElementById(id);

async function api(path, body) {
  const r = await fetch(path, body ? { method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify(body) } : {});
  return r.json();
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function fieldEl(f) {
  const wrap = document.createElement("div");
  wrap.className = "field"; wrap.dataset.key = f.key;
  const label = document.createElement("label");
  label.innerHTML = `<span>${f.label}</span><span class="reset" title="Back to saved value">reset</span>`;
  label.querySelector(".reset").onclick = () => { cfg[f.key] = structuredClone(SAVED[f.key]); render(); };
  wrap.appendChild(label);
  const row = document.createElement("div"); row.className = "row";
  if (f.kind === "int" || f.kind === "float") {
    const range = document.createElement("input"); range.type = "range";
    const num = document.createElement("input"); num.type = "number";
    for (const el of [range, num]) { el.min = f.min; el.max = f.max; el.step = f.step ?? (f.kind === "int" ? 1 : 0.01); }
    const set = (v) => { cfg[f.key] = f.kind === "int" ? Math.round(+v) : +v; sync(); };
    range.oninput = () => set(range.value); num.onchange = () => set(num.value);
    row.append(range, num);
    wrap._update = () => { range.value = cfg[f.key]; num.value = cfg[f.key]; };
  } else if (f.kind === "bool") {
    const cb = document.createElement("input"); cb.type = "checkbox";
    cb.onchange = () => { cfg[f.key] = cb.checked; sync(); };
    row.append(cb, document.createTextNode(" on"));
    wrap._update = () => { cb.checked = !!cfg[f.key]; };
  } else if (f.kind === "choice") {
    const sel = document.createElement("select");
    for (const c of f.choices) { const o = document.createElement("option"); o.value = c; o.textContent = c === "" ? "(none)" : c; sel.append(o); }
    sel.onchange = () => { cfg[f.key] = sel.value; sync(); };
    row.append(sel);
    wrap._update = () => { sel.value = cfg[f.key]; };
  } else if (f.kind === "emotions") {
    const grid = document.createElement("div"); grid.className = "emos";
    const boxes = EMOTIONS.map((name, i) => {
      const l = document.createElement("label"); const cb = document.createElement("input"); cb.type = "checkbox";
      cb.onchange = () => {
        const on = new Set(cfg.emo); cb.checked ? on.add(i) : on.delete(i);
        if (on.size >= 8) { cb.checked = false; return; }
        cfg.emo = [...on].sort((a, b) => a - b); sync();
      };
      l.append(cb, document.createTextNode(` ${i} ${name}`)); grid.append(l); return cb;
    });
    row.append(grid);
    wrap._update = () => boxes.forEach((cb, i) => cb.checked = cfg.emo.includes(i));
  }
  wrap.appendChild(row);
  if (f.help) { const h = document.createElement("div"); h.className = "help"; h.textContent = f.help; wrap.appendChild(h); }
  return wrap;
}

function build() {
  const root = $("controls"); root.innerHTML = "";
  const groups = [...new Set(FIELDS.map(f => f.group))];
  groups.forEach((g, i) => {
    const d = document.createElement("details"); d.open = i < 3 || g === "Framing";
    const s = document.createElement("summary"); s.textContent = g; d.append(s);
    FIELDS.filter(f => f.group === g).forEach(f => d.append(fieldEl(f)));
    root.append(d);
  });
}

function sync() {
  document.querySelectorAll(".field").forEach(el => {
    el.classList.toggle("changed", !same(cfg[el.dataset.key], SAVED[el.dataset.key]));
  });
  drawPhoto();
}
function render() { document.querySelectorAll(".field").forEach(el => el._update && el._update()); sync(); }

// ── framing canvas ──
const img = new Image(); img.src = "/photo"; img.onload = drawPhoto;
let drag = null;
function drawPhoto() {
  const c = $("photo"); if (!img.complete || !PHOTO.width) return;
  const scale = c.clientWidth / PHOTO.width;
  c.width = c.clientWidth * devicePixelRatio; c.height = PHOTO.height * scale * devicePixelRatio;
  c.style.height = (PHOTO.height * scale) + "px";
  const ctx = c.getContext("2d"); const k = scale * devicePixelRatio;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.save(); ctx.beginPath(); ctx.rect(cfg.view_x * k, cfg.view_y * k, cfg.view_side * k, cfg.view_side * k); ctx.clip();
  ctx.drawImage(img, 0, 0, c.width, c.height); ctx.restore();
  ctx.lineWidth = 2 * devicePixelRatio;
  ctx.strokeStyle = "#d0702f"; ctx.strokeRect(cfg.source_x * k, cfg.source_y * k, cfg.source_side * k, cfg.source_side * k);
  ctx.strokeStyle = "#2f5fd0"; ctx.strokeRect(cfg.view_x * k, cfg.view_y * k, cfg.view_side * k, cfg.view_side * k);
}
function photoPoint(e) { const c = $("photo"); const r = c.getBoundingClientRect(); const s = PHOTO.width / r.width; return [(e.clientX - r.left) * s, (e.clientY - r.top) * s]; }
const inside = (p, x, y, side) => p[0] >= x && p[0] <= x + side && p[1] >= y && p[1] <= y + side;
$("photo").onpointerdown = (e) => {
  const p = photoPoint(e);
  const which = inside(p, cfg.view_x, cfg.view_y, cfg.view_side) ? "view" : inside(p, cfg.source_x, cfg.source_y, cfg.source_side) ? "source" : null;
  if (which) { drag = { which, p, x: cfg[which + "_x"], y: cfg[which + "_y"] }; e.target.setPointerCapture(e.pointerId); }
};
$("photo").onpointermove = (e) => {
  if (!drag) return; const p = photoPoint(e);
  const side = cfg[drag.which + "_side"];
  cfg[drag.which + "_x"] = Math.round(Math.max(0, Math.min(PHOTO.width - side, drag.x + p[0] - drag.p[0])));
  cfg[drag.which + "_y"] = Math.round(Math.max(0, Math.min(PHOTO.height - side, drag.y + p[1] - drag.p[1])));
  render();
};
$("photo").onpointerup = () => drag = null;
addEventListener("resize", drawPhoto);

// ── audio source ──
document.querySelectorAll(".src .tabs button").forEach(b => b.onclick = () => {
  source = b.dataset.src;
  document.querySelectorAll(".src .tabs button").forEach(x => x.classList.toggle("on", x === b));
  document.querySelectorAll(".src .pane").forEach(p => p.classList.toggle("on", p.dataset.pane === source));
});
const asDataUrl = (blob) => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
$("file").onchange = async () => { uploaded = $("file").files[0] ? await asDataUrl($("file").files[0]) : null; };
let recorder = null, chunks = [], recStart = 0;
$("btnRec").onclick = async () => {
  if (recorder) { recorder.stop(); return; }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  recorder = new MediaRecorder(stream); chunks = []; recStart = Date.now();
  recorder.ondataavailable = (e) => chunks.push(e.data);
  recorder.onstop = async () => {
    stream.getTracks().forEach(t => t.stop());
    recorded = await asDataUrl(new Blob(chunks, { type: recorder.mimeType }));
    $("recInfo").textContent = `Recorded ${((Date.now() - recStart) / 1000).toFixed(1)}s. Render a preview to use it.`;
    $("btnRec").textContent = "● Record again"; recorder = null;
  };
  recorder.start(); $("btnRec").textContent = "■ Stop"; $("recInfo").textContent = "Recording… (up to 20s is used)";
};

// ── preview ──
function diffSummary(c) {
  const parts = FIELDS.filter(f => !same(c[f.key], DEFAULTS[f.key])).map(f => {
    const v = f.kind === "emotions" ? (c.emo.map(i => EMOTIONS[i]).join("+") || "default") : c[f.key];
    return `${f.label}: ${v}`;
  });
  return parts.length ? parts.join(" · ") : "Ditto defaults";
}
$("btnPreview").onclick = async () => {
  const body = { config: cfg, source: source === "record" ? "audio" : source };
  if (source === "text") { body.text = $("text").value; body.voice = $("voice").value; }
  if (source === "record") { if (!recorded) return msg("previewMsg", "Record something first.", true); body.audio = recorded; }
  if (source === "audio") { if (!uploaded) return msg("previewMsg", "Choose an audio file first.", true); body.audio = uploaded; }
  if (source === "silence") body.seconds = +$("silence").value;
  $("btnPreview").disabled = true;
  $("previewMsg").innerHTML = '<span class="spinner"></span> Rendering on the GPU… the first preview also starts the GPU (about 30s).';
  const snapshot = structuredClone(cfg);
  const r = await api("/api/preview", body);
  $("btnPreview").disabled = false;
  if (r.error) return msg("previewMsg", r.error, true);
  msg("previewMsg", `Rendered in ${r.seconds_total}s.`);
  $("video").src = r.video; $("video").play().catch(() => {});
  const rtf = r.realtime_factor;
  $("stats").innerHTML =
    `${r.frames} frames for ${r.seconds_audio}s of audio. ` +
    `Realtime factor <span class="${rtf < 0.9 ? "good" : "bad"}">${rtf}</span> ` +
    (rtf < 0.9 ? "(fast enough for live lip sync)." : "(too slow: live lip sync would fall behind; lower diffusion steps or working size).") +
    ` Bandwidth ~${r.kb_per_second} KB/s while speaking.`;
  addHistory(r.video, snapshot, rtf);
};
function addHistory(src, snapshot, rtf) {
  const list = $("history"); if (list.querySelector(".msg")) list.innerHTML = "";
  const item = document.createElement("div"); item.className = "item";
  item.innerHTML = `<video src="${src}" controls playsinline></video><div></div><button>Use these settings</button>`;
  item.querySelector("div").textContent = `${diffSummary(snapshot)} · RTF ${rtf}`;
  item.querySelector("button").onclick = () => { cfg = structuredClone(snapshot); render(); };
  list.prepend(item);
}
function msg(id, text, err) { $(id).textContent = text; $(id).className = "msg" + (err ? " err" : ""); }

// ── save / apply ──
$("btnDefaults").onclick = () => { cfg = structuredClone(DEFAULTS); render(); };
$("btnRevert").onclick = () => { cfg = structuredClone(SAVED); render(); };
$("btnSave").onclick = async () => {
  const r = await api("/api/save", { config: cfg });
  if (r.error) return alert(r.error);
  SAVED = structuredClone(cfg); sync(); $("btnSave").textContent = "Saved ✓"; setTimeout(() => $("btnSave").textContent = "Save", 1500);
};
$("btnApply").onclick = async () => {
  if (!confirm("Save these settings, re-render the idle loop and poster, and redeploy the live avatar service?")) return;
  const r = await api("/api/apply", { config: cfg });
  if (r.error) return alert(r.error);
  SAVED = structuredClone(cfg); sync();
  $("applyPanel").style.display = "block"; $("log").style.display = "block"; $("log").textContent = "";
  $("btnApply").disabled = true;
  let since = 0;
  const poll = async () => {
    const s = await api(`/api/apply/log?since=${since}`);
    since += s.lines.length; $("log").textContent += s.lines.map(l => l + "\n").join(""); $("log").scrollTop = 1e9;
    if (s.running) return setTimeout(poll, 1000);
    $("btnApply").disabled = false;
  };
  poll();
};

(async () => {
  const s = await api("/api/state");
  FIELDS = s.fields; SAVED = s.saved; EMOTIONS = s.emotions; PHOTO = s.photo;
  DEFAULTS = Object.fromEntries(FIELDS.map(f => [f.key, f.default]));
  cfg = structuredClone(SAVED);
  for (const v of s.voices) { const o = document.createElement("option"); o.value = v; o.textContent = v; $("voice").append(o); }
  const rishi = s.voices.find(v => v.startsWith("Rishi")); if (rishi) $("voice").value = rishi;
  build(); render();
})();
</script>
</body>
</html>
"""


def main() -> None:
    if not ditto_app.PHOTO_LOCAL.exists():
        sys.exit(f"Missing source photo: {ditto_app.PHOTO_LOCAL}")
    if not ditto_app.CONFIG_LOCAL.exists():
        save(ditto_app.DEFAULT_CONFIG)
    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg is required: brew install ffmpeg")

    print("Starting the preview app on Modal (builds the image the first time)…")
    with modal.enable_output(), ditto_app.app.run():
        server = ThreadingHTTPServer((HOST, PORT), Handler)
        url = f"http://{HOST}:{PORT}"
        print(f"\nAvatar tuner running at {url}  (Ctrl+C to stop)\n")
        threading.Timer(0.5, lambda: webbrowser.open(url)).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nStopping. The preview GPU shuts down on its own.")


if __name__ == "__main__":
    main()
