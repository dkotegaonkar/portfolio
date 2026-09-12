---
title: How Dhruv works with AI coding tools
topics: [ai assisted development, claude code, codex, antigravity, agentic coding, workflow, productivity, prompting, how do you work, ai tools]
source: 196 AI pair-programming sessions, May–Sept 2026
---

# Working with AI coding assistants

Over roughly fifteen weeks (28 May – 11 September 2026), Dhruv ran **196 development
sessions totalling about 25,300 messages** across three agentic coding tools: Codex (118
sessions), Claude Code (76), and Antigravity (10). Claude Code sessions spawned a further
22 subagent investigations. That is a little under two sessions per working day, sustained,
against four production repositories.

This matters for a portfolio for a specific reason: he is not an AI engineer who has read
about agentic coding. He has 25,000 messages of it, on a live enterprise system, and the
habits that produced are visible.

## The pattern: understand, then change

The single most common session shape does no editing at all for the first half. Sessions
open with a request to trace a flow end to end and explicitly say the task comes
*afterwards* — understand the campaign call path through the gateway, understand the
Train-AI-Bot flow across three repositories, understand how the impersonation link differs
from the login link, understand the SelloCloud integration. Only then the change.

Several sessions never edit anything. They exist purely to answer a question about how the
system behaves — *given this sync function, if a record arrives later with the active flag
flipped, does it update or skip?* — before a line is touched. Asking an agent to dry-run a
branch is cheaper than deploying and finding out.

There is a matching habit on the other side: an instruction not to change anything without
asking first, used when investigating live customer data discrepancies.

## Evidence first

Most debugging sessions open with a pasted artifact, not a hypothesis: a log file, a Cloud
Logging extract, a screenshot of the broken UI, a MongoDB document, a failing `curl`, a
stack trace. The question is almost always "why is this happening?" rather than "change X
to Y".

Screenshots are used heavily and precisely — two images side by side, one working and one
broken, with the ask being to find the difference. For UI work, a target design is attached
and the request is to match it.

The pasted-log habit is what makes this work. The platform's own structured logging (session
identifiers threaded through, `logger.track()` on key events) exists partly because it is
what makes a production bug explicable to someone — or something — that was not there when
it happened.

## Scoping the change

Requests are unusually specific about blast radius. Recurring instructions include making
the smallest change that works, keeping UI consistent with an existing component by name,
and asking for a plan before implementation on anything substantial — the 30-day password
expiry feature opens with "just plan how we can implement in my codebase and tell me", and
the bulk-training-assignment feature opens with a request to draft the spreadsheet format
before writing code.

The largest sessions are the architectural ones — persisting roleplay status instead of
deriving it in the browser (~1,050 messages), the `end_call` hand-back to the user (~790),
the AI transcript truncation hunt (~760), WhatsApp STOP consent withdrawal (~690),
Google Chirp voice coverage (~660), the HeyGen billing reconciliation (~580), the OpenAI
STT gateway (~560). Small sessions are genuinely small: fix this type error, enable this by
default, add this column.

## Cross-repository work

The four repositories are separate checkouts, and most features touch three of them. Nearly
every session lists open files from several repos at once — a backend controller, an admin
view and a frontend component in the same breath. Requests routinely name the repo
boundary explicitly: check how it works in mple-nestjs *and* mple-result-processing, then
plan.

This is the practical reason so much of the work lands in three repos on the same day. The
mental model is the feature, not the layer.

## Agents to parallelise, not to delegate

The 22 subagent transcripts are all from Claude Code sessions, spawned to investigate
several parts of a large codebase concurrently — reading the module-completion calculation
across the backend while another traces the SCORM event capture. The parent session keeps
the decisions.

## Tool selection

Codex dominates the earlier period (June–July) and Claude Code the later one
(August–September), with Antigravity used for the widest cross-repo questions — its
sessions have all four repositories open at once and carry the largest message counts
(one at 607 messages, standardising chapter progress calculations across the platform).

A clear shift accompanies the move to Claude Code in September: commits start carrying
Plane ticket IDs and are paired with design notes in `docs/agent-notes/`. The tooling
change and the documentation habit arrive together.

## What it is used for, by volume

Roughly, across the 196 sessions:

- **Debugging production behaviour** — the largest share. Voice/audio gateway issues,
  report correctness, WhatsApp delivery, avatar rendering.
- **Feature implementation** across the three-repo stack.
- **Tracing and comprehension** — understanding existing flows, often before a handover
  or a change.
- **One-off operational scripts** — bulk credential sends, email migration across MongoDB
  and Cognito, re-running result generation for a book's worth of roleplays with a
  concurrency of 50, reconciliation checks, keyword extraction from results.
- **Compliance and hardening** — service-account key rotation from an ISO 27001 finding,
  consent flows, API-key gating on scheduler endpoints.

## The honest caveat

These are working sessions against production systems. The transcripts contain live
database connection strings, API tokens, customer email addresses and employee records —
which is exactly why this knowledge base was written *from* them rather than *out of* them.
Nothing in the corpus is a transcript excerpt.
