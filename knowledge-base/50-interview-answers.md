---
title: Interview answers — the work framed as spoken responses
topics: [interview, questions, answers, star, hardest bug, proudest, challenge, tradeoff, debugging, why, recruiter]
---

# The work, framed as answers

Material for when someone asks a direct question. Written to be spoken, in first person.

## "What's the thing you're proudest of?"

The outbound AI calling platform. The interesting part wasn't connecting Gemini Live to a
phone line — that's an afternoon. It was that every call started with about three seconds
of dead air, because we placed the call, waited for pickup, and only then opened the model
session. On an outbound call people just hang up.

So I pre-warmed the session in parallel with dialling. That got setup under four hundred
milliseconds. The complication is that we run several backend instances behind a load
balancer, and the pre-warm request and the actual audio stream are separate connections
that can land on different instances. I used Redis as a session ownership registry — the
instance that warms a session writes itself as the owner keyed by the call ID, and whoever
receives the media stream looks up the owner and routes to it.

There's one more trick in there. If the AI isn't speaking first, the session is warm but
has never generated anything, and the first generation after a cold start is slow on its
own. So I send a throwaway prompt asking it to reply with one word, and set a flag so the
wrapper discards whatever it says. The model is primed and the user never hears it.

## "What's the hardest bug you've fixed?"

A deadlock in the browser microphone gate.

In a continuous voice conversation the browser has one audio device and two jobs — capture
the user and play the AI. If the mic stays open while the AI speaks, the AI hears itself
and interrupts itself in a loop. If you hard-mute during AI speech, you have to decide
exactly when it finished, and getting that wrong clips the user's reply.

I had a state machine gating the mic on two signals: the backend saying audio was done,
and the playback pipeline saying it had drained. The deadlock was that under certain
interruption timing, neither ever fired, and the mic stayed shut forever. The user was
talking into a dead microphone.

The fix was two things. Every signal got a watchdog so it forces progress if the event
never arrives. And I added a counter for how many times the gate release had been
postponed within a turn, with a ceiling — so the gate can be deferred, but it cannot be
deferred indefinitely. Fail open, not closed.

A related one much later: the AI's very first turn was being dropped, because none of the
"has the AI spoken before" state exists yet and the grace window tuned for steady-state
turns was too short. I gave the opening turn its own longer window.

## "Tell me about a time you had to work with a difficult API."

Google's Live API, though I'd call it under-documented rather than difficult. It's a raw
bidirectional WebSocket, and a lot of what you need isn't in the docs.

Three examples. Session resumption: the server sends you a handle periodically, but only
some updates are safe to reuse — you have to check a `resumable` flag — and on a fresh
session you must omit the field entirely, because sending it explicitly as null is not the
same thing and gets rejected. Context window compression: without it, audio-only sessions
hard-cap at fifteen minutes, and the target-tokens config is a sibling of the sliding
window, not nested inside it — I only found that by reading the proto spec after it
silently didn't work. And usage metadata for billing arrives as a sibling field that can
ride along with any message type, including the goodbye message, so if you're only
checking it on content messages you lose the last turn's tokens.

I ended up writing a wrapper class that owns all of that and emits clean events upward, so
the rest of the codebase never sees the protocol. Two separate product features run on it
now.

## "Tell me about a time prompt engineering was the fix."

The AI kept hanging up on people mid-conversation.

We give the model an `end_call` tool. It started calling it when a user switched
languages. Indian pharma reps codeswitch between Hindi and English constantly — that's
just how people talk — and the model was reading it as some kind of constraint violation
and ending the call.

The fix was partly the tool description. It now carries an explicit list of things that
are never a reason to hang up: a language switch, an accent difference, unfamiliar
clinical terms or brand names, a filler word in another language. And one line in capitals
saying language is never a reason to end the call.

The other half was ordering. Tool calls in Live API are synchronous, and the model would
call the tool in a phase where it produced no speech at all, so the call just died
mid-conversation with no goodbye. The description now requires it to speak its closing
line out loud before calling the tool.

The final answer, this September, was to stop trusting the model with it. The backend now
defers — it holds the end, the frontend shows the user an End or Continue prompt defaulting
to Continue, and the person decides. Behind an org setting, so customers who want the old
behaviour keep it.

I'd actually frame that as the real lesson. Prompt engineering got the failure rate down
and never got it to zero, and the error was asymmetric — continuing a call that should have
ended costs you one awkward turn, ending one that shouldn't have destroys the session. Once
I saw it that way it stopped being a prompt problem. The model was never going to be
reliable enough to hold that decision, so I moved the decision.

