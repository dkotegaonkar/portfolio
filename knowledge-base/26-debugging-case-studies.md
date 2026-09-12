---
title: Debugging case studies — how specific production bugs were actually diagnosed
topics: [debugging, hardest bug, production incident, root cause, diagnosis, troubleshooting, war story, investigation, how did you fix]
source: 196 AI pair-programming sessions, May–Sept 2026
---

# Debugging case studies

Commit messages record what changed. These record how the problem was found. Each of
these is reconstructed from a real working session — the symptom as it was first
reported, what it turned out to be, and what the fix was.

## The AI hung up on people, and prompt engineering could not fix it

**Symptom.** In Vertex AI roleplay and coach sessions, the model called the `end_call`
tool in the middle of a conversation for no defensible reason. Sometimes it also insisted
the user speak English when the user was already speaking English.

**What was tried first.** Prompt engineering, repeatedly. The tool description was
rewritten many times — an explicit denylist of non-reasons (a language switch, an accent,
an unfamiliar brand name, a filler word), a capitalised rule that language is never
grounds to hang up, an ordering constraint requiring the model to speak its closing line
before calling the tool. It reduced the frequency. It did not eliminate it.

**The insight.** A model that is wrong 2% of the time about ending a call is not fixable
by prompt, because the cost is asymmetric — a wrongly-continued call is a mild annoyance,
a wrongly-ended one loses the session. So stop trying to make the model correct and stop
letting it be the decision-maker.

**The fix (MPLEAI-1954, September 2026).** When Gemini Flash calls `end_call`, the
backend no longer hangs up. It holds the end and the frontend raises a toast offering
**End** or **Continue**, defaulting to Continue. The user decides. Two adjacent bugs fell
out of the same investigation: a turn was being finalised on a tool-only phase — the model
called the tool and produced no speech, which should not count as a completed turn — and
the microphone was being force-released on avatar turns. Shipped behind an organization
setting across all three repos on the same day.

**Why it is the good story.** The engineering judgement is knowing when to stop fixing the
model and change the product instead.

## "Junk minutes" on a customer invoice

**Symptom.** A customer was invoiced for avatar usage that did not match what they
believed they had used. Monthly billing was computed from Mple's own session-duration
logic — start and end timestamps logged server-side around the LiveKit room and HeyGen
LITE WebSocket lifecycle. The invoices contained what the account manager called junk
minutes: sessions where connection and keep-alive time had been billed as avatar usage.

**Root cause.** The duration being measured was *socket lifetime*, not avatar usage. A
session that connected, sat idle, and timed out billed the same as one where someone
actually talked to an avatar for ten minutes.

**Fix.** Stop deriving the number and start asking the vendor for it.
`heygen-usage.service.ts` fetches real session usage from HeyGen's own account-level API
and records that as the billable figure. Tracked on both roleplay results and demo-roleplay
documents, since demo links had been recording nothing at all.

**Transferable point.** When you resell someone else's metered capability, your estimate of
usage and their meter will diverge, and theirs is the one on the invoice.

## The AI's last few words kept disappearing

**Symptom.** In roleplay transcripts, the AI's final words were missing — sentences ended
early, cut off mid-thought.

**Why it was hard.** The transcript is assembled from streamed `model_text` fragments, and
"the turn is over" is genuinely ambiguous in the Live API. If you finalise the buffer on
the wrong signal you truncate the tail; if you wait too long you merge two turns. Related
failures from the same area: user-speak and AI-speak timestamps being wrong in results,
and sessions disconnecting before the inactivity timer should have fired.

**Fix.** Turn finalisation moved onto the audio-completion machinery in the session
wrapper — `virtualPlaybackEndTime` and the turn-complete timeout — rather than the text
stream, so the transcript closes when the audio genuinely ends.

## Status was being computed in the browser, so two screens disagreed

**Symptom.** A roleplay's status — Completed, Failed, Error — was derived on the frontend
by a helper (`getEffectiveStatus`) that reimplemented the rules from raw result fields:
passing score, minimum duration, error flags. The admin console and the learner app drifted
apart, and reports disagreed with both.

**Root cause.** Derived state with several inputs, computed at render time, in more than
one codebase.

**Fix (one of the longest sessions in the whole export, ~1,050 messages).** Delete the
derivation and persist the status. Rules settled explicitly: *completed* means completed;
*failed* means the passing score was not met or the session ran under the configured
minimum duration — and passing score is not checked for coach and bot; *error* means result
analysis genuinely failed. A nuance that mattered: if only the downstream
`mple-result-processing` service failed, that is a **failed** result, not an **error** —
the distinction being whether the platform broke or the learner did not meet the bar.
A follow-up (MPLEAI-1810) surfaced the `error` status in the UI and aligned frontend with
admin.

