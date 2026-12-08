# 自定义菜单与嵌入页面

侧边栏里除了内置菜单，还可以追加运营自定义的条目。配置存在 SQLite 的
`app_settings`（键 `custom-menus`），后台 `/admin/custom-menus` 可视化编辑，
也可以直接 `PUT /custom-api/menus`。

本文讲的是"玩法"：四种类型各能做什么、嵌入式页面能拿到什么、可以调用哪些接口。
部署与接口约定见 [README](../README.md)。

---

## 一、四种类型

| 类型 | 配置里存什么 | 渲染方式 | 打开位置 |
| --- | --- | --- | --- |
| `route` | `/dashboard/overview` | 前端路由跳转 | 当前页 |
| `link` | `https://docs.example.com` | 普通链接 | 新标签页 |
| `iframe` | `https://tool.example.com` | iframe 加载 | `/embed/:id` |
| `html` | 一整段 HTML 源码 | iframe `srcdoc` | `/embed/:id` |

`route` / `link` 没有额外权限问题；`iframe` 和 `html` 涉及沙箱，是本文重点。

图标填 lucide 名（`Landmark`、`BookOpen`），大小写不敏感，未匹配则显示空心圆。
分组和菜单都支持拖动排序，拖完点「保存更改」才写库。

---

## 二、权限对照

### 2.1 `iframe`（外部 URL）

```ts
sandbox = allow-downloads allow-forms allow-modals allow-popups
          allow-popups-to-escape-sandbox allow-presentation
          allow-same-origin allow-scripts
          allow-top-navigation-by-user-activation

allow = autoplay; fullscreen; encrypted-media; picture-in-picture;
        clipboard-write; camera; microphone; geolocation; display-capture
```

**sandbox 逐条**

| 指令 | 作用 | 去掉的后果 |
| --- | --- | --- |
| `allow-scripts` | 执行 JS | 页面完全静态 |
| `allow-same-origin` | 保留它**自己的** origin | 变 opaque origin，它自己的 cookie/localStorage 失效，登不进去 |
| `allow-forms` | 表单提交 | 登录框点不动 |
| `allow-popups` | `window.open`、`target=_blank` | 跳转链接失效 |
| `allow-popups-to-escape-sandbox` | 弹出的窗口不受父级限制 | 弹窗是白板 |
| `allow-modals` | `alert` / `confirm` / `prompt` | 静默失败 |
| `allow-pointer-lock` | 拖拽时锁住光标（画布、3D、FPS） | 鼠标移出边界就中断拖拽 |
| `allow-orientation-lock` | 锁定屏幕方向（移动端横版） | 转屏后布局错乱 |
| `allow-downloads` | **用户点击**触发的下载 | 下载按钮无反应 |
| `allow-presentation` | 演示 / 投屏 | 投屏不可用 |
| `allow-top-navigation-by-user-activation` | 用户点击后可跳整个页面 | 支付完跳不回主站 |

**没有给的（故意）**

| 指令 | 为什么 |
| --- | --- |
| `allow-top-navigation` | 不用点击就能把浏览器整个跳去钓鱼站 |
| `allow-downloads-without-user-activation` | 静默往硬盘写文件 |
| `allow-storage-access-by-user-activation` | 绕过第三方 cookie 隔离 |
| `pointer-lock` / `orientation-lock` | 目前没有画布/游戏类需求，需要时再加 |

**Permissions Policy 逐条**

| 策略 | 用途 |
| --- | --- |
| `autoplay` | 自动播放音视频 |
| `fullscreen` | 全屏（**不受 sandbox 管**，只受这一项管） |
| `encrypted-media` | DRM 视频 |
| `picture-in-picture` | 画中画 |
| `clipboard-write` | 写剪贴板 |
| `camera` / `microphone` | 摄像头 / 麦克风（弹权限框） |
| `geolocation` | 定位（弹权限框） |
| `display-capture` | 屏幕共享（弹权限框） |
| `screen-wake-lock` | 防息屏（长时间作画/观看） |

