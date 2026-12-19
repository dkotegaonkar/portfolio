# Portfolio — AI-powered personal site

Personal portfolio with a real-time conversational agent: visitors can talk to
"AI me" in the browser (with a lip-synced avatar) or request a phone call.

## Structure

```
portfolio/
├── frontend/         Next.js 15 (App Router, TS, Tailwind)  → Vercel
├── backend/          NestJS (WebSocket gateway)             → Google Cloud Run
└── knowledge-base/   Markdown corpus → GCS → Vertex AI RAG
```

A third service, `avatar/`, runs Ditto (Ant Group's one-photo talking-head
model) on a Modal GPU and lip-syncs `avatar/source/dhruv-beach-photo.png` to the
agent's voice. See [DEPLOY.md](DEPLOY.md) for hosting and for what keeps every
piece inside a free tier.

## Architecture

Two channels, one agent brain:

- **Browser voice** — mic → AudioWorklet → PCM16 16k → WS → Gemini Live.
  Free to run. This is the default path.
- **Phone** — Twilio Media Streams (μ-law 8k) ⇄ transcode ⇄ Gemini Live.
  Costs money; gated behind OTP verification.

### Model

| | |
|---|---|
| Model ID | `gemini-live-1` (free tier, preset voice `Orus`) |
| SDK | `@google/genai` (not the deprecated `@google/generative-ai`) |
| Input audio | PCM16 LE mono **16kHz**, `audio/pcm;rate=16000` |
| Output audio | PCM16 LE mono **24kHz** |
| Session lifetime | ~10 min/connection; resumption handled via `goAway` + resumption token |
| Thinking | `thinkingLevel: 'minimal'` — anything higher delays first audio |

Notes for `gemini-live-1`:
- `sendClientContent` is only for seeding initial context, and only `user`
  turns. Use `sendRealtimeInput({ text })` mid-conversation.
- A single server event can carry multiple content parts — always iterate all
  of `serverContent.modelTurn.parts`, never just `parts[0]`.
- Function calls are **non-blocking by default**. The search tool asks for
  `BLOCKING`, which only works while `thinkingLevel` is `minimal`.
- Proactive audio is always on: the model may choose not to answer background
  noise or side talk.
- 2,000+ preset voices; voice replication (cloning) needs a paid Tier 3
  project, so it is not used here.
- Not supported: affective dialogue, code execution.

### Avatar A/V sync

Ditto runs out-of-process (Python/GPU), so audio is the master clock:
every audio chunk and video frame carries a `sampleOffset`; the browser drives
playback from `AudioContext.currentTime` and renders the frame whose offset is
at or before the current position. Late frames drop rather than drift.

## Knowledge base (RAG)

> **Currently off.** Vertex AI RAG is not free, so production runs with
> `RAG_CORPUS_ID` unset and the search tool is not declared. Everything below
> still works if you turn it back on.

The system prompt holds resume-level facts. Anything deeper — how a system
works, why a decision was made, what a given month looked like — lives in a
Vertex AI RAG corpus the agent queries through a `search_work_history` tool.

`knowledge-base/` is 20 markdown documents generated from Dhruv's commit history
across `mple-nestjs`, `mple-admin`, `mple-frontend` and `mple-result-processing`
(Sept 2025 – Sept 2026; 1,169 commits). Topic docs cover each system he built,
plus a month-by-month timeline, spoken-form interview answers, and a per-repo
commit index.

```bash
cd backend
pnpm kb:sync                       # upload to GCS + import into the corpus
pnpm kb:sync -- --upload           # upload only
pnpm kb:query "what is strict audio"   # query it the way the tool does
```

`kb:sync` is idempotent — regenerate the docs, run it again, and Vertex replaces
files with the same display name rather than duplicating them. It prints the
corpus id to put in `RAG_CORPUS_ID`.

| | |
|---|---|
| Bucket | `gs://dhruv-portfolio-kb/knowledge-base/` (us-central1) |
| Corpus | `dhruv-work-history`, Vertex AI RAG Engine, us-central1 |
| Embeddings | `text-embedding-005`, 1024-token chunks, 200-token overlap |
| Retrieval | `:retrieveContexts`, topK 4, ~700ms–1.3s warm |

Two setup steps the API will not do for you, both one-time and both already done
on this project: RAG Engine must be in **serverless** mode in us-central1
(`ragEngineConfig.ragManagedDbConfig.serverless`) because Spanner mode there is
allowlist-only, and the **Vector Search API** must be enabled.

Leaving `RAG_CORPUS_ID` blank is supported — the tool is then not declared at
all, and the agent runs on the system prompt alone.

### Why the agent says "let me think"

Live API function calls are synchronous: generation is blocked until the tool
returns, and ~1s of retrieval is audible dead air. Two mitigations. The tool
description tells the model to speak a short bridging phrase *before* calling
it, in the same turn. And the gateway sends a `{ type: 'thinking' }` frame the
moment a tool call starts, so the avatar shows activity instead of freezing;
the client falls back to `listening` after 10s in case the tool response never
produces a turn.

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
| `GEMINI_LIVE_MODEL` | `gemini-live-1` |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` | Twilio REST auth |
| `TWILIO_PHONE_NUMBER` | outbound caller ID |
| `PUBLIC_URL` / `PUBLIC_WS_URL` | public tunnel or deployed host |

## Cost guards

The phone path is the only line item that costs money, and a public "call me"
button is an abuse vector. Before it ships publicly: SMS OTP-verify the target
number, global daily call cap, country allowlist, server-side max duration, and
a kill-switch env var.
