---
title: Reporting, analytics and the data export engine
topics: [reports, csv, excel, filters, manager hierarchy, adoption report, dashboard, kpi, mongodb, aggregation, bson, export]
repo: mple-nestjs (src/users, src/roleplay, src/activities, src/csvHelper.ts, src/kpi-dashboard), mple-admin (src/views/admin)
---

# Reporting and analytics

This is, by raw commit count, the largest single body of Dhruv's work: `src/users`
(202 commits) with `users.controller.ts` his most-touched file anywhere at 151 commits,
plus the report surfaces in `mple-admin`. It is unglamorous and it is what enterprise
customers actually renew on.

## What the reports are

- **Overall activity / training reports** — per-employee completion across every assigned
  training and every module type.
- **Activity reports** — per-attempt detail for roleplays, assessments, evaluations,
  coach sessions, WhatsApp quizzes.
- **Adoption reports** — who is actually logging in, on what device, when they were last
  active.
- **Coach and roleplay reports** — scores, skills breakdowns, speech-delivery parameters.
- **Campaign reports** — call outcomes, transcripts, WhatsApp delivery.
- **Feedback dashboards** — manager-submitted feedback with weighted scoring.
- **Leaderboards** — org-wide and manager-scoped.
- **KPI dashboards** — customer-specific (`src/kpi-dashboard`), Google Sheets backed, with
  trend visualisations built for Danone.

## The filter system

The hardest part, and the one that recurs most. Reports are filtered by *demographics*:
zone, department, headquarters, designation, reporting manager, training (multi-select),
date range, active/deleted status, and organization. Every filter has to work across every
report type, in the table view, in the CSV export, and in the column selector.

Threads visible in the history:

- **Zone** (Oct–Nov 2025) — added as a user field, then as a filter, then to report column
  headers, then to CSV downloads, then to the select-columns UI for adoption reports.
  Zone options are scoped to the organization. That is five separate commits for one
  field, which is the actual cost of a filter in a system like this.
- **Demographic filters** (Nov–Dec 2025) — zone + department, then headquarters + manager,
  then multi-select training.
- **Select columns** (Dec 2025 onward) — users choose which columns appear; this
  interacts with every filter and broke repeatedly ("select column issue fixed",
  "whatsapp and eval reports select col issue fixed", "select columns fix for overall
  activity").
- **Manager hierarchy** (April 2026) — the big one. A manager should see their whole
  reporting subtree, not just direct reports. Implemented across the reports section,
  activities section, training dashboard, and filter *options* themselves (a manager's
  filter dropdown should only contain their own people). Five commits in two days,
  15–16 April.
- **Deleted users** (March, April 2026) — soft-deleted employees must still appear in
  historical reports but be excluded from active counts, and there is a
  "reporting manager deleted" edge case where an employee's manager no longer exists.

## Scale problems

**"roleplay report fixed exceeding bson size limit"** (27 Feb 2026). MongoDB caps a
document — and an aggregation pipeline stage result — at 16MB. A large organization's
roleplay report blew through it. This is the canonical enterprise-reporting failure and it
only appears once you have a customer big enough to hit it.

Other performance work: "leaderboard query optimized" (Dec 2025), "whatsapp history
pipeline optimized" (May 2026), "duplicated calls reduced" (April 2026), "campaign trigger
ai call optimized" (June 2026), "roleplay result page optimized" with a skeleton loader
replacing a blocking chapter-attempt API call (April 2026), and "fix for infinite api
calls for getOrgSettings api" (April 2026).

A **consumer service** (`src/consumer.service.ts`, Feb 2026) moved overall-activity
computation onto a queue rather than computing it synchronously per request.

## Export mechanics

`src/csvHelper.ts` (12 commits) builds the CSV/Excel exports. Specific work:

- Skills as dynamic column headers in roleplay reports.
- Questions as columns in activities-evaluation reports.
- Employee code made a default column across every user report (May 2026) — it is the
  identifier enterprises actually use, not email.
- **Transposed reports** (May 2026) — rows become columns. For a report with one row per
  employee and one column per training, a customer with 200 trainings needs it the other
  way round. Shipped behind an org-level `transpose` flag.
- Colour-coded reports (Dec 2025), email delivery of reports with filters applied,
  `lastActive` and `createdAt` columns, OS/platform/device type from user-agent data.

## User-agent and adoption tracking

A surprisingly long thread (Dec 2025 – Feb 2026, and again in June): capturing user agent,
OS and platform per user so adoption reports can say "40% of your field force is on a PWA
on Android 11". The difficulty was the update endpoint — auth guard on or off, whether it
fires on impersonation (it shouldn't; an admin viewing a user's account must not update
that user's last-active timestamp), whether it fires for PWA/webview clients, and
throttling it so it isn't called on every navigation. MPLEAI-1288 added a dedicated
throttled `POST /users/update-last-activity` endpoint as the eventual clean solution.

## Bulk operations

May 2026: bulk password reset, bulk delete, bulk status change, bulk upload with a
`BulkActionsModal` in admin and sample XLSX templates. Later: custom roles in bulk upload
(Aug 2026), password column visible only to superadmins, bulk training assignment behind
an org setting (June 2026), credential resend for admins, and org-level training-assign
notifications.
