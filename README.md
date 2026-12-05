# pay-hub

自建支付与登录网关，一个进程干三件事：

1. **易支付协议 facade** —— 让 New API 用「易支付」这个支付方式就能收微信 / 支付宝，调用方零改造。
2. **微信支付 V3 + 支付宝直连** —— 钱直接进自己的商户号，不过任何第三方平台。
3. **公众号扫码登录 + OAuth 转换层** —— 用户扫一下公众号二维码（关注即登录），再转成 New API 认的 OAuth2 标准协议。

纯 Go 标准库实现，**零第三方依赖**，单二进制 + 一个 JSON 文件，Docker 镜像约 15 MB。

---

## 1. 它是怎么串起来的

```
                    ┌──────────────────── pay-hub :9219 ────────────────────┐
浏览器/Nginx 443 ───▶│ /submit.php /mapi.php /api.php   易支付协议（MD5）      │
                    │ /pay/{订单号}                    收银台（扫码/公众号）   │
                    │ /notify/wechat /notify/alipay   通道回调（验签+解密）    │
                    │ /oauth/authorize → token → userinfo  OAuth2 转换层      │
                    │ /wx/server                       公众号事件（关注/扫码） │
                    │ /admin                           后台（订单/金额/登录）  │
                    └───────┬───────────────┬───────────────┬───────────────┘
                            ▼               ▼               ▼
                     微信支付 V3 API   支付宝 openapi    公众号 API
                    （Native/JSAPI/H5） （当面付/网站支付）（二维码/网页授权）
```

一次充值，New API 看到的只是标准易支付：

```
New API 用户点充值
   → POST https://aiapi.leefun.top/submit.php   (pid/type/out_trade_no/money/notify_url/sign)
   → pay-hub 校验 MD5 → 落单 → 调微信 Native 拿 code_url
   → 302 到 /pay/{trade_no} 收银台，用户扫码付款
   → 微信回调 /notify/wechat（验签 + AES-GCM 解密 + 金额核对）→ 订单置为 paid
   → pay-hub 回调 New API 的 /api/user/epay/notify（trade_status=TRADE_SUCCESS + MD5 签名）
   → New API 给用户加额度
```

回调失败会自动重试（15s / 60s / 5m / 15m / 30m / 1h），并且每 30 秒主动查单一轮，**回调丢了也能补单**。

---

## 2. 快速开始（不需要任何商户号）

```bash
cp .env.example .env
sed -i 's/^MOCK=0/MOCK=1/' .env
sed -i 's/^ADMIN_TOKEN=.*/ADMIN_TOKEN=admin123/' .env
docker compose up -d --build
open http://127.0.0.1:9219/admin      # 口令 admin123
```

MOCK 模式下：

- 下单会返回假二维码（`weixin://wxpay/bizpayurl?pr=MOCK...`）；
- 收银台点「立即支付」、或后台订单行点「标记已付」，都会走完整的支付成功链路（含回调到 notify_url）；
- 扫码登录用 `/mock-qr?scene=xxx` 页面点「模拟扫码」即可。

本地直接跑也行：

```bash
go build -o pay-hub . && MOCK=1 ADMIN_TOKEN=admin123 EPAY_PID=1000 EPAY_KEY=testkey ./pay-hub
```

---

## 3. 生产部署

### 3.1 目录与密钥

```
pay-hub/
├── .env                 # 复制 .env.example 改
├── secrets/             # 只读挂载，别提交进 git
│   ├── apiclient_key.pem        # 微信商户 API 私钥
│   ├── wechat_pay_pub.pem       # 微信支付公钥（或平台证书 PEM）
│   ├── alipay_private_key.pem   # 支付宝应用私钥（PKCS8）
│   └── alipay_public_key.pem    # 支付宝公钥（不是应用公钥！）
└── data/store.json      # 订单/场景/令牌，自动原子写
```

### 3.2 Nginx 分流（单前缀 /paylogin/）

