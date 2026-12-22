# AGENTS.md

Context for an AI coding agent (or a person) picking this project up. It
records how the system works today, how it is deployed, what was decided and
why, and the rules to follow. Read it fully before changing anything.
`DEPLOY.md` has step-by-step deploy commands; `README.md` is the public intro.

Last updated: 2026-12-22.

## What this is

Dhruv Kotegaonkar's portfolio site, <https://www.dhruvkotegaonkar.me>. Its
centrepiece is a live, talking avatar of Dhruv: visitors press "Talk to me",
speak, and an AI answers about his work in his own cloned voice, with a photo
of him lip-synced in real time.

## Architecture (live)

```
browser (Next.js on Vercel)
   │  WebSocket /ws/browser  (mic PCM16 16 kHz up; voice + video patches down)
   ▼
Cloud Run service "portfolio-gateway"  ── runs agent/ (Python, Pipecat)
   │
   ├─ Whisper STT ──────┐
   ├─ Maya cloned TTS ──┴─ Modal app "portfolio-voice-maya" (L4 GPU, avatar/voice_app.py)
   ├─ LLM: Groq qwen/qwen3.8-27b  →  fails over to Gemini 3.5 Flash Lite
   └─ Ditto lip sync ───── Modal app "portfolio-avatar-ditto" (L40S GPU, avatar/ditto_app.py)
```

Pipeline per conversation (`agent/bot.py`):
`mic → Whisper → Silero VAD + smart-turn → LLM → Maya TTS → Ditto → browser`

| Folder | What | Where it runs |
| --- | --- | --- |
| `frontend/` | Next.js 16 / React 19 site, static | Vercel (auto-deploys `main`) |
| `agent/` | **Live** voice agent, Python + Pipecat 1.19 | Cloud Run `portfolio-gateway` |
| `backend/` | **Previous** agent, NestJS + Gemini Live (kept for rollback) | Cloud Run, old revision |
| `avatar/` | GPU services: Ditto lip sync, Maya voice + Whisper | Modal |
| `knowledge-base/` | Markdown notes on Dhruv's work (not used by the live agent) | — |

### Cloud and accounts

- GCP project **`dhruv-portfolio-518212`**, region `us-east1`. Always pass
  `--project dhruv-portfolio-518212`: the machine's gcloud default is a work
  project that must never be used for this.
