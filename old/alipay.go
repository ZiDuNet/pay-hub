package main

import (
	"crypto/rsa"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"
)

// Alipay 直连商户：当面付（precreate 扫码）。
type Alipay struct {
	cfg        *Config
	appPrivKey *rsa.PrivateKey
	aliPubKey  *rsa.PublicKey
	client     *http.Client
}

func NewAlipay(cfg *Config) *Alipay {
	a := &Alipay{cfg: cfg, client: &http.Client{Timeout: 15 * time.Second}}
	if cfg.Mock {
		return a
	}
	if cfg.AliAppID == "" {
		log.Printf("[alipay] 缺少 ALIPAY_APPID，支付宝不可用")
		return a
	}
	if k, err := loadPrivateKey(cfg.AliPrivateKeyPath); err != nil {
		log.Printf("[alipay] 读取应用私钥失败: %v", err)
	} else {
		a.appPrivKey = k
	}
	if k, err := loadPublicKey(cfg.AliPublicKeyPath); err != nil {
		log.Printf("[alipay] 读取支付宝公钥失败: %v（回调将不验签）", err)
	} else {
		a.aliPubKey = k
	}
	return a
}

func (a *Alipay) Enabled() bool {
	return a.cfg.Mock || (a.cfg.AliAppID != "" && a.appPrivKey != nil)
}

func (a *Alipay) commonParams(method, notifyURL string) map[string]string {
	p := map[string]string{
		"app_id":    a.cfg.AliAppID,
		"method":    method,
		"format":    "JSON",
		"charset":   "utf-8",
		"sign_type": "RSA2",
		"timestamp": time.Now().Format("2006-01-02 15:04:05"),
		"version":   "1.0",
	}
	if notifyURL != "" {
		p["notify_url"] = notifyURL
	}
	if a.cfg.BaseURL != "" {
		p["return_url"] = a.cfg.URL("/pay/return")
	}
	return p
}

type aliResponse struct {
	Code    string `json:"code"`
	Msg     string `json:"msg"`
	SubCode string `json:"sub_code"`
	SubMsg  string `json:"sub_msg"`
}

// call 发起一次 openapi 调用，返回该 method 对应的响应节点。
func (a *Alipay) call(method string, biz any) (map[string]any, error) {
	bizRaw, err := json.Marshal(biz)
	if err != nil {
		return nil, err
	}
	params := a.commonParams(method, a.cfg.AliNotifyURL)
	params["biz_content"] = string(bizRaw)
	sign, err := alipaySign(params, a.appPrivKey)
	if err != nil {
		return nil, err
	}
	params["sign"] = sign

	form := url.Values{}
	for k, v := range params {
		form.Set(k, v)
	}
	req, err := http.NewRequest("POST", a.cfg.AliGateway, strings.NewReader(form.Encode()))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded;charset=utf-8")
	resp, err := a.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	var all map[string]json.RawMessage
	if err := json.Unmarshal(raw, &all); err != nil {
		return nil, fmt.Errorf("alipay 响应无法解析: %s", truncate(string(raw), 200))
	}
	node := strings.ReplaceAll(method, ".", "_") + "_response"
	var nodeRaw json.RawMessage
	for k, v := range all {
		if k == node {
			nodeRaw = v
			break
		}
	}
	if nodeRaw == nil {
		// 出错时返回 error_response
		if e, ok := all["error_response"]; ok {
			var er aliResponse
			_ = json.Unmarshal(e, &er)
			return nil, fmt.Errorf("alipay %s: %s %s", method, er.Msg, er.SubMsg)
		}
		return nil, fmt.Errorf("alipay 响应缺少 %s", node)
	}
	var out map[string]any
	if err := json.Unmarshal(nodeRaw, &out); err != nil {
		return nil, err
	}
	if code, _ := out["code"].(string); code != "10000" {
		sub, _ := out["sub_msg"].(string)
		subCode, _ := out["sub_code"].(string)
		msg, _ := out["msg"].(string)
		return out, fmt.Errorf("alipay %s: %s | %s | %s", method, code+" "+msg, subCode, sub)
	}
	return out, nil
}