**没有给**：`clipboard-read`（能偷复制过的密码）、`local-fonts`（指纹）、
`usb` / `serial` / `hid` / `bluetooth`（硬件）、`payment`（需要时单独评估）。

### 2.2 `html`（内联源码）

```ts
sandbox = allow-downloads allow-forms allow-modals allow-popups allow-same-origin allow-scripts
allow   = 与 iframe 相同的 Permissions Policy
```

**唯一区别**：`html` 没有 `url`，因此**必然同源**——它继承主站的 origin，
`sandbox` 里的 `allow-same-origin` 在这里意味着**就是主站本身**。

### 2.3 能力对比

| 能力 | `iframe`（外部域名） | `html`（同源） |
| --- | --- | --- |
| `window.parent` | ❌ 抛 `SecurityError` | ✅ 能读改父页面 DOM |
| 主站 `localStorage` | ❌ | ✅ |
| 主站 cookie | ❌ | ✅ 自动携带 |
| 它自己的 cookie | ✅（靠 `allow-same-origin`） | 不适用 |
| 拿 access token | `postMessage` 握手 | 直接 `POST /api/user/auth/refresh` |
| 需要 `shareSession` | 是 | 否 |
| 离主站崩溃的影响 | 隔离 | 无隔离 |

一句话：`iframe` 是"**别人家的网站**，你给了它设备权限和一个可选的 token 投递口"；
`html` 是"**你站上的一段代码**"。

---

## 三、玩法一：嵌入外部系统（`iframe` + `shareSession`）

目标：子页面免登录，且能调主站的接口。

### 3.1 开启

菜单配置里：

```json
{
  "id": "canvas",
  "title": "画布",
  "type": "iframe",
  "url": "https://canvas.leefun.top/",
  "shareSession": true
}
```

同时把画布的 origin 加进全局白名单：

```json
"sessionSharing": {
  "enabled": true,
  "origins": ["https://canvas.leefun.top"]
}
```

**菜单里的「事件」是多选**

打开 `iframe` 菜单时会看到一个「事件」下拉，两个可选项：

| 事件 | 作用 |
| --- | --- |
| `共享登录态` | 推送 `newapi:session`（含 token，轮换时重推） |
| `通知注销` | 推送 `newapi:logout` |

**没勾选的事件不会投递**。两个都不勾，这个页面就是完全隔离的普通嵌入。

旧配置只有 `shareSession: true` 的，会被当作 `session + logout` 处理，行为不变。

**完整的消息清单**

父页面只往内嵌页发两条；`newapi:ready` 是反方向、由子页面发起，
所以不在选项里。

| 消息 | 方向 | 需要勾选 |
| --- | --- | --- |
| `newapi:ready` | 子 → 父 | 否，子页面主动发 |
| `newapi:session` | 父 → 子 | 「共享登录态」 |
| `newapi:logout` | 父 → 子 | 「通知注销」 |

投递时按 iframe 上的 `data-share-events` 属性过滤（值为 `session,logout` 这样的
逗号分隔串），所以没勾的事件即使别的菜单勾了，这个页面也收不到。

**两道锁都得开**：`shareSession` 是单菜单开关，`origins` 是全局白名单。
只开一个不会有任何效果。

### 3.2 握手时序

```
iframe 加载完毕
      ↓
子页面  window.parent.postMessage({ type: 'newapi:ready' }, '*')
      ↓
父页面  校验 event.origin ∈ origins
      ↓
父页面  postMessage({ type: 'newapi:session', version: 1, user, accessToken },
                    targetOrigin)          ← 单一 origin，绝不用 '*'
      ↓
子页面  收到，存起来
      ↓
15 分钟后 access token 过期 → 父页面重推一次
```

**token 轮换时会重推**

`accessToken` 只有 15 分钟有效期。主站监听它的变化，一旦刷新就向**所有打开了
`shareSession` 的 frame** 再推一次 `newapi:session`。

子页面不需要自己定时刷新，收到就直接替换：

