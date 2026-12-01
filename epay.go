package main

import (
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"html/template"
	"log"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// App 汇总所有依赖。
type App struct {
	cfg   *Config
	store *Store
	wx    *WxPay
	ali   *Alipay
	mp    *Mp
	tpl   *template.Template
	admin *Admin
}

// ---------- 易支付协议 ----------

type epayParams struct {
	Pid        string
	Type       string
	OutTradeNo string
	NotifyURL  string
	ReturnURL  string
	Name       string
	Money      string
	Sign       string
	SignType   string
	ClientIP   string
	Device     string
}

func readEpayParams(r *http.Request) map[string]string {
	_ = r.ParseForm()
	out := map[string]string{}
	for k := range r.Form {
		out[k] = r.Form.Get(k)
	}
	return out
}

// resolveType 渠道归一：wxpay / alipay，其余（如 usdt）拒绝。
func resolveType(t string) (string, bool) {
	switch strings.ToLower(strings.TrimSpace(t)) {
	case "wxpay", "wechat", "wx":
		return "wxpay", true
	case "alipay", "ali":
		return "alipay", true
	}
	return "", false
}

func (a *App) newOrder(p map[string]string, source string, mode string) (*Order, error) {
	t, ok := resolveType(p["type"])
	if !ok {
		return nil, fmt.Errorf("不支持的支付方式: %s（仅支持 wxpay / alipay）", p["type"])
	}
	// 渠道可用性前置校验：没配好的通道直接拒，避免用户付到一半才发现
	if t == "wxpay" && !a.wx.Enabled() {
		return nil, errors.New("微信支付尚未配置（WXPAY_MCHID / 证书 / APIv3 密钥）")
	}
	if t == "alipay" && !a.ali.Enabled() {
		return nil, errors.New("支付宝尚未配置（ALIPAY_APPID / 应用私钥 / 支付宝公钥）")
	}
	money, ok := normalizeMoney(p["money"])
	if !ok {
		return nil, fmt.Errorf("金额不合法: %s", p["money"])
	}
	if fen, _ := moneyToFen(money); fen < int64(a.cfg.MinTopUp*100) {
		return nil, fmt.Errorf("金额低于最小值 %.2f", a.cfg.MinTopUp)
	}
	now := time.Now()
	o := &Order{
		TradeNo:    "P" + now.Format("20060102150405") + randomHex(4),
		OutTradeNo: strings.TrimSpace(p["out_trade_no"]),
		Pid:        a.cfg.EpayPID,
		Type:       t,
		Mode:       mode,
		Name:       strings.TrimSpace(p["name"]),
		Money:      money,
		Status:     StatusPending,
		NotifyURL:  p["notify_url"],
		ReturnURL:  p["return_url"],
		ClientIP:   p["clientip"],
		Source:     source,
		CreatedAt:  now.Unix(),
		ExpireAt:   now.Add(time.Duration(a.cfg.OrderTTL) * time.Minute).Unix(),
	}
	// 订单标题统一化：上游（New API）传的是 "TUC1" 这种内部代号，
	// 收银台/支付宝账单上不好看，也容易踩风控敏感词。ORDER_NAME_TPL 留空则保留上游原值。
	if tpl := a.cfg.OrderNameTpl; tpl != "" {
		o.Name = truncate(strings.ReplaceAll(tpl, "{money}", o.Money), 40)
	} else if o.Name == "" {
		o.Name = "余额充值"
	}
	if o.OutTradeNo == "" {
		o.OutTradeNo = o.TradeNo
	}
	if existing := a.store.GetOrderByOut(o.Pid, o.OutTradeNo); existing != nil {
		if existing.Status == StatusPaid {
			return nil, fmt.Errorf("订单 %s 已支付，请勿重复下单", o.OutTradeNo)
		}
		if existing.Status == StatusPending && existing.ExpireAt > 0 && now.Unix() >= existing.ExpireAt && a.cfg.AutoClose {
			a.store.UpdateOrder(existing.TradeNo, func(x *Order) { x.Status = StatusClosed; x.ClosedAt = now.Unix() })
		}
	}
	if err := a.store.CreateOrder(o); err != nil {
		return nil, err
	}
	if err := a.dispatch(o); err != nil {
		log.Printf("[order] %s 下单失败: %v", o.TradeNo, err)
		return o, err
	}
	return o, nil
}

// dispatch 调通道下单，把 code_url / prepay_id 写回订单。
func (a *App) dispatch(o *Order) error {
	subject := truncate(o.Name, 40)
	switch o.Type {
	case "wxpay":
		if o.Mode == "jsapi" && o.OpenID != "" {
			params, err := a.wx.JSAPI(o.TradeNo, subject, o.Money, o.OpenID, o.ClientIP)
			if err != nil {
				return err
			}
			prepay := params["prepay_id"]
			a.store.UpdateOrder(o.TradeNo, func(x *Order) { x.PrepayID = prepay })
			return nil
		}
		if o.Mode == "h5" {
			u, err := a.wx.H5(o.TradeNo, subject, o.Money, o.ClientIP)
			if err != nil {
				return err
			}
			a.store.UpdateOrder(o.TradeNo, func(x *Order) { x.CodeURL = u; x.Mode = "h5" })
			return nil
		}
		codeURL, err := a.wx.Native(o.TradeNo, subject, o.Money, o.ClientIP)
		if err != nil {
			return err
		}
		a.store.UpdateOrder(o.TradeNo, func(x *Order) { x.CodeURL = codeURL; x.Mode = "native" })
		return nil
	default:
		// 当面付扫码
		if a.cfg.AliMode != "page" {
			qr, err := a.ali.Precreate(o.TradeNo, subject, o.Money)
			if err == nil {
				a.store.UpdateOrder(o.TradeNo, func(x *Order) { x.CodeURL = qr; x.Mode = "precreate" })
				return nil
			}
			// 强制扫码 或 不是权限类错误 → 直接失败；权限类错误在 auto 模式下回落网站支付
			if a.cfg.AliMode == "precreate" || !IsPermissionError(err) {
				return err
			}
			log.Printf("[alipay] 当面付不可用（%v），回落到电脑网站支付", err)
		}
		// 电脑网站支付：给出收银台跳转地址
		payURL, err := a.ali.PagePayURL(o.TradeNo, subject, o.Money)
		if err != nil {
			return err
		}
		a.store.UpdateOrder(o.TradeNo, func(x *Order) { x.CodeURL = payURL; x.Mode = "page" })
		return nil
	}
}

// handleSubmit 兼容彩虹易支付 /submit.php：下单后 302 到收银台。
func (a *App) handleSubmit(w http.ResponseWriter, r *http.Request) {
	p := readEpayParams(r)
	if p["pid"] != "" && p["pid"] != a.cfg.EpayPID {
		a.epayFail(w, "商户号不存在")
		return
	}
	if !epayVerify(p, a.cfg.EpayKey) {
		log.Printf("[epay] submit 验签失败 out_trade_no=%s sign=%s", p["out_trade_no"], p["sign"])
		a.epayFail(w, "签名校验失败")
		return
	}
	o, err := a.newOrder(p, "epay", "native")
	if err != nil && o == nil {
		a.epayFail(w, err.Error())
		return
	}
	if err != nil {
		// 下单失败但订单已落库：进收银台展示错误并允许重试
		log.Printf("[epay] %s 通道下单失败: %v", o.TradeNo, err)
	}
	http.Redirect(w, r, a.cfg.URL("/pay/"+o.TradeNo), http.StatusFound)
}

// handleMapi 统一下单：返回 JSON 支付参数。
func (a *App) handleMapi(w http.ResponseWriter, r *http.Request) {
	p := readEpayParams(r)
	if p["pid"] != "" && p["pid"] != a.cfg.EpayPID {
		a.epayJSON(w, map[string]any{"code": -1, "msg": "商户号不存在"})
		return
	}
	if !epayVerify(p, a.cfg.EpayKey) {
		a.epayJSON(w, map[string]any{"code": -1, "msg": "签名校验失败"})
		return
	}
	o, err := a.newOrder(p, "epay", "native")
	if o == nil {
		msg := "下单失败"
		if err != nil {
			msg = err.Error()
		}
		a.epayJSON(w, map[string]any{"code": -1, "msg": msg})
		return
	}
	cur := a.store.GetOrder(o.TradeNo)
	resp := map[string]any{
		"code":         1,
		"msg":          "success",
		"trade_no":     cur.TradeNo,
		"out_trade_no": cur.OutTradeNo,
		"payurl":       a.cfg.URL("/pay/" + cur.TradeNo),
		"qrcode":       cur.CodeURL,
		"money":        cur.Money,
	}
	if err != nil {
		resp["code"] = 0
		resp["msg"] = "通道下单失败，请到收银台重试"
	}
	a.epayJSON(w, resp)
}

// handleAPI 订单查询：act=order&pid&key&trade_no|out_trade_no。
func (a *App) handleAPI(w http.ResponseWriter, r *http.Request) {
	p := readEpayParams(r)
	if p["pid"] != "" && p["pid"] != a.cfg.EpayPID {
		a.epayJSON(w, map[string]any{"code": -1, "msg": "商户号不存在"})
		return
	}
	key := p["key"]
	verified := false
	if key != "" && a.cfg.EpayKey != "" &&
		subtle.ConstantTimeCompare([]byte(key), []byte(a.cfg.EpayKey)) == 1 {
		verified = true
	}
	if !verified && epayVerify(p, a.cfg.EpayKey) {
		verified = true
	}
	if !verified {
		a.epayJSON(w, map[string]any{"code": -1, "msg": "密钥校验失败"})
		return
	}
	var o *Order
	if p["trade_no"] != "" {
		o = a.store.GetOrder(p["trade_no"])
	} else if p["out_trade_no"] != "" {
		o = a.store.GetOrderByOut(a.cfg.EpayPID, p["out_trade_no"])
	}
	if o == nil {
		a.epayJSON(w, map[string]any{"code": -1, "msg": "订单不存在"})
		return
	}
	status := 0
	if o.Status == StatusPaid {
		status = 1
	}
	a.epayJSON(w, map[string]any{
		"code":         1,
		"msg":          "success",
		"trade_no":     o.TradeNo,
		"out_trade_no": o.OutTradeNo,
		"type":         o.Type,
		"name":         o.Name,
		"money":        o.Money,
		"status":       status,
		"addtime":      time.Unix(o.CreatedAt, 0).Format("2006-01-02 15:04:05"),
	})
}

// sweepLoop 每 30 秒清一次超时未付订单。
func (a *App) sweepLoop() {
	if !a.cfg.AutoClose {
		return
	}
	iv := time.Duration(a.cfg.SweepSec) * time.Second
	if iv < time.Second {
		iv = time.Second
	}
	t := time.NewTicker(iv)
	defer t.Stop()
	for range t.C {
		a.closeExpiredNow()
	}
}

// closeExpiredNow 扫一遍超时未付订单并关闭（幂等，可被定时器和请求路径同时调用）。
func (a *App) closeExpiredNow() int {
	if !a.cfg.AutoClose {
		return 0
	}
	closed := a.store.CloseExpired(time.Now().Unix())
	for _, o := range closed {
		log.Printf("[order] 超时关闭 out_trade_no=%s money=%s type=%s expire_at=%d",
			o.OutTradeNo, o.Money, o.Type, o.ExpireAt)
	}
	return len(closed)
}

func (a *App) epayJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	_ = json.NewEncoder(w).Encode(v)
}

