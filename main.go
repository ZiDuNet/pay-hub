package main

import (
	"embed"
	"html/template"
	"io/fs"
	"log"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

//go:embed web/*.html web/qrcode.js web/styles.css web/app.js web/assets
var webFS embed.FS

func main() {
	cfg := LoadConfig()
	if cfg.OAuthClientSecret == "" {
		log.Printf("[warn] OAUTH_CLIENT_SECRET 为空，任何 client 都能用 code 换 token，请设置")
	}
	if cfg.AdminToken == "" {
		log.Printf("[warn] LOGIN_TOKEN 为空，任何口令都能登录后台，请在 .env 里设置")
	}
	store, err := NewStore(cfg.StoreDir)
	if err != nil {
		log.Fatalf("初始化存储失败: %v", err)
	}
	// 模板里的 {{p "/x"}} 会补上 PATH_PREFIX
	tpl, err := template.New("web").Funcs(template.FuncMap{
		"p": func(s string) string { return cfg.Path(s) },
	}).ParseFS(webFS, "web/*.html")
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

	// 站点首页（web/home.html）用到的样式、脚本与图片，编译期内嵌后直出。
	assetsFS, err := fs.Sub(webFS, "web/assets")
	if err != nil {
		log.Fatalf("内嵌静态资源不可用: %v", err)
	}
	staticFile := func(name, ctype string) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			raw, err := webFS.ReadFile(name)
			if err != nil {
				http.NotFound(w, r)
				return
			}
			w.Header().Set("Content-Type", ctype)
			w.Header().Set("Cache-Control", "public, max-age=3600")
			_, _ = w.Write(raw)
		}
	}
	mux.HandleFunc("/styles.css", staticFile("web/styles.css", "text/css; charset=utf-8"))
	mux.HandleFunc("/app.js", staticFile("web/app.js", "application/javascript; charset=utf-8"))
	mux.Handle("/assets/", http.StripPrefix("/assets/", http.FileServer(http.FS(assetsFS))))

	// 易支付协议
	mux.HandleFunc("/submit.php", rateLimit(app.handleSubmit, 30))
	mux.HandleFunc("/mapi.php", rateLimit(app.handleMapi, 30))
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

	// 站点首页（LeeFun-AI 静态页）：nginx 用 location = / 反代到这里
	mux.HandleFunc("/home", app.handleHome)
	mux.HandleFunc("/home.html", app.handleHome)

	// 首页 / 健康检查
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		_, _ = w.Write([]byte(`{"ok":true,"service":"pay-hub","alipay":` + boolStr(app.ali.Enabled()) + `,"wechat":` + boolStr(app.wx.Enabled()) + `,"mp":` + boolStr(app.mp.Enabled()) + `,"mock":` + boolStr(cfg.Mock) + `}`))
	})
	// 站点根路径直接出首页（Nginx 只需 location = / 反代过来）
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" {
			http.NotFound(w, r)
			return
		}
		app.handleHome(w, r)
	})
	// 运维速查页（内部入口链接），放在 /_info，避免占用根路径
	mux.HandleFunc("/_info", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write([]byte(`<!doctype html><meta charset="utf-8"><title>pay-hub</title>
<body style="font:15px/1.7 -apple-system,system-ui;max-width:640px;margin:12vh auto;padding:0 20px;color:#1b1f24">
<h1 style="font-size:20px">pay-hub</h1>
<p style="color:#6b7280">易支付协议 + 微信/支付宝直连 + 公众号扫码登录，单进程自建支付网关。</p>
<ul style="color:#374151">
<li><a href="` + cfg.Path("/admin") + `">管理后台</a></li>
<li>易支付入口：<code>` + cfg.Path("/submit.php") + `</code>、<code>` + cfg.Path("/mapi.php") + `</code>、<code>` + cfg.Path("/api.php") + `</code></li>
<li>New API OAuth：<code>` + cfg.Path("/oauth/authorize") + `</code></li>
<li>健康检查：<a href="` + cfg.Path("/healthz") + `">` + cfg.Path("/healthz") + `</a></li>
</ul></body>`))
	})

	// 后台任务
	go app.reconcile()
	go app.sweepLoop()

	handler := logging(mux)
	if cfg.PathPrefix != "" {
		handler = logging(withPrefix(cfg.PathPrefix, mux))
	}

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
	}
	if cfg.AutoClose {
		log.Printf("[order] 自动关闭已开启：订单 %d 分钟未支付即关闭，扫描间隔 30s", cfg.OrderTTL)
	} else {
		log.Printf("[order] 自动关闭已关闭（AUTO_CLOSE=false），过期订单会一直挂着")
	}
	log.Printf("pay-hub 启动于 :%s  base=%s  prefix=%q  mock=%v  wechat=%v  alipay=%v  mp=%v",
		cfg.Port, cfg.BaseURL, cfg.PathPrefix, cfg.Mock, app.wx.Enabled(), app.ali.Enabled(), app.mp.Enabled())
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

// withPrefix 单前缀挂载：所有路由收敛到 /paylogin/ 之下，同时把前缀剥掉再进 mux。
func withPrefix(prefix string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == prefix {
			http.Redirect(w, r, prefix+"/", http.StatusFound)
			return
		}
		if !strings.HasPrefix(r.URL.Path, prefix+"/") {
			http.NotFound(w, r)
			return
		}
		r.URL.Path = strings.TrimPrefix(r.URL.Path, prefix)
		next.ServeHTTP(w, r)
	})
}

// rateLimit 极简 IP 限流（令牌桶），保护下单入口不被刷爆通道接口。
func rateLimit(next http.HandlerFunc, perMinute int) http.HandlerFunc {
	type bucket struct {
		tokens float64
		last   time.Time
	}
	var mu sync.Mutex
	buckets := map[string]*bucket{}
	capacity := float64(perMinute)
	refill := capacity / 60.0 // 每秒补充

	go func() {
		t := time.NewTicker(10 * time.Minute)
		for range t.C {
			mu.Lock()
			for k, b := range buckets {
				if time.Since(b.last) > 10*time.Minute {
					delete(buckets, k)
				}
			}
			mu.Unlock()
		}
	}()

	return func(w http.ResponseWriter, r *http.Request) {
		ip := r.Header.Get("X-Real-IP")
		if ip == "" {
			host, _, err := net.SplitHostPort(r.RemoteAddr)
			if err == nil {
				ip = host
			} else {
				ip = r.RemoteAddr
			}
		}
		mu.Lock()
		b, ok := buckets[ip]
		if !ok {
			b = &bucket{tokens: capacity, last: time.Now()}
			buckets[ip] = b
		}
		now := time.Now()
		b.tokens += now.Sub(b.last).Seconds() * refill
		if b.tokens > capacity {
			b.tokens = capacity
		}
		b.last = now
		allowed := b.tokens >= 1
		if allowed {
			b.tokens--
		}
		mu.Unlock()
		if !allowed {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusTooManyRequests)
			_, _ = w.Write([]byte("请求过于频繁，请稍后再试"))
			return
		}
		next(w, r)
	}
}
