---
title: Overview — Dhruv Kotegaonkar's engineering work at Mple.AI
topics: [overview, summary, role, scope, stats, who, what]
source: commit history of mple-nestjs, mple-admin, mple-frontend, mple-result-processing (Sept 2025 – Sept 2026), plus 196 AI pair-programming session transcripts (May – Sept 2026)
---

# Overview: what Dhruv Kotegaonkar built at Mple.AI

Dhruv Kotegaonkar is a full-stack software engineer at Mple.AI in Mumbai, India, since
September 2025. This knowledge base is derived from his actual commit history across the
four repositories that make up the Mple.AI platform, covering September 2025 through
September 2026.

## The product, in one paragraph

Mple.AI is a B2B enterprise AI training and sales-enablement platform. Companies —
pharmaceutical firms, banks, FMCG and retail brands — use it to train their field staff.
The core experience is a **roleplay**: an employee talks to an AI that plays a customer,
a doctor, or a prospect, in real time, by voice. The AI scores the conversation
afterwards. Around that sit an LMS (trainings, chapters, assessments, SCORM), an
**outbound AI calling platform** that phones people and runs the same conversation over
telephony, a WhatsApp channel, manager feedback workflows, reporting and analytics, and a
billing/usage system.

## The four repositories

| Repo | Stack | What it is |
|---|---|---|
| `mple-nestjs` | NestJS, TypeScript, MongoDB, Redis, WebSockets | The backend. All business logic, all real-time audio gateways, all AI integration. |
| `mple-frontend` | Next.js (Pages Router), React, TypeScript, Three.js, Socket.IO | The learner-facing app. Roleplay UI, avatars, trainings, assessments, dashboards. |
| `mple-admin` | React + Vite, TypeScript, Chakra/Horizon UI, Zustand | The admin console. Organization settings, content authoring, campaigns, reports. |
| `mple-result-processing` | NestJS, FFmpeg, Puppeteer, Python tooling | Async media and document pipeline. PPT-to-video, transcription chunking, PDF reports, watermarking. |

## Scale of contribution (Sept 2025 – Sept 2026)

- **1,169 unique commits** authored across the four repos (deduplicated across branches;
  ~1,896 including cherry-picks and branch duplicates).
- On `main` alone: **~145,000 lines added, ~66,000 removed, ~2,760 file changes**.
- Breakdown by repo (unique commits): `mple-nestjs` 562, `mple-admin` 305,
  `mple-frontend` 289, `mple-result-processing` 13.
- Sustained pace: roughly 50–75 commits/month for twelve straight months, across three
  repos simultaneously, which is the shape of someone shipping vertical features rather
  than working inside one layer.

## The modules Dhruv owned

Ranked by commit volume against each area of `mple-nestjs`:

1. **`src/users`** (202 commits) — the reporting engine, user lifecycle, bulk operations,
   auth flows. `users.controller.ts` alone is his single most-touched file, 151 commits.
2. **`src/audio`** (161 commits) — the real-time voice gateways. `audio.gatewayV2.ts`
   (telephony, 74 commits) and `audio.gateway.ts` (browser roleplay, 49 commits) plus the
   Vertex AI and Gemini session wrappers he wrote.
3. **`src/campaign`** (104 commits) — the outbound AI calling platform.
4. **`src/ai-examiner`** (97 commits) — prompt construction, result evaluation,
   transcript enhancement, nudges.
5. **`src/roleplay`** (62 commits), `src/whatsapp` (38), `src/manager-feedback` (30),
   `src/organizations` (29), `src/bot` (28), `src/scorm` (22), `src/usage` (20).

On the frontend, `Components/roleplay/Roleplayv2.tsx` (72 commits) and
`hooks/useStrictAudioSocket.ts` (26 commits) are his; on admin, the organization
settings, campaign, reports and voice-selection surfaces.

## The five things worth knowing about

If you only remember five pieces of this work:

1. **The outbound AI voice calling platform** — Vertex AI Gemini Live joined to cloud
   telephony (Plivo, Twilio, SelloCloud), with session pre-warming across a multi-instance
   deployment that cut call setup from ~3 seconds to under 400ms. See
   `11-outbound-calling-platform.md`.
2. **The session wrapper layer** — a reusable, provider-agnostic WebSocket abstraction
   over Gemini Live / Vertex AI Live handling VAD, interruption, tool calls, session
   resumption, context-window compression, and token accounting. Two separate product
   features run on it. See `10-voice-ai-realtime-architecture.md`.
3. **"Strict Audio"** — the browser-side low-latency two-way voice roleplay, built on
   AudioWorklet capture and a custom mic-gating state machine that eliminated
   microphone/playback conflicts. See `12-strict-audio-browser-roleplay.md`.
4. **The reporting and analytics engine** — a year of work on demographic filters,
   manager hierarchies, transposed exports, CSV/Excel generation at a scale that broke
   MongoDB's BSON limits. See `20-reporting-and-analytics.md`.
5. **The billing and token-tracking system** — per-session, per-script,
   input/output-split token accounting across every AI surface, feeding an org-filterable
   billing dashboard. See `21-billing-and-token-tracking.md`.

## Two sources

This knowledge base is built from two independent records.

**The commit history** of the four repositories, September 2025 to September 2026. That
gives coverage of the full year and says *what* changed.

**196 AI pair-programming sessions** — about 25,300 messages across Claude Code, Codex and
Antigravity between 28 May and 11 September 2026. That covers only the last three and a
half months, but it says *why*: the ticket as it was written, the symptom as first
reported, what was tried and rejected, and how the root cause was actually found. The
debugging case studies in `26-debugging-case-studies.md` come from there, as does
`41-ai-assisted-development.md`.

Nothing in this corpus is a transcript excerpt. Those sessions are working sessions against
production systems and contain live credentials and customer records; everything here was
rewritten from them.

## How to use this knowledge base

Each file is self-contained and topic-scoped. Timeline files (`30-*`) narrate what
happened month by month. `50-interview-answers.md` holds the same material framed as
answers to questions a recruiter or engineer would actually ask.
`26-debugging-case-studies.md` is the place to look for "tell me about a hard bug".
The `60-*` and `61-*` files are exhaustive indexes — every commit, and every session.
