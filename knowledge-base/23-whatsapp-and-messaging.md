---
title: WhatsApp Business API — campaigns, quizzes, coaching and voice roleplay
topics: [whatsapp, meta business api, templates, broadcast, quiz, nudge, messaging, sms, email, notifications]
repo: mple-nestjs (src/whatsapp, src/whatsapp-coach, src/campaign, src/email, src/notification-log)
---

# WhatsApp as a first-class channel

For Indian enterprise field staff, WhatsApp is the channel. Training that requires opening
a web app doesn't get done; training that arrives as a WhatsApp message does. Dhruv built
substantial parts of this: `src/whatsapp` (38 commits), `src/whatsapp-coach` (12), and
much of the campaign messaging.

## What runs over WhatsApp

- **Campaign broadcasts** — bulk messages with images, videos or plain text, with
  call-to-action buttons.
- **WhatsApp quizzes** (`src/whatsapp-coach`) — an assessment delivered and answered
  entirely in chat, with passing scores (May 2026) and exportable reports (May 2026).
- **WhatsApp roleplay** (April 2026) — the full voice roleplay, initiated from a WhatsApp
  message, with its own org setting, its own session pre-warm path, and result PDFs
  delivered back over WhatsApp.
- **OTP and onboarding** — password resets, new-employee credentials, registration
  templates with a privacy policy link.
- **Nudges and reminders** — weekly roleplay reminders to managers (June 2026),
  roleplay reminders by phone call (April 2026), and LLM-decided incomplete-call nudges.
- **QR-based AI calling** (June 2026) — scan a QR code, fill a form, receive an AI call.

## Meta's constraints, and how they shaped the code

The WhatsApp Business API is a hostile environment to build on, and most of the commits
here are about working within its rules:

- **Template pre-approval.** Every message shape must be approved by Meta in advance. You
  cannot compose freely. Hence a constant stream of "new utility template added",
  "campaign message template changed", "video template added for whatsapp campaign".
- **Marketing vs utility categories.** Marketing templates are rate-limited and can be
  blocked by user settings; utility templates are not. Two separate migrations —
  "templates moved to utility" (June 2026) and "whatsapp templates changed to utility"
  (May 2026) — moved transactional messages into the utility category so they'd actually
  deliver.
- **Template quality scoring.** Meta degrades templates that get low engagement. The
  mitigation was **rotation**: distributing campaign sends across five templates
  (Dec 2025) rather than burning one, later generalised as "whatsapp template rotation"
  (April 2026).
- **Character limits.** "whatsapp message trim to not exceed character limit" (April 2026).
- **Multiple sender numbers.** New numbers added Aug 2026, with credentials moved to a
  dedicated `whatsapp-credentials.service.ts` backed by CI secrets, and the number-selection
  flow simplified.

## Logging and observability

A repeated theme: "logs added for whatsapp coach service" ×4 in a single day (16 Dec
2025), "whatsapp logging for roleplay call and roleplay-reminder", "whatsapp log format
change", `src/notification-log`. Message delivery over a third-party API is opaque, and the
only way to answer "did the rep get the message?" is to log every step.

## Email

`src/email` — transactional templates, hierarchy-based CC (a feedback submission emails
the submitter's management chain), org-level support CC for issue tickets, report delivery
with filters applied, and CC/BCC deliberately excluded from credential emails.
