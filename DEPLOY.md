# Deploying

Three pieces, deployed to three places:

| Piece | Goes to | Why there |
| --- | --- | --- |
| `avatar/` | **Modal** (Ditto, L40S) | Needs a CUDA GPU; scales to zero between visitors |
| `backend/` | **Google Cloud Run** (`dhruv-portfolio-518212`, us-east1) | Holds a WebSocket open per visitor; free tier, scales to zero |
| `frontend/` | **Vercel** | Static Next.js build, free tier is ample |

Everything is set up to cost nothing at portfolio traffic. What keeps it that
way is listed under [Staying free](#staying-free).

> **The gateway cannot go on Vercel.** It keeps a WebSocket open for the whole
> conversation and holds per-session state. Serverless functions cannot do
> either. This is the one architectural constraint that decides the hosting.

Order matters, because each step needs a URL from the one before it — and the
last step goes back and tells the gateway about the frontend.

---

## 1. Avatar (Modal)

Ditto animates one photo, `avatar/source/dhruv-beach-photo.png`, so there are
no weights to fetch into a volume and no avatar to prepare: the model and the
photo are baked into the image.

```bash
cd avatar
python3 -m venv .venv && ./.venv/bin/pip install modal
./.venv/bin/modal setup

modal secret create avatar-auth AVATAR_TOKEN=$(openssl rand -hex 24)

./.venv/bin/modal run    ditto_app.py::check_env     # image builds, GPU sees TensorRT
./.venv/bin/modal run    ditto_app.py::make_assets   # poster, frames.bin, idle.mp4 -> frontend/public/avatar
./.venv/bin/modal deploy ditto_app.py
```

Note the printed `https://<account>--portfolio-avatar-ditto-avatar-web.modal.run`.

### Tuning the face

```bash
cd avatar && ./.venv/bin/python tune.py     # opens http://127.0.0.1:8765
```

Every setting (framing, emotion mix, expression and head-motion strength, idle
sway, eyes, diffusion steps, stream quality) is in `avatar/ditto_config.json`.
The tuner renders previews on a separate Modal GPU with typed text, a mic
recording, an audio file or silence. It shows the realtime factor, which must
stay under 1.0 for live lip sync. **Apply to live site** saves the config,
re-renders the idle loop and poster, and redeploys the service. Redeploy the
frontend afterwards to ship the new idle loop and poster.

Ditto is never retrained: it animates the photo with pretrained weights, and
these settings apply at render time.

To change the photo, replace the PNG, move the two crops in the tuner, then
apply. The widget's assets and the service must come from the same photo.

`modal_app.py` is the previous MuseTalk service, kept for reference.

`modal app stop` **un-deploys** the app — it does not merely stop containers.
Always `modal deploy` again afterwards.

---

## 2. Gateway (Cloud Run)

Project `dhruv-portfolio-518212`, region `us-east1`, service
`portfolio-gateway`. Always pass `--project`: the gcloud default on this
machine is a work project.

One-time setup (already done):

- APIs: Cloud Run, Artifact Registry, Cloud Build, Secret Manager.
- Artifact Registry repo `portfolio` (us-east1) with a cleanup policy that
  keeps the two newest images, so storage stays under the free 0.5 GB.
- Bucket `gs://dhruv-portfolio-518212-build-staging` (us-east1) for build
  uploads, which deletes everything after a day.
- Service account `portfolio-gateway@dhruv-portfolio-518212.iam.gserviceaccount.com`,
  which can read exactly two secrets: `gemini-api-key` and `avatar-token`.
- A ₹100 budget alert on the project, at 1%, 50% and 100%.

Build and deploy:

```bash
cd backend
P=dhruv-portfolio-518212
IMG=us-east1-docker.pkg.dev/$P/portfolio/gateway:$(git rev-parse --short HEAD)

gcloud builds submit . --project $P --tag $IMG \
  --gcs-source-staging-dir=gs://$P-build-staging/source \
  --gcs-log-dir=gs://$P-build-staging/logs

gcloud run deploy portfolio-gateway --project $P --region us-east1 --image $IMG \
  --service-account portfolio-gateway@$P.iam.gserviceaccount.com --allow-unauthenticated \
  --port 8080 --cpu 1 --memory 512Mi --min-instances 0 --max-instances 1 \
  --concurrency 10 --timeout 900 --cpu-throttling --no-cpu-boost \
  --set-env-vars "NODE_ENV=production,FRONTEND_ORIGIN=<origins>,GEMINI_LIVE_MODEL=gemini-live-1,GEMINI_VOICE=Orus,AVATAR_ENDPOINT=<modal url>" \
  --set-secrets "GEMINI_API_KEY=gemini-api-key:latest,AVATAR_TOKEN=avatar-token:latest"
```

`backend/.gcloudignore` decides what the build uploads. Without it gcloud
falls back to `.gitignore`, which would upload `google.json`.

The flags that matter:

| Flag | Why |
| --- | --- |
| `--timeout 900` | The default is 300s, the same as the session cap, so sessions would be cut exactly at the limit |
| `--min-instances 0` | Nothing runs, or bills, between visitors. The first visitor after idle waits ~1s for startup |
| `--max-instances 1` | Hard cost ceiling; `MAX_CONCURRENT_SESSIONS` (3) is enforced in-process |
| `--cpu-throttling` | Bills only while a request (an open WebSocket) is active |
| `--no-cpu-boost` | Startup boost is billed CPU |

Change config without rebuilding:

```bash
gcloud run services update portfolio-gateway --project $P --region us-east1 \
  --update-env-vars "FRONTEND_ORIGIN=https://<site>,http://localhost:3000"
echo -n "<new key>" | gcloud secrets versions add gemini-api-key --project $P --data-file=-
```

Service URL: `https://portfolio-gateway-104994278673.us-east1.run.app`, so the
frontend's socket is `wss://portfolio-gateway-104994278673.us-east1.run.app/ws/browser`.

---

## Staying free

| Piece | Free because | What would cost money |
| --- | --- | --- |
| Gemini (`gemini-live-1`) | The key lives in `project-95ea4c6a-bc9f-4cf7-9a8`, which has **no billing account**, so it can only ever use the free tier | Enabling billing on that project. Note: free-tier conversations may be used by Google to improve its products |
| Cloud Run | 180k vCPU-s and 360k GiB-s a month free, about 50 hours of open conversations | Egress past 1 GiB a month to North America. Avatar video is ~22 MB per minute of agent speech, so ~45 minutes a month is free, then about $0.12/GB |
| Artifact Registry | Cleanup policy keeps it under 0.5 GB | Removing the policy |
| Cloud Build | Free daily build minutes on the default pool | — |
| Secret Manager | 2 secrets, within the 6 free versions | Adding many versions |
| Modal (Ditto) | Modal's monthly free credit. One L40S at most, stopped 60s after the last request: roughly 12-15 hours a month | Traffic beyond that. When credit runs out the avatar falls back to the idle loop; the conversation still works |

The knowledge-base search tool is off (`RAG_CORPUS_ID` unset): Vertex AI RAG
is not free. The agent answers from the system prompt alone.

---

## Older options

Railway and EC2 hosted the gateway before Cloud Run. Kept for reference; if an
EC2 instance is still running, stop it, because it is no longer used.

### Railway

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

### EC2

More control, and free if you are inside the AWS free-tier year — but you take
on two things a PaaS handles for you: **TLS** and **process supervision**.

### You need a domain

This is the part people get stuck on. The Vercel page is HTTPS, so the socket
must be `wss://`, and that needs a real certificate — which needs a hostname
you control. A `.vercel.app` subdomain cannot point at EC2.

Any of these work:

- a cheap domain (~$1-12/year), `A` record `api.yourdomain.com` -> Elastic IP
- a free DuckDNS subdomain, which Let's Encrypt will issue for
- an ALB with an ACM certificate, if you are already in AWS-land

### Instance

- **Region: `us-east-1`** — next to Modal, for the reason in "Where to put the
  gateway" below.
- **Type:** `t3.small` or `t4g.small`. `t3.micro` (1GB) runs the service fine
  but can OOM during `pnpm install`/`nest build`; add swap if you use it.
- **AMI:** Ubuntu 24.04 LTS
- **Elastic IP** attached, so the address survives a stop/start.
- **Security group inbound:** 80 and 443 from `0.0.0.0/0`, 22 from your IP only.
  Nothing needs to reach 8080 from outside — Caddy proxies to it on loopback.

### Provision

`deploy/setup-ec2.sh` does everything below in one pass and is safe to re-run
after a `git pull`:

```bash
cd /opt/portfolio/backend
sudo ./deploy/setup-ec2.sh <hostname>     # e.g. dhruv-agent.duckdns.org
```

It adds swap on small instances (a 1GB box OOM-kills `nest build`), installs
Node and Caddy, builds, writes the systemd unit and a Caddyfile for your
hostname, and creates an empty `/etc/portfolio-gateway.env` for you to fill in.

Doing it by hand instead:

```bash
# Node 22
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs git
sudo corepack enable

# Caddy
sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
  | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
  | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt-get update && sudo apt-get install -y caddy
```

### Deploy

```bash
sudo mkdir -p /opt/portfolio && sudo chown ubuntu:ubuntu /opt/portfolio
git clone https://github.com/dkotegaonkar/portfolio.git /opt/portfolio
cd /opt/portfolio/backend
pnpm install --frozen-lockfile
pnpm run build
pnpm prune --prod
```

Secrets go outside the checkout so a `git pull` cannot clobber them and the
repo cannot leak them:

```bash
sudo install -m 600 /dev/null /etc/portfolio-gateway.env
sudo nano /etc/portfolio-gateway.env
```

```
GEMINI_API_KEY=...
AVATAR_ENDPOINT=https://dhruvpkotegaonkar--portfolio-avatar-avatar-web.modal.run
AVATAR_TOKEN=...
FRONTEND_ORIGIN=https://<your-project>.vercel.app
NODE_ENV=production
PORT=8080
```

### Run it

```bash
sudo cp deploy/portfolio-gateway.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now portfolio-gateway
journalctl -u portfolio-gateway -f      # expect "API listening on :8080"

sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile           # set your real hostname
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Caddy issues the certificate on first request to the hostname. Verify from
your laptop, not the instance:

```bash
curl https://api.yourdomain.com/
```

Then use `wss://api.yourdomain.com/ws/browser` as `NEXT_PUBLIC_AGENT_WS_URL`.

### Updating later

```bash
cd /opt/portfolio && git pull
cd backend && pnpm install --frozen-lockfile && pnpm run build
sudo systemctl restart portfolio-gateway
```

---

## 3. Frontend (Vercel)

1. Import the same repo, **root directory `frontend`**. Next.js is detected.
2. Environment variables:

```
NEXT_PUBLIC_AGENT_WS_URL=wss://portfolio-gateway-104994278673.us-east1.run.app/ws/browser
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
internet. Set on Cloud Run, comma separated (see "Change config without
rebuilding" above):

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
