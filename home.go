package main

import (
	"net/http"
	"os"
	"path/filepath"
)

// handleHome 输出站点首页（LeeFun-AI 静态页）。
//
// 读取顺序：
//  1. STORE_DIR/home.html —— 放到数据卷里即生效，改首页不用重新编译
//  2. 编译期内嵌的 web/home.html —— 兜底
//
// 单文件页面（CSS/JS 全内联），不依赖任何本地静态资源。
func (a *App) handleHome(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var body []byte
	if a.cfg.StoreDir != "" {
		if b, err := os.ReadFile(filepath.Join(a.cfg.StoreDir, "home.html")); err == nil && len(b) > 0 {
			body = b
		}
	}
	if body == nil {
		if b, err := webFS.ReadFile("web/home.html"); err == nil {
			body = b
		}
	}
	if body == nil {
		http.Error(w, "home.html 不存在：请把首页文件放到 STORE_DIR/home.html", http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Frame-Options", "SAMEORIGIN")
	w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
	if r.Method == http.MethodHead {
		return
	}
	_, _ = w.Write(body)
}
