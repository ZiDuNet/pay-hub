package main

import (
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"sync"
	"time"
)

// Mp 微信公众号（服务号）：带参二维码、事件回调、网页授权。
type Mp struct {
	cfg    *Config
	client *http.Client

	mu          sync.Mutex
	accessToken string
	tokenExpire time.Time
}

func NewMp(cfg *Config) *Mp {
	m := &Mp{cfg: cfg, client: &http.Client{Timeout: 12 * time.Second}}
	if cfg.MpAppID == "" || cfg.MpSecret == "" {
		log.Printf("[mp] 缺少 MP_APPID / MP_SECRET，扫码登录不可用")
	}
	return m
}

func (m *Mp) Enabled() bool {
	return m.cfg.Mock || (m.cfg.MpAppID != "" && m.cfg.MpSecret != "")
}

// AccessToken 带缓存（微信有效期 7200s，这里 7000s 刷新）。
func (m *Mp) AccessToken() (string, error) {
	if m.cfg.Mock {
		return "mock_access_token", nil
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.accessToken != "" && time.Now().Before(m.tokenExpire) {
		return m.accessToken, nil
	}
	api := fmt.Sprintf("https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=%s&secret=%s",
		url.QueryEscape(m.cfg.MpAppID), url.QueryEscape(m.cfg.MpSecret))
	resp, err := m.client.Get(api)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	var out struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
		ErrCode     int    `json:"errcode"`
		ErrMsg      string `json:"errmsg"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return "", err
	}
	if out.AccessToken == "" {
		return "", fmt.Errorf("获取 access_token 失败: %d %s", out.ErrCode, out.ErrMsg)
	}
	m.accessToken = out.AccessToken
	ttl := out.ExpiresIn - 200
	if ttl < 60 {
		ttl = 7000
	}
	m.tokenExpire = time.Now().Add(time.Duration(ttl) * time.Second)
	return m.accessToken, nil
}

// CreateQR 生成临时带参二维码，返回图片地址与过期秒数。
func (m *Mp) CreateQR(scene string, ttl int) (string, error) {
	if m.cfg.Mock {
		return m.cfg.BaseURL + "/mock-qr?scene=" + url.QueryEscape(scene), nil
	}
	token, err := m.AccessToken()
	if err != nil {
		return "", err
	}
	payload := map[string]any{
		"expire_seconds": ttl,
		"action_name":    "QR_STR_SCENE",
		"action_info":    map[string]any{"scene": map[string]string{"scene_str": scene}},
	}
	raw, _ := json.Marshal(payload)
	api := "https://api.weixin.qq.com/cgi-bin/qrcode/create?access_token=" + url.QueryEscape(token)
	resp, err := m.client.Post(api, "application/json", strings.NewReader(string(raw)))
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	var out struct {
		Ticket  string `json:"ticket"`
		ErrCode int    `json:"errcode"`
		ErrMsg  string `json:"errmsg"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return "", err
	}
	if out.Ticket == "" {
		return "", fmt.Errorf("创建二维码失败: %d %s", out.ErrCode, out.ErrMsg)
	}
	return "https://mp.weixin.qq.com/cgi-bin/showqrcode?ticket=" + url.QueryEscape(out.Ticket), nil
}

// ---------- 事件回调 ----------

type wxMessage struct {
	XMLName      xml.Name `xml:"xml"`
	ToUserName   string   `xml:"ToUserName"`
	FromUserName string   `xml:"FromUserName"`
	CreateTime   int64    `xml:"CreateTime"`
	MsgType      string   `xml:"MsgType"`
	Event        string   `xml:"Event"`
	EventKey     string   `xml:"EventKey"`
	Ticket       string   `xml:"Ticket"`
	Content      string   `xml:"Content"`
}

// VerifySignature 明文模式签名校验。
func (m *Mp) VerifySignature(signature, timestamp, nonce string) bool {
	if m.cfg.MpToken == "" {
		return false
	}
	arr := []string{m.cfg.MpToken, timestamp, nonce}
	sort.Strings(arr)
	sum := sha1.Sum([]byte(strings.Join(arr, "")))
	return hex.EncodeToString(sum[:]) == strings.ToLower(signature)
}

