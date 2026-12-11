#!/usr/bin/env bash
# নতুন Ubuntu VPS-এ একবারই চালান (root হিসেবে):
#   bash setup-server.sh expense.yourdomain.com
# কী করে: Caddy (auto HTTPS) install করে, firewall চালু করে, আর app-এর folder বানায়।
set -euo pipefail

DOMAIN="${1:?Usage: bash setup-server.sh <your-domain>}"
[[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+$ ]] || { echo "Domain looks wrong: $DOMAIN"; exit 1; }

echo "==> Installing Caddy"
apt-get update
apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg ufw
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
  | gpg --batch --yes --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
  > /etc/apt/sources.list.d/caddy-stable.list
chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
apt-get update
apt-get install -y caddy

echo "==> Firewall: SSH + web only"
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo "==> App folder + Caddy config for $DOMAIN"
mkdir -p /var/www/expense
cat > /etc/caddy/Caddyfile <<EOF
$DOMAIN {
    root * /var/www/expense
    encode zstd gzip
    try_files {path} {path}.html /index.html
    file_server

    header /sw.js Cache-Control "no-cache"
    header /_next/static/* Cache-Control "public, max-age=31536000, immutable"
}
EOF
systemctl reload caddy

echo "Done. Upload the app into /var/www/expense, then open https://$DOMAIN"
