package main

import (
	"bytes"
	"embed"
	"io/fs"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"strings"
	"time"
)

// distFS 内嵌 New API 前端构建产物（web/dist）。
// 目录里没有 index.html 时视为未内嵌，运行时改用 WEB_DIR 指定的目录。
//
//go:embed all:web/dist
var distFS embed.FS

// newAPIPrefixes 需要反代给 New API 的路径前缀。
var newAPIPrefixes = []string{"/api/", "/v1/", "/v1beta/", "/mj/", "/pg/"}

// legacyRoutes 旧站链接 → New API 前端路由。
var legacyRoutes = map[string]string{
	"/login":  "/sign-in",
	"/signup": "/sign-up",
}

// frontend 负责把 New API 的前端产物挂在 pay-hub 的根路径上，并把接口反代回 New API。
type frontend struct {
	fsys  fs.FS
	index []byte
	proxy http.Handler
	src   string
}

func newFrontend(cfg *Config) *frontend {
	f := &frontend{}

	if fsys, src := resolveFrontendFS(cfg.WebDir); fsys != nil {
		if data, err := fs.ReadFile(fsys, "index.html"); err == nil {
			f.fsys, f.index, f.src = fsys, data, src
		}
	}
	if f.fsys == nil {
		log.Printf("[web] 未找到前端产物：WEB_DIR=%q 且未内嵌 web/dist/index.html，前端页面将不可用", cfg.WebDir)
	} else {
		log.Printf("[web] 前端产物已就绪：%s", f.src)
	}

	if !cfg.NewAPIProxy {
		log.Printf("[web] 接口反代已关闭：/api /v1 /mj /pg /v1beta 应由网关直连 New API（生产推荐）")
		return f
	}
	if base := strings.TrimSpace(cfg.NewAPIBaseURL); base != "" {
		u, err := url.Parse(base)
		if err != nil || u.Scheme == "" || u.Host == "" {
			log.Fatalf("NEWAPI_BASE_URL 无效: %q（示例 http://127.0.0.1:3000）", base)
		}
		f.proxy = newAPIProxy(u)
		log.Printf("[web] 本地联调模式：接口反代 → %s（生产请设 NEWAPI_PROXY=false）", base)
	} else {
		log.Printf("[web] NEWAPI_PROXY=true 但 NEWAPI_BASE_URL 为空，接口不会被转发")
	}

	return f
}

// resolveFrontendFS 先看 WEB_DIR，再看内嵌产物。
func resolveFrontendFS(webDir string) (fs.FS, string) {
	if webDir != "" {
		if st, err := os.Stat(filepath.Join(webDir, "index.html")); err == nil && !st.IsDir() {
			return os.DirFS(webDir), "dir:" + webDir
		}
		log.Printf("[web] WEB_DIR=%q 下没有 index.html，回退到内嵌产物", webDir)
	}
	sub, err := fs.Sub(distFS, "web/dist")
	if err != nil {
		return nil, ""
	}
	if _, err := fs.Stat(sub, "index.html"); err != nil {
		return nil, ""
	}
	return sub, "embed:web/dist"
}

func newAPIProxy(target *url.URL) http.Handler {
	return &httputil.ReverseProxy{
		// SSE / 流式响应必须立刻刷出，不能攒包
		FlushInterval: -1,
		Director: func(req *http.Request) {
			proto := "http"
			if req.TLS != nil {
				proto = "https"
			}
			if h := req.Header.Get("X-Forwarded-Proto"); h != "" {
				proto = h
			}
			host := req.Host
			req.Header.Set("X-Forwarded-Host", host)
			req.Header.Set("X-Forwarded-Proto", proto)
			req.Header.Set("X-Real-IP", req.RemoteAddr)

			req.URL.Scheme = target.Scheme
			req.URL.Host = target.Host
			req.URL.Path = joinURLPath(target.Path, req.URL.Path)
			// 故意保留原始 Host：New API 的会话 Origin 校验按 Host 与 Origin 比对，
			// 改成 127.0.0.1:3000 会让 /api/user/auth/refresh 被判为跨源。
		},
		ErrorHandler: func(w http.ResponseWriter, r *http.Request, err error) {
			log.Printf("[web] 反代 %s 失败: %v", r.URL.Path, err)
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			w.WriteHeader(http.StatusBadGateway)
			_, _ = w.Write([]byte(`{"success":false,"message":"New API 暂时不可用"}`))
		},
	}
}

func joinURLPath(base, p string) string {
	switch {
	case base == "":
		return p
	case strings.HasSuffix(base, "/") && strings.HasPrefix(p, "/"):
		return base + p[1:]
	case !strings.HasSuffix(base, "/") && !strings.HasPrefix(p, "/"):
		return base + "/" + p
	default:
		return base + p
	}
}

// Mount 在给定 mux 上注册反代、静态资源与 SPA 兜底。
// 根路径 "/" 由前端 SPA 自己渲染（New API Web 是一等公民）。
func (f *frontend) Mount(mux *http.ServeMux) {
	for _, prefix := range newAPIPrefixes {
		if f.proxy != nil {
			mux.Handle(prefix, f.proxy)
			continue
		}
		// 生产环境这些前缀由 Nginx 直连 New API，不经过本进程。
		// 这里显式报错，避免请求被 SPA 兜底成 HTML（那会让人误以为接口 404）。
		mux.HandleFunc(prefix, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			w.WriteHeader(http.StatusBadGateway)
			_, _ = w.Write([]byte(`{"success":false,"message":"该接口应由网关直连 New API（NEWAPI_PROXY=false）"}`))
		})
	}

	if f.fsys != nil {
		fileServer := http.FileServer(http.FS(f.fsys))
		// 产物形如 dist/static/js/*，路径原样透传即可
		mux.Handle("/static/", cacheFor(fileServer))
		mux.HandleFunc("/favicon.ico", f.serveRootFile("favicon.ico"))
	}

	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if to, ok := legacyRoutes[r.URL.Path]; ok {
			http.Redirect(w, r, to, http.StatusFound)
			return
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.NotFound(w, r)
			return
		}
		if f.fsys == nil {
			http.NotFound(w, r)
			return
		}
		// 带扩展名 → 当作静态文件；找不到就 404，避免把图片错当页面
		if ext := path.Ext(r.URL.Path); ext != "" {
			f.serveRootFile(strings.TrimPrefix(r.URL.Path, "/"))(w, r)
			return
		}
		f.serveIndex(w, r)
	})
}

func (f *frontend) serveIndex(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	_, _ = w.Write(f.index)
}

func (f *frontend) serveRootFile(name string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if f.fsys == nil || name == "" {
			http.NotFound(w, r)
			return
		}
		data, err := fs.ReadFile(f.fsys, name)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Cache-Control", "public, max-age=86400")
		http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(data))
	}
}

func cacheFor(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		next.ServeHTTP(w, r)
	})
}

