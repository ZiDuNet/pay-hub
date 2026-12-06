package main

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"strings"
)

// handleWxServer 公众号服务器配置地址：接收关注/扫码事件，把 scene 与 openid 绑定。
// 铁律：5 秒内回 200，否则微信重试三次并报错；只接受 80/443。
func (a *App) handleWxServer(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	if r.Method == http.MethodGet {
		// 服务器配置校验
		if a.mp.VerifySignature(q.Get("signature"), q.Get("timestamp"), q.Get("nonce")) {
			_, _ = w.Write([]byte(q.Get("echostr")))
		} else {
			http.Error(w, "invalid signature", http.StatusForbidden)
		}
		return
	}
	body, err := io.ReadAll(r.Body)
	if err != nil {
		_, _ = w.Write([]byte("success"))
		return
	}
	// 没配 MP_TOKEN 就一律拒绝，否则任何人都能伪造 subscribe 事件绑定任意 openid
	if a.cfg.MpToken == "" {
		log.Printf("[mp] 未配置 MP_TOKEN，拒绝事件回调（防伪造登录）")
		http.Error(w, "mp token not configured", http.StatusForbidden)
		return
	}
	if !a.mp.VerifySignature(q.Get("signature"), q.Get("timestamp"), q.Get("nonce")) {
		log.Printf("[mp] 事件回调签名不通过，已拒绝")
		_, _ = w.Write([]byte("success"))
		return
	}
	msg, scene, err := ParseEvent(body)
	if err != nil {
		log.Printf("[mp] XML 解析失败: %v", err)
		_, _ = w.Write([]byte("success"))
		return
	}
	log.Printf("[mp] 事件: type=%s event=%s scene=%s openid=%s", msg.MsgType, msg.Event, scene, msg.FromUserName)
	if msg.MsgType == "event" && (msg.Event == "subscribe" || msg.Event == "SCAN") && scene != "" {
		nick, head := "", ""
		if a.mp.Enabled() && !a.cfg.Mock {
			if u, err := a.mp.UserInfoByOpenID(msg.FromUserName); err == nil {
				nick, head = u.Nickname, u.HeadImg
			}
		}
		if a.store.BindScene(scene, msg.FromUserName, nick, head) {
			log.Printf("[mp] 场景 %s 已绑定 openid %s", scene, msg.FromUserName)
		} else {
			log.Printf("[mp] 场景 %s 不存在或已失效", scene)
		}
	}
	_, _ = w.Write([]byte("success"))
}

// handleWxQR 主动生成一个带参二维码（供收银台/调试）。
func (a *App) handleWxQR(w http.ResponseWriter, r *http.Request) {
	key := r.URL.Query().Get("key")
	if key == "" {
		key = "tmp_" + randomHex(6)
	}
	img, err := a.mp.CreateQR(key, a.cfg.MpQRTTL)
	if err != nil {
		a.epayJSON(w, map[string]any{"ok": false, "msg": err.Error()})
		return
	}
	a.epayJSON(w, map[string]any{"ok": true, "key": key, "img": img, "ttl": a.cfg.MpQRTTL})
}

// handleWxOAuth 微信内网页授权入口（snsapi_base，静默换 openid）。
func (a *App) handleWxOAuth(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	key := q.Get("key")
	flow := q.Get("f")
	cb := a.cfg.URL("/wx/oauth/cb?f=" + flow)
	http.Redirect(w, r, a.mp.OAuthURL(cb, key, false), http.StatusFound)
}

// handleWxOAuthCb 授权回调：code → openid → 绑定场景 → 落到 /oauth/land。
func (a *App) handleWxOAuthCb(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	flow := q.Get("f")
	key := q.Get("state")
	code := q.Get("code")
	if code == "" || key == "" {
		http.Error(w, "微信授权失败（缺少 code）", http.StatusBadRequest)
		return
	}
	openid, token, err := a.mp.ExchangeCode(code)
	if err != nil {
		http.Error(w, "微信授权失败："+err.Error(), http.StatusBadGateway)
		return
	}
	nick, head := "", ""
	if u, err := a.mp.UserInfo(token, openid); err == nil {
		nick, head = u.Nickname, u.HeadImg
	}
	if !a.store.BindScene(key, openid, nick, head) {
		http.Error(w, "登录已过期，请回到原页面重试", http.StatusBadRequest)
		return
	}
	_ = flow
	http.Redirect(w, r, a.cfg.Path("/oauth/land")+"?key="+key, http.StatusFound)
}

// handleMockQR MOCK 模式：给一个可点击的"假装扫码"页面。
func (a *App) handleMockQR(w http.ResponseWriter, r *http.Request) {
	scene := r.URL.Query().Get("scene")
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	fmt.Fprintf(w, `<!doctype html><meta charset="utf-8">
<div style="font:15px/1.8 system-ui;max-width:460px;margin:60px auto;text-align:center">
<div style="font-size:18px;font-weight:600">MOCK 模式（未配置公众号）</div>
<p style="color:#666">scene: <code>%s</code></p>
<button id="go" style="padding:12px 22px;border:0;border-radius:8px;background:#07c160;color:#fff;font-size:15px;cursor:pointer">模拟扫码并关注</button>
<p id="tip" style="color:#999"></p></div>
<script>
document.getElementById('go').onclick=async function(){
  const r=await fetch('/mock/scan?scene=%s',{method:'POST'});
  const j=await r.json();
  document.getElementById('tip').textContent = j.ok ? '已模拟扫码，页面马上跳转…' : ('失败: '+j.msg);
};
</script>`, scene, scene)
}

// handleMockScan MOCK 模式：直接绑定一个假 openid。
func (a *App) handleMockScan(w http.ResponseWriter, r *http.Request) {
	scene := r.URL.Query().Get("scene")
	ok := a.store.BindScene(scene, "mock_openid_"+randomHex(4), "mock_user", "")
	a.epayJSON(w, map[string]any{"ok": ok, "msg": ""})
}

// handleOrderJSAPI 让收银台在微信内用 openid 重新走 JSAPI 下单。
func (a *App) handleOrderJSAPI(w http.ResponseWriter, r *http.Request) {
	path := strings.TrimPrefix(r.URL.Path, "/pay/")
	tradeNo := strings.TrimSuffix(path, "/jsapi")
	_ = r.ParseForm()
	openid := r.Form.Get("openid")
	if openid == "" {
		openid = r.URL.Query().Get("openid")
	}
	o := a.store.GetOrder(tradeNo)
	if o == nil {
		a.epayJSON(w, map[string]any{"ok": false, "msg": "订单不存在"})
		return
	}
	if o.Status == StatusPaid {
		a.epayJSON(w, map[string]any{"ok": false, "msg": "订单已支付"})
		return
	}
	if openid == "" {
		a.epayJSON(w, map[string]any{"ok": false, "msg": "缺少 openid"})
		return
	}
	a.store.UpdateOrder(tradeNo, func(x *Order) { x.OpenID = openid; x.Mode = "jsapi" })
	cur := a.store.GetOrder(tradeNo)
	if err := a.dispatch(cur); err != nil {
		a.epayJSON(w, map[string]any{"ok": false, "msg": err.Error()})
		return
	}
	cur = a.store.GetOrder(tradeNo)
	params, err := a.wx.buildJSAPIParams(cur.PrepayID)
	if err != nil {
		a.epayJSON(w, map[string]any{"ok": false, "msg": err.Error()})
		return
	}
	raw, _ := json.Marshal(params)
	a.epayJSON(w, map[string]any{"ok": true, "jsapi": json.RawMessage(raw)})
}
