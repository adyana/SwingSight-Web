# SwingSight Web — Deployment Runbook (L4)

> Written from the finished L0–L3 works (2026-12-16) for deployment to the
> owner's small webserver. Copy this file to the server alongside the app
> when deploying. Server-specific facts still to fill in at deploy time are
> marked **[SERVER]** — OS/runtime details, domain/TLS termination, and
> bandwidth were pending owner check when this was written.

## What runs

- **Artifact:** `dist/` from `npm run build` (Vite SPA + bundled Express
  server `dist/server.cjs`). No database, no server-side state: the app is
  client-side; the server only serves static files + `GET /api/health`.
- **Runtime:** Node.js ≥18 (22 LTS recommended), production mode:
  `NODE_ENV=production PORT=<port> node dist/server.cjs`
- **External runtime fetches (browser-side):** MediaPipe WASM (pinned
  jsDelivr `@mediapipe/tasks-vision@1.0.1`) and the pose model
  (Google storage). The server itself makes no external calls.
  Self-hosting swap: copy the WASM dir + `.task` model into `public/`
  and change `WASM_URL`/`MODEL_URL` in `src/hooks/useVideoPoseAnalysis.ts`
  — deferred decision pending server bandwidth (see PLAN L4 #5).

## Build (on the server or any build machine)

```bash
git clone <repo> swingsight-web && cd swingsight-web
git checkout v1.0.0            # or the branch/commit being deployed
npm ci --no-fund --no-audit
npm run lint
npm run test                   # 217 tests
npm run build                  # writes dist/
curl -s localhost:<port>/api/health   # after start, expect {"status":"ok",...}
```

Builds are local-verification only (no CI service, owner decision
2026-12-16) — the commands above are the gate, run them on the target
machine before switching traffic.

## Run options

### Plain (quickest check)

```bash
NODE_ENV=production PORT=3107 node dist/server.cjs
```

Binds `0.0.0.0:<port>` (see `server.ts`). Put a reverse proxy in front for
HTTPS in real use; do not expose the bare port publicly.

### systemd (recommended if Linux) **[SERVER: adjust paths/user]**

```ini
# /etc/systemd/system/swingsight-web.service
[Unit]
Description=SwingSight Web
After=network.target

[Service]
Type=simple
User=swingsight
WorkingDirectory=/srv/swingsight-web
Environment=NODE_ENV=production
Environment=PORT=3107
ExecStart=/usr/bin/node dist/server.cjs
Restart=on-failure
RestartSec=3
StandardOutput=append:/var/log/swingsight-web.log
StandardError=append:/var/log/swingsight-web.log

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now swingsight-web
sudo systemctl status swingsight-web
```

### Reverse proxy — nginx **[SERVER: domain/TLS]**

```nginx
server {
    listen 443 ssl http2;
    server_name YOUR_DOMAIN;

    root /srv/swingsight-web/dist;   # alternative: proxy instead of files

    # API + SPA fallback via the Node server (keeps /api/health honest)
    location / {
        proxy_pass http://127.0.0.1:3107;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    # Enable gzip for JS/CSS/WASM-adjacent text assets:
    # gzip on; gzip_types text/css application/javascript application/json;
}
```

A Caddy equivalent is `YOUR_DOMAIN { reverse_proxy 127.0.0.1:3107 }`
(Caddy handles TLS automatically). Either is fine; the app only needs
HTTPS for camera access — **live webcam recording requires a secure
context** (HTTPS or localhost), uploads work without it.

## Update / rollback

```bash
cd /srv/swingsight-web
git fetch --tags
git checkout v1.0.1            # or the new tag/commit (build first, above)
npm ci && npm run build
sudo systemctl restart swingsight-web
curl -s localhost:3107/api/health
```

Rollback is the same dance pinned to the previous tag — the app is
stateless server-side, and browser storage (IndexedDB/localStorage) is
per-device and untouched by deploys. Keep the previous `dist/` until the
new one passes the health check if not using git on the server:
`cp -r dist dist.prev` before rebuilding.

## Logs & troubleshooting

| Symptom | Check |
|---|---|
| Health endpoint down | `systemctl status swingsight-web` + journal/log tail; port in use? (`ss -ltnp`) |
| Blank page | Browser console; confirm `dist/index.html` exists and static root/proxy points at it |
| Camera button missing | Not a secure context (HTTPS/localhost required) or browser lacks `mediaDevices` — in-app capability banner names the cause |
| Pose analysis hangs | Model/WASM CDN reachability from the *client* browser (jsDelivr/Google storage); see self-host swap above |
| Stale UI after deploy | Hashed assets are immutable-cached; `index.html` is `no-cache` — hard-refresh once if a very old tab is open |

## Release checklist for v1.0.0

- [x] Version unified to 1.0.0 (package/lockfile/badge/header UI/CHANGELOG)
- [x] Tag `v1.0.0` pushed from the L4-prep `main` commit (2026-12-16)
- [ ] Real privacy contact replaces `privacy@swingsight.example` in `PRIVACY.md` **before public launch** (owner decision: keep placeholder for now)
- [ ] Server facts filled in above **[SERVER]** items (owner check pending; deployment itself awaits these + access)
- [x] Headed-GPU timing spot-check recorded (2026-12-16, this Mac, headed Chrome): 14s clip upload→saved **33s** — the <15s wall criterion is **not met** on this hardware either; see PLAN L4 status. Beta devices must be measured before claiming it
- [x] Repo visibility: SwingSight-Web flipped public at L4 (2026-12-16); Android repo remains private until A9
