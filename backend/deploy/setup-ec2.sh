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
if ! command -v node >/dev/null || [[ "$(node -v | cut -c2- | cut -d. -f1)" -lt 20 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
corepack enable
echo "    $(node -v)"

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
sudo -u "$(stat -c '%U' /opt/portfolio)" env PATH="$PATH" pnpm install --frozen-lockfile
sudo -u "$(stat -c '%U' /opt/portfolio)" env PATH="$PATH" pnpm run build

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

	log {
		output file /var/log/caddy/gateway.log
	}
}
EOF
caddy validate --config /etc/caddy/Caddyfile 2>&1 | tail -2
systemctl reload caddy 2>/dev/null || systemctl restart caddy

echo
echo "Done. Next:"
echo "  1. sudo nano $ENV_FILE          # fill in the four blanks"
echo "  2. sudo systemctl restart portfolio-gateway"
echo "  3. journalctl -u portfolio-gateway -f"
echo "  4. from your LAPTOP:  curl https://$HOSTNAME/"
echo
echo "Caddy requests the certificate on the first request to $HOSTNAME."
echo "That needs port 80 reachable from the internet and DNS already pointing here."
