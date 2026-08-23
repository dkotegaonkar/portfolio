# Deploying

Three pieces, deployed to three places:

| Piece | Goes to | Why there |
| --- | --- | --- |
| `avatar/` | **Modal** | Needs a CUDA GPU; scales to zero between visitors |
| `backend/` | **Railway / Render / Fly** | Holds a WebSocket open per visitor |
| `frontend/` | **Vercel** | Static Next.js build, free tier is ample |

> **The gateway cannot go on Vercel.** It keeps a WebSocket open for the whole
> conversation and holds per-session state. Serverless functions cannot do
> either. This is the one architectural constraint that decides the hosting.

Order matters, because each step needs a URL from the one before it — and the
last step goes back and tells the gateway about the frontend.

---

## 1. Avatar (Modal)

Already deployed if lip sync works locally. From scratch:

```bash
cd avatar
python3 -m venv .venv && ./.venv/bin/pip install modal
./.venv/bin/modal setup

modal secret create avatar-auth AVATAR_TOKEN=$(openssl rand -hex 24)

./.venv/bin/modal run   modal_app.py::fetch_weights          # ~10GB, once
./.venv/bin/modal run   modal_app.py::prepare_avatar --source-name <name>.mp4 --avatar-id <id>
./.venv/bin/modal run   modal_app.py::pack_avatar   --avatar-id <id>
./.venv/bin/modal deploy modal_app.py
```

Note the printed `https://<account>--portfolio-avatar-avatar-web.modal.run`.

**Do not skip `pack_avatar`.** Without the bundle, a serving container reads
thousands of frames one at a time off a network volume and takes ~16 minutes to
become useful instead of ~42 seconds.

`modal app stop` **un-deploys** the app — it does not merely stop containers.
Always `modal deploy` again afterwards.

---

## 2. Gateway (Railway)

Railway below; Render and Fly work the same way, all three build the
`backend/Dockerfile`.

1. New Project → Deploy from GitHub → pick `dkotegaonkar/portfolio`
2. **Root directory:** `backend`
3. **Region:** pick one near Modal (US East). See "Where to put the gateway".
4. Environment variables:

```
GEMINI_API_KEY=<your key>
AVATAR_ENDPOINT=https://<account>--portfolio-avatar-avatar-web.modal.run
AVATAR_TOKEN=<same value as the Modal secret>
FRONTEND_ORIGIN=http://localhost:3000        # corrected in step 4
NODE_ENV=production
```

Do **not** set `PORT` — the platform injects it and `main.ts` reads it.

5. Generate a public domain. Note it: `https://<app>.up.railway.app`.

Check it is alive:

```bash
curl https://<app>.up.railway.app/          # the Nest root route
```

---

## 3. Frontend (Vercel)

1. Import the same repo, **root directory `frontend`**. Next.js is detected.
2. Environment variables:

```
NEXT_PUBLIC_AGENT_WS_URL=wss://<app>.up.railway.app/ws/browser
NEXT_PUBLIC_SITE_URL=https://<your-domain>
NEXT_PUBLIC_AVATAR_DEBUG=0
```

**`wss://`, not `ws://`.** An HTTPS page cannot open an insecure WebSocket;
browsers block it as mixed content and the widget fails with no useful error.

**`NEXT_PUBLIC_*` values are baked in at build time.** Changing one in the
dashboard does nothing until you redeploy.

---

## 4. Point the gateway back at the frontend

The WebSocket upgrade is origin-checked, and CORS does not apply to WebSockets,
so this check is the only thing standing between your Gemini quota and the open
internet. Set on Railway, comma separated, then redeploy:

```
FRONTEND_ORIGIN=https://<your-domain>,https://<project>.vercel.app
```

Add preview domains only if you want previews to reach the live gateway.

---

## Where to put the gateway

The gateway sits between the browser and Modal, and the two legs behave
differently:

- **gateway → Modal** is many short HTTP requests, one per second of speech.
  It pays a full round trip each time, so distance hurts it badly. Measured
  from a laptop in India: ~2s of fixed cost per request.
- **gateway → browser** is one long-lived WebSocket. Distance costs latency
  once, not per chunk.

So put the gateway **near Modal**, not near yourself. That is what shrinks the
pre-reply gate.

What it does *not* fix is bandwidth: the ~78 KB/s of video still has to reach
the visitor. If a visitor's link is slower than the stream, lower
`AVATAR_PATCH_SCALE` (0.75 → 0.65) or `AVATAR_FPS` (10 → 8) as Modal
environment variables and redeploy.

---

## Cost and abuse

The widget is public, and every conversation spends Gemini quota and Modal GPU
time. The guards are server-side and enforced in `agent.config.ts`:

```
MAX_SESSION_SECONDS=300
IDLE_TIMEOUT_SECONDS=45
MAX_CONCURRENT_SESSIONS=3
```

Modal is capped at `max_containers=1`, so concurrent visitors queue rather than
multiplying GPU spend. If the site gets real traffic, that cap is the first
thing to raise — and the first thing to watch on the bill.

`CALLS_ENABLED=false` keeps the Twilio path off. Leave it off until the phone
path exists and is gated; a public "call me" button dials on your credit.

---

## Verifying

1. Open the site, click the avatar, allow the microphone.
2. **First connection takes ~40s** while the GPU container cold-starts. The
   widget shows "Warming up the avatar…". Subsequent visits within 5 minutes
   are instant.
3. The agent greets you; the mouth should move.

If the mouth does not move, the gateway logs say why:

| Log line | Meaning |
| --- | --- |
| `Lip sync DISABLED` | `AVATAR_ENDPOINT`/`AVATAR_TOKEN` unset |
| `Avatar warm failed: HTTP 404` | Modal app is not deployed — `modal deploy` |
| `Avatar warm failed: HTTP 401` | `AVATAR_TOKEN` does not match the Modal secret |
| `transport` climbing across a turn | Video exceeds the visitor's bandwidth |

Set `NEXT_PUBLIC_AVATAR_DEBUG=1` and redeploy for per-turn tracing in the
browser console. `turn end: audio Xs, video Ys` is the line that matters —
if `video` trails `audio`, frames are being dropped.
