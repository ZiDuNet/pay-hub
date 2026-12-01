package main

import (
	"embed"
	"html/template"
	"log"
	"net/http"
	"strings"
	"time"
)

//go:embed web/*.html web/qrcode.js
var webFS embed.FS

func main() {
	cfg := LoadConfig()
	if cfg.AdminToken == "" {
		log.Printf("[warn] ADMIN_TOKEN 为空，任何口令都能登录后台，请在 .env 里设置")
	}
	store, err := NewStore(cfg.StoreDir)
	if err != nil {
		log.Fatalf("初始化存储失败: %v", err)
	}
	tpl, err := template.ParseFS(webFS, "web/*.html")
	if err != nil {
		log.Fatalf("模板解析失败: %v", err)
	}

	app := &App{
		cfg:   cfg,
		store: store,
		wx:    NewWxPay(cfg),
		ali:   NewAlipay(cfg),
		mp:    NewMp(cfg),
		tpl:   tpl,
	}
	app.admin = NewAdmin(app)

	mux := http.NewServeMux()

	// 静态资源
	mux.HandleFunc("/static/qrcode.js", func(w http.ResponseWriter, r *http.Request) {
		raw, err := webFS.ReadFile("web/qrcode.js")
		if err != nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/javascript; charset=utf-8")
		w.Header().Set("Cache-Control", "public, max-age=86400")
		_, _ = w.Write(raw)
	})

	// 易支付协议
	mux.HandleFunc("/submit.php", app.handleSubmit)
	mux.HandleFunc("/mapi.php", app.handleMapi)
	mux.HandleFunc("/api.php", app.handleAPI)

	// 收银台 & 状态轮询
	mux.HandleFunc("/pay/", func(w http.ResponseWriter, r *http.Request) {
		switch {
		case strings.HasSuffix(r.URL.Path, "/status"):
			app.handlePayStatus(w, r)
		case strings.HasSuffix(r.URL.Path, "/jsapi"):
			app.handleOrderJSAPI(w, r)
		default:
			app.handleCashier(w, r)
		}
	})
	mux.HandleFunc("/pay/return", app.handleReturn)

	// 支付回调
	mux.HandleFunc("/notify/wechat", app.handleWechatNotify)
	mux.HandleFunc("/notify/alipay", app.handleAlipayNotify)

	// New API 自定义 OAuth
	mux.HandleFunc("/oauth/authorize", app.handleAuthorize)
	mux.HandleFunc("/oauth/status", app.handleSceneStatus)
	mux.HandleFunc("/oauth/land", app.handleLand)
	mux.HandleFunc("/oauth/token", app.handleToken)
	mux.HandleFunc("/oauth/userinfo", app.handleUserInfo)
	mux.HandleFunc("/oauth/health", app.handleOAuthHealth)

	// 公众号事件 / 扫码
	mux.HandleFunc("/wx/server", app.handleWxServer)
	mux.HandleFunc("/wx/qr", app.handleWxQR)
	mux.HandleFunc("/wx/poll", app.handleSceneStatus)
	mux.HandleFunc("/wx/oauth", app.handleWxOAuth)
	mux.HandleFunc("/wx/oauth/cb", app.handleWxOAuthCb)

	// MOCK 辅助（只在 MOCK=1 时挂载，生产环境直接 404，避免伪造支付/登录）
	if cfg.Mock {
		mux.HandleFunc("/mock-qr", app.handleMockQR)
		mux.HandleFunc("/mock/scan", app.handleMockScan)
		mux.HandleFunc("/mock/pay/", func(w http.ResponseWriter, r *http.Request) {
			tradeNo := strings.TrimPrefix(r.URL.Path, "/mock/pay/")
			if _, ok := store.MarkPaid(tradeNo, "MOCK-"+randomHex(4), "mock"); !ok {
				app.epayJSON(w, map[string]any{"ok": false, "msg": "订单不存在或已支付"})
				return
			}
			go app.notifyMerchant(tradeNo)
			app.epayJSON(w, map[string]any{"ok": true})
		})
	}

	// 后台
	mux.HandleFunc("/admin", app.admin.handlePage)
	mux.HandleFunc("/admin/", app.admin.handlePage)
	mux.HandleFunc("/admin/login", app.admin.handleLogin)
	mux.HandleFunc("/admin/logout", app.admin.handleLogout)
	mux.HandleFunc("/admin/api/", app.admin.handleAPI)

	// 首页 / 健康检查
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		_, _ = w.Write([]byte(`{"ok":true,"service":"pay-hub","alipay":` + boolStr(app.ali.Enabled()) + `,"wechat":` + boolStr(app.wx.Enabled()) + `,"mp":` + boolStr(app.mp.Enabled()) + `,"mock":` + boolStr(cfg.Mock) + `}`))
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write([]byte(`<!doctype html><meta charset="utf-8"><title>pay-hub</title>
<body style="font:15px/1.7 -apple-system,system-ui;max-width:640px;margin:12vh auto;padding:0 20px;color:#1b1f24">
<h1 style="font-size:20px">pay-hub</h1>
<p style="color:#6b7280">易支付协议 + 微信/支付宝直连 + 公众号扫码登录，单进程自建支付网关。</p>
<ul style="color:#374151">
<li><a href="/admin">管理后台</a></li>
<li>易支付入口：<code>/submit.php</code>、<code>/mapi.php</code>、<code>/api.php</code></li>
<li>New API OAuth：<code>/oauth/authorize</code></li>
<li>健康检查：<a href="/healthz">/healthz</a></li>
</ul></body>`))
	})

	// 后台任务
	go app.reconcile()

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           logging(mux),
		ReadHeaderTimeout: 10 * time.Second,
	}
	log.Printf("pay-hub 启动于 :%s  base=%s  mock=%v  wechat=%v  alipay=%v  mp=%v",
		cfg.Port, cfg.BaseURL, cfg.Mock, app.wx.Enabled(), app.ali.Enabled(), app.mp.Enabled())
	if err := srv.ListenAndServe(); err != nil {
		log.Fatal(err)
	}
}

func boolStr(b bool) string {
	if b {
		return "true"
	}
	return "false"
}

func logging(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		h.ServeHTTP(w, r)
		if !strings.HasPrefix(r.URL.Path, "/static/") {
			log.Printf("%s %s %s", r.Method, r.URL.Path, time.Since(start).Round(time.Millisecond))
		}
	})
}
