---
title: Real-time voice AI architecture — Gemini Live and Vertex AI session wrappers
topics: [gemini live, vertex ai, websocket, session wrapper, VAD, interruption, tool calling, session resumption, audio streaming, latency]
repo: mple-nestjs (src/audio)
---

# Real-time voice AI: the session wrapper layer

This is the piece of work Dhruv is most known for. Everything voice-related on the
platform — browser roleplay, telephone calls, WhatsApp voice roleplay, the PPT coach —
runs through a session wrapper he wrote.

## The problem

Google's Live API (both the AI Studio `@google/genai` flavour and the Vertex AI flavour)
is a raw bidirectional WebSocket. You get a socket and a protobuf-shaped JSON message
stream. It gives you nothing about: what to do when the model is interrupted mid-sentence,
how to know when the AI has genuinely finished speaking versus merely paused, how to
survive the ~10-minute connection reset, how to keep audio-only sessions alive past the
15-minute hard cap, how to count tokens for billing, or how to reconcile the model's own
VAD with a user's microphone in a browser. Each of those is a real production failure if
you get it wrong, and each one shows up in the commit history as a bug that got fixed.

## What was built

`src/audio/vertex-ai-session-wrapper.ts` (~1,330 lines), and later
`src/audio/gemini-session-wrapper.ts` (~1,140 lines) and
`src/audio/vertexAI-session-wrapper-v2.ts` (~700 lines). They are `EventEmitter`
subclasses that own a `ws` WebSocket and expose a clean event surface upward:

```
'audio'               raw PCM Buffer
'audio_chunk'         raw PCM Buffer + base64
'audio_done'          AI finished speaking
'aiStartSpeaking'     first audio packet of a turn
'interrupted'         generation was interrupted
'user_audio_started'  first user audio chunk of a turn (true start-of-speech timestamp)
'speech_started'      Gemini's own VAD detection (fires late — frontend use only)
'user_transcript_partial' / 'user_transcript_final'
'model_text_partial'  / 'model_text_final'
'goAway'              server will close soon; payload { timeLeftSeconds }
'resumptionToken'     new session token received
'open' / 'error' / 'close'
```

Consumers — the telephony gateway, the browser gateway, the WhatsApp roleplay path —
subscribe to those events and never touch the protocol.

## The hard problems solved inside it

### Interruption and stale audio

When a user speaks over the AI, the server sends an interruption signal, but audio
packets for the cancelled turn are already in flight. Naively forwarding them makes the
AI talk over itself after being cut off. The wrapper carries three pieces of state to
handle this:

- `isInterrupted` — ignore in-flight chunks for the cancelled turn.
- `candidateFinished` + `enableCandidateBlocking` — a single server event can carry
  multiple content parts and multiple candidates; after the first candidate of a turn
  finishes, later ones are dropped.
- `dropAiAudioAfterInterrupt` — drop secondary candidates after an interrupt until a
  genuinely new turn begins.

There is also `_preventInterruption`, which suppresses internal state mutation on the
server's interrupted signal entirely. That exists because some customers wanted the AI to
be uninterruptible (a scripted pitch, a compliance script); it became an organization
setting, `preventInterruption`, wired end to end — org settings in admin, forwarded
through the gateway, applied in the wrapper. Commits from March and May 2026 show a long
tail of bugs here ("ai interrupted even prevent interruption on fixed").

### Knowing when the AI has actually stopped

`audio_done` is not reliable on its own. The wrapper maintains
`currentTurnAudioDuration` and `virtualPlaybackEndTime` — an absolute wall-clock
timestamp of when the audio it has already emitted *should* finish playing — plus a
`turnCompleteTimeout`. Separately, `startAudioStallDetector()` runs an interval that
watches `lastAudioChunkTimestamp` and warns when a turn is mid-flight but audio has
stopped arriving, which is the symptom of an upstream stall. This machinery is what makes
"has the AI finished?" answerable, and it is what the end-of-call and mic-release logic
depends on.

