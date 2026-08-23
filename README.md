# Portfolio — AI-powered personal site

Personal portfolio with a real-time conversational agent: visitors can talk to
"AI me" in the browser (with a lip-synced avatar) or request a phone call.

## Structure

```
portfolio/
├── frontend/   Next.js 15 (App Router, TS, Tailwind)  → Vercel
└── backend/    NestJS (WebSocket gateway)             → Koyeb / Fly
```

A third service (`avatar/`, Python + MuseTalk on Modal GPU) gets added at the
avatar phase.

## Architecture

Two channels, one agent brain:

- **Browser voice** — mic → AudioWorklet → PCM16 16k → WS → Gemini Live.
  Free to run. This is the default path.
- **Phone** — Twilio Media Streams (μ-law 8k) ⇄ transcode ⇄ Gemini Live.
  Costs money; gated behind OTP verification.

### Model

| | |
|---|---|
| Model ID | `gemini-3.1-flash-live-preview` |
| SDK | `@google/genai` (not the deprecated `@google/generative-ai`) |
| Input audio | PCM16 LE mono **16kHz**, `audio/pcm;rate=16000` |
| Output audio | PCM16 LE mono **24kHz** |
| Session lifetime | ~10 min/connection; resumption handled via `goAway` + resumption token |
| Thinking | `thinkingLevel: 'minimal'` — anything higher delays first audio |

Notes for this model version:
- `sendClientContent` is **only** for seeding initial context. Use
  `sendRealtimeInput({ text })` mid-conversation.
- A single server event can carry multiple content parts — always iterate all
  of `serverContent.modelTurn.parts`, never just `parts[0]`.
- Function calling is **synchronous**: the model blocks until the tool returns.
  Keep tools under ~300ms.
- Removed in 3.1: proactive audio, affective dialogue, code execution.

### Avatar A/V sync

MuseTalk runs out-of-process (Python/GPU), so audio is the master clock:
every audio chunk and video frame carries a `sampleOffset`; the browser drives
playback from `AudioContext.currentTime` and renders the frame whose offset is
at or before the current position. Late frames drop rather than drift.

## Getting started

```bash
# backend
cd backend && pnpm install && pnpm start:dev

# frontend
cd frontend && pnpm install && pnpm dev
```

## Environment

Copy `backend/.env.example` to `backend/.env` and fill in:

| Var | Purpose |
|---|---|
| `GEMINI_API_KEY` | AI Studio key |
| `GEMINI_LIVE_MODEL` | `gemini-3.1-flash-live-preview` |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` | Twilio REST auth |
| `TWILIO_PHONE_NUMBER` | outbound caller ID |
| `PUBLIC_URL` / `PUBLIC_WS_URL` | public tunnel or deployed host |

## Cost guards

The phone path is the only line item that costs money, and a public "call me"
button is an abuse vector. Before it ships publicly: SMS OTP-verify the target
number, global daily call cap, country allowlist, server-side max duration, and
a kill-switch env var.
