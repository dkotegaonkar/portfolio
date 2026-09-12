---
title: 3D avatars, shaders and streaming avatar video
topics: [three.js, react-three-fiber, shaders, avatar, heygen, meta avatars, lipsync, webgl, postprocessing, musetalk]
repo: mple-frontend (Components/avatar, public/models, public/shaders), mple-nestjs (src/avatar.ts, src/audio)
---

# Avatars: 3D characters and streaming avatar video

The roleplay counterpart is visible, not just audible. Two separate technologies do this,
and Dhruv worked on both.

## Real-time 3D avatars (Three.js / React Three Fiber)

`Components/avatar/Experience.tsx`, `Avatar.tsx`, `Avatars.tsx`, plus GLTF-derived model
components in `public/models/` and GLSL in `public/shaders/`.

Work over Sept–Dec 2025:

- **Custom shaders and post-processing** (Oct 2025) — including a
  `LiftGammaGainEffect` for colour grading, which is a film-grading primitive rather than
  a typical web-graphics one; the goal was making the characters look less like game
  assets.
- **Meta Avatars SDK integration** (Oct 2025) for higher-fidelity characters.
- **Lighting rigs** — `helper/lightingConfigs.ts`, with several rounds of iteration
  ("lighting fixed", "lighting improved" ×3) and model posture adjustments.
- **Low-spec device handling** (Oct–Nov 2025) — "shaders handled for low spec", "issue
  fixed for avatar break on low spec". Enterprise field staff are on cheap Android
  devices, so the shader stack degrades rather than crashing. `helper/three-js-helper.ts`
  uses app metadata to detect mobile/webview context.
- Per-customer avatars: Cipla Vitalis (Dec 2025), Pantaloons backgrounds, a Vietnamese
  male model, and a long tail of render fixes ("Meta Aira model disappearing",
  "aira eyes", "aira hand issue", "animated avatar error").

## HeyGen streaming avatars

A photoreal video avatar streamed from HeyGen, driven by the same conversation. This is
where most of the operational complexity lived:

- **Voice provider matrix.** HeyGen native voices, Azure voices, and Google voices, each
  with different language coverage. Native voices ended up restricted to English only;
  Google and native voices restricted to real (non-animated) avatars; dropdown options
  filtered by the selected language. All of that is `src/helper/ttsVoices.ts` in admin plus
  a `TTSVoiceSelector` component with preview playback.
- **CUSTOM vs FULL mode.** HeyGen's CUSTOM mode lets you supply your own TTS audio; FULL
  mode uses theirs. Switching between them broke intros repeatedly — "silent intro for
  hygen custom" and "intro issue solved for custom mode" (Jan 2026).
- **Gender mismatches.** "female avatars not responding for non-english voices",
  "coach ppt intro female voice for male avatars", "female voice fixed pedro and thaddeus
  avatar" — the voice ID mapping per avatar per language was wrong in specific
  combinations and had to be corrected avatar by avatar.
- **Chunking** (Feb 2026) — long AI turns had to be split into chunks HeyGen would accept.
- **Accurate billing** (Aug 2026) — HeyGen bills by session minutes; `heygen-usage.service.ts`
  fetches session usage from their API and records it, replacing an estimate.
- A circular avatar image for the Strict Audio UI where no video stream is shown.

## The portfolio site's own avatar

Dhruv's personal site uses **MuseTalk** on a Modal GPU for lip sync, running
out-of-process in Python. The A/V sync approach there is worth noting because it is the
same instinct as the Strict Audio work: audio is the master clock. Every audio chunk and
video frame carries a `sampleOffset`; the browser drives playback from
`AudioContext.currentTime` and renders the frame whose offset is at or before the current
position. Late frames are dropped rather than allowed to drift.