```js
window.addEventListener('message', (event) => {
  if (event.data?.type !== 'newapi:session') return
  localStorage.setItem('token', event.data.accessToken)   // 覆盖即可
})
```

没勾 `shareSession` 的 frame 永远收不到会话，重推也不会发给它们。

### 3.3 子页面实现

```js
// ① 告诉父页面可以发了（脚本就绪即可，不必等 DOMContentLoaded）
window.parent.postMessage({ type: 'newapi:ready' }, '*')

// ② 接收
window.addEventListener('message', (event) => {
  // 自己再校验一次来源，防止其他站点伪装
  if (event.origin !== 'https://ai.leefun.top') return
  if (event.data?.type !== 'newapi:session') return

  const { user, accessToken } = event.data
  // user: { id: 12, username: 'wushuo2', role: 1 }
  localStorage.setItem('token', accessToken)
  boot(user)
})
```

拿到的 `accessToken` 只能调 `/api/*`（控制台接口），**不能**直接调 `/v1/*`。
要用模型，得先换 sk-key，见第四节。

### 3.4 主题同步

宿主切换明暗时，会向**所有**内嵌页广播：

```js
{ type: 'newapi:theme', mode: 'light' | 'dark' }
```

**不受「事件」多选控制**——主题是纯展示信息，所有 frame 都收得到。

两个触发时机：

| 时机 | 不做的后果 |
| --- | --- |
| 主题变化时 | 用户切主题，已打开的画布不跟着变 |
| iframe `onLoad` | 深色模式下新开画布，它还停在存档的浅色 |

`mode` 是**解析后**的值，`system` 已经被替换成实际的 `light` / `dark`，子页面不需要再判断系统偏好。

子页面这样接：

```js
window.addEventListener('message', (event) => {
  if (event.data?.type !== 'newapi:theme') return
  document.documentElement.dataset.theme = event.data.mode
})
```

**`html` 类型不发这条**：`srcdoc` 同源，可以直接读父级样式，没必要走消息。

### 3.5 退出事件

用户登出时，主站会向每个内嵌页面广播：

```js
{ type: 'newapi:logout' }
```

投递目标按各 frame 自己的 origin 计算：`srcdoc`（同源）用主站 origin，外部
URL 用它的源，相对路径按主站解析。**不会使用 `'*'`**——那等于把"用户已登出"
发给当前占据这个 frame 的任何文档。

广播发生在 `clearAuthentication()` 里、状态重置**之前**：重置会立刻卸载布局，
iframe 随之销毁，之后就没有可投递的对象了。

子页面这样接：

```js
window.addEventListener('message', (event) => {
  if (event.origin !== 'https://ai.leefun.top') return
  if (event.data?.type !== 'newapi:logout') return

  localStorage.removeItem('token')
  location.reload()          // 或跳回自己的登录页
})
```

**为什么需要这一步**：内嵌页手里的 access token 已经失效。不通知它，它会一直
拿死 token 请求，直到撞上 401 才反应过来——中间那段时间用户看到的是报错而不是
"登录已过期"。

### 3.6 收不到时

| 现象 | 原因 |
| --- | --- |
| 什么都没有 | 菜单没勾 `shareSession`，或全局开关没开 |
| Console 提示来源不在白名单 | `origins` 没加这个域名（要精确到端口） |
| 收到消息但 `event.origin` 对不上 | 子页面写死了错误的主站域名 |
| 拿到 token 但接口 401 | token 过期；重新发一次 `ready` 让父页面重推 |

---

## 四、玩法二：内联 HTML 单页（`html`）

目标：贴一段 HTML，它就像主站的一个页面那样工作。

### 4.1 它能看到什么