## "How do you actually use AI tools day to day?"

Heavily, and I've got the receipts — about two hundred sessions and twenty-five thousand
messages across Claude Code, Codex and Antigravity in the last three and a half months,
against four production repos.

The thing I'd point at isn't volume though, it's the shape. Most of my sessions don't edit
anything for the first half. I'll ask it to trace a flow end to end — how a campaign call
actually gets from the trigger endpoint through the gateway to Gemini — and say explicitly
that the task comes afterwards. Some sessions never edit anything at all; they exist to
answer a question like "if a record arrives three days later with the active flag flipped,
does this sync update it or skip it?" That's much cheaper than deploying and finding out.

And I lead with evidence. Almost every debugging session of mine opens with a pasted log, a
Cloud Logging extract, or two screenshots side by side — one working, one broken. Not a
guess at the fix. That's also why I put so much structured logging into the platform: a
production bug has to be explicable to someone who wasn't there when it happened, and
that now includes the model.

The honest caveat is that those transcripts are full of connection strings and customer
data, so they stay private. What's public is what I learned from them.

## "What's a tradeoff you made that you'd defend?"

Shipping almost everything behind an organization-level feature flag.

It costs real work — every feature means a setting in the admin console, plumbing through
the frontend, and a check in the backend, usually landing in three repos on the same day.
You could argue it's over-engineering for a single-tenant change.

But we serve enterprise customers with genuinely conflicting requirements. One pharma
client wants an uninterruptible scripted pitch; another wants natural barge-in. One wants
transposed reports because they have two hundred trainings; for everyone else that's
unreadable. And when something does go wrong in production, turning a flag off for one
tenant is a config change, not a rollback that affects everybody.

I did the same for risky rollouts — the Gemini roleplay provider shipped with the flag
defaulted off and got enabled tenant by tenant.

## "What would you do differently?"

Two things.

I'd have built the token tracking before I needed it, not four months in. When I finally
did it in March, instrumenting every AI call site was a checklist of a dozen surfaces
across the codebase, and I had to go back and add it to code I'd written months earlier.
If I'd put a single usage-logging call into the session wrapper from day one, most of that
work wouldn't have existed.

And I'd have written the notes earlier. I only started keeping design notes alongside
tickets around the middle of this year, and they're genuinely useful — they record why a
decision was made, not just what changed. Reading my own commits from last December, I
can tell what I did and not always why.

## "How do you debug something you can't reproduce?"

Logs first, fix second. A lot of what I work on is real-time and third-party — a WhatsApp
message that may or may not have been delivered by Meta, a call where the audio stopped
for one user in one region. You can't step through it.

So I add structured logging with session identifiers threaded through, deploy that, wait
for it to happen again, and then fix it with actual evidence. Then I take the logs back
out. There's a stretch of my history in December where I added logging to the WhatsApp
coach service four times in one day, which looks bad until you know the quiz was crashing
for one customer and nowhere else.

## "What's the scale you've worked at?"

Enterprise B2B, not consumer scale — tens of organizations, thousands of employees each,
but the data volume per query is large. The clearest example: a roleplay report for one
big customer broke MongoDB's sixteen-megabyte document limit. That forced me to restructure
how the report was built rather than just paginating the response.

On the real-time side, the constraint isn't throughput, it's latency and correctness.
A call is one WebSocket and a few kilobits per second, but if a hundred milliseconds slips
in the wrong place the conversation feels broken.

## "What did you actually write, versus integrate?"

Both, honestly. The session wrapper layer is mine — about three thousand lines across
three wrapper classes. The Strict Audio hook on the frontend is mine, around sixteen
hundred lines. The billing and usage system is mine end to end. SCORM support I built from
scratch, including the JavaScript API shim that SCORM packages call into.

The integrations — Plivo, Twilio, SelloCloud, HeyGen, WhatsApp Business API — are
integration work, but the interesting part is never the SDK call. It's the concurrency
limits, the template pre-approval rules, the DLT registration India requires before you can
send a commercial SMS. That's where the actual engineering is.

## "Why should we hire you?"

I've spent a year shipping real-time AI into production for paying enterprise customers,
which is different from making a demo work. I know what breaks: the interruption that
arrives after the audio is already in flight, the session that resets at ten minutes, the
model that decides to hang up because someone said a word in Hindi. I've fixed all of
those with real users on the other end.

And I work across the stack. Most of what I built landed in three repositories on the same
day — the setting in the admin console, the plumbing in the frontend, the behaviour in the
backend. I'd rather own a feature end to end than a layer.
