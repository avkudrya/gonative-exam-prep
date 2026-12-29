#!/usr/bin/env bash
# Run as the deploy user from the reviewed checkout. Only --apply changes the server.
set -euo pipefail
umask 077
cd "$(dirname "${BASH_SOURCE[0]}")"
base=/var/www/exams.mnemonicwords.app
target=/etc/nginx/conf.d/exams.mnemonicwords.app.conf
acme=/var/www/gonative-world-acme
hosts=(exams.gonative.world ielts.gonative.world)
# Exact vhost audited 2026-12-29. A changed operator config requires another review.
old=a6a006d0e2efd57a9a02f03fbd713b3ccc4470fdf19efebe186b31611e178348
if [[ ${1:-} != --apply ]]; then
  bash render-nginx.sh prepare
  exit 0
fi
[[ "$PWD" = "$base/source/deployment" && $(id -un) = gonativealex ]] || exit 1
[[ ! -e "$base/.deploy.lock" && -f "$target" && ! -L "$target" ]] || exit 1
for host in "${hosts[@]}"; do
  [[ $(dig +short "$host" A) = 72.62.178.66 && -z $(dig +short "$host" AAAA) ]] || exit 1
done
systemctl is-active --quiet certbot-renew.timer
systemctl is-enabled --quiet certbot-renew.timer
# Refuse to publish if the installed gate differs from the reviewed rules.
cmp -s <(grep -v '^#' /etc/nginx/gonative-preview-auth.conf) <(grep -v '^#' "nginx/gonative-preview-auth.conf") || {
  echo 'Unexpected preview access rules. Review Basic Auth before continuing.' >&2
  exit 1
}
sudo -v
sudo test -s /etc/nginx/gonative-preview.htpasswd
sudo test -d "$acme/.well-known/acme-challenge"
if ! cmp -s "$target" <(bash render-nginx.sh prepare); then
  [[ $(sha256sum "$target" | cut -d' ' -f1) = "$old" ]] || { echo 'Unexpected nginx configuration' >&2; exit 1; }
  config=$(sudo nginx -T)
  if grep -Eq '^[[:space:]]*server_name[^;]*(exams|ielts|\*)\.gonative\.world' <<<"$config"; then
    echo 'Review overlapping vhosts' >&2; exit 1
  fi
  backup=/etc/nginx/exams-before-world.$(date -u +%Y%m%d%H%M%S)
  sudo mkdir -m 700 "$backup"
  sudo cp -p "$target" "$backup/site.conf"
  echo "Original nginx saved in $backup"
  bash render-nginx.sh prepare | sudo tee "$backup/stage.conf" >/dev/null
  restore() {
    sudo cp -p "$backup/site.conf" "$target"
    sudo restorecon "$target"
    sudo nginx -t && sudo systemctl reload nginx
  }
  trap restore EXIT
  sudo install -m 644 "$backup/stage.conf" "$target"
  sudo restorecon "$target"
  sudo nginx -t
  sudo systemctl reload nginx
  trap - EXIT
fi
# If issuance fails the old pair stays online, new hosts stay closed and this step can resume.
for host in "${hosts[@]}"; do
  if ! sudo test -e "/etc/letsencrypt/renewal/$host.conf"; then
    args=(certbot certonly --non-interactive --webroot -w "$acme" -d "$host" --cert-name "$host" --deploy-hook 'systemctl reload nginx')
    sudo "${args[@]}" --dry-run
    sudo "${args[@]}"
  fi
  sudo openssl x509 -in "/etc/letsencrypt/live/$host/fullchain.pem" -noout -checkend 86400
  sudo certbot renew --cert-name "$host" --dry-run --non-interactive
done
sudo certbot renew --cert-name exams.mnemonicwords.app --dry-run --non-interactive
python3 - "$base/shared" <<'PY'
from pathlib import Path
import sys
root = Path(sys.argv[1])
original = root / '.env.production.local'
target = root / '.env.world.production.local'
changes = {
    'SITE_ORIGIN': 'https://exams.gonative.world',
    'EXAMS_WEB_ORIGIN': 'https://exams.gonative.world',
    'EXAMS_LANDING_HOSTS': 'ielts.gonative.world=ielts,ielts.mnemonicwords.app=ielts',
    'EXAMS_LANDING_ORIGIN': 'https://ielts.gonative.world',
    'EXAMS_PUBLIC_INDEXING': 'closed',
}
lines = [line for line in original.read_text().splitlines() if line.partition('=')[0].strip() not in changes]
data = '\n'.join(lines + [k + '=' + v for k, v in changes.items()]) + '\n'
if target.is_symlink() or (target.exists() and target.read_text() != data):
    sys.exit('Review existing world environment before proceeding')
if not target.exists():
    with target.open('x') as stream:
        stream.write(data)
PY
echo 'Prepared. The old release is still serving. Use --activate on the approved web release.'
