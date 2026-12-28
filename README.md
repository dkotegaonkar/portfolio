# Portfolio — talk to an AI version of me

Source for [dhruvkotegaonkar.me](https://www.dhruvkotegaonkar.me). The site's
centrepiece is a live avatar: press **Talk to me**, ask a question out loud,
and an AI answers about my work in my own cloned voice while a photo of me
lip-syncs to it in real time. It understands and answers in English, Hindi,
Marathi and other Indian languages.

Everything runs on free tiers and a monthly GPU credit.

- [Architecture at a glance](#architecture-at-a-glance)
- [Tech stack](#tech-stack)
- [What happens in one conversation](#what-happens-in-one-conversation)
- [Components](#components)
- [Keeping voice and face in sync](#keeping-voice-and-face-in-sync)
- [Why WebRTC goes through Cloudflare](#why-webrtc-goes-through-cloudflare)
- [Services and cost](#services-and-cost)
- [Performance](#performance)
- [Repository layout](#repository-layout)
- [Running it locally](#running-it-locally)
- [Configuration](#configuration)
- [Deploying](#deploying)
- [History](#history)

## Architecture at a glance

![Architecture: browser, Cloudflare Realtime SFU, Pipecat agent on Cloud Run, Whisper and Maya on a Modal L4, Groq with Gemini backup, Ditto on a Modal L40S](docs/architecture.svg)

Red lines carry live audio and video over WebRTC; blue lines are the calls the
agent makes on each turn; dashed lines are backup or setup paths. The same
flow as a Mermaid chart:

```mermaid
flowchart LR
    subgraph Browser["Visitor's browser"]
        MIC[Microphone]
        VID["&lt;video&gt;: voice + face"]
    end

    VERCEL["Vercel<br/>Next.js site"] -- page + JS --> Browser

    subgraph CF["Cloudflare Realtime SFU"]
        TMIC[(mic track)]
        TOUT[(voice + face tracks)]
    end

    subgraph RUN["Google Cloud Run · portfolio-gateway · Python"]
        APP["app.py (FastAPI)<br/>/session SSE · /rtc/* signalling"]
        subgraph PIPE["Pipecat pipeline, one per conversation"]
            VAD[Silero VAD] --> STT[WhisperSTT] --> LLM["LLM switcher"] --> TTS[MayaTTS] --> AV[DittoAvatarRTC] --> OUT["voice track + FaceTrack<br/>Opus · VP8 25 fps"]
        end
    end

    subgraph VOICE["Modal · portfolio-voice-maya · 1× L4"]
        WH["Whisper large-v3-turbo"]
        MAYA["Maya2 voice clone"]
    end
    GROQ["Groq<br/>qwen3.8-27b"]
    GEM["Gemini<br/>3.5 Flash Lite"]
    DITTO["Modal · portfolio-avatar-ditto<br/>Ditto lip sync · 1× L40S"]
    SM[Secret Manager]

    MIC == WebRTC ==> TMIC == WebRTC ==> VAD
    OUT == WebRTC ==> TOUT == WebRTC ==> VID
    Browser -- "HTTPS: session, SDP, events" --> APP
    APP -- "Cloudflare API" --> CF
    STT -- "WAV → text" --> WH
    LLM -- first --> GROQ
    LLM -. "on any error" .-> GEM
    TTS -- "text → PCM 24 kHz" --> MAYA
    AV -- "WebSocket: audio in, JPEG frames out" --> DITTO
    SM -. "keys at boot" .-> RUN
```

The thick lines carry live audio and video over WebRTC. The thin lines are
HTTPS or WebSocket calls the agent makes on each turn.

In one line:
`mic → Cloudflare → Silero VAD → Whisper → Groq (Gemini backup) → Maya → Ditto → Cloudflare → browser`

## Tech stack

| Layer | Technology | Used for |
| --- | --- | --- |
| **Website** | Next.js 16 (App Router), React 19, TypeScript | The site, statically prerendered |
| | Tailwind CSS | Styling of both views (dev and pro) |
| | WebRTC (`RTCPeerConnection`), server-sent events | Live voice and face; session events |
| | Web Audio, AudioWorklet | Mic capture and playback for the WebSocket fallback |
| | Vercel | Hosting, auto-deploy from `main` |
| **Real-time transport** | Cloudflare Realtime SFU | Relays the WebRTC tracks between browser and agent |
| | Cloudflare STUN (`stun.cloudflare.com`) | Finds the browser's public address |
| | Opus (audio), VP8 (video) | Codecs for voice and the 25 fps face |
| **Agent** | Python 3.13, FastAPI, Uvicorn | HTTP, SSE and WebSocket endpoints |
| | Pipecat 1.19 | Voice-agent pipeline: VAD, STT, LLM, TTS, transports |
| | aiortc, aioice | WebRTC in Python (Cloud Run's link-local address works with it) |
| | Silero VAD, smart-turn v3 | Detecting when the visitor has finished speaking |
| | aiohttp | Calls to the GPU services, Ditto's WebSocket |
| | Docker, Google Cloud Run | Container, hosting (us-east1) |
| **Language models** | Groq — `qwen/qwen3.8-27b` | Main model: first token in ~0.5 s |
| | Google Gemini API — `gemini-3.5-flash-lite` | Automatic backup when Groq fails |
| **Speech** | OpenAI Whisper large-v3-turbo (Hugging Face Transformers, PyTorch) | Speech-to-text, English and Indian languages |
| | Maya2 Native | Text-to-speech with my cloned voice, in many languages |
| **Avatar** | Ditto (Ant Group's talking-head model) | Animates one photo to match the voice |
| | JPEG frames over WebSocket → VP8 | Frames from the GPU to the agent, then to the browser |
| **GPU hosting** | Modal (serverless GPUs) | NVIDIA L4 for speech, NVIDIA L40S for Ditto; scale to zero, GPU memory snapshots |
| **Cloud and ops** | Google Secret Manager | API keys, mounted into Cloud Run |
| | Cloud Build, Artifact Registry | Building and storing the agent image |
| | Cloud Billing budgets | Spending alert |
| | GitHub, GitHub Actions | Source and frontend CI |

## What happens in one conversation

1. **The page loads from Vercel.** The visitor presses *Talk to me* and the
   browser asks for the microphone.
2. **The browser opens `POST /session`** on Cloud Run. The response stays open
   as a server-sent event stream: the first event is the session id, then
   status (`preparing`, `ready`, `state`), transcripts and errors. Cloud Run
   starts a Pipecat pipeline for this visitor and warms the voice and Ditto
   GPUs on Modal in parallel. From a cold start that takes about 10–15 s,
   because both containers restore from snapshots.
3. **The microphone is published.** The browser sends its WebRTC offer to
   `POST /rtc/{id}/publish`. Cloud Run creates a session in Cloudflare's SFU
   with its own API token, which never reaches the browser, and returns the
   answer. Once the browser's connection is up, it calls `POST /rtc/{id}/mic`,
   and only then does the agent pull the mic track. If the agent pulls it
   earlier, Cloudflare hands over an empty track.
4. **The browser subscribes** to the agent's `voice` and `face` tracks through
   `POST /rtc/{id}/subscribe` and `/subscribe/answer`. The client rewrites the
   SDP so both tracks belong to one media stream, which makes Chrome keep the
   lips in step with the voice.
5. **The agent greets the visitor**, and then each turn runs:
   - Silero VAD and Pipecat's smart-turn model hear the visitor finish their
     sentence, and the visitor's mic is
     muted while the agent speaks, so the agent never hears itself.
   - Whisper on Modal turns the utterance into text and detects its language.
   - Groq writes the reply as a stream. If Groq errors (a rate limit, a 503),
     Gemini answers the same question instead.
   - Maya speaks each sentence in my cloned voice, in the visitor's language.
   - The voice streams to Ditto over one WebSocket, and face frames come back.
   - Cloud Run sends the voice (Opus) and the face (VP8, 25 fps) through
     Cloudflare to the browser.
6. **The conversation ends** after 5 minutes, after 45 s of silence, or when no
   mic packets arrive for 8 s (the visitor closed the tab). Both Modal
   containers shut down 60 s later.

If WebRTC isn't wanted, `?rtc=ws` switches the site to the older WebSocket
transport (`/ws/browser`), which runs the same pipeline (see
[History](#history)).

## Components

### Frontend — `frontend/` (Vercel)

- Next.js 16, React 19, TypeScript, Tailwind. Statically prerendered.
- Two views of the same content, chosen on the first visit: **dev** (a
  terminal / code-editor look) and **pro** (a clean professional layout).
  See `lib/view.ts`.
- `lib/rtcClient.ts` is the WebRTC client: two peer connections (push the mic,
  pull voice + face), STUN at `stun.cloudflare.com`, the SSE event stream, and
  `?stats=1` to log Chrome's video stats every 2 s.
- `lib/agentClient.ts` and `lib/avatarSync.ts` form the WebSocket fallback
  client, which schedules audio and JPEG face patches on one clock.
- `components/avatar/` holds the avatar stage: a looping idle video while the
  agent listens, the live `<video>` while it speaks.

### Agent — `agent/` (Cloud Run)

Python 3.13, [Pipecat](https://github.com/pipecat-ai/pipecat) 1.19 and aiortc,
in one container (`portfolio-gateway`, us-east1, 1 CPU, 1 GiB, at most one
instance).

| File | Role |
| --- | --- |
| `app.py` | FastAPI app: `/session` (SSE), `/rtc/*` signalling, `/ws/browser` fallback, origin checks, session cleanup |
| `bot.py` | Builds the pipeline; session lifecycle (warm GPUs → ready → greeting); time, idle and mic-gone limits; LLM failover; `MicGate` |
| `speech.py` | `WhisperSTT` (POST `/transcribe`) and `MayaTTS` (POST `/speak`, streamed). Turns `<short pause>` / `<long pause>` into silence, passes `[laughs]` / `[sighs]` to Maya |
| `language.py` | Picks each sentence's language for Maya: by script, and Hindi vs. Marathi by common words |
| `persona.py` | The system prompt: facts about me and a "how you speak" section written for the ear |
| `cf_transport.py` | Runs Pipecat's `SmallWebRTCTransport` on Cloudflare's SFU: Cloudflare API client, push and pull peer connections, the 25 fps `FaceTrack` |
| `avatar_rtc.py` | Streams each reply's voice to Ditto and sends voice and face out in step |
| `avatar.py`, `protocol.py` | The WebSocket transport's Ditto client and wire format |

**The language model:** Groq's `qwen/qwen3.8-27b` answers first. It starts
replying in about half a second and handles Hinglish well. Pipecat's
`LLMSwitcher` with a custom `FailoverOnAnyError` strategy and
`retry_on_failover` hands the same question to Gemini 3.5 Flash Lite whenever
Groq fails, so the visitor never hears an error unless both fail.

### GPU services — `avatar/` (Modal)

| App | GPU | What it does |
| --- | --- | --- |
| `portfolio-voice-maya` (`voice_app.py`) | 1× NVIDIA L4 (24 GB) | **Whisper large-v3-turbo** speech-to-text, limited to English and Indian languages. **Maya2** text-to-speech with a voice cloned from a short recording of me, streamed as PCM16 at 24 kHz, 5% faster than recorded. A GPU memory snapshot cuts its start from ~86 s to ~11–17 s. |
| `portfolio-avatar-ditto` (`ditto_app.py`) | 1× NVIDIA L40S (48 GB), 4 CPU cores | **Ditto** animates one photo to match the voice: no training per person. A WebSocket `/stream` per conversation takes PCM in and returns numbered JPEG frames. Draws about 40 frames/s. |

Both apps keep at most one container, shut down 60 s after the last request,
cap a request at 300 s, and accept only calls that carry the shared
`x-avatar-token` header. `avatar/tune.py` opens a browser tool to preview and
tune Ditto's look (mouth opening, teeth, head motion), saved in
`avatar/ditto_config.json`.

## Keeping voice and face in sync

Ditto needs time to draw a face for audio it has just received, so the face
always trails the voice it is given. `avatar_rtc.py` handles that on the
server, before anything reaches the network:

- Maya's audio is forwarded to Ditto as it arrives, and each frame comes back
  numbered. Frame *k* belongs to the 40 ms of voice starting at *k* × 40 ms.
- The agent sends out **frame *k* together with its 40 ms of voice**, in
  order. It holds a frame's voice back until the frame arrives, for at most
  2.2 s after that voice came from Maya. If the frame is later than that, it
  is skipped and the voice goes out anyway: the voice never stalls.
- So a reply starts about 1–1.5 s after Maya begins speaking, then plays with
  the mouth matching every syllable.
- `FaceTrack` sends a frame every 40 ms from the moment the connection opens,
  repeating the last one when nothing new has arrived. Cloudflare leaves a
  track that has never sent a packet out of the visitor's offer.
- In the browser, voice and face arrive as one media stream, so Chrome's own
  lip-sync keeps them aligned after the network.

## Why WebRTC goes through Cloudflare

WebRTC normally connects the two ends directly over UDP. That doesn't work on
Cloud Run:

- A Cloud Run container has no public address and accepts no inbound UDP.
  It only sees a link-local IPv4 address (169.254.x.x).
- libwebrtc (used by Daily and browsers) refuses link-local addresses, so a
  Daily-based agent on Cloud Run connected but carried no media. Gen1, gen2
  and Direct VPC egress were all tried.
- aiortc does accept the link-local address, and Cloud Run's NAT carries its
  outbound UDP.

So both sides dial **out** to a Selective Forwarding Unit (SFU), which
forwards the tracks. Cloudflare Realtime is free up to 1,000 GB a month and
runs in Cloudflare's network close to each visitor. Each side pushes its own
tracks and pulls the other's. The agent uses only the default-route address
(a small patch to aioice), so connection setup doesn't wait on interfaces that
can't reach anything.

The visitor's leg is UDP, and only a STUN server is configured, never TURN
over TCP. So a lost packet is concealed or skipped instead of holding up the
audio behind it.

## Services and cost

| Service | Role | Plan |
| --- | --- | --- |
| Vercel | Hosts the website | Free |
| Cloudflare Realtime SFU | Relays WebRTC audio and video; STUN | Free up to 1,000 GB / month |
| Google Cloud Run | Runs the agent | Free tier |
| Secret Manager, Cloud Build, Artifact Registry | Keys; building and storing the agent image | Free tier |
| Cloud Billing budget | Alert at ₹100 a month | Free |
| Modal (`portfolio-voice-maya`) | Whisper + Maya on an L4 | ~$0.015 per minute of talk |
| Modal (`portfolio-avatar-ditto`) | Ditto on an L40S | ~$0.038 per minute of talk |
| Groq | Main language model | Free tier |
| Google Gemini API | Backup language model | Free tier |

The GPUs are the only real cost, and they come out of Modal's $30 monthly
credit: about **$0.053 per minute** of conversation, plus about $0.065 per
conversation for start-up and the 60 s before shut-down. That's roughly
130 three-minute conversations a month. Nothing runs while nobody is talking.

## Performance

Measured through Cloud Run:

| | |
| --- | --- |
| End of the visitor's question → first word | 1.3–1.9 s |
| Face video | 25 fps, no freezes, ~100 ms of browser buffering |
| Frames sent without a face | 0 in test conversations |
| First conversation after idle | ~10–15 s to warm both GPUs |
| Ditto drawing speed | ~40 frames/s (needs 25) |

## Repository layout

```
portfolio/
├── frontend/         Next.js 16 site                                → Vercel
├── agent/            Live voice agent: Python, Pipecat, aiortc     → Cloud Run
├── avatar/           GPU services: Ditto, Whisper + Maya           → Modal
│   ├── ditto_app.py      lip sync (L40S)
│   ├── voice_app.py      speech-to-text + cloned voice (L4)
│   ├── tune.py           browser tool to tune Ditto's look
│   └── source/           the photo Ditto animates
├── backend/          Previous agent: NestJS + Gemini Live (kept for rollback)
├── AGENTS.md         Detailed working notes: decisions, deploy state, rules
└── DEPLOY.md         Step-by-step deploy commands
```

## Running it locally

**Prerequisites:** Node 20+ and pnpm, Python 3.13, a Modal account with both
apps deployed, and keys for Groq, Gemini and a Cloudflare Realtime app.

```bash
# GPU services (once; they then start on demand)
cd avatar
python -m venv .venv && .venv/bin/pip install modal
.venv/bin/modal deploy voice_app.py
.venv/bin/modal deploy ditto_app.py

# Agent, on http://localhost:8090
cd agent
python -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app:app --port 8090 --env-file ../backend/.env

# Website, on http://localhost:3000
cd frontend
pnpm install
echo 'NEXT_PUBLIC_AGENT_WS_URL=ws://localhost:8090/ws/browser' > .env.local
pnpm dev
```

The WebRTC client derives its HTTP address from `NEXT_PUBLIC_AGENT_WS_URL`.
With `FRONTEND_ORIGIN` unset, the agent accepts `http://localhost:3000`.

Running the agent far from Modal's US region (for example from India) makes
the face lag. Ditto's frames (~3 Mbps) then cross an ocean before reaching the
agent. Test against a no-traffic Cloud Run revision instead (see `DEPLOY.md`).

## Configuration

The agent reads these from the environment. Locally they live in
`backend/.env` (gitignored); in production they come from Secret Manager.
Never commit them.

| Variable | Purpose |
| --- | --- |
| `GROQ_API_KEY` | Main language model |
| `GEMINI_API_KEY` | Backup language model |
| `CLOUDFLARE_APP_ID`, `CLOUDFLARE_API_TOKEN` | Cloudflare Realtime SFU app |
| `VOICE_ENDPOINT` | URL of the Modal voice app |
| `AVATAR_ENDPOINT` | URL of the Modal Ditto app |
| `AVATAR_TOKEN` | Shared token for both Modal apps (`x-avatar-token`) |
| `FRONTEND_ORIGIN` | Comma-separated origins allowed to start a session (default `http://localhost:3000`) |
| `GROQ_MODEL`, `LLM_MODEL` | Override the Groq and Gemini models |
| `MAX_SESSION_SECONDS`, `IDLE_TIMEOUT_SECONDS` | Conversation limits (300, 45) |
| `VOICE_SPEED`, `LOG_LEVEL` | Optional: Maya's speed override, log detail |

On Vercel, the website needs `NEXT_PUBLIC_AGENT_WS_URL` (the agent's
`wss://…/ws/browser` URL). `NEXT_PUBLIC_AGENT_TRANSPORT=websocket` forces the
WebSocket transport for every visitor.

## Deploying

- **Website:** push to `main`; Vercel builds and deploys it.
- **Agent:** build the image with Cloud Build, deploy it to Cloud Run as a
  tagged revision with no traffic, test it on its tag URL, then move traffic
  to it. Keep the previous revision for rollback.
- **GPU services:** `modal deploy` from `avatar/`. After deploying the voice
  app, call `/warm` once so its first GPU snapshot is built.

Full commands are in [DEPLOY.md](DEPLOY.md); [AGENTS.md](AGENTS.md) has the
current deploy state and rollback commands.

## History

1. **NestJS + Gemini Live** (`backend/`): one speech-to-speech model with a
   preset voice, audio and JPEG face patches over a WebSocket. Gemini Live's
   text arrived at speaking pace, which caused pauses and a frozen mouth, and
   it couldn't use a cloned voice.
2. **Pipecat, over a WebSocket:** separate speech-to-text, language model and
   cloned-voice text-to-speech, with Groq first and Gemini as backup. Faster
   replies and my own voice.
3. **Pipecat, over WebRTC through Cloudflare** (live): the browser gets real
   audio and video tracks with WebRTC's jitter buffering and loss handling,
   and a smooth 25 fps face.
