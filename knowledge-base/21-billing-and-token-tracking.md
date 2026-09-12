---
title: Billing, token tracking and usage metering
topics: [billing, tokens, usage, metering, cost, dashboard, vertex ai tokens, heygen minutes, usage tracker]
repo: mple-nestjs (src/usage, src/audio), mple-admin (src/views/admin billing)
---

# Billing and token tracking

Mple.AI resells AI capability to enterprises. That only works if you can say, per
organization, per month, exactly what was consumed. Dhruv built that system end to end
between March and April 2026.

## The problem

AI cost is spread across a dozen unrelated surfaces — a roleplay call, a campaign phone
call, a PPT-to-video generation, an image generation, an AI-generated assessment, a coach
session, the global chatbot, a HeyGen avatar session — each with different providers,
different units (tokens, minutes, images), and different code paths. None of them were
being counted.

## What was built

`src/usage/` — `usage-tracker.service.ts`, `usage-tracker.controller.ts`,
`usage.service.ts`, and `heygen-usage.service.ts`.

- `logUsage(payload)` is the single write path, tolerant of missing `userId` because many
  calls are internal or async.
- `incrementUsage` / `incrementBatchUsage` for counters.
- `notifyThresholds` — alerting when an organization approaches a quota.
- `getAllMetrics`, `getFilteredOrgMetrics`, `exportBillingMetricsCsv`,
  `exportBillingMetricsExcel` for the dashboard and exports.

## Instrumentation, surface by surface

The March 2026 commits read as a checklist of instrumenting every AI call site:

| Date | Surface |
|---|---|
| 2026-03-04 | PPT-video generation tokens |
| 2026-03-04 | Document module tokens |
| 2026-03-04 | Individual roleplay, coach, bot, assessment-generation billing logs |
| 2026-03-04 | Bulk generator billing data |
| 2026-03-05 | "Generate with AI" tokens |
| 2026-03-05 | Roleplay video tokens |
| 2026-03-06 | Campaign call tokens (through the Vertex session wrapper) |
| 2026-03-06 | Roleplay and coach session logging |
| 2026-03-06 | Emails sent |
| 2026-04-03 | **Per-script** token tracking within a single campaign call |
| 2026-04-16 | Campaign tokens surfaced in the billing UI |
| 2026-04-17 | Image generation tracking; Pitch Partner (OpenAI STT) tokens |
| 2026-04-21 | **Input and output tokens split** rather than a single total |
| 2026-08-14 | HeyGen billing made accurate (real session minutes from their API) |

### The HeyGen "junk minutes" reconciliation

The August 2026 entry deserves its own note, because it is the clearest example of why
metering matters. A customer's monthly avatar invoice was computed from Mple's own
session-duration logic — start and end timestamps logged around the LiveKit room and the
HeyGen LITE WebSocket lifecycle. The account manager flagged that invoices contained "junk
minutes": sessions where connection and keep-alive time had been billed as avatar usage.

The measurement was socket lifetime, not avatar usage. A session that connected, idled and
timed out billed like a real ten-minute conversation. The fix was to stop deriving the
number and read it from HeyGen's own account-level usage API instead, recording it against
both roleplay results and demo-roleplay documents — demo links had been recording nothing
at all. See `26-debugging-case-studies.md`.

The input/output split matters because providers price them differently — a total token
count cannot be turned into a cost.

Token accumulation for Live API sessions happens inside the session wrapper, because
Vertex sends `usageMetadata` per turn as a sibling field that can ride along with any
message type (including `goAway`); the wrapper sums `promptTokenCount`,
`candidatesTokenCount` and `totalTokenCount` across the session to produce the billable
figure.

## The dashboard

`mple-admin`: "billing metrics ui implemented" (13 March 2026), then a tabular view
(17 March), an organization filter (20 April), default-value chips, and enums for usage
categories (`src/constants/usage.constants.ts`). Campaign token budgets were made
configurable with a default that moved from 850 to 4,000 as real usage data came in.
