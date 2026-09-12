---
title: Timeline — what Dhruv worked on, month by month (Sept 2025 – Sept 2026)
topics: [timeline, chronology, history, when, progression, growth, career]
---

# Timeline of work at Mple.AI

A chronological narrative. The arc is worth noting on its own: Dhruv joined doing frontend
3D avatar work and report filters, and within five months owned the platform's real-time
AI voice infrastructure.

## Sept – Oct 2025: joining, 3D and reports

Started with **3D avatars in the frontend** — custom GLSL shaders, post-processing
including a `LiftGammaGainEffect` colour grade, Meta Avatars SDK integration, lighting
rigs, and — already — degradation paths for low-spec Android devices. In parallel, the
first backend work: the **zone field and zone filters** through the reporting system, which
became the template for every demographic filter that followed. Also: a global-bot
dashboard API, an employee-code update script for a customer, and photo/video capture
components for the feedback module.

## Nov 2025: passing scores and AI assessment generation

**Passing scores** introduced across activities, evaluations, assessments and coach, with
evaluation scoring rescaled from 10–100 to 1–10. **AI-generated assessments** shipped,
including file upload as a source. Adoption reports added. Demographic filters extended to
headquarters and manager, plus multi-select training.

## Dec 2025: SCORM, campaigns, feedback

Three significant threads. **SCORM support** built from scratch — controller, service,
`api-stub.ts`, completion persistence, upload with size limits. **Campaign** work begins in
earnest: pause/resume message-duplication bug, WhatsApp template distribution across five
templates, admin-triggered calls. **Manager feedback** with hierarchy-based email CC and a
CSQ feedback flow. Plus video-module resume, leaderboard query optimization, and the start
of the long user-agent/PWA tracking saga.

## Jan 2026: voice providers, and the first telephony integration

**Google and Azure voice support** for live avatars, voice selection as an organization
setting, a `TTSVoiceSelector` with preview playback, and a long tail of avatar/voice
gender-mismatch bugs. Organization **activity logs**. Individual per-module passing scores
(implemented → reverted → reapplied). And at the end of the month, the pivot: **Twilio
integrated** (29–31 Jan), initially hardcoded to one test organization.

## Feb 2026: the Vertex AI migration — the turning point

The densest month, 74 commits in `mple-nestjs` alone.

- **1 Feb**: cached embeddings logic.
- **4 Feb**: "vertex ai integration". Also fixed repetition, reduced response time, and
  discovered the bot was not using embeddings at all.
- **6 Feb**: "vertex AI integrated" with `vertex-ai-auth.service.ts`; "gemini integrated".
- **9 Feb**: silence issues, conditional `end_call`, max output tokens, 10s silence
  timeout, Vertex AI wired into the Twilio path, Google credentials into CI.
- **10–11 Feb**: refactor, conversation token tracking, hangup timeout removed,
  interruption sensitivity reduced, **token caching** (`vertex-ai-caching.service.ts`).
- **12–16 Feb**: dynamic speech sensitivity, VAD threshold tuning, **language passed
  explicitly to the model** instead of being inferred from the system prompt.
- **17–20 Feb**: Google STT and **Chirp** transcript regeneration, chunking moved to
  `mple-result-processing`.
- **18–25 Feb**: WhatsApp OTP for forgot-password, phone-or-email login, **Plivo SMS with
  DLT details**.
- **22–27 Feb**: AI-start and AI-interruption choices as campaign settings, interruption
  handling in the system prompt, a separate campaign-call prompt, and the **BSON 16MB
  limit** fix on roleplay reports.

## March 2026: billing, and "Strict Audio"

First half: **the billing and token-tracking system**, instrumenting every AI surface in
the platform (4–6 March), then the billing dashboard UI (13, 17 March). Fast SMS
integrated. Deleted-users logic.

Second half: **Strict Audio** — continuous two-way browser voice roleplay, built 17–30
March across `mple-nestjs`, `mple-frontend` and `mple-admin`. VAD tuning, voice binding,
`end_call` tool, captions, auto mic toggle, the mic-gate deadlock fix, prevent-interruption
handling, and an org setting to control it all. Simultaneously: **platform and training
internationalization**, with language as an organization setting.

## April 2026: WhatsApp roleplay and manager hierarchy

**WhatsApp roleplay** shipped (1–8 April) — full voice roleplay initiated from WhatsApp,
with session pre-warming, result PDFs delivered back over WhatsApp, and its own org
setting. **Manager hierarchy** implemented across reports, activities, the training
dashboard, and filter options (15–16 April). Token tracking extended to per-script,
input/output split, Pitch Partner and image generation. Plivo concurrency limits handled.
Partner admin role. MFA over SMS. WhatsApp template rotation and the nudge tool.

## May 2026: bulk operations and report ergonomics

Bulk password reset, bulk delete, bulk status change, bulk upload. **Transposed reports**
behind an org flag. Employee code made a default column everywhere. WhatsApp quiz passing
scores and report export. End-by-user for Strict Audio, end-call reason recorded in
reports. Assamese and Punjabi added. Admin MFA. SSML for Google voices.

## June 2026: the Gemini session wrapper and Coach v2

**`gemini-session-wrapper.ts`** built (10–11 June) and bound to organization settings
(12 June), giving each tenant a choice of AI provider, with the `geminiRoleplay` flag
defaulted off for staged rollout. **Password expiry** with graduated warnings. **Bulk
training assignment**. **Coach v2** improvements — ideal answers, per-slide questions, a
new report UI. **QR-based AI calling**. Guardrails for two-way audio Gemini. Assessment
question categories.

## July 2026: SelloCloud, watermarking, KPI dashboards

**SelloCloud** telephony integration. **AI content watermarking** across generated media.
KPI dashboard UI with trend visualisation for Danone. New Live API languages. Hints working
without an authored ideal conversation. Sequential video-module completion enforcement.
Case-insensitive SCORM manifests. "url as kb in vertex rag" in result-processing.

## Aug 2026: compliance, accuracy and hardening

**Dynamic tenant privacy policy** across all three repos with a backfill script.
**Cognito/MongoDB reconciliation scripts**. **Accurate HeyGen billing** from their usage
API. `find_faqs` and image matching through the Live API. Custom roleplay behaviour per
org. New WhatsApp numbers with credentials moved to CI secrets. Magic links limited to
single use. New Google Chirp voices. Roleplays attempted with hints no longer count toward
completion.

## Sept 2026: ticket-driven polish

A visible shift in working style — commits now carry Plane ticket IDs and are accompanied
by design notes in `docs/agent-notes/`:

- **MPLEAI-1845** — training categories scoped to the requesting user; empty category
  groups dropped on the trainings page.
- **MPLEAI-1911** — Strict Audio was dropping the AI's opening turn; fixed with a longer
  mic-gate grace window for the special case of the first turn.
- **MPLEAI-1954** — **hand the `end_call` decision to the user**. The AI no longer hangs
  up unilaterally; the frontend shows an End/Continue prompt. Fixed premature turn
  finalization on a tool-only phase and mic force-release on avatar turns. Gated behind an
  org setting across all three repos.
- **MPLEAI-1810** — surface `error` roleplay status and align it between frontend and
  admin.
- Org-level training reports, entrypass, Sri Lanka country code, notification scripts.