### Session resumption

Live API connections reset roughly every ten minutes. The server periodically emits
`SessionResumptionUpdate` messages containing a handle. The wrapper stores the latest one
*only when `resumable === true`*, and emits `resumptionToken` upward so the caller can
reconnect transparently. A subtlety captured in the code comments: on a fresh session you
must omit the handle field entirely — sending `{ handle: null }` is not the same thing
and the API rejects it. The `goAway` message is handled separately: it carries a
`timeLeftSeconds` (in protobuf Duration JSON encoding, which can arrive as a string, an
object with `seconds`/`nanos`, or a number — the wrapper normalizes all three) and
triggers a graceful handover before the socket dies.

### Context window compression

Without it, audio-only sessions hard-cap at 15 minutes. The wrapper enables
`ContextWindowCompressionConfig` with a sliding window by default, configurable via
`config.contextWindowCompression` with `triggerTokens`/`targetTokens`. A code comment
notes that `targetTokens` is a sibling of `sliding_window`, not nested inside it —
verified against the proto spec, which is the kind of detail you only learn by having it
silently not work.

### VAD tuning

`automatic_activity_detection` is exposed through `config.vadConfig`, with
`activityHandling` as a sibling field (another "corrected" comment in the code — it was
initially nested as a child, which is wrong). The commit history is a long tuning
exercise: "interruption sensitivity reduced for vertexAI" (Feb 2026), "speech sensitivity
made dynamic" (Feb), "threshold for VAD increased" (Feb), "vad parameters fine tuned"
(March), "silence duration increased" (March). Sensitivity eventually became a
per-organization, admin-configurable value rather than a constant, because a noisy
pharmacy floor and a quiet office need different thresholds.

### Tool call deduplication

`processedToolCallIds` is a `Set` tracking tool call IDs already handled. Without it,
Gemini can re-trigger the same call — the code comment names `provide_hints` as the
observed case. `toolCallCancellation` messages (sent when a user interruption cancels
in-flight tool calls) are handled as a distinct message type.

### Token accounting

`usageMetadata` is a non-union sibling field that can appear alongside *any* server
message, including `goAway`. Vertex sends usage per-turn, so the wrapper accumulates
`totalTokenCount`, `promptTokenCount` and `candidatesTokenCount` across the session to
get a billable total. This feeds the billing dashboard (see
`21-billing-and-token-tracking.md`).

## The migration story

The provider layer changed several times over the year, and the wrapper is what made each
change survivable:

- **Late 2025** — HeyGen streaming avatars with native, Azure and Google TTS voices;
  OpenAI STT for the "Pitch Partner" coach (`src/audio/openaiSTT.gateway.ts`).
- **Jan 2026** — "google voice support added", "azure voice support for live avatars";
  voice provider became an organization setting.
- **Feb 2026** — the big one. "vertex ai integration" (4 Feb), "vertex AI integrated"
  (6 Feb), "gemini integrated" (6 Feb). Within days: `vertex-ai-auth.service.ts` for
  service-account token exchange, then `vertex-ai-caching.service.ts` and "token cached
  for vertex AI" because minting an access token per call was itself a latency cost.
- **June 2026** — "gemini session wrapper" (10–11 June), a second wrapper for the AI
  Studio Gemini path, "gemini session binded with org settings" (12 June) so each tenant
  could choose its provider, and a `geminiRoleplay` org flag defaulted off for a staged
  rollout.

That staged-rollout pattern — build it, put it behind an org setting, default it off,
enable per tenant — recurs throughout Dhruv's work and is one of the more transferable
habits visible in the history.

## Guardrails

`guardrail for 2 way audio gemini added` (June 2026) and a substantial body of prompt
work sit on top of the wrapper. The most instructive is the `end_call` tool description
(see `13-ai-tooling-and-prompting.md`): the model kept hanging up on users for spurious
reasons — a language switch, an unfamiliar brand name, a filler word — and the fix was
partly prompt engineering and partly making the tool's effect conditional in code.
