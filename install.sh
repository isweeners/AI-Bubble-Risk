#!/usr/bin/env bash
# New installation only. Never changes World War Risk Index or other Compose projects.
set -Eeuo pipefail
umask 077
ROOT="https://raw.githubusercontent.com/isweeners/AI-Bubble-Risk/main"
APP="$HOME/.config/appdata/ai-bubble-risk-dashboard"
TAG='# ai-bubble-risk-dashboard-sync'
for cmd in curl python3 flock crontab docker; do
  command -v "$cmd" >/dev/null || { echo "Missing prerequisite: $cmd" >&2; exit 1; }
done
docker compose version >/dev/null
[[ ! -e "$APP" ]] || { echo "Existing app directory: $APP. Stopping to protect its contents." >&2; exit 1; }
# Check the requested port before creating any app directory or container.
python3 - <<'PYPORT'
import socket
s=socket.socket()
try:
    s.bind(("0.0.0.0",8081))
except OSError as e:
    raise SystemExit("Port 8081 unavailable: "+str(e))
finally:
    s.close()
PYPORT
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
mkdir -p "$stage/site/data"
fetch() {
  curl -fsS --proto '=https' --tlsv1.2 --connect-timeout 10 --max-time 45 --retry 2 --max-filesize 5000000 "$ROOT/$1" -o "$stage/$2"
}
fetch site/index.html site/index.html
fetch site/dashboard-v2.css site/dashboard-v2.css
fetch site/dashboard-v2.js site/dashboard-v2.js
fetch index.json site/data/index.json
fetch validate.py validate.py
fetch sync-index.sh sync-index.sh
fetch compose.yaml compose.yaml
fetch nginx.conf nginx.conf
python3 "$stage/validate.py" "$stage/site/data/index.json"
chmod 755 "$stage" "$stage/site" "$stage/site/data"
chmod 644 "$stage"/site/index.html "$stage"/site/dashboard-v2.* "$stage"/site/data/index.json "$stage"/nginx.conf "$stage"/compose.yaml
chmod 700 "$stage/sync-index.sh" "$stage/validate.py"
mkdir -p "$(dirname "$APP")"
mkdir "$APP"
cp -a "$stage/." "$APP/"
cd "$APP"
docker compose -p ai-bubble-risk-dashboard config --quiet
docker compose -p ai-bubble-risk-dashboard up -d
for i in {1..20}; do
  if curl -fsS --max-time 3 http://127.0.0.1:8081/data/index.json -o "$stage/served.json"; then break; fi
  sleep 1
done
[[ -f "$stage/served.json" ]] && cmp -s "$stage/served.json" "$APP/site/data/index.json" || { echo "Dashboard HTTP data check failed; inspect docker compose logs in $APP"; exit 1; }
curl -fsS --max-time 5 http://127.0.0.1:8081/ -o "$stage/served.html"
cmp -s "$stage/served.html" "$APP/site/index.html" || { echo "Dashboard HTTP HTML check failed"; exit 1; }
old="$stage/crontab.old"; err="$stage/crontab.err"
if ! crontab -l >"$old" 2>"$err"; then grep -qi 'no crontab' "$err" || { cat "$err" >&2; exit 1; }; fi
grep -Fv "$TAG" "$old" >"$stage/crontab.new" || [[ $? -eq 1 ]]
printf '*/15 * * * * /bin/bash "%s/sync-index.sh" >> "%s/sync-index.log" 2>&1 %s\n' "$APP" "$APP" "$TAG" >>"$stage/crontab.new"
crontab "$stage/crontab.new"
echo "AI Bubble Risk Index installed on port 8081; dataset verified. Sync scheduled every 15 minutes. Other applications unchanged."
