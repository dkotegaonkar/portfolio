---
title: Engineering practices, tooling and ways of working
topics: [ci/cd, github actions, deployment, code review, testing, linting, husky, snyk, scripts, redis, mongodb, patterns, habits]
repo: all four
---

# How Dhruv works — practices visible in the history

## Feature flags as the default rollout mechanism

The single most consistent pattern across the year. Almost nothing ships turned on. The
sequence is: build it → add an organization setting in `mple-admin` → forward it through
`mple-frontend` → honour it in `mple-nestjs` → default it off → enable per tenant.

Examples: `strictAudio`, `geminiRoleplay` ("gemini roleplay flag off by default"),
`preventInterruption`, `transposeReports`, bulk training assignment ("bulk assign training
by default off"), manager alerts, the language switcher, the `end_call` confirmation
prompt (MPLEAI-1954), WhatsApp roleplay, and the voice-provider selection.

The org-settings entity in `src/organizations/entities/` is the most-edited entity file in
the repo (23 commits) precisely because of this.

## Revert freely, reapply deliberately

There are ~40 explicit `Revert` commits in Dhruv's history, and several
revert-then-reapply pairs. The clearest is per-module passing scores: implemented 13 Jan,
reverted 15 Jan, reapplied 19 Jan with a new UI. Others: the Accion WhatsApp campaign
enabled/disabled five separate times as Meta template approvals came and went; the new
coach report UI built, reverted, then removed.

This reads as production discipline rather than indecision — the platform serves live
enterprise customers and a bad deploy is pulled first and diagnosed second.

## Logging before fixing

A recurring three-step rhythm, most visible in December 2025: add logs → observe → fix →
remove logs. "logs added for whatsapp coach service" appears four times in one day. The
user-agent thread runs "logger added" → "logs removed" → "logger added" → "update-user-agent
logs removed" across weeks. Structured logging with injected session identifiers
(`logContext` in the session wrapper) and a `logger.track()` call for key events.
`src/error-logs` and `src/activity-log` exist as first-class modules.

## Degrade, don't fail

Explicit in the code comments. When Redis fails during campaign pre-warm, the error is
logged but the session is kept alive — "so that at least the call gets initiated even
though Redis is down". When Twilio pre-warm times out after 15 seconds, the call proceeds
on the just-in-time path. When an S3 image doesn't exist, the widget skips rendering it
rather than breaking. Watchdog timers throughout the Strict Audio hook exist to force
progress when an expected event never arrives.

## CI/CD and tooling

- **GitHub Actions** across all repos (17 commits in `.github/workflows` in
  `mple-nestjs`): dev, test, pre-prod and prod deployment pipelines; secret management for
  Google, Gemini and WhatsApp credentials.
- **Snyk** added to `mple-admin` CI (Feb 2026) with a `.snyk` policy.
- **Husky pre-commit hooks and lint** added to `mple-frontend` (Feb 2026), followed by
  repo-wide Prettier passes.
- Branch model: `dev` → `test` → `pre-prod` → `main`, with feature branches named for the
  work (`feat/twillio-integration`, `feat/scorm-support`, `feat/organization-logs`,
  `hotfix/breathefree-faqs`).

## Operational scripts

Dhruv writes one-off scripts when a data problem needs fixing rather than a feature:
`updateEmployeeCodes.js`, `scripts/cognito-mongo-reconcile.js`,
`scripts/congnito-mongo-mistmatch-update.js`, `scripts/backfill-tenant-privacy-policy.js`,
`scripts/training-assign.js`, `scripts/send-credentials.js`, `scripts/keywords.js`.

## Design notes alongside code (Sept 2026 onward)

The most recent commits pair each change with a markdown note in `docs/agent-notes/`
named for its Plane ticket — MPLEAI-1288, 1471, 1486, 1546, 1842, 1845, 1854, 1856, 1860,
1861, 1862, 1873, 1879, 1895, 1896, 1897, 1900, 1902, 1903, 1908, 1911, 1954. These record
the problem, the reasoning and the cross-repo coordination (e.g. MPLEAI-1288 explicitly
names its frontend companion branch). Commit messages in this period switch to conventional
format with ticket IDs: `fix(MPLEAI-1911): give the opening turn a longer mic-gate grace
window`.

## Cross-repo coordination

Most meaningful features land in three repos on the same day. A representative example,
2026-09-11 (MPLEAI-1954):

- `mple-admin` — `feat(MPLEAI-1954): add org setting for the end_call confirmation prompt`
- `mple-frontend` — `feat(MPLEAI-1954): forward the end_call confirmation org setting to the gateway`
- `mple-nestjs` — `feat(MPLEAI-1954): gate the end_call confirmation prompt behind an org setting`

Doing this reliably, for a year, across three codebases with different stacks, is the
practical skill the commit history demonstrates most clearly.

## Stack summary

**Backend** — NestJS, TypeScript, MongoDB (Mongoose, aggregation pipelines), Redis
(session ownership, caching), WebSockets (`ws` and Socket.IO), AWS S3/CloudFront/SQS,
Google Cloud (Vertex AI, Cloud Run, Cloud Scheduler, Speech-to-Text/Chirp, GCS),
Puppeteer, FFmpeg, cron schedulers, queue consumers.

**Frontend** — Next.js (Pages Router), React, TypeScript, Three.js / React Three Fiber,
GLSL, Web Audio API and AudioWorklet, Opus, Socket.IO client, Tailwind, PWA.

**Admin** — React + Vite, TypeScript, Zustand, Horizon UI/Chakra, TinyMCE.

**AI** — Google Vertex AI Gemini Live, Gemini API, OpenAI (STT and GPT), HeyGen streaming
avatars, Azure and Google TTS, Google Chirp STT, Vertex AI RAG and embeddings.

**Telephony and messaging** — Plivo, Twilio, SelloCloud, WhatsApp Business API (Meta),
Fast SMS, DLT-compliant Indian SMS.
