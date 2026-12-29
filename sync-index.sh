#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
APP="${AI_BUBBLE_APP_DIR:-$HOME/.config/appdata/ai-bubble-risk-dashboard}"
LIVE="$APP/site/data/index.json"
URL="https://raw.githubusercontent.com/isweeners/AI-Bubble-Risk/main/index.json"
[[ -f "$LIVE" ]] || { echo "Existing data not found: $LIVE" >&2; exit 1; }
exec 9>"$APP/.sync-index.lock"
flock -n 9 || { echo "Sync already running"; exit 0; }
tmp=$(mktemp "$APP/site/data/.index.XXXXXXXX")
trap 'rm -f -- "$tmp"' EXIT
curl -fsS --proto '=https' --tlsv1.2 --max-time 45 --connect-timeout 10 --max-filesize 5000000 --retry 2 -H 'Cache-Control: no-cache' "$URL" -o "$tmp"
python3 "$APP/validate.py" "$tmp" "$LIVE"
if cmp -s "$tmp" "$LIVE"; then echo "Already current."; else
  chmod 644 "$tmp"
  mv -f -- "$tmp" "$LIVE"
  echo "Published updated dataset atomically."
fi
