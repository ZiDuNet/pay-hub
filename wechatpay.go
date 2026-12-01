package main

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// WxPay 微信支付 V3（直连商户）。
type WxPay struct {
	cfg     *Config
	privKey *rsa.PrivateKey
	platKey *rsa.PublicKey
	client  *http.Client
}

func NewWxPay(cfg *Config) *WxPay {
	w := &WxPay{cfg: cfg, client: &http.Client{Timeout: 15 * time.Second}}
	if cfg.Mock {
		return w
	}
	if cfg.WxMchID == "" || cfg.WxAppID == "" {
		log.Printf("[wxpay] 缺少 WXPAY_MCHID / WXPAY_APPID，微信支付不可用")
		return w
	}
	key, err := loadPrivateKey(cfg.WxPrivateKeyPath)
	if err != nil {
		log.Printf("[wxpay] 读取商户私钥失败: %v", err)
	} else {
		w.privKey = key
	}
	if cfg.WxPlatformKey != "" {
		if pk, err := loadPublicKey(cfg.WxPlatformKey); err != nil {
			log.Printf("[wxpay] 读取平台公钥失败: %v（回调将不验签）", err)
		} else {
			w.platKey = pk
		}
	} else {
		log.Printf("[wxpay] 未配置平台公钥，回调仅解密不验签")
	}
	return w
}

func (w *WxPay) Enabled() bool {
	return w.cfg.Mock || (w.privKey != nil && w.cfg.WxAPIv3Key != "")
}

type wxAmount struct {
	Total    int64  `json:"total"`
	Currency string `json:"currency"`
}

type wxReq struct {
	AppID       string   `json:"appid"`
	MchID       string   `json:"mchid"`
	Description string   `json:"description"`
	OutTradeNo  string   `json:"out_trade_no"`
	NotifyURL   string   `json:"notify_url"`
	Amount      wxAmount `json:"amount"`
	Payer       *wxPayer `json:"payer,omitempty"`
	SceneInfo   *wxScene `json:"scene_info,omitempty"`
}

type wxPayer struct {
	OpenID string `json:"openid"`
}

type wxScene struct {
	PayerClientIP string `json:"payer_client_ip"`
	H5Info        *wxH5  `json:"h5_info,omitempty"`
}

type wxH5 struct {
	Type string `json:"type"`
}

// sign 生成 Authorization 头。body 必须与实际发送字节完全一致。
func (w *WxPay) sign(method, urlPath, body string) (string, error) {
	ts := strconv.FormatInt(time.Now().Unix(), 10)
	nonce := strings.ToUpper(randomHex(16))
	message := method + "\n" + urlPath + "\n" + ts + "\n" + nonce + "\n" + body + "\n"
	sig, err := rsaSignSHA256(w.privKey, message)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf(`WECHATPAY2-SHA256-RSA2048 mchid="%s",nonce_str="%s",signature="%s",timestamp="%s",serial_no="%s"`,
		w.cfg.WxMchID, nonce, sig, ts, w.cfg.WxSerialNo), nil
}