func (a *App) epayFail(w http.ResponseWriter, msg string) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(`<!doctype html><meta charset="utf-8"><div style="font:16px/1.7 system-ui;margin:80px auto;max-width:520px;color:#c0392b">` +
		template.HTMLEscapeString(msg) + `</div>`))
}

// ---------- 收银台 ----------

type cashierView struct {
	TradeNo   string
	Money     string
	Name      string
	Type      string
	Status    string
	CodeURL   string
	CodeURLJS template.JS
	Mode      string
	JSAPI     template.JS
	ReturnURL string
	CreatedAt int64
	PaidAt    int64
	ClosedAt  int64
	ExpireAt  int64
	TTL       int
	Mock      bool
	Err       string
}

func (a *App) handleCashier(w http.ResponseWriter, r *http.Request) {
	tradeNo := strings.TrimPrefix(r.URL.Path, "/pay/")
	if tradeNo == "" || strings.Contains(tradeNo, "/") {
		http.NotFound(w, r)
		return
	}
	o := a.store.GetOrder(tradeNo)
	if o == nil {
		http.Error(w, "订单不存在", http.StatusNotFound)
		return
	}
	// 已过期未付：无论后台清扫有没有跑到，进页面就关掉
	if o.Status == StatusPending && o.ExpireAt > 0 && time.Now().Unix() >= o.ExpireAt && a.cfg.AutoClose {
		a.closeExpiredNow()
		if cur := a.store.GetOrder(tradeNo); cur != nil {
			o = cur
		}
	}
	codeRaw, _ := json.Marshal(o.CodeURL)
	v := cashierView{
		CodeURLJS: template.JS(codeRaw),
		TradeNo:   o.TradeNo, Money: o.Money, Name: o.Name, Type: o.Type,
		Status: o.Status, CodeURL: o.CodeURL, Mode: o.Mode,
		ReturnURL: o.ReturnURL, ExpireAt: o.ExpireAt, TTL: a.cfg.OrderTTL, Mock: a.cfg.Mock,
		CreatedAt: o.CreatedAt, PaidAt: o.PaidAt, ClosedAt: o.ClosedAt,
	}
	if o.Status == StatusPending && o.CodeURL == "" && o.PrepayID == "" {
		// 通道下单失败过，进页面时补一次
		if err := a.dispatch(o); err != nil {
			v.Err = "通道下单失败：" + err.Error()
		} else if cur := a.store.GetOrder(tradeNo); cur != nil {
			v.CodeURL = cur.CodeURL
			v.Mode = cur.Mode
			raw, _ := json.Marshal(cur.CodeURL)
			v.CodeURLJS = template.JS(raw)
		}
	}
	if o.PrepayID != "" && o.Mode == "jsapi" {
		params, err := a.wx.buildJSAPIParams(o.PrepayID)
		if err == nil {
			raw, _ := json.Marshal(params)
			v.JSAPI = template.JS(raw)
		}
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_ = a.tpl.ExecuteTemplate(w, "cashier", v)
}

func (a *App) handlePayStatus(w http.ResponseWriter, r *http.Request) {
	path := strings.TrimPrefix(r.URL.Path, "/pay/")
	tradeNo := strings.TrimSuffix(path, "/status")
	o := a.store.GetOrder(tradeNo)
	if o == nil {
		a.epayJSON(w, map[string]any{"ok": false, "msg": "订单不存在"})
		return
	}
	a.epayJSON(w, map[string]any{
		"ok": o.Status == StatusPaid, "status": o.Status,
		"trade_no": o.TradeNo, "money": o.Money, "return_url": o.ReturnURL,
	})
}

func (a *App) handleReturn(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	http.Redirect(w, r, a.cfg.Path("/pay/"+url.QueryEscape(q.Get("out_trade_no"))), http.StatusFound)
}