| 目标 | 能否 | 说明 |
| --- | --- | --- |
| `localStorage` / `sessionStorage` | ✅ | 全站键值（主题、语言等） |
| `IndexedDB` / `Cache Storage` | ✅ | |
| `document.cookie` | ⚠️ | 只能读**非 HttpOnly**；`new_api_refresh` 读不到但会自动随请求发送 |
| `fetch('/api/*')` | ✅ | 带 cookie、带 token |
| `WebSocket` / `BroadcastChannel` | ✅ | 后者可与其他标签页通信 |
| `window.parent.document` | ✅ | **能读改父页面 DOM** |
| 父页面闭包里的变量 | ❌ | access token 在闭包里，不是全局变量 |

### 4.2 读取登录态

`access_token` 只活 15 分钟且不落 `localStorage`，所以标准做法是先刷新：

```js
async function getAccessToken() {
  const res = await fetch('/api/user/auth/refresh', {
    method: 'POST',
    credentials: 'include',        // 不带这个就不会发送 refresh cookie
  })
  if (!res.ok) throw new Error('未登录（HTTP ' + res.status + '）')

  const body = await res.json()
  if (!body.success) throw new Error(body.message || '刷新失败')
  return body.data.access_token
}
```

### 4.3 列出密钥

```js
const res = await fetch('/api/token/?p=0&size=100', {
  headers: { Authorization: 'Bearer ' + token },
})
const body = await res.json()
const list = body.data?.items ?? body.data ?? []
```

**注意：这个接口返回的 key 是脱敏的**（`sk-abc***xyz`），只能用来展示。

### 4.4 取完整 key

完整 key 有专门的接口，按 id 或批量取：

```js
// 单个
const { data } = await (await fetch('/api/token/' + id + '/key', {
  method: 'POST',
  headers: { Authorization: 'Bearer ' + token },
})).json()

// 批量
const batch = await (await fetch('/api/token/batch/keys', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ' + token,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ ids: [id1, id2] }),
})).json()
```

两个接口都带 `CriticalRateLimit` 和 `DisableCache`——按次限流、不缓存，
不要在循环里狂调。

### 4.5 调模型

```js
await fetch('/v1/chat/completions', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ' + fullKey,   // sk- 开头的完整 key
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    model: 'gpt-6.1-terra',
    messages: [{ role: 'user', content: '你好' }],
    stream: true,
  }),
})
```

### 4.6 新建密钥

```js
await fetch('/api/token/', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ' + token,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    name: '画布生成',
    remain_quota: 500000,      // 单位是额度，500000 = $1
    expired_time: -1,          // -1 = 永不过期
    unlimited_quota: false,
  }),
})
```

新建的响应里**包含完整 key**，这是最省事的一次性获取方式。

---

## 五、可用接口速查

以下接口都可用 `Authorization: Bearer <accessToken>` 调用（同源时也可依赖 cookie）。

| 方法 | 路径 | 用途 | 备注 |
| --- | --- | --- | --- |
| `POST` | `/api/user/auth/refresh` | 刷新 access token | 需 cookie，返回 `data.access_token` |
| `GET` | `/api/user/self` | 当前用户信息 | id / username / role / quota |
| `GET` | `/api/token/?p=0&size=20` | 密钥列表 | **key 脱敏** |
| `POST` | `/api/token/:id/key` | 单个完整 key | 限流 |
| `POST` | `/api/token/batch/keys` | 批量完整 key | 限流 |
| `POST` | `/api/token/` | 新建密钥 | 响应含完整 key |
| `PUT` | `/api/token/` | 更新密钥 | |
| `DELETE` | `/api/token/:id` | 删除密钥 | |
| `GET` | `/api/status` | 站点状态 | 公开，无需鉴权 |
| `GET` | `/v1/models` | 模型列表 | 需 **sk-key** |
| `POST` | `/v1/chat/completions` | 对话 | 需 **sk-key**，支持 `stream: true` |

**关键区分**

- `/api/*` = 控制台接口，认 **access token**（15 分钟）
- `/v1/*` = 模型接口，认 **sk-key**（长期有效）

两者不能互换。想调模型必须先换 sk-key。

---

## 六、画布产品接入建议

### 方案 A：同域子路径（推荐）

画布部署在 `https://ai.leefun.top/canvas/`，与主站同一个域名。