同一个 443 上跑着 New API，只加**两条** location，其余全部回 New API：

```nginx
location = /paylogin { return 301 /paylogin/; }
location /paylogin/  { proxy_pass http://127.0.0.1:9219; }   # 注意别在末尾加斜杠
```

对应 `.env`：`BASE_URL=https://aiapi.leefun.top`、`PATH_PREFIX=/paylogin`。
于是：`/paylogin/submit.php`、`/paylogin/pay/{单号}`、`/paylogin/notify/wechat`、`/paylogin/oauth/authorize`、`/paylogin/admin` 全部落在 pay-hub，`/`、`/api/…`、`/v1/…`、`/oauth/wechat-mp` 仍然是 New API。

**别把 :4443 给微信**——微信支付和公众号回调只认 80/443。完整示例见 `nginx.conf.example`。

### 3.3 后台

`https://aiapi.leefun.top/paylogin/admin`，用 `.env` 里的 `LOGIN_TOKEN` 登录（旧名 `ADMIN_TOKEN` 仍兼容），可看：今日订单/成交额/支付成功率/待支付/回调失败数/登录数、订单列表（搜索、标记已付、重发回调、关闭）、扫码登录记录、脱敏后的配置。也可以带 `X-Admin-Token` 头直接调 `/admin/api/*` 做监控。

---

## 4. 接 New API

### 4.1 支付（易支付）

New API 后台 → 设置 → 支付：

| 项 | 填什么 |
|---|---|
| 支付方式 | 启用「易支付」 |
| 易支付地址 | `https://aiapi.leefun.top/paylogin` |
| 商户 ID（pid） | `.env` 里的 `EPAY_PID`（默认 1000） |
| 商户密钥 | `.env` 里的 `EPAY_KEY` |
| 支付方式标识 | 由用户在充值页选，`wxpay` / `alipay` 原样透传给我们 |
| 回调地址 | 不用填，New API 自己带 `notify_url` |

还需要在后台勾选**支付合规声明**，否则支付功能是灰的（`controller/payment_compliance.go`）。

我们实现了三个入口，兼容彩虹易支付：

| 接口 | 方法 | 说明 |
|---|---|---|
| `/submit.php` | GET/POST | 标准收银台跳转，验签后 302 到 `/pay/{trade_no}` |
| `/mapi.php` | GET/POST | 统一下单，返回 `{code,trade_no,payurl,qrcode,money}` |
| `/api.php` | GET | `act=order&trade_no=` 或 `out_trade_no=` 查单，`status=1` 表示已付 |

签名算法与彩虹一致：剔除 `sign`、`sign_type` 和空值 → 参数名 ASCII 升序 → `k=v&k=v` → 末尾**直接拼密钥** → MD5 小写。

### 4.2 登录（自定义 OAuth）

New API 后台 → 设置 → 自定义 OAuth，新建一个 provider（slug 例如 `wechat-mp`）：

| 项 | 值 |
|---|---|
| 名称 | 微信扫码登录 |
| Slug | `wechat-mp` |
| Client ID | `OAUTH_CLIENT_ID`（默认 `new-api`） |
| Client Secret | `OAUTH_CLIENT_SECRET` |
| Authorization Endpoint | `https://aiapi.leefun.top/paylogin/oauth/authorize` |
| Token Endpoint | `https://aiapi.leefun.top/paylogin/oauth/token` |
| UserInfo Endpoint | `https://aiapi.leefun.top/paylogin/oauth/userinfo` |
| Auth Style | 参数方式（client_id/secret 放在表单里，不是 Basic） |
| User ID 字段 | `openid` |
| 用户名 字段 | `nickname` |
| 邮箱 字段 | 留空 |
| 回调地址 | `https://aiapi.leefun.top/oauth/wechat-mp` |

