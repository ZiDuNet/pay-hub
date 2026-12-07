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
https://ai.leefun.top
        │
        ├── /api/*  /v1/*  /pg/*  /mj/*  ...  ──→  127.0.0.1:3001  (new-api, Go)
        └── everything else                  ──→  127.0.0.1:13002  (pay-hub container)
                                                    ├── /custom-api/*  → JSON
                                                    └── else → SPA + index.html fallback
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

Two upstreams, and **order matters**: Nginx evaluates regex locations before
falling back to the prefix match, so the `new-api` block must sit above
`location /`. Otherwise `/api/*` gets proxied into the container and returns the
SPA shell instead of JSON.

```nginx
server {
    listen 443 ssl;
    http2 on;
    server_name ai.leefun.top;

    # ── ① new-api (Go) ───────────────────────────────────────────────────
    location ~ ^/(api|v1|v1beta|pg|mj|dashboard/billing|oauth/plugin)(/|$) {
        proxy_pass http://127.0.0.1:3001;   # NO trailing slash: keep the path
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Chat completions stream token by token.
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }

    # ── ② pay-hub container: SPA + /custom-api ───────────────────────────
    location / {
        proxy_pass http://127.0.0.1:13002;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_buffering off;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }
}
```

The container itself splits `/custom-api/*` (JSON) from everything else
(static files + `index.html` fallback), so no extra `location` is needed for it.

#### Why `/api/*` is not handled by the container

The container serves the SPA and `/custom-api` only. `new-api` is a separate Go
process with its own database and lifecycle; proxying it through the container
would mean either embedding a second runtime or writing a second proxy in Node.
Splitting at Nginx keeps each hop doing one thing.

#### Path prefixes `new-api` owns

| Prefix | Purpose |
| --- | --- |
| `/api/` | Console REST API |
| `/v1/`, `/v1beta/` | OpenAI / Gemini compatible endpoints |
| `/pg/`, `/mj/` | Playground and Midjourney |
| `/dashboard/billing/` | Billing subscription endpoint |
| `/oauth/plugin` | OAuth callbacks |

If you enable another provider later, add its prefix to the regex. A missing
prefix shows up as the SPA returning `index.html` for an API call — usually the
first symptom is a console error like `Unexpected token '<'`.

#### Verification that routing is correct

```bash
curl -s  https://ai.leefun.top/api/status      | head -c 40   # {"success":...
curl -s  https://ai.leefun.top/custom-api/menus | head -c 40   # {"success":...
curl -sI https://ai.leefun.top/                               # text/html
```

If either JSON call returns `<!doctype html>`, the regex location is missing or
ordered after `location /`.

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

## 自定义菜单

**玩法、权限清单与可调用接口见 [docs/custom-menus.md](docs/custom-menus.md)** —— 包括 iframe / html 的完整能力对照、免登录握手、密钥获取链路，以及画布产品的两种接入方案。


配置存放在 SQLite 的 `app_settings` 表（键 `custom-menus`），通过后台 `/admin/custom-menus` 编辑，也可以直接 `PUT /custom-api/menus`。

四种菜单类型：

| 类型 | 存什么 | 渲染方式 |
| --- | --- | --- |
| `route` | `/dashboard/overview` | 前端路由跳转 |
| `link` | `https://docs.example.com` | 新标签打开 |
| `iframe` | `https://tool.example.com` | iframe 加载外部页面 |
| `html` | 一整段 HTML 源码 | iframe `srcdoc`，**同源执行** |

图标填 lucide 名（`Landmark`、`BookOpen`），大小写不敏感，未匹配则显示空心圆。

### `html` 类型：读取当前用户的登录态

`html` 条目运行在主站 origin（sandbox 带 `allow-same-origin`），因此可以直接用 refresh cookie 换 access token，再调任意 `/api/*`。

不需要勾 `shareSession` —— 那是给外部域名的 iframe 用的 `postMessage` 握手。

下面是一个完整可用的例子，列出当前用户已创建的 API 密钥：

```html
<!doctype html>
<html>
<head>
<style>
  :root { color-scheme: dark }
  body { font: 14px/1.6 system-ui; padding: 1.5rem;
         background: #0b1020; color: #e6edf3 }
  h1 { color: #14e0b8; font-size: 1.4rem; margin: 0 0 .5rem }
  table { width: 100%; border-collapse: collapse; margin-top: 1rem }
  th, td { text-align: left; padding: .5rem .75rem; border-bottom: 1px solid #2a3350 }
  th { color: #8b96b5; font-weight: 600; font-size: .8rem }
  code { font-family: ui-monospace; background: #171d33;
         padding: .1rem .35rem; border-radius: 4px; font-size: .85em }
  .err { color: #ff7b72 }
  button { background: #1f6feb; color: #fff; border: 0; border-radius: 6px;
           padding: .4rem .9rem; cursor: pointer }
</style>
</head>
<body>
<h1>我的密钥</h1>
<p id="status">正在读取登录态…</p>

<table id="tbl" hidden>
  <thead>
    <tr><th>名称</th><th>Key</th><th>剩余额度</th><th>过期</th></tr>
  </thead>
  <tbody></tbody>
</table>

<button id="reload" hidden>重新加载</button>

<script>
const statusEl = document.getElementById('status')
const tbl = document.getElementById('tbl')
const tbody = tbl.querySelector('tbody')
const reloadBtn = document.getElementById('reload')

// (1) HttpOnly refresh cookie -> 15 分钟 access token
async function getAccessToken() {
  const res = await fetch('/api/user/auth/refresh', {
    method: 'POST',
    credentials: 'include', // 不带这个就不会发送 refresh cookie
  })
  if (!res.ok) throw new Error('未登录（HTTP ' + res.status + '）')

  const body = await res.json()
  if (!body.success) throw new Error(body.message || '刷新失败')
  return body.data.access_token
}

async function loadKeys() {
  try {
    statusEl.textContent = '正在读取登录态…'
    const token = await getAccessToken()

    const res = await fetch('/api/token/?p=0&size=100', {
      headers: { Authorization: 'Bearer ' + token },
    })
    const body = await res.json()
    if (!body.success) throw new Error(body.message || '读取失败')

    const list = body.data?.items ?? body.data ?? []

    tbody.innerHTML = ''
    for (const k of list) {
      const tr = document.createElement('tr')
      tr.innerHTML =
        '<td>' + esc(k.name ?? '') + '</td>' +
        '<td><code>' + esc(k.key ?? '') + '</code></td>' +
        '<td>' + (k.remain_quota ?? '') + '</td>' +
        '<td>' + (k.expired_time > 0
          ? new Date(k.expired_time * 1000).toLocaleString()
          : '永不过期') + '</td>'
      tbody.appendChild(tr)
    }

    tbl.hidden = false
    reloadBtn.hidden = false
    statusEl.textContent = list.length
      ? '共 ' + list.length + ' 个密钥'
      : '还没有创建密钥'
  } catch (err) {
    statusEl.textContent = '⚠ ' + err.message
    statusEl.className = 'err'
  }
}

// key 名称是用户输入，同源执行时必须转义
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

reloadBtn.onclick = loadKeys
loadKeys()
</script>
</body>
</html>
```

新建密钥（`remain_quota` 的单位是额度，`500000` = $1）：

```js
await fetch('/api/token/', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: 'Bearer ' + token,
  },
  body: JSON.stringify({
    name: '我的新密钥',
    remain_quota: 500000,
    expired_time: -1,
    unlimited_quota: false,
  }),
})
```

### 安全边界

`html` 条目带 `allow-same-origin` 和 `allow-scripts`，等价于在主站上执行任意脚本：能读 cookie、改余额、冒充用户调接口。

只有能编辑菜单配置的人（管理员）能写入这类内容。**不要把这段代码交给不可信的第三方编辑**，也不要允许普通管理员改菜单——那是拿全体用户会话做赌注。

### 为什么不用 `shareSession`

| 场景 | 需要 `shareSession` |
| --- | --- |
| `html` 条目（同源） | 否，cookie 天然共享 |
| `iframe` 指向**你自己的另一个域名** | 是，需要 `postMessage` 转发 token |
| `iframe` 指向第三方站点 | 不建议 |

`shareSession` 的握手：子页面 `postMessage({type:'newapi:ready'})` → 父页面校验 `event.origin` 在 `sessionSharing.origins` 白名单内 → 回复 `{type:'newapi:session', user, accessToken}`。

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
