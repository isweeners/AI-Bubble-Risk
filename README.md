# AI Bubble Risk

Self-hosted, static market-risk dashboard. The visible 0–10 risk index starts at 5.00 (Nov 21, 2026); higher scores indicate increasing relative collapse risk over 12–24 months, **not** a calibrated probability. The original JSON ledger stays on its established stability scale; displayed risk = 10 − stored stability score. No historical reading is rescored. Historical archive notes explicitly retain the original scale.

## Install

On the Docker host as the appdata owner (new installation, separate from World War Risk Index):

```bash
curl -fsSL https://raw.githubusercontent.com/isweeners/AI-Bubble-Risk/main/install.sh -o /tmp/install-ai-bubble.sh && bash /tmp/install-ai-bubble.sh
```

The container serves port 8081. Point Nginx Proxy Manager at the host's port 8081 and configure HTTPS separately. Do not change the existing World War proxy.

The host validates and fetches public `index.json` every 15 minutes; open browser tabs refresh the data every minute. Daily monitoring adds dailyLog entries without changing weekly index fields. Weekly updates append exactly one observation and replace the latest assessment. Do not rewrite recovered scores or remove past daily entries. Missing source links and provisional observations must be identified honestly. Run:

```bash
python3 validate.py index.json
```

No credentials, private page URLs or personal financial information belong in the public data.
