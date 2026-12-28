# AGENTS.md

Context for an AI coding agent (or a person) picking this project up. It
records how the system works today, how it is deployed, what was decided and
why, and the rules to follow. Read it fully before changing anything.
`DEPLOY.md` has step-by-step deploy commands; `README.md` is the public intro
(architecture, tech stack, diagram in `docs/architecture.svg`).

Last updated: 2026-12-28.

## What this is

Dhruv Kotegaonkar's portfolio site, <https://www.dhruvkotegaonkar.me>. Its
centrepiece is a live, talking avatar of Dhruv: visitors press "Talk to me",
speak, and an AI answers about his work in his own cloned voice, with a photo
of him lip-synced in real time.

## Architecture (live)

```
browser (Next.js on Vercel)
   │  default: WebRTC through the Cloudflare Realtime SFU
   │    mic track up; "voice" (audio) + "face" (VP8 video) tracks down;
   │    events over a server-sent event stream (POST /session)
   │  fallback (?rtc=ws): WebSocket /ws/browser (PCM up; voice + JPEG patches down)
   ▼
Cloud Run service "portfolio-gateway"  ── runs agent/ (Python, Pipecat)
   │
   ├─ Whisper STT ──────┐
   ├─ Maya cloned TTS ──┴─ Modal app "portfolio-voice-maya" (L4 GPU, avatar/voice_app.py)
   ├─ LLM: Groq qwen/qwen3.8-27b  →  fails over to Gemini 3.5 Flash Lite
   └─ Ditto lip sync ───── Modal app "portfolio-avatar-ditto" (L40S GPU, avatar/ditto_app.py)
                           WebRTC agent: one WebSocket /stream per conversation;
                           WebSocket agent: POST /generate per 0.4 s chunk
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
  `avatar-token` (also used as the voice app's token), `groq-api-key`,
  `cloudflare-app-id`, `cloudflare-api-token` (Cloudflare Realtime SFU app).
  Locally the same names are in `backend/.env` (`CLOUDFLARE_APP_ID`, `CLOUDFLARE_API_TOKEN`).
- Modal account `dhruvpkotegaonkar`; CLI at `avatar/.venv/bin/modal`.
- Gemini API key is free tier (project with billing off). Its quota is shared
  with real visitors: keep test sessions few.
- GitHub repo `dkotegaonkar/portfolio` (public). Push with the `dkotegaonkar`
  gh account: `GH_TOKEN=$(gh auth token -u dkotegaonkar) git -c credential.helper= -c credential.helper='!gh auth git-credential' push`.

### Current deploy state

- Live gateway revision: **`portfolio-gateway-00028-vat`** (tag `webrtc`), built from
  `main` (WebRTC via Cloudflare + the WebSocket fallback).
- Rollback to the previous Pipecat revision (WebSocket only; the site falls
  back by itself only with `?rtc=ws`, so also set Vercel
  `NEXT_PUBLIC_AGENT_TRANSPORT=websocket` and redeploy):
  ```
  gcloud run services update-traffic portfolio-gateway --project dhruv-portfolio-518212 --region us-east1 --to-tags pipecat=100
  ```
- Older rollback, to the NestJS + Gemini Live gateway (works as is,
  the voice app is backward compatible):
  ```
  gcloud run services update-traffic portfolio-gateway --project dhruv-portfolio-518212 --region us-east1 --to-revisions portfolio-gateway-00012-mxw=100
  ```
- Modal: `portfolio-voice-maya` (live), `portfolio-avatar-ditto` (live). The old
  MuseTalk app `portfolio-avatar` was stopped on 2026-12-28. Test apps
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
- `avatar.py`: Ditto client for the WebSocket transport. Sends 0.4 s audio
  chunks to `/generate`, a final flush at reply end, pushes video patches as
  urgent frames. Port of `backend/src/avatar/avatar.client.ts`.
- `cf_transport.py` (WebRTC): `CloudflareConnection` stands in for Pipecat's
  `SmallWebRTCConnection`, so `SmallWebRTCTransport` runs on top of it. The
  agent pushes "voice" + "face" and pulls the visitor's "mic", each direction
  its own aiortc peer connection. `FaceTrack` sends a frame every 40 ms from the
  start (Cloudflare leaves a track that never sent a packet out of the
  visitor's offer). Patches aioice to gather only the default-route address.
- `app.py` WebRTC endpoints: `POST /session` (SSE: first `{type:session,id}`,
  then the same JSON events as the WebSocket; closing it ends the agent),
  `POST /rtc/{id}/publish` (visitor's mic offer → answer),
  `POST /rtc/{id}/mic` (sent by the page once its mic is connected; only then
  does the agent pull it, else Cloudflare gives an empty track),
  `POST /rtc/{id}/subscribe` and `/subscribe/answer` (voice + face to visitor).
  The Cloudflare API token never reaches the browser.
- `avatar_rtc.py` (WebRTC): streams each reply's voice to Ditto over one
  WebSocket and sends `[frame k][40 ms of voice]` in order; frame k may hold its
  voice back until 2.2 s after that voice arrived from Maya (a reply starts
  ~1-1.5 s later, then plays in step), else it is skipped, never stalling the
  voice. Logs `Turn n: ... without video ... Ditto lag` per reply.
- `bot.py` `MicGate` mutes the visitor's mic while the agent speaks (no echo
  barge-in over WebRTC).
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
- `cpu=4`: pasting the face back and JPEG encoding run on the CPU; on Modal's
  default share Ditto drew only ~16-18 fps (needs 25). Now ~40 fps. Warm-up
  draws 5 s of voice-like sound (1 s of silence left the first reply slow).
- `/stream` WebSocket: text `{type:turn}` / `{type:end}`, binary PCM16 24 kHz in;
  binary `<HI turn,index>+JPEG` per frame and `{type:done}` out. Per-chunk
  `/generate` requests arrived late and out of order and froze the face.
- Request timeout 300 s on Ditto and the voice app (a stuck request is
  restarted, not billed for 15 min). Aborting a cut-off reply drains Ditto's
  internal queues (a plain join() could hang the container for good).
- Look is set in `avatar/ditto_config.json`; `avatar/tune.py` opens a browser
  tuner to preview and apply settings. Mouth/teeth settings were tuned.
- Returns only the changing face patch, composited client-side over a
  preloaded frame pack. 60 s scale-down, warm-up does a throwaway inference.
- `avatar/modal_app.py` is the old MuseTalk service (replaced by Ditto). Its
  Modal app `portfolio-avatar` is stopped; `modal deploy` would bring it back.

### Frontend (`frontend/`)
- Two views of the same content, chosen on first visit: `dev` (terminal /
  code-editor theme) and `pro` (clean professional layout); `lib/view.ts`.
- Agent clients: `lib/rtcClient.ts` (WebRTC, default; `?stats=1` logs Chrome's
  video stats every 2 s; puts voice and face in one stream so Chrome lip-syncs
  them) and `lib/agentClient.ts` + `lib/avatarSync.ts` (WebSocket, `?rtc=ws`;
  sync delay `NEXT_PUBLIC_AVATAR_SYNC_DELAY_MS`, 600). Chosen in
  `components/avatar/useAgent.ts`; the WebRTC face is a `<video>` in `AvatarStage`.
- `NEXT_PUBLIC_AGENT_WS_URL` (Vercel env) =
  `wss://portfolio-gateway-104994278673.us-east1.run.app/ws/browser`.
  Allowed origins are in the gateway's `FRONTEND_ORIGIN`.
