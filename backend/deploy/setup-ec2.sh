#!/usr/bin/env bash
#
# Provision an Ubuntu EC2 instance to serve the gateway.
#
#   sudo ./setup-ec2.sh <hostname>
#   sudo ./setup-ec2.sh dhruv-agent.duckdns.org
#
# Assumes the repo is already cloned to /opt/portfolio (see DEPLOY.md — a
# private repo needs a deploy key first, which cannot be automated from here).
#
# Idempotent: safe to re-run after a `git pull` to rebuild and restart.

set -euo pipefail

HOSTNAME="${1:-}"
APP_DIR=/opt/portfolio/backend
ENV_FILE=/etc/portfolio-gateway.env

if [[ -z "$HOSTNAME" ]]; then
  echo "usage: sudo $0 <hostname>            e.g. dhruv-agent.duckdns.org" >&2
  exit 1
fi
if [[ $EUID -ne 0 ]]; then
  echo "run with sudo" >&2
  exit 1
fi
if [[ ! -d "$APP_DIR" ]]; then
  echo "error: $APP_DIR not found — clone the repo to /opt/portfolio first" >&2
  exit 1
fi

echo "==> Swap"
# nest build peaks well above what a 1GB instance has free, and the OOM killer
# takes the build with it. Cheap insurance; skipped when there is real memory.
TOTAL_MB=$(free -m | awk '/^Mem:/{print $2}')
if [[ "$TOTAL_MB" -lt 1900 && ! -f /swapfile ]]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo "    added 2G swap (instance has ${TOTAL_MB}MB RAM)"
else
  echo "    not needed (${TOTAL_MB}MB RAM)"
fi

echo "==> Node"
node_major() { command -v node >/dev/null && node -v | cut -c2- | cut -d. -f1 || echo 0; }

if [[ "$(node_major)" -lt 20 ]]; then
  # Prefer the distribution's own package. NodeSource publishes per release
  # codename and lags new Ubuntu versions, so on a recent release its repo may
  # not exist yet — while the distro itself already ships a current Node.
  apt-get update
  apt-get install -y nodejs npm || true
fi

if [[ "$(node_major)" -lt 20 ]]; then
  echo "    distro node is $(node_major), falling back to NodeSource"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

if [[ "$(node_major)" -lt 20 ]]; then
  echo "error: could not install node >= 20 (got $(node_major))" >&2
  exit 1
fi
echo "    node $(node -v)"

# pnpm via corepack where available; corepack is deprecated and absent from
# some builds, so fall back to a global install rather than failing here.
if ! command -v pnpm >/dev/null; then
  corepack enable 2>/dev/null && corepack prepare pnpm@latest --activate 2>/dev/null || true
fi
if ! command -v pnpm >/dev/null; then
  npm install -g pnpm
fi
echo "    pnpm $(pnpm --version)"

echo "==> Caddy"
if ! command -v caddy >/dev/null; then
  apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update
  apt-get install -y caddy
fi

echo "==> Build"
cd "$APP_DIR"
OWNER="$(stat -c '%U' /opt/portfolio)"
run_as_owner() { sudo -u "$OWNER" env PATH="$PATH" HOME="$(getent passwd "$OWNER" | cut -d: -f6)" "$@"; }
run_as_owner pnpm install --frozen-lockfile
run_as_owner pnpm run build

echo "==> Secrets"
if [[ ! -f "$ENV_FILE" ]]; then
  install -m 600 /dev/null "$ENV_FILE"
  cat > "$ENV_FILE" <<'ENVEOF'
# Fill these in, then: sudo systemctl restart portfolio-gateway
GEMINI_API_KEY=
AVATAR_ENDPOINT=
AVATAR_TOKEN=
FRONTEND_ORIGIN=
NODE_ENV=production
PORT=8080
ENVEOF
  echo "    created $ENV_FILE — FILL IT IN before starting"
else
  echo "    $ENV_FILE already exists, leaving it alone"
fi

echo "==> systemd"
cp "$APP_DIR/deploy/portfolio-gateway.service" /etc/systemd/system/
systemctl daemon-reload
systemctl enable portfolio-gateway >/dev/null

echo "==> Caddy config for $HOSTNAME"
cat > /etc/caddy/Caddyfile <<EOF
$HOSTNAME {
	reverse_proxy 127.0.0.1:8080
}
EOF
caddy validate --config /etc/caddy/Caddyfile 2>&1 | tail -2
# restart, not reload: reload is a no-op on a unit that is not running, which
# is the state a previous bad config leaves behind.
systemctl restart caddy
sleep 1
if ! systemctl is-active --quiet caddy; then
  echo "error: caddy failed to start" >&2
  journalctl -u caddy -n 15 --no-pager >&2
  exit 1
fi

echo
echo "Done. Next:"
echo "  1. sudo nano $ENV_FILE          # fill in the four blanks"
echo "  2. sudo systemctl restart portfolio-gateway"
echo "  3. journalctl -u portfolio-gateway -f"
echo "  4. from your LAPTOP:  curl https://$HOSTNAME/"
echo
echo "Caddy requests the certificate on the first request to $HOSTNAME."
echo "That needs port 80 reachable from the internet and DNS already pointing here."