// ParseEvent 解析事件，返回 scene 与 openid。
func ParseEvent(raw []byte) (*wxMessage, string, error) {
	var msg wxMessage
	if err := xml.Unmarshal(raw, &msg); err != nil {
		return nil, "", err
	}
	scene := msg.EventKey
	scene = strings.TrimPrefix(scene, "qrscene_")
	return &msg, scene, nil
}

// ---------- 网页授权 ----------

// OAuthURL 微信内网页授权跳转地址（snsapi_base 不弹授权页）。
func (m *Mp) OAuthURL(callback, state string, userinfo bool) string {
	scope := "snsapi_base"
	if userinfo {
		scope = "snsapi_userinfo"
	}
	return fmt.Sprintf("https://open.weixin.qq.com/connect/oauth2/authorize?appid=%s&redirect_uri=%s&response_type=code&scope=%s&state=%s#wechat_redirect",
		url.QueryEscape(m.cfg.MpAppID), url.QueryEscape(callback), scope, url.QueryEscape(state))
}

// ExchangeCode code 换 openid（网页授权）。
func (m *Mp) ExchangeCode(code string) (openid, accessToken string, err error) {
	if m.cfg.Mock {
		return "mock_openid_" + code, "mock_sns_token", nil
	}
	api := fmt.Sprintf("https://api.weixin.qq.com/sns/oauth2/access_token?appid=%s&secret=%s&code=%s&grant_type=authorization_code",
		url.QueryEscape(m.cfg.MpAppID), url.QueryEscape(m.cfg.MpSecret), url.QueryEscape(code))
	resp, err := m.client.Get(api)
	if err != nil {
		return "", "", err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	var out struct {
		OpenID      string `json:"openid"`
		AccessToken string `json:"access_token"`
		ErrCode     int    `json:"errcode"`
		ErrMsg      string `json:"errmsg"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return "", "", err
	}
	if out.OpenID == "" {
		return "", "", fmt.Errorf("网页授权失败: %d %s", out.ErrCode, out.ErrMsg)
	}
	return out.OpenID, out.AccessToken, nil
}

type MpUser struct {
	OpenID   string `json:"openid"`
	Nickname string `json:"nickname"`
	HeadImg  string `json:"headimgurl"`
}

// UserInfo 拉取昵称头像（需 snsapi_userinfo 的 token，且公众号已认证）。
func (m *Mp) UserInfo(accessToken, openid string) (*MpUser, error) {
	if m.cfg.Mock {
		return &MpUser{OpenID: openid, Nickname: "mock_user"}, nil
	}
	api := fmt.Sprintf("https://api.weixin.qq.com/sns/userinfo?access_token=%s&openid=%s&lang=zh_CN",
		url.QueryEscape(accessToken), url.QueryEscape(openid))
	resp, err := m.client.Get(api)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	var out MpUser
	if err := json.Unmarshal(body, &out); err != nil {
		return nil, err
	}
	if out.OpenID == "" {
		return nil, errors.New("拉取用户信息失败（公众号未认证时通常只有 openid）")
	}
	return &out, nil
}

// UserInfoByOpenID 用公众号 access_token 拉用户资料（需认证服务号）。
func (m *Mp) UserInfoByOpenID(openid string) (*MpUser, error) {
	if m.cfg.Mock {
		return &MpUser{OpenID: openid, Nickname: "mock_user"}, nil
	}
	token, err := m.AccessToken()
	if err != nil {
		return nil, err
	}
	api := fmt.Sprintf("https://api.weixin.qq.com/cgi-bin/user/info?access_token=%s&openid=%s&lang=zh_CN",
		url.QueryEscape(token), url.QueryEscape(openid))
	resp, err := m.client.Get(api)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	var out MpUser
	if err := json.Unmarshal(body, &out); err != nil {
		return nil, err
	}
	if out.OpenID == "" {
		return nil, errors.New("拉取用户资料失败（可能是未关注或未认证）")
	}
	return &out, nil
}
