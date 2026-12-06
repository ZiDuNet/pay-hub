package main

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// New API 自定义 OAuth（generic provider）适配层。
// 硬约束（new-api oauth/generic.go）：
//   - 换 token：POST 表单，client_id/client_secret/code/grant_type/redirect_uri
//   - userinfo：GET + Authorization: Bearer <token>

type oauthFlow struct {
	Redirect    string `json:"r"`
	State       string `json:"s"`
	ClientID    string `json:"c"`
	RedirectURI string `json:"d"`
}

func encodeFlow(f oauthFlow) string {
	raw, _ := json.Marshal(f)
	return base64.RawURLEncoding.EncodeToString(raw)
}

func decodeFlow(s string) (*oauthFlow, error) {
	raw, err := base64.RawURLEncoding.DecodeString(s)
	if err != nil {
		return nil, err
	}
	var f oauthFlow
	if err := json.Unmarshal(raw, &f); err != nil {
		return nil, err
	}
	return &f, nil
}

func (a *App) checkClient(clientID, clientSecret string) bool {
	if a.cfg.OAuthClientID != "" && clientID != a.cfg.OAuthClientID {
		return false
	}
	if a.cfg.OAuthClientSecret != "" && clientSecret != a.cfg.OAuthClientSecret {
		return false
	}
	return true
}

type oauthPageView struct {
	Key      string
	State    string
	QRImage  string
	TTL      int
	Mock     bool
	Error    string
	ClientID string
	Direct   bool
}

// handleAuthorize 浏览器入口：生成带参二维码并等待扫码。
func (a *App) handleAuthorize(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	redirectURI := q.Get("redirect_uri")
	if redirectURI == "" {
		http.Error(w, "missing redirect_uri", http.StatusBadRequest)
		return
	}
	// 防开放重定向 / code 被劫持：redirect_uri 必须与 BASE_URL 同站
	base, err := url.Parse(a.cfg.BaseURL)
	if err != nil {
		http.Error(w, "server misconfigured", http.StatusInternalServerError)
		return
	}
	ru, err := url.Parse(redirectURI)
	if err != nil || ru.Scheme == "" || ru.Host == "" {
		http.Error(w, "invalid redirect_uri", http.StatusBadRequest)
		return
	}
	if !strings.EqualFold(ru.Host, base.Host) {
		log.Printf("[oauth] 拒绝跨站 redirect_uri: %s", redirectURI)
		http.Error(w, "redirect_uri 不在允许的域名内", http.StatusBadRequest)
		return
	}
	if rt := q.Get("response_type"); rt != "" && rt != "code" {
		http.Error(w, "unsupported response_type", http.StatusBadRequest)
		return
	}
	clientID := q.Get("client_id")
	if a.cfg.OAuthClientID != "" && clientID != a.cfg.OAuthClientID {
		http.Error(w, "invalid client_id", http.StatusBadRequest)
		return
	}
	state := q.Get("state")
	ua := strings.ToLower(r.UserAgent())
	inWechat := strings.Contains(ua, "micromessenger")

	key := "login_" + randomHex(10)
	flow := encodeFlow(oauthFlow{State: state, ClientID: clientID, RedirectURI: redirectURI})
	via := "pc"
	if inWechat {
		via = "wechat"
	}
	a.store.CreateScene(key, redirectURI, state, via)

	if inWechat && a.mp.Enabled() {
		cb := a.cfg.URL("/wx/oauth/cb?f=" + flow)
		http.Redirect(w, r, a.mp.OAuthURL(cb, key, false), http.StatusFound)
		return
	}

	img, err := a.mp.CreateQR(key, a.cfg.MpQRTTL)
	v := oauthPageView{Key: key, State: state, QRImage: img, TTL: a.cfg.MpQRTTL, Mock: a.cfg.Mock, ClientID: clientID}
	if err != nil {
		v.Error = "生成二维码失败：" + err.Error()
		log.Printf("[oauth] 二维码失败: %v", err)
	}
	// 也需要让用户能在微信里直接打开（手机端扫码不方便）
	v.Direct = true
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_ = a.tpl.ExecuteTemplate(w, "login", v)
}

