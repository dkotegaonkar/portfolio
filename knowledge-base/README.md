# Knowledge base

Source documents for the Vertex AI RAG corpus behind the portfolio agent's
`search_work_history` tool.

Built from two sources:

1. **Commit history** across `mple-nestjs`, `mple-admin`, `mple-frontend` and
   `mple-result-processing`, September 2025 – September 2026: 1,169 unique
   commits, ~145k lines added on `main`.
2. **196 AI pair-programming sessions** (~25,300 messages, Claude Code / Codex /
   Antigravity), 28 May – 11 September 2026 — the source for the debugging
   case studies and the working-practice notes.

The session transcripts themselves are **not** in this corpus and must not be
added to it: they are working sessions against production and contain live
database URIs, API tokens and customer records. Everything here was rewritten
from them, never quoted.

| File | Covers |
|---|---|
| `00-overview.md` | Who, what the platform is, scale of contribution, modules owned |
| `10-voice-ai-realtime-architecture.md` | Gemini/Vertex Live session wrappers, VAD, interruption, resumption |
| `11-outbound-calling-platform.md` | Campaigns, telephony, session pre-warming, multi-instance Redis routing |
| `12-strict-audio-browser-roleplay.md` | AudioWorklet capture, mic gating, Opus, avatar sync |
| `13-ai-tooling-and-prompting.md` | Tool declarations, `end_call`, prompt engineering, guardrails, RAG |
| `14-avatars-and-3d.md` | Three.js, shaders, Meta Avatars, HeyGen streaming |
| `15-speech-transcription-languages.md` | TTS/STT providers, Chirp, SSML, multilingual |
| `20-reporting-and-analytics.md` | Filters, manager hierarchy, exports, BSON limits, KPI dashboards |
| `21-billing-and-token-tracking.md` | Usage metering across every AI surface |
| `22-auth-security-identity.md` | MFA, OTP, SMS/DLT, password expiry, consent, Snyk |
| `23-whatsapp-and-messaging.md` | WhatsApp Business API, templates, quizzes, nudges |
| `24-lms-training-content.md` | Trainings, SCORM, assessments, passing scores |
| `25-ppt-coach-and-media-pipeline.md` | PPT Coach v2, PPT-to-video, FFmpeg/Puppeteer pipeline |
| `26-debugging-case-studies.md` | Real production bugs: symptom, root cause, fix |
| `30-timeline.md` | Month-by-month narrative |
| `40-engineering-practices.md` | Feature flags, rollout habits, CI/CD, stack summary |
| `41-ai-assisted-development.md` | How Dhruv works with agentic coding tools |
| `50-interview-answers.md` | The same material as spoken first-person answers |
| `60-commit-index-*.md` | Every commit, by month, per repo |
| `61-session-index.md` | Every AI pair-programming session, by month |

## Regenerating and publishing

The topic docs are hand-written; the `60-commit-index-*.md` files are generated
from `git log`. After editing anything here:

```bash
cd ../backend && pnpm kb:sync
```

Idempotent — Vertex replaces files by display name rather than duplicating them.

## Writing for retrieval

Two things matter for how well a chunk comes back:

- **Front matter.** Each doc opens with `title`, `topics` and `repo`. The
  `topics` list carries the vocabulary a visitor would actually use ("400ms",
  "barge-in", "hardest bug") rather than the vocabulary the code uses, and it
  survives into the first chunk of the file.
- **Self-contained sections.** Chunks are 1024 tokens with 200 of overlap, so a
  section that only makes sense after reading the one above it will retrieve
  badly. Each `##` should stand on its own.
