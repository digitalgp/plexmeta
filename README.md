# Dragon Bandwidth Buddy (Self-hosted SABnzbd Pet)

A self-hosted dashboard where a dragon evolves from your **historical SABnzbd usage**.

## What changed

- Self-hosted app via `server.js` (no direct browser-to-SAB calls).
- Backend proxy reads SAB config from environment variables.
- Growth is based on historical download totals from SAB history.
- Dragon-themed stages and moods.

## Run locally (Node)

```bash
export SAB_BASE_URL='http://192.168.10.20:8188'
export SAB_API_KEY='your_api_key_here'
export PORT=4173
node server.js
```

Then open: `http://<your-host>:4173`

## Run with Docker

Build image:

```bash
docker build -t dragon-bandwidth-buddy:latest .
```

Run container:

```bash
docker run -d \
  --name dragon-bandwidth-buddy \
  -p 4173:4173 \
  -e PORT=4173 \
  -e SAB_BASE_URL='http://192.168.10.20:8188' \
  -e SAB_API_KEY='your_api_key_here' \
  --restart unless-stopped \
  dragon-bandwidth-buddy:latest
```

## API endpoint used by the UI

- `GET /api/pet-stats` → proxies SAB queue + history, returns:
  - `usageHistoricalMb`
  - `speedMbps`
  - `queueLeftMb`
  - `generatedAt`

## Notes

- Keeping the API key server-side avoids exposing it in browser local storage.
- If SAB returns `Forbidden`, verify API key permissions and network ACL/auth settings in SABnzbd.