// Precreate 当面付扫码，返回 qr_code 内容。
func (a *Alipay) Precreate(tradeNo, subject, money string) (string, error) {
	if a.cfg.Mock {
		return "https://qr.alipay.com/MOCK" + tradeNo, nil
	}
	out, err := a.call("alipay.trade.precreate", map[string]any{
		"out_trade_no":    tradeNo,
		"total_amount":    money,
		"subject":         subject,
		"timeout_express": "30m",
	})
	if err != nil {
		return "", err
	}
	qr, _ := out["qr_code"].(string)
	if qr == "" {
		return "", errors.New("alipay: empty qr_code")
	}
	return qr, nil
}

// PagePayURL 电脑网站支付：拼一个可跳转的收银台链接。
func (a *Alipay) PagePayURL(tradeNo, subject, money string) (string, error) {
	if a.cfg.Mock {
		return a.cfg.URL("/pay/" + tradeNo + "?mock_page=1"), nil
	}
	params := a.commonParams("alipay.trade.page.pay", a.cfg.AliNotifyURL)
	params["biz_content"] = fmt.Sprintf(
		`{"out_trade_no":%q,"total_amount":%q,"subject":%q,"product_code":"FAST_INSTANT_TRADE_PAY"}`,
		tradeNo, money, subject)
	sign, err := alipaySign(params, a.appPrivKey)
	if err != nil {
		return "", err
	}
	params["sign"] = sign
	keys := make([]string, 0, len(params))
	for k := range params {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	q := url.Values{}
	for _, k := range keys {
		q.Set(k, params[k])
	}
	return a.cfg.AliGateway + "?" + q.Encode(), nil
}

func (a *Alipay) Query(tradeNo string) (string, string, error) {
	if a.cfg.Mock {
		return "WAIT_BUYER_PAY", "", nil
	}
	out, err := a.call("alipay.trade.query", map[string]any{"out_trade_no": tradeNo})
	if err != nil {
		return "", "", err
	}
	status, _ := out["trade_status"].(string)
	no, _ := out["trade_no"].(string)
	return status, no, nil
}

func (a *Alipay) Close(tradeNo string) error {
	if a.cfg.Mock {
		return nil
	}
	_, err := a.call("alipay.trade.close", map[string]any{"out_trade_no": tradeNo})
	return err
}

// AliNotify 支付宝异步通知（form POST）。
type AliNotify struct {
	OutTradeNo  string
	TradeNo     string
	TradeStatus string
	TotalAmount string
	BuyerID     string
	Verified    bool
	Raw         url.Values
}

func (a *Alipay) ParseNotify(r *http.Request) (*AliNotify, error) {
	if err := r.ParseForm(); err != nil {
		return nil, err
	}
	params := map[string]string{}
	for k := range r.PostForm {
		params[k] = r.PostForm.Get(k)
	}
	verified := false
	if a.aliPubKey != nil {
		if err := alipayVerify(params, a.aliPubKey); err != nil {
			return nil, fmt.Errorf("支付宝回调验签失败: %w", err)
		}
		verified = true
	}
	appID := params["app_id"]
	if a.cfg.AliAppID != "" && appID != "" && appID != a.cfg.AliAppID {
		return nil, errors.New("支付宝回调 app_id 不匹配")
	}
	return &AliNotify{
		OutTradeNo:  params["out_trade_no"],
		TradeNo:     params["trade_no"],
		TradeStatus: params["trade_status"],
		TotalAmount: params["total_amount"],
		BuyerID:     params["buyer_id"],
		Verified:    verified,
		Raw:         r.PostForm,
	}, nil
}

// IsPermissionError 判断是不是「产品未开通/无权限」这类错误（可回落到其他产品）。
func IsPermissionError(err error) bool {
	if err == nil {
		return false
	}
	m := strings.ToUpper(err.Error())
	for _, k := range []string{
		"ACCESS_FORBIDDEN", "INSUFFICIENT", "PERMISSION", "NOT_ONLINE",
		"ACQ.TRADE_NOT_ALLOWED", "ISV.INVALID-APP-AUTH",
	} {
		if strings.Contains(m, k) {
			return true
		}
	}
	return false
}

func truncate(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n] + "..."
}
