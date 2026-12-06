# pay-hub-api

Extension service for the pay-hub frontend. Currently owns the operator-defined
sidebar menu; later it will also host support tickets.

Runs alongside `new-api` (port 3001) and authenticates by forwarding the
caller's bearer token to `new-api/api/user/self` — it holds no secrets of its
own, so revoking a token in `new-api` immediately locks this service too.

## Endpoints

| Method | Path                         | Auth      | Purpose                        |
| ------ | ---------------------------- | --------- | ------------------------------ |
| GET    | `/health`                    | —         | Liveness probe                 |
| GET    | `/custom-api/menus`          | public    | Read menu configuration        |
| POST   | `/custom-api/menus/validate` | admin     | Validate without persisting    |
| PUT    | `/custom-api/menus`          | admin     | Replace the whole configuration |

`admin` means `role >= 10`, verified upstream per request (cached 60s).

## Environment

| Variable             | Default                 | Notes                                  |
| -------------------- | ----------------------- | -------------------------------------- |
| `PORT`               | `13002`                 |                                        |
| `HOST`               | `0.0.0.0`               |                                        |
| `DATA_DIR`           | `./data`                | Holds `app.db`; bind-mount it in Docker |
| `NEW_API_BASE_URL`   | `http://127.0.0.1:3001` | Token verification upstream            |
| `ROLE_CACHE_TTL_MS`  | `60000`                 | How long a verified token stays cached |
| `VERIFY_TIMEOUT_MS`  | `5000`                  | Upstream call timeout                  |
| `CORS_ORIGINS`       | *(empty)*               | Comma list; leave empty for same-origin |
| `LOG_LEVEL`          | `info`                  |                                        |

## Local development

```bash
bun install
bun run dev            # tsx watch, port 13002
```

Then start the SPA with `bun run dev` in `pay-hub`; its dev proxy already
forwards `/custom-api` to `127.0.0.1:13002`.

## Docker

Images are built in three stages: Bun compiles TypeScript, a second Bun pass
installs production dependencies only, and the runtime image is `node:24-alpine`
(Node 24 ships `node:sqlite` without a flag, so no native module is compiled).

### Standalone

Data lives in a **bind mount**, not a named volume, so the SQLite file stays
visible next to the compose file and survives `compose down -v`.

```bash
# The container runs as uid 1000 (the `node` user). Docker creates a missing
# bind-mount directory as root, which the process then cannot write to.
mkdir -p data
sudo chown -R 1000:1000 data

docker compose up -d --build
docker compose logs -f
```

`docker-compose.yml` publishes `127.0.0.1:13002` only — never bind it to
`0.0.0.0`, Nginx is the only intended caller.

Backup is a directory copy:

```bash
sqlite3 data/app.db ".backup data/backup-$(date +%F).db"
# or simply: tar czf payhub-data-$(date +%F).tgz data/
```

### Inside an existing stack

`docker-compose.joined.yml` is a copy-paste snippet for a compose file that
already defines `new-api`. It mounts `./pay-hub-api-data:/data` relative to
**that** compose file, so create it with the same ownership first:

```bash
mkdir -p pay-hub-api-data
sudo chown -R 1000:1000 pay-hub-api-data
```

Then adjust `NEW_API_BASE_URL` to that service's name and internal port:

```yaml
environment:
  NEW_API_BASE_URL: http://new-api:3000   # your actual service:port
```

### Plain docker run

```bash
docker build -t pay-hub-api .
mkdir -p data && sudo chown -R 1000:1000 data

docker run -d --name pay-hub-api \
  -p 127.0.0.1:13002:13002 \
  -v "$PWD/data:/data" \
  -e NEW_API_BASE_URL=http://new-api:3000 \
  pay-hub-api
```

### Verifying a build without Docker access

If the current user cannot reach the Docker socket, the compose file still
validates:

```bash
docker compose config
```

## Nginx (same-origin deployment)

The SPA, `new-api`, and this service share **one domain**. No CORS, no
`withCredentials` juggling, no cookie-domain tricks — the browser only ever
talks to one origin.

### Topology