func (w *WxPay) do(method, path string, payload any) (map[string]any, error) {
	var body string
	if payload != nil {
		raw, err := json.Marshal(payload)
		if err != nil {
			return nil, err
		}
		body = string(raw)
	}
	auth, err := w.sign(method, path, body)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequest(method, "https://api.mch.weixin.qq.com"+path, bytes.NewBufferString(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", auth)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	if body != "" {
		req.Header.Set("Wechatpay-Serial", w.cfg.WxSerialNo)
	}
	resp, err := w.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	var out map[string]any
	if len(raw) > 0 {
		_ = json.Unmarshal(raw, &out)
	}
	if resp.StatusCode >= 300 {
		msg := strings.TrimSpace(string(raw))
		if m, ok := out["message"].(string); ok && m != "" {
			msg = m
		}
		return out, fmt.Errorf("wechat pay %s %s: %s", method, path, msg)
	}
	return out, nil
}

// Native 扫码下单，返回 code_url。
func (w *WxPay) Native(tradeNo, description, money, clientIP string) (codeURL string, err error) {
	if w.cfg.Mock {
		return "weixin://wxpay/bizpayurl?pr=MOCK" + tradeNo, nil
	}
	fen, err := moneyToFen(money)
	if err != nil {
		return "", err
	}
	out, err := w.do("POST", "/v3/pay/transactions/native", wxReq{
		AppID: w.cfg.WxAppID, MchID: w.cfg.WxMchID,
		Description: description, OutTradeNo: tradeNo,
		NotifyURL: w.cfg.WxPayNotifyURL,
		Amount:    wxAmount{Total: fen, Currency: "CNY"},
	})
	if err != nil {
		return "", err
	}
	url, _ := out["code_url"].(string)
	if url == "" {
		return "", errors.New("wechat pay: empty code_url")
	}
	return url, nil
}

// JSAPI 公众号支付，返回 prepay_id 与前端唤起参数。
func (w *WxPay) JSAPI(tradeNo, description, money, openid, clientIP string) (map[string]string, error) {
	if w.cfg.Mock {
		return map[string]string{"prepay_id": "mock_prepay_" + tradeNo, "mock": "1"}, nil
	}
	if openid == "" {
		return nil, errors.New("微信内支付需要 openid")
	}
	fen, err := moneyToFen(money)
	if err != nil {
		return nil, err
	}
	out, err := w.do("POST", "/v3/pay/transactions/jsapi", wxReq{
		AppID: w.cfg.WxAppID, MchID: w.cfg.WxMchID,
		Description: description, OutTradeNo: tradeNo,
		NotifyURL: w.cfg.WxPayNotifyURL,
		Amount:    wxAmount{Total: fen, Currency: "CNY"},
		Payer:     &wxPayer{OpenID: openid},
	})
	if err != nil {
		return nil, err
	}
	prepay, _ := out["prepay_id"].(string)
	if prepay == "" {
		return nil, errors.New("wechat pay: empty prepay_id")
	}
	return w.buildJSAPIParams(prepay)
}

func (w *WxPay) buildJSAPIParams(prepayID string) (map[string]string, error) {
	ts := strconv.FormatInt(time.Now().Unix(), 10)
	nonce := strings.ToUpper(randomHex(16))
	pkg := "prepay_id=" + prepayID
	if w.cfg.Mock {
		return map[string]string{
			"appId": w.cfg.WxAppID, "timeStamp": ts, "nonceStr": nonce,
			"package": pkg, "signType": "RSA", "paySign": "MOCK",
		}, nil
	}
	if w.privKey == nil {
		return nil, errors.New("wechat pay: 未加载商户私钥")
	}
	message := w.cfg.WxAppID + "\n" + ts + "\n" + nonce + "\n" + pkg + "\n"
	sig, err := rsaSignSHA256(w.privKey, message)
	if err != nil {
		return nil, err
	}
	return map[string]string{
		"appId":     w.cfg.WxAppID,
		"timeStamp": ts,
		"nonceStr":  nonce,
		"package":   pkg,
		"signType":  "RSA",
		"paySign":   sig,
	}, nil
}

// H5 支付（手机浏览器，非微信内）。
func (w *WxPay) H5(tradeNo, description, money, clientIP string) (mwebURL string, err error) {
	if w.cfg.Mock {
		return w.cfg.BaseURL + "/pay/" + tradeNo, nil
	}
	fen, err := moneyToFen(money)
	if err != nil {
		return "", err
	}
	if clientIP == "" {
		clientIP = "127.0.0.1"
	}
	out, err := w.do("POST", "/v3/pay/transactions/h5", wxReq{
		AppID: w.cfg.WxAppID, MchID: w.cfg.WxMchID,
		Description: description, OutTradeNo: tradeNo,
		NotifyURL: w.cfg.WxPayNotifyURL,
		Amount:    wxAmount{Total: fen, Currency: "CNY"},
		SceneInfo: &wxScene{PayerClientIP: clientIP, H5Info: &wxH5{Type: "Wap"}},
	})
	if err != nil {
		return "", err
	}
	url, _ := out["h5_url"].(string)
	return url, nil
}

// Query 主动查单，返回通道状态（SUCCESS / NOTPAY / CLOSED …）。
func (w *WxPay) Query(tradeNo string) (string, string, error) {
	if w.cfg.Mock {
		return "NOTPAY", "", nil
	}
	path := "/v3/pay/transactions/out-trade-no/" + tradeNo + "?mchid=" + w.cfg.WxMchID
	out, err := w.do("GET", path, nil)
	if err != nil {
		return "", "", err
	}
	state, _ := out["trade_state"].(string)
	no, _ := out["transaction_id"].(string)
	return state, no, nil
}

func (w *WxPay) Close(tradeNo string) error {
	if w.cfg.Mock {
		return nil
	}
	path := "/v3/pay/transactions/out-trade-no/" + tradeNo + "/close"
	_, err := w.do("POST", path, map[string]any{"mchid": w.cfg.WxMchID})
	return err
}

// WxNotifyResult 解密后的支付通知。
type WxNotifyResult struct {
	OutTradeNo    string
	TransactionID string
	TradeState    string
	AmountTotal   int64
	OpenID        string
	SuccessTime   string
	Raw           map[string]any
}

// ParseNotify 校验签名并解密通知体。
func (w *WxPay) ParseNotify(headers http.Header, body []byte) (*WxNotifyResult, error) {
	if w.platKey != nil {
		ts := headers.Get("Wechatpay-Timestamp")
		nonce := headers.Get("Wechatpay-Nonce")
		sig := headers.Get("Wechatpay-Signature")
		if ts == "" || nonce == "" || sig == "" {
			return nil, errors.New("回调缺少签名头")
		}
		if err := rsaVerifySHA256(w.platKey, ts+"\n"+nonce+"\n"+string(body)+"\n", sig); err != nil {
			return nil, fmt.Errorf("回调验签失败: %w", err)
		}
	}
	var envelope struct {
		EventType string `json:"event_type"`
		Resource  struct {
			Algorithm      string `json:"algorithm"`
			Ciphertext     string `json:"ciphertext"`
			AssociatedData string `json:"associated_data"`
			Nonce          string `json:"nonce"`
		} `json:"resource"`
	}
	if err := json.Unmarshal(body, &envelope); err != nil {
		return nil, err
	}
	plain, err := decryptAESGCM(w.cfg.WxAPIv3Key, envelope.Resource.Nonce, envelope.Resource.AssociatedData, envelope.Resource.Ciphertext)
	if err != nil {
		return nil, err
	}
	var data struct {
		OutTradeNo    string `json:"out_trade_no"`
		TransactionID string `json:"transaction_id"`
		TradeState    string `json:"trade_state"`
		SuccessTime   string `json:"success_time"`
		Amount        struct {
			Total int64 `json:"total"`
		} `json:"amount"`
		Payer struct {
			OpenID string `json:"openid"`
		} `json:"payer"`
	}
	if err := json.Unmarshal(plain, &data); err != nil {
		return nil, err
	}
	var raw map[string]any
	_ = json.Unmarshal(plain, &raw)
	return &WxNotifyResult{
		OutTradeNo:    data.OutTradeNo,
		TransactionID: data.TransactionID,
		TradeState:    data.TradeState,
		AmountTotal:   data.Amount.Total,
		OpenID:        data.Payer.OpenID,
		SuccessTime:   data.SuccessTime,
		Raw:           raw,
	}, nil
}

func decryptAESGCM(key, nonce, aad, ciphertextB64 string) ([]byte, error) {
	if len(key) != 32 {
		return nil, fmt.Errorf("APIv3 密钥必须是 32 字节，当前 %d", len(key))
	}
	ciphertext, err := base64.StdEncoding.DecodeString(ciphertextB64)
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher([]byte(key))
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	return gcm.Open(nil, []byte(nonce), ciphertext, []byte(aad))
}