- Cloud Builds need `--gcs-source-staging-dir=gs://dhruv-portfolio-518212-build-staging/source --gcs-log-dir=gs://dhruv-portfolio-518212-build-staging/logs` (otherwise 403).
- Images: `us-east1-docker.pkg.dev/dhruv-portfolio-518212/portfolio/{gateway,agent}:<tag>`.
- Secrets are in Secret Manager and mounted as env: `gemini-api-key`,
  `avatar-token` (also used as the voice app's token), `groq-api-key`.
- Modal account `dhruvpkotegaonkar`; CLI at `avatar/.venv/bin/modal`.
- Gemini API key is free tier (project with billing off). Its quota is shared
  with real visitors: keep test sessions few.
- GitHub repo `dkotegaonkar/portfolio` (public). Push with the `dkotegaonkar`
  gh account: `GH_TOKEN=$(gh auth token -u dkotegaonkar) git -c credential.helper= -c credential.helper='!gh auth git-credential' push`.

### Current deploy state

- Live gateway revision: **`portfolio-gateway-00015-teb`** (tag `pipecat`),
  built from the `pipecat-agent` branch (commit `c200654`), which is merged
  into `main`.
- **Rollback** to the previous NestJS + Gemini Live gateway (works as is,
  the voice app is backward compatible):
  ```
  gcloud run services update-traffic portfolio-gateway --project dhruv-portfolio-518212 --region us-east1 --to-revisions portfolio-gateway-00012-mxw=100
  ```
- Modal: `portfolio-voice-maya` (live), `portfolio-avatar-ditto` (live). Test apps
  (`portfolio-voice-dev`) are stopped; Cloud Run test service `portfolio-agent` deleted.
- Voice sample: `/ref.wav` in Modal volume `portfolio-voice` (from the user's
  `voice-preview.mp3`, 9.7 s); `REF_TEXT` in avatar/voice_app.py is its exact transcript.

## How the pieces work

### Browser wire protocol (must stay compatible)
- Up: binary PCM16 LE mono 16 kHz; JSON `{type:'interrupt'}` (ignored now).
- Down, binary: `0x01` audio `[tag][u32 sampleOffset][PCM16 24 kHz]`;
  `0x02` video `[tag][u8 turn][u32 offset][u16 cycleIdx][u16 x,y,w,h][JPEG]`.
- Down, JSON: `preparing`, `ready`, `state {speaking|listening, turn}`,
  `transcript {role,text}`, `error {message}`, `closed {reason}`.
- `sampleOffset` restarts at 0 each reply ("turn"). The browser schedules audio
  and video on one clock, holds video until its offset plays and drops late
  frames; it mutes the mic while `speaking` (no barge-in).
- Implemented in `agent/protocol.py`; the old one in `backend/src/gateway/browser.gateway.ts`.

### Agent (`agent/`)
- `bot.py`: pipeline, session lifecycle (preparing → warm both GPUs in
  parallel → ready → greeting), 300 s max / 45 s idle limits, LLM failover
  (`FailoverOnAnyError` + `retry_on_failover`), ends with a "busy" message
  only if Gemini also fails.
- `speech.py`: `WhisperSTT` (POST `/transcribe`), `MayaTTS` (POST `/speak`,
  per-reply language via `language.py`). Turns `<short pause>` / `<long pause>`
  into silence, passes `[laughs]`, `[sighs]` (and `[chuckles]` → `[laughs]`) to
  Maya, drops any other tag.
- `avatar.py`: Ditto client. Sends 0.4 s audio chunks to `/generate`, a final
  flush at reply end, pushes video patches as urgent frames. Port of
  `backend/src/avatar/avatar.client.ts`.
- `persona.py`: system prompt. Facts from Dhruv's resume plus a "How you
  speak" section: spoken style, pause/sound tags, numbers as words, no dots
  inside names ("Mple", "Next JS") because the sentence splitter cuts there,
  Whisper mishearings ("Mplay" = Mple).
- Transport sends audio unpaced (`audio_out_skip_pacing=True`) like the old
  gateway; the browser buffers it.
- Groq free tier refuses requests that may exceed 1,000 output tokens, hence
  `max_completion_tokens=400`. Qwen needs `reasoning_effort="none"` or it
  streams `<think>` text.
- Local run: `cd agent && uvicorn app:app --port 8090 --env-file ../backend/.env`
  (Python 3.13, `pip install -r requirements.txt`).

### Voice app (`avatar/voice_app.py`, Modal, L4)
- Maya 2 Native TTS with a cloned voice from Dhruv's recording, stored only in
  the Modal volume `portfolio-voice` as `/ref.wav` (never in git). Speed via
  WSOLA, default 1.05. Inline sound tags work best-effort; no pause tags.
- Whisper large-v3-turbo for STT, language limited to English + Indian languages.
- GPU memory snapshot: restores in ~11–17 s instead of an 86 s cold start. After
  a deploy, call `/warm` once yourself (first snapshot build takes ~80–110 s).
- Routes need header `x-avatar-token`: `/warm`, `/speak`, `/transcribe`.

### Ditto (`avatar/ditto_app.py`, Modal, L40S)
- Animates one photo (`avatar/source/`), no training. One container, one
  stream at a time: two simultaneous conversations disturb each other.
- Look is set in `avatar/ditto_config.json`; `avatar/tune.py` opens a browser
  tuner to preview and apply settings. Mouth/teeth settings were tuned.
- Returns only the changing face patch, composited client-side over a
  preloaded frame pack. 60 s scale-down, warm-up does a throwaway inference.
- `avatar/modal_app.py` is the old MuseTalk service (replaced by Ditto).

### Frontend (`frontend/`)
- Two views of the same content, chosen on first visit: `dev` (terminal /
  code-editor theme) and `pro` (clean professional layout); `lib/view.ts`.
- Agent client: `lib/agentClient.ts`, `components/avatar/useAgent.ts`,
  `lib/avatarSync.ts`. Sync delay `NEXT_PUBLIC_AVATAR_SYNC_DELAY_MS` (600).
- `NEXT_PUBLIC_AGENT_WS_URL` (Vercel env) =
  `wss://portfolio-gateway-104994278673.us-east1.run.app/ws/browser`.
  Allowed origins are in the gateway's `FRONTEND_ORIGIN`.
- Resume PDF: `public/Dhruv_Kotegaonkar_CV.pdf` (published as is, by choice).
- Local: `cd frontend && pnpm install && pnpm dev`; set the WS URL in
  `frontend/.env.local` (gitignored).

## Decisions and why

- **Everything must stay free.** Cloud Run free tier, Vercel free, Modal's
  monthly free credit (GPUs scale to zero 60 s after a conversation, max 1
  container each), Groq and Gemini free tiers. Don't add paid services without
  asking. A $1 budget alert exists on the GCP project.
- **Pipecat STT → LLM → TTS replaced Gemini Live** so the reply could use the
  cloned voice with natural pacing. Gemini Live's text arrived at speaking pace,
  which caused pauses and a frozen mouth.
- **Groq first, Gemini backup:** Gemini's free tier was often slow (up to 12 s)
  or returned 503. Groq's Qwen started replying in ~0.5 s and handled Hinglish
  best of the models available on the account (`gpt-oss-120b`, `gpt-oss-20b`,
  `qwen3.8-27b`).
- **Gemini 3.8 Flash TTS style** (whole-turn style metadata, inline pause and
  vocal tags) was researched. It can't use the cloned voice, so its ideas were
  moved into the prompt and `speech.py` instead.
- **Knowledge-base search was dropped** (Vertex RAG isn't free); the agent
  answers from the persona prompt.
- Measured on Cloud Run: question end → first word 1.3–1.9 s; 4–6 late video
  frames per ~400 (previous gateway: 2.4 s, 19/810).

## Rules

- Never commit secrets. They live in `backend/.env` (gitignored) and Secret
  Manager. The repo is public. Voice recordings (`avatar/ref.wav`, `*.m4a`)
  stay out of git.
- The agent must never say Dhruv's phone number or salary, must say yes if
  asked whether it is an AI, and must not guess facts.
- Don't copy code from Dhruv's employer's private repositories.
- Commit or push only when asked. Before switching live traffic, deploy a
  no-traffic tagged revision (`--no-traffic --tag <name>`), test it, then move
  traffic, and keep the previous revision for rollback.
- Test sparingly: each test conversation uses the shared free LLM quota and
  the single Ditto stream.

## Open items

- Whisper can hallucinate a word ("you") on near-silence; add a filter if the
  avatar ever answers something nobody said.
- Ideas raised: phone calling to the agent; RAG over Dhruv's code/projects.