链路：用户点「微信登录」→ New API 跳 `authorize` → 我们出公众号带参二维码 → 用户扫码关注 → 微信把 `subscribe/SCAN` 事件推到 `/wx/server` → 我们记录 `scene ↔ openid` → 前端轮询到成功 → 302 回 New API 的 `/oauth/wechat-mp?code=...&state=...` → New API 用 code 换 token → 带 Bearer 拉 `/oauth/userinfo` 拿 `openid/nickname` → 建号或登录。

在微信内置浏览器里打开时会走 `snsapi_base` 静默授权，不弹授权页。

> **必须是认证服务号。** 订阅号没有网页授权和 JSAPI 权限；服务号做唯一身份源（不同公众号的 openid 不互通），订阅号只发内容。

---

## 5. 公众号配置

公众号后台 → 设置与开发 → 基本配置：

- 服务器地址（URL）：`https://aiapi.leefun.top/paylogin/wx/server`
- Token：与 `.env` 的 `MP_TOKEN` 一致
- 消息加解密方式：**明文模式**（本项目只实现明文签名校验）
- IP 白名单：加上服务器出口 IP（获取 `access_token` 必需）
- JS 接口安全域名 / 网页授权域名：`aiapi.leefun.top`

微信的硬约束：只回调 80/443、5 秒内必须回 200（我们立刻回 `success`，后续走异步）、`signature = sha1(sort(token, timestamp, nonce))`。

---

## 6. 微信支付 / 支付宝配置

**微信支付 V3**（商户平台）：
- 关联 AppID：填服务号的 AppID（JSAPI 必须 AppID 与商户号绑定）
- APIv3 密钥：32 位，填 `WXPAY_APIV3_KEY`
- 商户 API 证书：`apiclient_key.pem` → `secrets/`，序列号填 `WXPAY_SERIAL_NO`
- 支付回调：`https://aiapi.leefun.top/paylogin/notify/wechat`（也可用请求里自带的值）

**支付宝**（开放平台，当面付 + 电脑网站支付）：
- 应用私钥 → `secrets/alipay_private_key.pem`（PKCS8）
- **支付宝公钥**（不是应用公钥）→ `secrets/alipay_public_key.pem`
- 授权回调/异步通知：`https://aiapi.leefun.top/paylogin/notify/alipay`

---

## 6.5 Web 界面

后台 `https://aiapi.leefun.top/paylogin/admin`：

| 区块 | 内容 |
|---|---|
| 概览 | 今日成交 / 支付成功率 / 待支付（含待收金额）/ 累计成交（含均单价）/ 今日订单 / 今日关闭 / 超时补付 / 回调失败 / 扫码登录 |
| 近 7 天 | 逐日柱状：浅蓝=未付金额，深绿=已支付金额，hover 看当日明细 |
| 订单表 | 时间（含「N 分钟前」）、平台单号、商户单号、渠道/模式、标题、金额、状态（含「超时补付」）、回调结果；支持关键字、状态、渠道、时间范围、只看补付、每页条数、翻页、导出 CSV |
| 订单详情 | 点任意行右侧滑出：订单 / 支付（上游单号、openid、prepay_id、支付链接）/ 回调（地址、结果、次数、报错）/ 时间线（创建→支付耗时）/ 客户端 IP / 原始 JSON，逐项可复制 |
| 扫码登录 | scene、openid、昵称、状态、时间 |
| 运行配置 | 地址、前缀、数据目录、MOCK、PID、密钥（脱敏）、有效期、自动关单、扫描间隔、订单标题模板、各渠道配置状态、回调地址 |

收银台 `/paylogin/pay/{单号}`：金额 + 标题 + 渠道徽标、二维码/跳转按钮、剩余支付倒计时、订单号、创建时间、有效至、支付方式；已支付展示支付时间与「返回商户」，已关闭展示关闭时间与「未产生扣款」提示；小屏自适应，手机竖屏可用。

---

## 7. 目录结构

