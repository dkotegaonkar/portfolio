#!/usr/bin/env bash
#
# Turn a raw recording into the two artifacts the avatar needs.
#
#   ./prepare-source.sh <input-video> [crop-x-offset]
#   ZOOM=0.5 ./prepare-source.sh <input-video>      # tighter framing
#
# Produces:
#   avatar/source/idle.mp4            512x512, 25fps  -> MuseTalk on Modal
#   frontend/public/avatar/idle.mp4   512x512, 12s    -> the widget, no GPU
#
# Both use the IDENTICAL crop. That matters: the widget switches between the
# idle loop and MuseTalk's live frames, and any difference in framing shows up
# as a visible jump at the moment the agent starts speaking.
#
# The MuseTalk source is deliberately NOT full resolution. Preparation loads
# every frame into RAM, and 3030 frames of 1080p is ~19GB — enough to thrash a
# GPU container for fifteen minutes. At 512x512 it is ~2.4GB, and since the
# widget renders at 256px there is nothing to gain from more.
#
# crop-x-offset shifts the square crop horizontally when you are not centred.
# Default centres it. Positive moves right.

set -euo pipefail

INPUT="${1:-}"
X_NUDGE="${2:-0}"
ZOOM="${ZOOM:-0.62}"
SIZE=512

# Escape hatches for sources that are not a plain full-frame recording.
#
# CROP overrides the computed framing entirely, as "w:h:x:y" in input pixels.
# Needed when the footage is letterboxed inside a larger canvas — a Canva or
# HeyGen export, say, where most of the file is padding and the automatic
# centre-crop would frame the padding rather than the face.
#
# The trim vars matter when the recording has dead air at the ends, or when
# only part of it is usable. SRC_* bounds the MuseTalk source; WEB_* picks the
# looping slice for the widget.
CROP_OVERRIDE="${CROP:-}"
SRC_START="${SRC_START:-0}"
SRC_DURATION="${SRC_DURATION:-}"
WEB_START="${WEB_START:-0}"
WEB_DURATION="${WEB_DURATION:-12}"

# Play the web loop forwards then backwards. The loop is what the visitor sees
# whenever the agent is NOT speaking, so a hard cut back to the first frame
# reads as a glitch. Ping-pong guarantees the seam matches, which lets the loop
# be short — and short matters when only a few seconds of the take are calm
# enough to pass as listening.
WEB_PINGPONG="${WEB_PINGPONG:-0}"

# Rebuild only the web loop. The MuseTalk source is the expensive artifact —
# changing it means re-uploading and re-running preparation on a GPU — so
# retuning the idle loop should not touch it.
WEB_ONLY="${WEB_ONLY:-0}"

# Mild luma-only sharpening, applied identically to both outputs. Upscaling a
# small source softens it; this buys some of that back. It must be identical
# across the two, or the idle loop and the live frames would differ visibly at
# the moment the widget switches between them.
SHARPEN="${SHARPEN:-unsharp=5:5:0.6:5:5:0.0}"

if [[ -z "$INPUT" || ! -f "$INPUT" ]]; then
  echo "usage: $0 <input-video> [crop-x-offset]" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="$ROOT/source"
WEB_OUT="$ROOT/../frontend/public/avatar/idle.mp4"

mkdir -p "$SOURCE_DIR" "$(dirname "$WEB_OUT")"

# csv writer options are comma-separated internally, so a custom separator
# cannot itself be passed inline. Take the default and split on the comma.
IFS=, read -r WIDTH HEIGHT < <(
  ffprobe -v error -select_streams v:0 \
    -show_entries stream=width,height -of csv=p=0 "$INPUT"
)

# Head-and-shoulders crop, sitting high because heads are in the upper part of
# the frame. A full-height square leaves the face too small once scaled down.
SHORT=$(( WIDTH < HEIGHT ? WIDTH : HEIGHT ))
SIDE=$(printf '%.0f' "$(echo "$SHORT * $ZOOM" | bc -l)")
SIDE=$(( SIDE / 2 * 2 ))  # h264 needs even dimensions
X=$(( (WIDTH - SIDE) / 2 + X_NUDGE ))
Y=$(printf '%.0f' "$(echo "$HEIGHT * 0.05" | bc -l)")
(( X < 0 )) && X=0
(( X > WIDTH - SIDE )) && X=$(( WIDTH - SIDE ))
(( Y + SIDE > HEIGHT )) && Y=$(( HEIGHT - SIDE ))

