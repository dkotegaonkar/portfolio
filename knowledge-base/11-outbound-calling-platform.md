---
title: The outbound AI voice calling platform — telephony, pre-warming, multi-instance session routing
topics: [campaign, outbound calling, plivo, twilio, sellocloud, prewarm, latency, redis, telephony, call setup, 400ms]
repo: mple-nestjs (src/campaign, src/audio/audio.gatewayV2.ts, src/sellocloud, src/plivo)
---

# The outbound AI calling platform

This is the flagship project. A campaign administrator uploads a contact list; the
platform phones each person; an AI answers in the customer's own language, has a real
conversation, and the transcript is scored afterwards. It is used for pharma field-force
training, customer outreach, and lead qualification.

## The latency problem, and the fix

A naive implementation does this: place the call, wait for pickup, *then* open a
WebSocket to Vertex AI, send the setup message, wait for `setupComplete`, then start
streaming. That serial chain put roughly three seconds of dead air at the start of every
call — the person picks up, says "hello", and hears nothing. On an outbound call that is
fatal; people hang up.

The fix was **session pre-warming**: open and fully initialize the Vertex AI Live session
*in parallel with* the telephony dial, so that by the time the callee picks up, the model
session is already handshaken and waiting. Average call setup dropped from ~3 seconds to
**under 400ms**.

That is simple to state and was not simple to build, because of where it runs.

## The multi-instance problem

The backend runs as multiple NestJS instances behind a load balancer. The pre-warm
request and the telephony media stream are two *separate* inbound connections, and
nothing guarantees they land on the same instance. From the code's own comment:

> The request originated from instance 1 campaign.service.ts's prewarmWebSocket function
> could have landed here on instance 2.

And later, registering the actual Plivo socket could land on instance 3.

The solution uses Redis as a session ownership registry:

1. `campaign.service.ts` → `prewarmWebSocket(demoId, lang, whatsappRoleplay)` opens a
   WebSocket to `wss://{self}/plivo/streamV2?prewarm=true&demoId=...`. Because it dials
   its own public hostname, the load balancer picks whichever instance it wants.
2. `main.ts` detects `prewarm=true` in the query string and routes to
   `agentGateway.prewarm(ws, req)` rather than the normal call path.
3. `audio.gatewayV2.prewarm()` builds the Vertex AI session, stores the wrapper in a
   local `vertexAISessions` map keyed by `demoId`, and writes
   `session:owner:{demoId} = instanceId` to Redis with a 120-second TTL.
4. It replies `{ event: 'prewarm_complete', success: true }` and closes the pre-warm
   socket. That message is the signal `campaign.service.ts` waits on before actually
   placing the call through Plivo.
5. When the media stream arrives (possibly on a different instance),
   `registerPlivoSocket` reads the owner key from Redis, discovers the session is remote,
   and routes audio to the owning instance instead of creating a new session.

Details that matter and are visible in the code:

- **Concurrent pre-warm de-duplication.** Two pre-warm requests for the same `demoId`
  can race. The handler checks `vertexAISessions.has(demoId)` first and, on a hit,
  refreshes the Redis owner key and returns `prewarm_complete` without building a second
  session.
- **Redis failure is non-fatal.** If the Redis write fails, the error is logged but the
  socket is *not* closed — "This keeps the session alive so that at least the call gets
  initiated even though Redis is down." Degrade, don't drop the call.
- **Pre-warm expiry.** `prewarmSockets` and `prewarmExpiryTimers` maps reap sessions that
  were warmed but never used, so an unanswered call doesn't leak a model session.
- **Twilio has a 15-second pre-warm timeout** with an explicit JIT (just-in-time)
  fallback: if pre-warming times out or errors, the call proceeds anyway on the slow path
  rather than failing.

### The warm-up message

There is one more subtlety. When `aiSpeaksFirst` is false, the model session is warm but
has never generated anything, and the first generation after a cold start is itself slow.
So the gateway sends a throwaway prompt:

> `System notification: Warmup connection. Reply with a single word "Initialized" and do
> not say anything else.`

and sets `wrapper.isWarmingUp = true` so the wrapper *discards* any audio or text the
model produces in response. The model is primed; the user never hears it.

## Telephony providers

Three were integrated over the year, each with its own quirks:

- **Plivo** — the primary provider. `src/plivo/` module, integrated Feb 2026 initially
  for SMS/OTP and then as the call transport. April 2026: "plivo concurrency limit
  handled" — the provider caps simultaneous calls, so campaign dispatch had to respect a
  concurrency ceiling rather than firing the whole contact list at once.
- **Twilio** — integrated Jan 2026 ("twillio service integrated", "twillio socket
  integrated"), initially gated to a single test organization and hardcoded credentials
  for a demo, then generalised. Removed from one customer in June 2026 ("twillio support
  removed from strategile"). μ-law 8kHz media streams, transcoded in and out.
- **SelloCloud** — integrated July–August 2026. `src/sellocloud/` with its own module,
  service, client token handling, a result-push endpoint back to their system, and
  per-account limits on minutes consumed.

Supporting the browser path and telephony from one gateway (`audio.gatewayV2.ts`,
~5,950 lines) is why that file is the second most-committed in the repo.

## Campaign features built around it

The campaign module (104 commits) grew a lot of operational surface:

- **Pause and resume.** An early bug re-sent messages to contacts already processed when
  a campaign resumed; fixed Dec 2025 ("msgs re sent after pausing and resuming campaign
  resolved").
- **WhatsApp template rotation.** Meta rate-limits and quality-scores templates, so
  campaign messages are distributed across five templates rather than hammering one
  ("accion whatsapp campaign message logic to distribute cross 5 templates", Dec 2025;
  "whatsapp template rotation", April 2026).
- **Call-me-now / call-link flows.** A button in a WhatsApp message that triggers an
  immediate inbound-initiated AI call, plus launch messages on campaign start.
- **QR-based AI calling** (June 2026) — scan a QR, fill a form, get called. The campaign
  ID in the QR payload is encrypted.
- **Incomplete-call detection and nudges.** After a call, an LLM check
  (`checkCallCompletenessWithLLM`) decides whether the conversation actually covered what
  it needed to; if not, a WhatsApp nudge goes out. July 2026 work refined the prompt
  specifically to reduce false-positive nudges.
- **Reminder calls** for contacts who didn't complete.
- **AI-speaks-first**, configurable per campaign, with a long bug tail: "called ended
  prematurely when AI speaks first", "ai interrupted when instantly spoke hello after
  picking up the call" (April 2026).
- **Accents and language.** Per-campaign accent instructions, language passed explicitly
  to the model rather than inferred from the system prompt (Feb 2026) — inference was
  unreliable.
- **Background noise** simulation, per-session, to make training calls feel realistic
  (`soundfile-mixer.ts`).
- **Hierarchical campaign reporting** for RBM/ABM mapping in pharma org structures
  (June 2026).
- **Transcript regeneration with Google Chirp** when the live transcript was poor
  (Feb 2026), with chunking moved into the result-processing service to avoid blocking
  the API.