```
pay-hub/
├── main.go          # 路由装配 + 启动 + MOCK 路由挂载
├── config.go        # 全部 env 驱动
├── sign.go          # 易支付 MD5 / RSA 加载与签名 / 支付宝 RSA2 / 金额换算（big.Int）
├── store.go         # JSON 存储：订单 / 扫码场景 / 授权码 / 令牌 / 统计
├── wechatpay.go     # 微信 V3：Native / JSAPI / H5 / 查单 / 关单 / 回调验签解密
├── alipay.go        # 支付宝：precreate / page.pay / query / close / 回调验签
├── wechatmp.go      # 公众号：access_token 缓存 / 带参二维码 / 事件 XML / 网页授权
├── epay.go          # 易支付协议 + 收银台
├── notify.go        # 商户回调（含重试）+ 通道回调 + 主动查单对账
├── oauth.go         # OAuth2 转换层（authorize / token / userinfo）
├── wx.go            # 公众号事件、扫码轮询、微信内授权、JSAPI 补单
├── admin.go         # 后台 API
└── web/             # home.html（站点首页 + app.js/styles.css/assets）、cashier.html、login.html、admin.html、qrcode.js
```

### 站点首页

- `/` 与 `/home` 都出 `web/home.html`；优先读 `STORE_DIR/home.html`，改首页不用重新编译。
- 首页样式/脚本/图片由 pay-hub 内嵌直出，统一挂在 `/site/` 下（`/site/styles.css`、`/site/app.js`、`/site/assets/*`），Nginx 需把 `/` 和 `/site/` 一并反代（见 `nginx.conf.example`）。放在 `/site/` 而不是 `/assets/`，是为了不和 New API 前端自己的 `/assets/` 冲突。
- 旧版首页保留在 `web/home.legacy.html`，需要回退时把它复制成 `web/home.html` 即可。
- 原始运维速查页移到 `/_info`。

---

## 8. 安全要点

- 所有金额转成「分」用整数比较，回调金额与订单金额不一致直接忽略并记日志。
- 微信回调：验 `Wechatpay-Timestamp/Nonce/Signature` + AES-GCM 解密，密钥长度强校验 32 字节。
- 支付宝回调：RSA2 验签 + `app_id` 比对。
- 商户单号幂等：同一 `pid + out_trade_no` 已支付则拒绝再次下单；`MarkPaid` 幂等，重复回调不会重复加额度。
- 超时关单：订单 `ORDER_TTL_MINUTES`（默认 30）分钟未支付自动置为 `closed`；后台协程每 `CLOSE_SWEEP_SECONDS`（默认 30）秒扫一次，收银台进页面时也会就地判定，双保险。关闭后若用户仍完成付款，回调照常入账并打 `late` 标记（后台显示「超时补付」），不丢钱。
- 授权码一次性、120 秒过期；token 1 小时；扫码场景 24 小时清理。
- `/mock/*` 只在 `MOCK=1` 时挂载，生产环境 404。
- 后台默认只认 `LOGIN_TOKEN`（登录框输入即建立 12 小时 cookie 会话），`ADMIN_READ_TOKEN` 只能读、不能改；建议在 Nginx 上再加 IP 白名单。

---

## 9. 常见问题

**收银台二维码不显示？** 通道下单失败时收银台会显示错误并允许重试，先在后台看订单的 `mode` 与日志。

**微信回调 400？** 检查 APIv3 密钥是否 32 字节、平台公钥是否配了、`/notify/wechat` 是否真的是 443 走到本服务。

**扫码后没反应？** 公众号后台服务器地址是否指向 `/wx/server`、Token 是否一致、是否用的是认证服务号、消息加解密是否为明文模式。

**New API 登录报 userinfo 空？** User ID 字段要填 `openid`（gjson 语法），别填 `data.openid`。

**想让支付宝也支持手机浏览器？** 现在 PC 走当面付扫码，手机可用同一二维码长按识别；需要 H5 支付的话在 `alipay.go` 加 `alipay.trade.wap.pay` 即可。