```nginx
location /canvas/ {
    proxy_pass http://127.0.0.1:13005;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
    proxy_read_timeout 600s;
}
```

菜单配成 `type: html` 或 `iframe` + 相对路径 `/canvas/`。

| 好处 | 说明 |
| --- | --- |
| 免登录零代码 | 同源，cookie 自动带 |
| 不用 CORS | 同源请求 |
| 不用 `shareSession` | 也就没有 token 在 `postMessage` 里传的暴露面 |
| 不用改 new-api | 无需配置 `CORS_ALLOW_ORIGINS` |

画布里的代码就是最朴素的那套：

```js
const { data } = await (await fetch('/api/user/auth/refresh', {
  method: 'POST', credentials: 'include',
})).json()

const list = await (await fetch('/api/token/?p=0&size=1', {
  headers: { Authorization: 'Bearer ' + data.access_token },
})).json()

const { data: { key } } = await (await fetch(
  `/api/token/${list.data.items[0].id}/key`,
  { method: 'POST', headers: { Authorization: 'Bearer ' + data.access_token } },
)).json()

// key 可用于 /v1/*
```

### 方案 B：独立域名

画布在 `https://canvas.leefun.top`，需要额外两步：

**① new-api 开 CORS**

```
CORS_ALLOW_ORIGINS=https://canvas.leefun.top
```

否则 `GET /api/token/` 会被浏览器拦。

**② 菜单勾 `shareSession`**，画布按 3.3 的握手拿 `accessToken`。

**注意**：跨域时 cookie 不会发送，所有请求都必须显式带 `Authorization` 头。

### 选题建议

| 场景 | 选 |
| --- | --- |
| 画布由你们自己开发，能控制部署路径 | **方案 A** |
| 画布必须独立域名（品牌、多租户） | 方案 B |
| 只是嵌第三方产品（Figma、白板服务） | `iframe`，不勾 `shareSession` |

---

## 七、安全边界

### 7.1 `html` 等同管理员权限

`html` 条目能读改父页面 DOM、读全站 localStorage、带 cookie 调任何接口。
**能编辑菜单配置的人 = 能取得全体用户会话。**

因此：

- 菜单编辑入口只给超级管理员，不要下放给普通管理员
- 不要接受来路不明的 HTML 片段（包括"AI 生成的示例代码"）
- 单页内部的 `innerHTML` 必须转义用户输入（key 名称、用户名都可能带标签）

### 7.2 `iframe` 的边界

跨域隔离是浏览器给的，不是我们写的——`window.parent` 会直接抛错。

但它仍然拿得到：

- 我们主动塞给它的 `accessToken`（如果勾了 `shareSession`）
- 设备权限（摄像头、麦克风、屏幕共享）

所以 `shareSession` 只对**自己控制代码**的域名开启，白名单里永远只放自家域名。

### 7.3 白名单校验的是配置错误，不是入侵

`sessionSharing.origins` 防的是"手滑写错域名，把 token 发给别人"。
能改服务器文件的人本来就能改 `index.js`，这个问题不在这一层解决。

### 7.4 不要给 `html` 页面持久化 key

`html` 页面里的 `localStorage` 是主站的 `localStorage`。把 sk-key 存进去，
等于把 key 明文放在浏览器里，任何同源脚本（包括以后新增的其他 `html` 菜单）
都能读到。用完即弃，需要时再取。

---

## 八、拖拽排序

分组和菜单都支持拖拽重排，拖动时目标位置会显示 2px 主色插入线。

- **菜单**：直接改数组顺序
- **分组**：拖动后重新分配 `order`（`10, 20, 30…`）

分组必须重排 `order`，因为侧边栏是按 `order` 排序的，不是按数组顺序：

```ts
visibleGroups.sort((a, b) => (a.order ?? 100) - (b.order ?? 100))
```

只交换数组元素而不更新 `order`，界面上拖成功了但侧边栏纹丝不动。

拖拽只改本地草稿，**点「保存更改」才写库**。