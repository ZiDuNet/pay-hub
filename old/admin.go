package main

import (
	"crypto/subtle"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Admin 极简后台：口令登录 + JSON API。
type Admin struct {
	app      *App
	sessions map[string]time.Time
	mu       sync.Mutex
}

func NewAdmin(app *App) *Admin {
	return &Admin{app: app, sessions: map[string]time.Time{}}
}

func (ad *Admin) session(c *http.Cookie) bool {
	if c == nil {
		return false
	}
	ad.mu.Lock()
	defer ad.mu.Unlock()
	exp, ok := ad.sessions[c.Value]
	if !ok || time.Now().After(exp) {
		delete(ad.sessions, c.Value)
		return false
	}
	return true
}

func (ad *Admin) authed(r *http.Request) bool {
	if c, err := r.Cookie("ph_admin"); err == nil && ad.session(c) {
		return true
	}
	// 允许用 header 直接调 API（脚本 / 监控）
	tok := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	if tok == "" {
		tok = r.Header.Get("X-Admin-Token")
	}
	if tok != "" {
		if ad.app.cfg.AdminToken != "" && subtle.ConstantTimeCompare([]byte(tok), []byte(ad.app.cfg.AdminToken)) == 1 {
			return true
		}
		if ad.app.cfg.AdminReadToken != "" && subtle.ConstantTimeCompare([]byte(tok), []byte(ad.app.cfg.AdminReadToken)) == 1 {
			return true
		}
	}
	return false
}

func (ad *Admin) handlePage(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	if !ad.authed(r) {
		_ = ad.app.tpl.ExecuteTemplate(w, "admin_login", map[string]any{"Error": ""})
		return
	}
	_ = ad.app.tpl.ExecuteTemplate(w, "admin", map[string]any{"Mock": ad.app.cfg.Mock, "Base": ad.app.cfg.BaseURL})
}

func (ad *Admin) handleLogin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Redirect(w, r, ad.app.cfg.Path("/admin"), http.StatusFound)
		return
	}
	_ = r.ParseForm()
	token := strings.TrimSpace(r.Form.Get("token"))
	cfg := ad.app.cfg
	if cfg.AdminToken == "" || subtle.ConstantTimeCompare([]byte(token), []byte(cfg.AdminToken)) != 1 {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.WriteHeader(http.StatusUnauthorized)
		_ = ad.app.tpl.ExecuteTemplate(w, "admin_login", map[string]any{"Error": "口令不正确"})
		return
	}
	sid := randomHex(24)
	ad.mu.Lock()
	ad.sessions[sid] = time.Now().Add(12 * time.Hour)
	ad.mu.Unlock()
	http.SetCookie(w, &http.Cookie{
		Name: "ph_admin", Value: sid, Path: ad.app.cfg.Path("/"), HttpOnly: true,
		Secure:   strings.HasPrefix(ad.app.cfg.BaseURL, "https://"),
		SameSite: http.SameSiteLaxMode, MaxAge: 12 * 3600,
	})
	http.Redirect(w, r, ad.app.cfg.Path("/admin"), http.StatusFound)
}

func (ad *Admin) handleLogout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie("ph_admin"); err == nil {
		ad.mu.Lock()
		delete(ad.sessions, c.Value)
		ad.mu.Unlock()
	}
	http.SetCookie(w, &http.Cookie{Name: "ph_admin", Value: "", Path: ad.app.cfg.Path("/"), MaxAge: -1})
	http.Redirect(w, r, ad.app.cfg.Path("/admin"), http.StatusFound)
}

