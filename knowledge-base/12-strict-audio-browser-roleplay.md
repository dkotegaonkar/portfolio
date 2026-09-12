---
title: "Strict Audio" — low-latency two-way browser voice roleplay
topics: [strict audio, audioworklet, web audio api, microphone, mic gating, opus, socket.io, browser, latency, useStrictAudioSocket, barge-in]
repo: mple-frontend (hooks/useStrictAudioSocket.ts, Components/roleplay), mple-nestjs (src/audio/audio.gateway.ts)
---

# "Strict Audio": real-time voice roleplay in the browser

Before this, a browser roleplay worked in turns: press to talk, release, wait, hear the
reply. "Strict Audio" — shipped March 2026 — made it a continuous open-mic conversation
with barge-in, the same interaction model as the phone calls, but in a web page.

Built as `hooks/useStrictAudioSocket.ts` (~1,595 lines) on the frontend against a Socket.IO
namespace served by `src/audio/audio.gateway.ts` (~6,950 lines) on the backend.

## The core difficulty: the microphone/playback conflict

The browser has one audio device and two jobs: capture the user, and play the AI. If you
leave the mic hot while the AI speaks, the AI hears itself through the speakers, its own
VAD fires, and it interrupts itself into an infinite loop. If you hard-mute the mic
whenever the AI speaks, the user cannot barge in, and worse, you have to decide exactly
when the AI has *finished* — get that wrong and you clip the start of the user's reply.

The solution is a **mic-gating state machine** whose entire job is to answer "is it safe
to have the mic open right now?" and to fail open rather than deadlock. The refs in the
hook are effectively that machine's state:

```
isAiSpeakingRef            AI currently producing audio
isStrictMutedRef           mic gate closed
avatarPlaybackEndsAtRef    wall-clock ms when the avatar finishes what it's been fed
aiAudioDoneTimerRef        backend said done — start the drain timer
aiAudioWatchdogTimerRef    backend never said done — force progress
micGateWatchdogRef         last-resort mic gate release
micGateDeferralsRef        how many times we've postponed that release this turn
avatarDoneRef              has the avatar's onStopTalking fired?
backendDoneRef             has ai_audio_done fired?
audioChunkCountRef         chunks received this turn
endPendingRef              backend is holding an AI-led end_call until playback drains
```

Two independent signals must agree that a turn is over — the backend's `ai_audio_done`
*and* the avatar/playback pipeline's own completion — and both are backed by watchdogs
because either can fail to arrive. `micGateDeferralsRef` bounds how many times release can
be postponed, which is what prevents the deadlock the March 27 commit
("deadlock issue handled") was fixing.

## Audio pipeline

**Capture:** `getUserMedia` → `MediaStreamAudioSourceNode` → an **AudioWorklet** processor
→ PCM16 chunks over Socket.IO. AudioWorklet rather than the deprecated
`ScriptProcessorNode`, so capture runs on the audio thread and doesn't glitch when the
main thread is busy rendering a 3D avatar.

**Playback:** a separate `AudioContext` at 24kHz (Gemini's output rate). Chunks are
decoded through a serialized `decodeQueueRef` promise chain and scheduled against
`nextPlayTimeRef` so consecutive buffers are gapless. `decodeGenerationRef` is a
generation counter — when an interruption happens, the generation is bumped and any
in-flight decode from the previous turn is discarded on completion rather than played.
`activeSourcesRef` tracks live `AudioBufferSourceNode`s so they can be stopped hard on
barge-in.

**Codec:** PCM by default, with an **Opus decoder** path (`opusDecoderRef`,
`opusDecoderReadyRef`) for bandwidth-constrained clients. The codec is locked per playback
batch (`playbackBatchCodecRef`) so a single turn can't be split across codecs mid-sentence.

**Avatar coordination:** `avatarStreamReadyAtTurnStartRef` locks, at the first chunk of a
turn, whether the avatar stream was live. Without that lock, early chunks would play
through the internal pipeline and later chunks through the avatar, splitting one sentence
across two output paths. Locking at turn start makes the whole turn go one way or the
other.

## Features layered on top

- **Captions** rendered live from `ai_text_final` segments, accumulated in
  `pendingAiTranscriptRef` because Gemini emits multiple per turn.
- **Auto mic toggle with a beep** so the user knows when they hold the floor.
- **Visual highlight** of the speaking party, including the case where the user manually
  muted and said nothing.
- **Hints** — a tool-driven coaching aid; hints are emitted only *after* the AI finishes
  speaking, so they don't fight the audio for attention.
- **End-by-user** and AI-led `end_call`, with the AI-led path held open
  (`endPendingRef`) until the browser confirms playback has drained, so the call doesn't
  cut off mid-goodbye.
- **Session timer**, started on the modal's Start button rather than socket connect.
- **Internet speed check** (`hooks/useInternetSpeed.ts`) gating entry into a call.
- **Mic and camera pre-flight** (`Components/micCamTest/`) — permissions and device
  checks before the Start button enables.

## The bug tail, which is the interesting part

A representative sample, because this is where the real engineering shows:

| Date | Bug |
|---|---|
| 2026-03-19 | Gemini AI audio not being recorded |
| 2026-03-20 | User loader stuck; avatar speak loader wrong |
| 2026-03-23 | Repetition — AI repeating itself; session initialization and tool issues |
| 2026-03-24 | Mic unmutes when it shouldn't; start-with-mute condition |
| 2026-03-25 | Namespace error on the Socket.IO connection |
| 2026-03-27 | **Deadlock** in the mic gate; AI voice pausing mid-turn |
| 2026-03-29 | Screechy noise on intro audio |
| 2026-07-27 | User-speak and AI-speak timestamps misaligned in results |
| 2026-08-12 | Roleplay disconnecting before the inactivity timer fired |
| 2026-09-08 | **strictAudio dropping the AI's opening turn** (MPLEAI-1911) |
| 2026-09-09 | Opening turn needed a longer mic-gate grace window (MPLEAI-1911) |
| 2026-09-10 | Mic force-release on avatar turns; End/Continue prompt for `end_call` (MPLEAI-1954) |

The MPLEAI-1911 pair is a good illustration of the class of problem: the AI's *first*
turn is special because none of the usual "has the AI spoken before" state exists yet, so
the mic gate's grace window — tuned for steady-state turns — was too short and the opening
turn got dropped. The fix was a longer grace window specifically for the opening turn,
tracked by `expectAiTurnRef`.

## Rollout

Strict Audio shipped behind an organization setting (`strictAudio`), configurable in
mple-admin, fetched by the frontend through an intentionally *unprotected* org-settings
endpoint so that demo/share links without a logged-in user could still resolve the right
call type. It was later excluded from the coach experience ("strictAudio option not for
coach") and extended to user-led roleplay as well as AI-led.