- Resume PDF: `public/Dhruv_Kotegaonkar_CV.pdf` (published as is, by choice).
- Local: `cd frontend && pnpm install && pnpm dev`; set the WS URL in
  `frontend/.env.local` (gitignored). The HTTP base for WebRTC is derived
  from it. Testing WebRTC with the agent on a laptop far from Modal's US
  region (e.g. India) lags: Ditto's frames (~3 Mbps) cross the ocean. Test
  against a no-traffic Cloud Run tag instead.

## Decisions and why

- **Everything must stay free.** Cloud Run free tier, Vercel free, Modal's
  monthly free credit (GPUs scale to zero 60 s after a conversation, max 1
  container each), Groq and Gemini free tiers. Don't add paid services without
  asking. A ₹100 monthly budget alert exists on the GCP project.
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
- **WebRTC through Cloudflare's SFU, not Daily or direct WebRTC:** a Cloud Run
  container only has link-local IPv4 (169.254.x.x) and libwebrtc (Daily)
  refuses those, so Daily carried no media on Cloud Run (gen1, gen2, Direct VPC
  egress all tried). aiortc uses them and Cloud Run's NAT carries UDP out; an
  SFU means both sides only connect outwards. Cloudflare Realtime is free up to
  1,000 GB/month. Measured in Chrome via Cloud Run: 0 frames without a face,
  25 fps, no freezes, ~100 ms video buffering.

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

- `MAX_CONCURRENT` conversations share one Ditto container; a second visitor
  disturbs the first.

- Whisper can hallucinate a word ("you") on near-silence; add a filter if the
  avatar ever answers something nobody said.
- Ideas raised: phone calling to the agent; RAG over Dhruv's code/projects.