// handleSceneStatus 轮询扫码状态，返回可跳转地址。
func (a *App) handleSceneStatus(w http.ResponseWriter, r *http.Request) {
	key := r.URL.Query().Get("key")
	sc := a.store.GetScene(key)
	if sc == nil {
		a.epayJSON(w, map[string]any{"ok": false, "status": "expired"})
		return
	}
	resp := map[string]any{"ok": sc.Status == "done", "status": sc.Status}
	if sc.Status == "done" {
		resp["next"] = a.cfg.Path("/oauth/land") + "?key=" + key
	}
	a.epayJSON(w, resp)
}

// handleLand 消费场景 → 发一次性 code → 302 回 new-api。
func (a *App) handleLand(w http.ResponseWriter, r *http.Request) {
	key := r.URL.Query().Get("key")
	sc := a.store.GetScene(key)
	if sc == nil || sc.OpenID == "" {
		http.Error(w, "登录已过期，请重新发起", http.StatusBadRequest)
		return
	}
	code := a.store.IssueCode(sc.OpenID, sc.Nickname, 120*time.Second)
	a.store.ConsumeScene(key)
	sep := "?"
	if strings.Contains(sc.Redirect, "?") {
		sep = "&"
	}
	target := sc.Redirect + sep + "code=" + code
	if sc.State != "" {
		target += "&state=" + urlQueryEscape(sc.State)
	}
	http.Redirect(w, r, target, http.StatusFound)
}

type tokenResponse struct {
	AccessToken string `json:"access_token"`
	TokenType   string `json:"token_type"`
	ExpiresIn   int    `json:"expires_in"`
	Scope       string `json:"scope"`
	OpenID      string `json:"openid,omitempty"`
}

// handleToken code 换 token（new-api 用 POST 表单）。
func (a *App) handleToken(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	_ = r.ParseForm()
	if gt := r.Form.Get("grant_type"); gt != "" && gt != "authorization_code" {
		a.epayJSON(w, map[string]any{"error": "unsupported_grant_type"})
		return
	}
	if !a.checkClient(r.Form.Get("client_id"), r.Form.Get("client_secret")) {
		w.WriteHeader(http.StatusUnauthorized)
		a.epayJSON(w, map[string]any{"error": "invalid_client"})
		return
	}
	code := r.Form.Get("code")
	tc := a.store.TakeCode(code)
	if tc == nil {
		w.WriteHeader(http.StatusBadRequest)
		a.epayJSON(w, map[string]any{"error": "invalid_grant", "error_description": "code 无效或已过期"})
		return
	}
	tok := a.store.IssueToken(tc.OpenID, tc.Nickname, "", 3600*time.Second)
	a.epayJSON(w, tokenResponse{
		AccessToken: tok.Token, TokenType: "Bearer", ExpiresIn: 3600, Scope: "openid", OpenID: tc.OpenID,
	})
}

// handleUserInfo 供 new-api 拉用户信息（GET + Bearer）。
func (a *App) handleUserInfo(w http.ResponseWriter, r *http.Request) {
	auth := r.Header.Get("Authorization")
	token := strings.TrimSpace(strings.TrimPrefix(auth, "Bearer"))
	if token == "" {
		token = r.URL.Query().Get("access_token")
	}
	tok := a.store.GetToken(token)
	if tok == nil {
		w.WriteHeader(http.StatusUnauthorized)
		a.epayJSON(w, map[string]any{"error": "invalid_token"})
		return
	}
	a.epayJSON(w, map[string]any{
		"openid":     tok.OpenID,
		"sub":        tok.OpenID,
		"nickname":   tok.Nickname,
		"name":       tok.Nickname,
		"headimgurl": tok.HeadImg,
		"avatar_url": tok.HeadImg,
		"source":     "wechat-mp",
	})
}

func urlQueryEscape(s string) string {
	return strings.NewReplacer("%", "%25", "&", "%26", "=", "%3D", "?", "%3F", "+", "%2B").Replace(s)
}

func (a *App) handleOAuthHealth(w http.ResponseWriter, r *http.Request) {
	a.epayJSON(w, map[string]any{
		"ok":                     true,
		"mp":                     a.mp.Enabled(),
		"wechat_in_wechat_oauth": a.cfg.MpAppID != "",
		"client_id":              a.cfg.OAuthClientID,
		"time":                   time.Now().Format(time.RFC3339),
	})
}

var _ = fmt.Sprintf