**Transferable point.** If two clients compute the same status from raw fields, they will
eventually disagree. Compute once, store it.

## SCORM packages that the standard says are valid

**Symptom.** `SCO entry file not found` on upload of a customer's SCORM package.

**Root cause.** SCORM is a 2004-era spec and real-world packages are inconsistent. The
manifest attribute casing varied between authoring tools, and strict parsing rejected files
that are legitimately valid. A second class of failure came from the entry file sitting at
an unexpected depth inside the zip.

**Fix.** Case-insensitive manifest attribute handling, plus more tolerant entry-file
resolution. Later the upload path itself was reworked.

## The microphone that was never asked for

**Symptom.** A roleplay would start even when microphone permission was off. The mic
appeared enabled but nothing transcribed.

**Root cause.** The start button did not gate on an actual permission check, and the
browser reports a `MediaStream` that yields no audio rather than throwing.

**Fix.** Pre-flight in `MicCamTestV2` — permission and device checks run before Start is
enabled, across every call type (audio, video, strictAudio, AI-video-with-user-video). A
related earlier bug: the mic was only detected after the user manually switched devices,
because enumeration ran before permission was granted and returned unlabelled devices.

## One avatar model would not render

**Symptom.** A newly added Vietnamese male avatar failed to appear in the roleplay canvas.
Other avatars in the same scene worked.

**Method.** Diff the broken model component against a working one rather than debugging the
renderer — the scene was demonstrably fine for other models, so the fault was in the asset
or its generated wrapper.

**Related.** A whole family of these: the avatar not loading in the widget embed, hands
clipped out of frame on one character (fixed by adjusting camera position so the figure is
framed to the elbow), and a model disappearing entirely on certain devices.

## Campaign calls that hung up the moment they were answered

**Symptom.** The callee picks up and the call immediately drops.

**Method.** Read the call logs against the gateway code path. This is the standard loop for
this codebase: reproduce, capture the log, trace the log line back into
`audio.gatewayV2.ts`, find which branch fired.

**Related failures in the same area,** each its own session: the AI not responding at all;
the AI being interrupted when the user said hello instantly on pickup; the second "hello"
getting a fast response while the first did not — which is the cold-start problem that
motivated the warm-up message described in `11-outbound-calling-platform.md`.

## An HRMS sync that silently skipped deactivations

**Symptom.** An employee marked inactive in the customer's HR system stayed active in the
platform. Separately, a user's department was showing as something different from what the
HRMS feed contained.

**Method.** Rather than patching, the question asked first was a *dry-run* one: given this
sync function, if a record arrives three days later with `isActive` flipped to false, does
the code update or skip it? Reason about the branch before changing it.

**Why it matters.** Enterprise integrations fail quietly. Nobody files a ticket saying "a
record did not update" — they notice months later when a leaver still has a login.

## Intermittent email delivery

**Symptom.** A demo roleplay offers to email the result. The user sees a success toast.
The email arrives sometimes.

**Root cause.** The toast was reporting that the request was accepted, not that the mail was
sent — the send happened later, asynchronously, and its failures went nowhere.

**Fix.** Real delivery tracking, and the logging to tell the two states apart. The same
theme recurs across the WhatsApp work: with third-party delivery you must log every step,
because "did it send?" is otherwise unanswerable.

## A compliance finding, treated as an engineering task

**Prompt.** An ISO 27001:2022 / ISO 27017:2015 audit flagged a lack of service-account key
rotation — long-lived Google service account keys widen the window in which a leaked or
stolen key stays useful.

**Response.** Implement rotation. What makes this worth recording is that it is an auditor's
control description turned into working code, alongside the other August 2026 hardening:
Cognito/MongoDB reconciliation scripts, single-use magic links, credentials moved into CI
secrets, and CC/BCC removed from password and OTP emails.

## A recurring shape

Across these, the same instincts:

- **Read the logs before touching the code.** Most sessions open with a pasted log and
  "why did this happen?" rather than a guess at a fix.
- **Ask what the code currently does before changing it.** Several sessions are purely
  tracing a flow end to end — the campaign call path, the Train-AI-Bot path, the
  impersonation link path — with no edit at all.
- **Distinguish the platform failing from the user failing.** The `error`-versus-`failed`
  distinction, and the junk-minutes fix, are both this.
- **When the model can't be made reliable, move the decision.** MPLEAI-1954.