```
https://ai.leefun.top
        │
        ├── /custom-api/*  ──→  127.0.0.1:13002   (this service)
        ├── /api/*  /v1/*  /pg/*  /mj/*  ...  ──→  127.0.0.1:3001   (new-api)
        └── /*             ──→  /opt/pay-hub/dist  (SPA, try_files fallback)
```

### Full server block

```nginx
server {
    listen 443 ssl;
    http2 on;
    server_name ai.leefun.top;

    root /opt/pay-hub/dist;
    index index.html;

    # ── ① Extension service ──────────────────────────────────────────────
    # MUST appear before the SPA catch-all, otherwise /custom-api/* is
    # swallowed by the try_files fallback and returns index.html.
    location /custom-api/ {
        proxy_pass http://127.0.0.1:13002;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        # The editor PUT sends a JSON body; do not buffer it.
        proxy_request_buffering off;
        proxy_connect_timeout 5s;
        proxy_read_timeout    30s;
    }

    # ── ② new-api backend ────────────────────────────────────────────────
    location ~ ^/(api|v1|v1beta|pg|mj|dashboard/billing|oauth/plugin)(/|$) {
        proxy_pass http://127.0.0.1:3001;      # NO trailing slash: keep the path
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Streaming responses (chat completions). new-api already sends
        # "X-Accel-Buffering: no"; this is the belt-and-braces setting.
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }

    # ── ③ SPA fallback ───────────────────────────────────────────────────
    location / {
        try_files $uri $uri/ /index.html;
    }

    # ── ④ Hashed assets ──────────────────────────────────────────────────
    location /static/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # ── ⑤ Menu config must never be cached by the browser ────────────────
    location = /custom-api/menus {
        proxy_pass http://127.0.0.1:13002;
        proxy_set_header Host $host;
        add_header Cache-Control "no-store" always;
    }
}
```

### Four things that bite people

| Mistake | Symptom |
| --- | --- |
| `location /custom-api/` placed **after** `location /` | Requests return the SPA's `index.html` instead of JSON; the editor hangs on "Loading..." |
| `proxy_pass http://127.0.0.1:3001/;` (with trailing slash) | Path prefix stripped; `new-api` 404s on every route |
| Missing `X-Forwarded-For` | All users share one rate-limit bucket, because `new-api` keys limits on `c.ClientIP()` |
| `proxy_buffering on` for `/v1/*` | Streaming replies arrive in one chunk at the end instead of token by token |

### Why /custom-api is a whitelist entry, not a rewrite

`new-api` owns `/api/*`; a second service cannot sit under the same prefix
without path rewriting. `/custom-api/` is a distinct prefix that Nginx routes
directly, so both backends stay unaware of each other.

### Docker variant

If `pay-hub-api` runs in a container published on `127.0.0.1:13002`, the config
above works unchanged. If it is on the same compose network as Nginx, swap the
upstream:

```nginx
proxy_pass http://pay-hub-api:13002;
```

### Checklist after deploying

```bash
curl -s http://127.0.0.1:13002/health                      # {"success":true,...}
curl -s https://ai.leefun.top/custom-api/menus             # {"success":true,"data":{...}}
curl -sI https://ai.leefun.top/                            # 200, HTML
curl -sI https://ai.leefun.top/api/status                  # 200, JSON (not HTML)
```

If the second command returns HTML, the `location` order is wrong.
If the fourth returns HTML, the regex location is missing or too narrow.

## Data

```sql
app_settings(key, value, updated_at)   -- custom-menus stored as JSON in `value`
admin_audit(id, user_id, username, action, detail, created_at)
```

On the host that is `pay-hub-api/data/app.db`. Because it is a plain bind mount,
`cp -r data/` or `tar czf` is a valid backup — WAL files (`app.db-wal`,
`app.db-shm`) are written beside it.

## Why the menu lives in SQLite as JSON

It is one document edited as a whole, ordered by array position, never joined
or filtered per row. Splitting it into `menu_groups` + `menu_items` would cost
two queries and a transaction per save for no benefit. Revisit only if menu
entries need per-user permissions or per-entry statistics.