func (ad *Admin) handleAPI(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if !ad.authed(r) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"ok":false,"msg":"未登录"}`))
		return
	}
	writeJSON := func(v any) {
		b, _ := json.Marshal(v)
		_, _ = w.Write(b)
	}
	cfg, store := ad.app.cfg, ad.app.store
	path := strings.TrimPrefix(r.URL.Path, "/admin/api/")

	switch {
	case path == "stats":
		writeJSON(map[string]any{
			"ok":    true,
			"stats": store.Stats(),
			"trend": store.Trend(atoiDefault(r.URL.Query().Get("days"), 7)),
			"channels": map[string]bool{
				"wechat": ad.app.wx.Enabled(),
				"alipay": ad.app.ali.Enabled(),
				"mp":     ad.app.mp.Enabled(),
				"mock":   cfg.Mock,
			},
			"runtime": map[string]any{
				"now":            time.Now().Unix(),
				"base_url":       cfg.BaseURL,
				"prefix":         cfg.PathPrefix,
				"order_ttl":      cfg.OrderTTL,
				"sweep_seconds":  cfg.SweepSec,
				"auto_close":     cfg.AutoClose,
				"min_topup":      cfg.MinTopUp,
				"order_name_tpl": cfg.OrderNameTpl,
			},
		})

	case path == "orders":
		q := OrderQuery{
			Keyword: r.URL.Query().Get("q"),
			Status:  r.URL.Query().Get("status"),
			Type:    r.URL.Query().Get("type"),
			From:    atoi64Default(r.URL.Query().Get("from"), 0),
			To:      atoi64Default(r.URL.Query().Get("to"), 0),
			Late:    atoiDefault(r.URL.Query().Get("late"), 0),
			Limit:   atoiDefault(r.URL.Query().Get("limit"), 50),
			Offset:  atoiDefault(r.URL.Query().Get("offset"), 0),
		}
		list, total := store.ListOrders(q)
		writeJSON(map[string]any{"ok": true, "total": total, "list": list})

	case path == "scenes":
		writeJSON(map[string]any{"ok": true, "list": store.ListScenes(50)})

	case path == "config":
		mask := func(s string) string {
			if s == "" {
				return ""
			}
			if len(s) <= 6 {
				return "***"
			}
			return s[:4] + "***" + s[len(s)-2:]
		}
		writeJSON(map[string]any{"ok": true, "config": map[string]any{
			"base_url": cfg.BaseURL, "mock": cfg.Mock, "epay_pid": cfg.EpayPID,
			"epay_key": mask(cfg.EpayKey), "min_topup": cfg.MinTopUp, "order_ttl": cfg.OrderTTL,
			"order_name_tpl": cfg.OrderNameTpl, "auto_close": cfg.AutoClose, "sweep_seconds": cfg.SweepSec,
			"path_prefix": cfg.PathPrefix, "store_dir": cfg.StoreDir, "login_token_set": cfg.AdminToken != "",
			"wxpay_mchid": cfg.WxMchID, "wxpay_appid": cfg.WxAppID,
			"wxpay_serial": cfg.WxSerialNo, "wxpay_apiv3": mask(cfg.WxAPIv3Key),
			"alipay_appid": cfg.AliAppID, "mp_appid": cfg.MpAppID,
			"mp_token": mask(cfg.MpToken), "oauth_client": cfg.OAuthClientID,
			"notify_wechat": cfg.WxPayNotifyURL, "notify_alipay": cfg.AliNotifyURL,
		}})

	case strings.HasPrefix(path, "orders/"):
		parts := strings.Split(strings.TrimPrefix(path, "orders/"), "/")
		tradeNo := parts[0]
		action := ""
		if len(parts) > 1 {
			action = parts[1]
		}
		o := store.GetOrder(tradeNo)
		if o == nil {
			w.WriteHeader(http.StatusNotFound)
			writeJSON(map[string]any{"ok": false, "msg": "订单不存在"})
			return
		}
		switch action {
		case "paid":
			_, changed := store.MarkPaid(tradeNo, "ADMIN-"+randomHex(4), "admin")
			if changed {
				go ad.app.notifyMerchant(tradeNo)
			}
			writeJSON(map[string]any{"ok": true, "changed": changed, "order": store.GetOrder(tradeNo)})
		case "notify":
			ad.app.notifyMerchant(tradeNo)
			writeJSON(map[string]any{"ok": true, "order": store.GetOrder(tradeNo)})
		case "close":
			store.UpdateOrder(tradeNo, func(x *Order) { x.Status = StatusClosed })
			writeJSON(map[string]any{"ok": true, "order": store.GetOrder(tradeNo)})
		default:
			writeJSON(map[string]any{"ok": true, "order": o})
		}

	default:
		w.WriteHeader(http.StatusNotFound)
		writeJSON(map[string]any{"ok": false, "msg": "unknown api"})
	}
}

func atoi64Default(s string, def int64) int64 {
	if s == "" {
		return def
	}
	n, err := strconv.ParseInt(s, 10, 64)
	if err != nil {
		return def
	}
	return n
}

func atoiDefault(s string, def int) int {
	if s == "" {
		return def
	}
	n, err := strconv.Atoi(s)
	if err != nil {
		return def
	}
	return n
}
