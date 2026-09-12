---
title: The LMS — trainings, modules, SCORM, assessments and passing scores
topics: [lms, scorm, training, chapters, books, assessments, passing score, video module, evaluation, ai generation]
repo: mple-nestjs (src/books, src/chapters, src/scorm, src/assesment-results, src/activities), mple-frontend (modules/bookComponent), mple-admin (src/views/admin/addBook)
---

# The LMS layer

Around the AI roleplay sits a conventional-looking LMS that is anything but conventional
underneath. Internally a training is a "book"; a module is a "chapter". A chapter can be a
video, a document, a SCORM package, an assessment, an evaluation, a roleplay, a coach
session, or a bot conversation.

## Passing scores

A thread that runs from Nov 2025 to Aug 2026 and touches all three repos, because "did
this person pass?" turns out to be a genuinely hard question.

- Nov 2025: passing scores added for activities, then evaluations, then assessments, then
  coach. In the same breath, **evaluation scoring was rescaled from 10–100 to 1–10** —
  a change that has to land atomically across scoring, display, reports and historical
  data.
- Jan 2026: **individual passing scores per module**, so a training can require 80% on the
  assessment and 60% on the roleplay. This was implemented, reverted, and reapplied
  (13 → 15 → 19 Jan) across all three repos — the revert-and-reapply pattern of a change
  that turned out to have an unforeseen interaction and had to be pulled from production
  and redone with a new UI.
- May 2026: passing scores in WhatsApp quiz flows.
- Aug 2026: a roleplay attempted *with hints* no longer counts toward training completion —
  it is marked pending instead. Then Sept 2026, the passing-score check was removed for
  coach status specifically.
- Edge cases: exceeded-attempts interacting with passing-score-not-met (April 2026),
  evaluation module passing score (May 2026), reattempt labelling (July 2026).

## SCORM support

Built Dec 2025 – Jan 2026, essentially solo. SCORM is a 2004-era e-learning packaging
standard: a zip containing a manifest and HTML that talks to a host via a JavaScript
`API` object on `window`.

- `src/scorm/scorm.controller.ts`, `scorm.service.ts`, and **`api-stub.ts`** — the
  JavaScript shim that SCORM content calls into. Implementing this is what makes
  third-party SCORM packages run inside the platform.
- Completion status persisted into `userAttempts`.
- **Resume support** (Jan 2026) — SCORM's own bookmarking, so a learner returns where they
  left off.
- Handling **old SCORM files** whose API expectations differ (Dec 2025), and
  case-insensitive manifest attributes (July 2026) — SCORM packages in the wild are
  inconsistent about attribute casing, and strict parsing rejects valid content.
- Upload with file-size limits and error toasts (`ScormUploader` in admin), iframe
  dimension fixes for mobile, routing fixes, and a revised upload process (Aug 2026).

## Video modules

- **Resume from where you left off** (Dec 2025) — `src/video-current-time/` plus
  `modules/videoPageModule` on the frontend.
- **Sequential completion enforcement** (July 2026) — in a sequential training, you cannot
  skip ahead; the footer/next button stays disabled until the video is genuinely watched
  through.
- `src/watch-time` and `src/module-time` track engagement.

## AI-generated assessments

Nov 2025: "generate assessments using AI" — an admin describes what they want and the
platform produces questions. Extended with:

- File upload as a source for question generation (Nov 2025).
- Bulk generation, up to 30 questions (Dec 2025).
- A difficulty parameter (July 2026).
- Question categories (June 2026), across backend, admin and frontend.
- Token tracking on every generation (March 2026) — see `21-billing-and-token-tracking.md`.

## Content authoring (mple-admin)

`src/views/admin/addBook/` is the authoring surface — chapter details, settings, roleplay
persona editing, assessment editing. Dhruv's commits here cover the persona editor
(`EditPersona.tsx`), chapter settings (`SettingsV2.tsx`), the bot configuration
(`BotV2.tsx`), and a **concurrent-edit warning** for two admins editing the same content
(March 2026 — added, then disabled, then a removal bug fixed, which is a fair summary of
how collaborative editing warnings usually go).

Other authoring work: image generation for coach content restricted to document-upload
sources (Jan 2026), then extended to accept URLs *and* documents (Feb 2026); organization
activity logs (`src/activity-log`, Jan 2026) with human-readable log messages rather than
raw diffs; training logs improved twice.
