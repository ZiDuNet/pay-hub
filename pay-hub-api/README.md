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

## Deployment (single container)

The SPA and this service ship in **one image**. Nginx only has to proxy a single
upstream, and there is no `dist` directory to copy around or version skew
between the frontend and the API.

```
https://ai.leefun.top  ──Nginx──→  127.0.0.1:13002  (pay-hub container)
                                        ├── /custom-api/*  → JSON
                                        └── everything else → SPA (index.html fallback)
```

### Build and run

```bash
cd pay-hub            # repo root (Dockerfile lives here)

mkdir -p data
sudo chown -R 1000:1000 data

docker compose up -d --build
docker compose logs -f
```

`docker-compose.yml` publishes `127.0.0.1:13002` only — never bind it to
`0.0.0.0`, Nginx is the only intended caller.

### Nginx

```nginx
server {
    listen 443 ssl;
    http2 on;
    server_name ai.leefun.top;

    location / {
        proxy_pass http://127.0.0.1:13002;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Streaming chat completions pass through this hop too.
        proxy_buffering off;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }
}
```

That is the whole config. No `/custom-api` location, no regex whitelist, no
`try_files` — the container answers both kinds of requests.

### Four things that still bite

| Mistake | Symptom |
| --- | --- |
| `proxy_pass http://127.0.0.1:13002/;` (trailing slash) | Path prefix stripped; `/custom-api/menus` 404s |
| Missing `X-Forwarded-For` | All users share one rate-limit bucket (`new-api` keys on `c.ClientIP()`) |
| `proxy_buffering on` | Streaming replies arrive in one chunk instead of token by token |
| Forgetting `mkdir -p data && chown 1000:1000` | Container starts, but saving the menu returns 500 |

### Split deployment (optional)

If you would rather keep the SPA on Nginx as static files, drop `PUBLIC_DIR`
from the environment: the service then serves only `/custom-api` and `/health`,
and Nginx keeps `try_files $uri /index.html`. That mode needs an extra
`/custom-api` location ahead of the SPA fallback.

### Checklist after deploying

```bash
curl -s  http://127.0.0.1:13002/health            # {"success":true,...}
curl -s  https://ai.leefun.top/custom-api/menus   # {"success":true,"data":{...}}
curl -sI https://ai.leefun.top/                   # 200, HTML
curl -s  https://ai.leefun.top/api/status         # 200, JSON
```

Second command returns HTML → the container is not serving the API.
Fourth returns HTML → new-api is not reachable from the container; check
`NEW_API_BASE_URL` and the Docker network.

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
