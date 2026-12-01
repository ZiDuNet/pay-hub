package main

import (
	"io"
	"log"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// notifyMerchant 把支付结果回调给商户（New API 的 /api/user/epay/notify）。
func (a *App) notifyMerchant(tradeNo string) {
	o := a.store.GetOrder(tradeNo)
	if o == nil {
		return
	}
	if o.NotifyURL == "" {
		a.store.UpdateOrder(tradeNo, func(x *Order) { x.NotifyOK = true; x.NotifyErr = "no notify_url" })
		return
	}
	params := map[string]string{
		"pid":          o.Pid,
		"trade_no":     o.TradeNo,
		"out_trade_no": o.OutTradeNo,
		"type":         o.Type,
		"name":         o.Name,
		"money":        o.Money,
		"trade_status": "TRADE_SUCCESS",
		"sign_type":    "MD5",
	}
	params["sign"] = epaySign(params, a.cfg.EpayKey)

	q := url.Values{}
	for k, v := range params {
		q.Set(k, v)
	}
	target := o.NotifyURL
	if strings.Contains(target, "?") {
		target += "&" + q.Encode()
	} else {
		target += "?" + q.Encode()
	}

	ok, errMsg := a.postNotify(target)
	a.store.UpdateOrder(tradeNo, func(x *Order) {
		x.NotifyTries++
		x.NotifyAt = time.Now().Unix()
		if ok {
			x.NotifyOK = true
			x.NotifyErr = ""
		} else {
			x.NotifyErr = errMsg
		}
	})
	if !ok {
		log.Printf("[notify] %s 第 %d 次回调失败: %s", tradeNo, o.NotifyTries+1, errMsg)
		a.scheduleRetry(tradeNo, o.NotifyTries+1)
	}
}

func (a *App) postNotify(target string) (bool, string) {
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Get(target)
	if err != nil {
		return false, err.Error()
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	text := strings.ToLower(strings.TrimSpace(string(body)))
	if resp.StatusCode != 200 {
		return false, "HTTP " + strconv.Itoa(resp.StatusCode)
	}
	if strings.Contains(text, "success") {
		return true, ""
	}
	return false, truncate(text, 120)
}

// scheduleRetry 递增退避：15s, 60s, 300s, 900s, 1800s，最多 6 次。
func (a *App) scheduleRetry(tradeNo string, attempt int) {
	if attempt > 6 {
		return
	}
	delays := []time.Duration{15 * time.Second, 60 * time.Second, 5 * time.Minute, 15 * time.Minute, 30 * time.Minute, time.Hour}
	d := delays[len(delays)-1]
	if attempt-1 < len(delays) {
		d = delays[attempt-1]
	}
	time.AfterFunc(d, func() {
		o := a.store.GetOrder(tradeNo)
		if o == nil || o.NotifyOK {
			return
		}
		a.notifyMerchant(tradeNo)
	})
}

// ---------- 微信支付回调 ----------

func (a *App) handleWechatNotify(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(r.Body)
	if err != nil {
		http.Error(w, "bad body", http.StatusBadRequest)
		return
	}
	res, err := a.wx.ParseNotify(r.Header, body)
	if err != nil {
		log.Printf("[notify] 微信回调处理失败: %v", err)
		w.WriteHeader(http.StatusBadRequest)
		_, _ = w.Write([]byte(`{"code":"FAIL","message":"verify failed"}`))
		return
	}
	if res.TradeState != "SUCCESS" {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"code":"SUCCESS","message":"ignored"}`))
		return
	}
	o := a.store.GetOrder(res.OutTradeNo)
	if o == nil {
		log.Printf("[notify] 微信回调订单不存在: %s", res.OutTradeNo)
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"code":"SUCCESS","message":"unknown order"}`))
		return
	}
	if fen, _ := moneyToFen(o.Money); res.AmountTotal > 0 && fen != res.AmountTotal {
		log.Printf("[notify] 微信回调金额不符 order=%s want=%d got=%d", o.TradeNo, fen, res.AmountTotal)
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"code":"SUCCESS","message":"amount mismatch"}`))
		return
	}
	if _, changed := a.store.MarkPaid(o.TradeNo, res.TransactionID, "wechat"); changed {
		log.Printf("[pay] 微信支付成功 %s %s 元", o.TradeNo, o.Money)
		go a.notifyMerchant(o.TradeNo)
	}
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(`{"code":"SUCCESS","message":"OK"}`))
}

// ---------- 支付宝回调 ----------

func (a *App) handleAlipayNotify(w http.ResponseWriter, r *http.Request) {
	n, err := a.ali.ParseNotify(r)
	if err != nil {
		log.Printf("[notify] 支付宝回调处理失败: %v", err)
		_, _ = w.Write([]byte("failure"))
		return
	}
	if n.TradeStatus != "TRADE_SUCCESS" && n.TradeStatus != "TRADE_FINISHED" {
		_, _ = w.Write([]byte("success"))
		return
	}
	o := a.store.GetOrder(n.OutTradeNo)
	if o == nil {
		log.Printf("[notify] 支付宝回调订单不存在: %s", n.OutTradeNo)
		_, _ = w.Write([]byte("success"))
		return
	}
	if want, ok := normalizeMoney(n.TotalAmount); ok && want != o.Money {
		log.Printf("[notify] 支付宝回调金额不符 order=%s want=%s got=%s", o.TradeNo, o.Money, want)
		_, _ = w.Write([]byte("success"))
		return
	}
	if _, changed := a.store.MarkPaid(o.TradeNo, n.TradeNo, "alipay"); changed {
		log.Printf("[pay] 支付宝支付成功 %s %s 元", o.TradeNo, o.Money)
		go a.notifyMerchant(o.TradeNo)
	}
	_, _ = w.Write([]byte("success"))
}

// reconcile 后台巡检：主动查单兜底 + 关闭超时订单。
func (a *App) reconcile() {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()
	for range ticker.C {
		now := time.Now().Unix()
		orders, _ := a.store.ListOrders(OrderQuery{Status: StatusPending, Limit: 200})
		for _, o := range orders {
			if o.ExpireAt > 0 && now > o.ExpireAt {
				a.closeOrder(o)
				continue
			}
			a.syncUpstream(o)
		}
	}
}

func (a *App) closeOrder(o *Order) {
	if o.Type == "wxpay" {
		_ = a.wx.Close(o.TradeNo)
	} else {
		_ = a.ali.Close(o.TradeNo)
	}
	a.store.UpdateOrder(o.TradeNo, func(x *Order) { x.Status = StatusClosed })
	log.Printf("[order] %s 超时关闭", o.TradeNo)
}

// syncUpstream 主动查通道状态，回调丢了也能补单。
func (a *App) syncUpstream(o *Order) {
	if a.cfg.Mock {
		return
	}
	if o.Type == "wxpay" {
		state, no, err := a.wx.Query(o.TradeNo)
		if err != nil {
			return
		}
		if state == "SUCCESS" {
			if _, changed := a.store.MarkPaid(o.TradeNo, no, "wechat"); changed {
				log.Printf("[pay] 主动查单补记 %s", o.TradeNo)
				go a.notifyMerchant(o.TradeNo)
			}
		} else if state == "CLOSED" || state == "REVOKED" || state == "PAYERROR" {
			a.store.UpdateOrder(o.TradeNo, func(x *Order) { x.Status = StatusClosed })
		}
		return
	}
	status, no, err := a.ali.Query(o.TradeNo)
	if err != nil {
		return
	}
	if status == "TRADE_SUCCESS" || status == "TRADE_FINISHED" {
		if _, changed := a.store.MarkPaid(o.TradeNo, no, "alipay"); changed {
			log.Printf("[pay] 主动查单补记 %s", o.TradeNo)
			go a.notifyMerchant(o.TradeNo)
		}
	} else if status == "TRADE_CLOSED" {
		a.store.UpdateOrder(o.TradeNo, func(x *Order) { x.Status = StatusClosed })
	}
}
