# SwingSight Web — Deployment Runbook (L4)

> Written from the finished L0–L3 works (2026-12-16) for deployment to the
> owner's small webserver. Copy this file to the server alongside the app
> when deploying. Server-specific facts still to fill in at deploy time are
> marked **[SERVER]** — OS/runtime details, domain/TLS termination, and
> bandwidth were pending owner check when this was written.

## This server — ardhana.id (verified 2026-12-17)

> Canonical inventory for this host across all projects:
> `~/Documents/Projects/SERVERS.md` (outside any single repo).

Facts gathered from the target host; steps below are tailored to it.
Generic fallbacks follow further down.

- **Host:** AWS EC2, Ubuntu 20.04.6 LTS x86_64, hostname `ardhana.id`
- **Resources:** 1.9 GiB RAM total (~1.1 GiB available, 4 GiB swap),
  59G disk / 34G free. **Do not build on this host** (Vite build risks
  OOM/slow swap thrash alongside the existing MySQL/Docker/mail
  services) — build locally and upload `dist/` (owner preference).
- **Runtime present:** Node v19.3.0 / npm 9.2.0 (**EOL — upgrade to
  Node 22 LTS before deploying**, see step 1), Apache2 installed,
  Docker present (existing containers on bridge networks — untouched
  by this deployment), `systemctl` available, user `ubuntu` has sudo.
- **Public name:** `swingsight.ardhana.id` via Apache reverse proxy + TLS.
- **Confirmed 2026-12-17:** Apache active on 80/443 bound to
  `172.26.10.191` (Virtualmin-managed `ardhana.id` vhosts — ours must
  use the same IP binding and a separate conf file). `sudo apache2ctl
  configtest` = Syntax OK (a non-sudo `apache2ctl -S` false-fails on
  `SuexecUserGroup` — always run apache2ctl via sudo on this host).
  certbot present. Port 3107 free.
- **Still to do:** DNS A record `swingsight` → `3.1.169.54` (apex is
  IPv4-only), then certbot's HTTP challenge can pass.

### Deploy steps for this host

```bash
# 1) Node 22 LTS (NodeSource; replaces EOL Node 19)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v   # expect v22.x

# 2) App directory + upload (from the build machine)
sudo mkdir -p /srv/swingsight-web
sudo chown ubuntu:ubuntu /srv/swingsight-web
scp swingsight-web-v1.10.3-beta-deploy.tar.gz ubuntu@HOST:/tmp/
ssh ubuntu@HOST
cd /srv/swingsight-web
tar xzf /tmp/swingsight-web-v1.10.3-beta-deploy.tar.gz   # dist/ + package files
npm ci --omit=dev --no-fund --no-audit            # runtime deps only

# 3) systemd service (adjust user/port if desired)
sudo tee /etc/systemd/system/swingsight-web.service >/dev/null <<'EOF'
[Unit]
Description=SwingSight Web
After=network.target
[Service]
Type=simple
User=ubuntu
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
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now swingsight-web
curl -s http://127.0.0.1:3107/api/health

# 4) Apache vhost: reverse proxy + TLS (after DNS A record exists)
sudo a2enmod proxy proxy_http ssl headers
sudo tee /etc/apache2/sites-available/swingsight.ardhana.id.conf >/dev/null <<'EOF'
<VirtualHost 172.26.10.191:80>
    ServerName swingsight.ardhana.id
    ProxyPreserveHost On
    ProxyPass / http://127.0.0.1:3107/
    ProxyPassReverse / http://127.0.0.1:3107/
    ErrorLog ${APACHE_LOG_DIR}/swingsight.ardhana.id-error.log
    CustomLog ${APACHE_LOG_DIR}/swingsight.ardhana.id-access.log combined
</VirtualHost>
EOF
sudo a2ensite swingsight.ardhana.id
sudo systemctl reload apache2
sudo apt-get install -y certbot python3-certbot-apache   # if not present
sudo certbot --apache -d swingsight.ardhana.id --redirect --non-interactive --agree-tos
curl -I https://swingsight.ardhana.id/
```

Rollback on this host: re-extract the previous deploy tarball over
`/srv/swingsight-web`, `npm ci --omit=dev`, `systemctl restart swingsight-web`
(keep the previous tarball until the new one passes the health check;
browser-side storage is untouched by deploys).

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
npm run test                   # 229 tests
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

## Update deploy — v1.10.3 (beta), 2026-12-23 (Lightsail)

Note: the live instance was subsequently moved to **AWS Lightsail** (the EC2 facts above are
the original Dec 17 deployment). The update procedure is unchanged — build locally (never on
the host), upload the bundle, swap `dist/`, restart the existing systemd service:

```bash
# On the build machine:
npm ci --no-fund --no-audit && npm run lint && npm run test && npm run build
python3 -c "import tarfile,os; out='swingsight-web-v1.10.3-beta-deploy.tar.gz'; \
  files=[os.path.join(r,n) for r,d,fs in os.walk('dist') for n in sorted(fs)]+['package.json','package-lock.json','docs/DEPLOYMENT.md']; \
  t=tarfile.open(out,'w:gz',format=tarfile.USTAR_FORMAT); [t.add(f,arcname=f) for f in files]; t.close()"
# (Python-built USTAR avoids macOS xattr headers that GNU tar warns about)
scp swingsight-web-v1.10.3-beta-deploy.tar.gz ubuntu@ardhana.id:/tmp/

# On the server:
cd /srv/swingsight-web && cp -r dist dist.prev-2026-12-23 && rm -rf dist
tar xzf /tmp/swingsight-web-v1.10.3-beta-deploy.tar.gz
sudo systemctl restart swingsight-web
curl -s http://127.0.0.1:3107/api/health
curl -I https://swingsight.ardhana.id/
```

Rollback: `rm -rf dist && mv dist.prev-2026-12-23 dist && sudo systemctl restart swingsight-web`.

## Release checklist for v1.0.0

- [x] Version unified to 1.0.0 (package/lockfile/badge/header UI/CHANGELOG)
- [x] Tag `v1.0.0` pushed from the L4-prep `main` commit (2026-12-16)
- [ ] Real privacy contact replaces `privacy@swingsight.example` in `PRIVACY.md` **before public launch** (owner decision: keep placeholder for now)
- [x] Server facts filled in above **[SERVER]** items (verified on host 2026-12-17; deployed same day — see "This server" section)
- [x] Deployed: `https://swingsight.ardhana.id/` returns HTTP/2 200 via Apache → Node 3107 (systemd `swingsight-web`), Let's Encrypt cert via certbot-apache
- [x] Headed-GPU timing spot-check recorded (2026-12-16, this Mac, headed Chrome): 14s clip upload→saved **33s** — the <15s wall criterion is **not met** on this hardware either; see PLAN L4 status. Beta devices must be measured before claiming it
- [x] Repo visibility: SwingSight-Web flipped public at L4 (2026-12-16); Android repo remains private until A9
