---
title: AI tool calling, prompt engineering and guardrails
topics: [tool calling, function declarations, end_call, provide_hints, find_faqs, rag, prompt engineering, guardrails, system prompt, llm]
repo: mple-nestjs (src/audio/audio.gateway.ts, src/ai-examiner)
---

# Tool calling, prompts and guardrails

The AI in a roleplay is not just a chat model — it drives the application. It ends calls,
fetches knowledge, shows images, emits coaching hints, and triggers WhatsApp messages.
That happens through Gemini/Vertex function declarations defined in
`src/audio/audio.gateway.ts` and `audio.gatewayV2.ts`.

## The tools

**`end_call`** — terminates the session. Parameters: `reason` (string) and
`endConversation` (boolean), both required.

**`fetch_information`** — the RAG tool. Parameters: `query` (semantic search over the
knowledge base), `tags` (exactly one tag from a per-session enumerated list, used to match
a media asset from a gallery), and `showAsset` (force asset retrieval). The `tags` enum is
built dynamically per session from `_fetchToolTags`, which is how the model is constrained
to only ever name assets that actually exist — a schema-level guardrail rather than a
prompt-level one. Related commit: "added findfaqs and image matching live api response"
(Aug 2026).

**`provide_hints`** — surfaces coaching hints to the learner mid-roleplay. Made
conditional (April 2026) because it fired too eagerly; hints are emitted only after the AI
finishes speaking; a July 2026 commit made hints work without a pre-authored ideal
conversation.

**`update_briefing_state`** — tracks a three-step briefing flow (introduce → demo →
handoff) with flags `briefingReadinessAsked`, `briefingUserConfirmedReady`,
`userRequestedExit`. The description contains an explicit negative instruction: do *not*
use this in steps 1 or 2.

**`submit_explanation`** — a silent logging tool. On a `[SYSTEM_EXPLANATION_REQUEST]`
message the model explains, in 1–2 sentences, why it gave its last response and whether it
switched persona. Explicitly instructed not to speak aloud when calling it. This is
observability for model behaviour — it makes "why did the AI say that?" answerable after
the fact.

**`send_whatsapp_nudge`** — campaign-side, gated on
`campaign.settings.tools.includes('send_whatsapp_nudge')`.

## Prompt engineering as bug fixing

The `end_call` tool description is the clearest artifact of a year of production
debugging. The model kept hanging up on people for reasons that made sense to it and were
completely wrong for the product. The description now carries an explicit denylist:

> CRITICAL — NEVER call this tool because:
> - The user switched languages, asked you to switch languages, or is speaking a language other than the one you started in
> - You perceive an accent difference, regional wording, or a script change
> - You hear clinical terms, brand names, or technical jargon that sounds unfamiliar
> - The user used a filler word, greeting, or brief aside in another language
> - You believe a "parameter" or "constraint" was violated
>
> LANGUAGE IS NEVER A REASON TO END THE CALL.

Each of those bullets is a real incident. Multilingual roleplay — a rep who codeswitches
between Hindi and English mid-sentence, which is completely normal in Indian pharma field
work — was being read by the model as a constraint violation.

The description also carries an ordering constraint: *"NEVER call this tool silently — you
MUST speak your closing line out loud before hanging up."* That exists because Gemini Live
tool calls are synchronous and the model would otherwise call the tool in a tool-only
phase with no speech, and the call would simply die mid-conversation.

And the description is built dynamically — a different string for debrief sessions,
briefing sessions, and plain roleplay — because the correct behaviour genuinely differs
between them.

## The MPLEAI-1954 fix (September 2026)

The most recent and most interesting piece of this work: *hand the `end_call` decision to
the user*. Rather than the AI unilaterally hanging up, the backend defers — it holds the
end, the frontend shows an End/Continue prompt **defaulting to Continue**, and the user
decides. Two related bugs were fixed alongside: a turn being finalized on a tool-only phase
(no speech, just a tool call, which shouldn't count as a completed turn), and the mic being
force-released on avatar turns.

What makes this the decisive moment in the whole prompt-engineering thread is that it was
reached only after prompt engineering had been tried and had failed. The denylist above,
the capitalised language rule, the speak-before-you-hang-up ordering constraint — all of it
reduced the frequency and none of it eliminated the behaviour. The model also kept telling
users to speak English while they were already speaking English.

The conclusion was that a model which is wrong a small percentage of the time about ending
a call cannot be fixed by prompt, because the error is asymmetric: a wrongly-continued call
costs an awkward extra turn, a wrongly-ended one destroys the session. So the fix stopped
trying to make the model correct and instead took the decision away from it.

Shipped, as usual, behind an organization setting — implemented across all three repos on
2026-09-11: the setting in mple-admin, forwarded by mple-frontend, honoured in
mple-nestjs.

## Other prompt work

- **Separate prompt for campaign calls** (Feb 2026) — a phone conversation and a browser
  roleplay need different instructions; sharing one prompt was making both worse.
- **Interruption handling instructions** added to the system prompt (Feb 2026),
  complementing the code-level VAD tuning.
- **Ideal-conversation following** for Vertex roleplay (March 2026) — steering the model
  toward an admin-authored reference conversation without reading it out verbatim.
- **Accent instructions** injected per organization and per campaign; SSML applied for
  Google voices (May 2026); a dedicated `pronunciation-mapper.ts` for brand and drug names
  that TTS mangles.
- **Removing an LLM call.** March 2026: "unnecessary llm call for translation hint
  removed" — a whole round-trip deleted from the hot path. April 2026: "old llm call for
  answer enhancement commented". Latency work is often deletion.
- **Medical disclaimer suppression** (MPLEAI-1900) — the model was appending "consult a
  doctor" disclaimers inside pharma roleplays where the *user is* the medical
  professional.
- **Custom behaviour for roleplay** (Aug 2026) — per-organization prompt extensions.

## RAG and embeddings

- "logic to use cached embeddings" (Feb 2026) and "bot was not using embeddings" (Feb
  2026) — the knowledge-base retrieval path was silently not being consulted, which is the
  worst kind of RAG bug because the model still answers, just worse.
- "url as kb in vertex rag" (July 2026, `mple-result-processing`) — extended the knowledge
  base ingestion to accept URLs as sources alongside uploaded documents, using Vertex AI
  RAG.
- `src/agentic-query`, `src/chatwithdata`, `src/chatwithdata-v2`, `src/faqs` and
  `src/memories` are the supporting modules.