if [[ -n "$CROP_OVERRIDE" ]]; then
  GEOM="$CROP_OVERRIDE"
  IFS=: read -r SIDE _ X Y <<< "$CROP_OVERRIDE"
else
  GEOM="${SIDE}:${SIDE}:${X}:${Y}"
fi

# lanczos, not the default bicubic: this is an upscale whenever the crop is
# smaller than 512, and bicubic visibly mushes an already-soft source.
CROP="crop=${GEOM},scale=${SIZE}:${SIZE}:flags=lanczos,${SHARPEN}"

echo "input : ${WIDTH}x${HEIGHT}"
echo "crop  : ${GEOM} -> ${SIZE}x${SIZE}$([[ -n "$CROP_OVERRIDE" ]] && echo "  (CROP override)" || echo "  (ZOOM=$ZOOM)")"
echo "source: start=${SRC_START}s duration=${SRC_DURATION:-full}"
echo "web   : start=${WEB_START}s duration=${WEB_DURATION}s"

# ── 1. MuseTalk source ───────────────────────────────────────────────────────
# Full duration, 25fps, no audio, high quality — this is what the lip-sync is
# generated from, so it keeps a low CRF.
if [[ "$WEB_ONLY" == "1" ]]; then
  echo "→ skipping $SOURCE_DIR/idle.mp4 (WEB_ONLY=1)"
else
  echo "→ $SOURCE_DIR/idle.mp4"
  ffmpeg -v error -y -ss "$SRC_START" ${SRC_DURATION:+-t "$SRC_DURATION"} -i "$INPUT" \
    -r 25 -vf "$CROP" \
    -c:v libx264 -crf 18 -pix_fmt yuv420p -an \
    "$SOURCE_DIR/idle.mp4"
fi

# ── 2. Web idle loop ─────────────────────────────────────────────────────────
# Same framing, but short and heavily compressed: it loops forever in a 320px
# box, so extra bytes buy nothing.
echo "→ $WEB_OUT"
WEB_VF="$CROP"
if [[ "$WEB_PINGPONG" == "1" ]]; then
  WEB_VF="${CROP},split[fwd][rev];[rev]reverse[r];[fwd][r]concat=n=2:v=1"
fi

ffmpeg -v error -y -ss "$WEB_START" -t "$WEB_DURATION" -i "$INPUT" \
  -vf "$WEB_VF" \
  -c:v libx264 -crf 28 -preset slow -pix_fmt yuv420p \
  -movflags +faststart -an \
  "$WEB_OUT"

# The browser composites the service's patches over these exact frames, so the
# pack MUST be regenerated whenever the source is. A stale pack would paint a
# new mouth onto an old face — the frame count check on the wire catches a
# different LENGTH, but not different CONTENT at the same length.
if [[ "$WEB_ONLY" != "1" ]]; then
  echo
  "$ROOT/make-frame-pack.py" "$SOURCE_DIR/idle.mp4"
fi

echo
echo "done:"
if [[ "$WEB_ONLY" == "1" ]]; then
  ls -lh "$WEB_OUT" | awk '{print "  " $5 "\t" $9}'
else
  ls -lh "$SOURCE_DIR/idle.mp4" "$WEB_OUT" \
    "$ROOT/../frontend/public/avatar/frames.bin" | awk '{print "  " $5 "\t" $9}'
fi

echo
echo "next: upload + prepare on the GPU, then pack:"
echo "  modal volume put avatar-media source/idle.mp4 <name>.mp4 --force"
echo "  modal run modal_app.py::prepare_avatar --source-name <name>.mp4 --avatar-id <id>"
echo "  modal run modal_app.py::pack_avatar --avatar-id <id>"
