#!/usr/bin/env python3
"""Pack the MuseTalk source frames into one file the browser can preload.

The avatar service sends only the region MuseTalk repaints (see PATCH_MODE in
modal_app.py). The browser composites each patch over the source frame it
belongs to, so it needs those frames locally — at full resolution, because the
whole point is to stop shipping a downscaled face.

One file rather than 132 requests: the frames are fetched once while the GPU
container warms, and a single response is both fewer round trips and simpler to
version-check against the deployed avatar.

Layout (little-endian):

    magic  "AVF1"        4 bytes
    uint16 count         number of unique source frames
    uint16 size          frame edge in px (square)
    uint32 length[count] JPEG byte length per frame
    ...concatenated JPEG payloads, in frame order

MuseTalk cycles `frames + reversed(frames)`, so only the unique half is stored;
the client mirrors the index for the reversed half.

Usage:
    ./make-frame-pack.py [source.mp4] [out.bin]
    PACK_QUALITY=4 ./make-frame-pack.py      # 2 = best, 31 = worst (ffmpeg -q:v)
"""

from __future__ import annotations

import os
import pathlib
import shutil
import struct
import subprocess
import sys
import tempfile

MAGIC = b"AVF1"
ROOT = pathlib.Path(__file__).resolve().parent
DEFAULT_SOURCE = ROOT / "source" / "idle.mp4"
DEFAULT_OUT = ROOT.parent / "frontend" / "public" / "avatar" / "frames.bin"


def main() -> int:
    source = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SOURCE
    out = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else DEFAULT_OUT
    quality = os.environ.get("PACK_QUALITY", "4")

    if not source.exists():
        print(f"error: {source} not found — run prepare-source.sh first", file=sys.stderr)
        return 1

    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=width,height", "-of", "csv=p=0", str(source)],
        capture_output=True, text=True, check=True,
    ).stdout.strip()
    width, height = (int(v) for v in probe.split(","))
    if width != height:
        print(f"error: source must be square, got {width}x{height}", file=sys.stderr)
        return 1

    workdir = pathlib.Path(tempfile.mkdtemp(prefix="framepack-"))
    try:
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", str(source),
             "-q:v", quality, str(workdir / "%08d.jpg")],
            check=True,
        )
        frames = sorted(workdir.glob("*.jpg"))
        if not frames:
            print("error: ffmpeg produced no frames", file=sys.stderr)
            return 1

        payloads = [f.read_bytes() for f in frames]
        header = MAGIC + struct.pack("<HH", len(payloads), width)
        lengths = b"".join(struct.pack("<I", len(p)) for p in payloads)

        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(header + lengths + b"".join(payloads))

        total = out.stat().st_size
        print(f"→ {out}")
        print(f"  {len(payloads)} frames @ {width}px, q={quality}")
        print(f"  {total / 1e6:.1f}MB total, {total / len(payloads) / 1024:.0f}KB average")
        return 0
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
