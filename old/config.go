package main

import (
	"os"
	"strconv"
	"strings"
)

// Config 全部来自环境变量（.env 由 docker compose 注入），密钥支持文件路径。
type Config struct {
	Port string
	// 对外地址，用于拼回调与收银台链接，例如 https://aiapi.leefun.top
	BaseURL string
	// 单前缀挂载：例如 /paylogin，所有路由都在该前缀下（New API 的易支付地址填 BASE_URL+PathPrefix）
	PathPrefix string
	AdminToken string
	StoreDir   string

	// 易支付协议侧
	EpayPID      string
	EpayKey      string
	MinTopUp     float64
	OrderNameTpl string // 订单标题模板，{money} 会被替换为金额；留空则用上游传入的 name
	OrderTTL     int    // 分钟
	SweepSec     int    // 超时关单扫描间隔（秒）
	AutoClose    bool

	// 微信支付 V3
	WxMchID          string
	WxAppID          string
	WxSerialNo       string
	WxPrivateKeyPath string
	WxAPIv3Key       string
	WxPlatformKey    string // 平台公钥/证书 PEM，用于验签回调；为空则只解密不验签
	WxPayNotifyURL   string

	// 支付宝
	AliAppID          string
	AliPrivateKeyPath string
	AliPublicKeyPath  string
	AliGateway        string
	AliNotifyURL      string
	// 支付宝下单方式：auto（先扫码，无权限则回落到网站支付）| precreate（强制扫码）| page（强制电脑网站支付）
	AliMode string

	// 公众号
	MpAppID     string
	MpSecret    string
	MpToken     string
	MpAESKey    string
	MpQRTTL     int // 二维码有效期秒
	MpSubscribe bool

	// New API 自定义 OAuth 的 client 凭据（留空则不校验）
	OAuthClientID     string
	OAuthClientSecret string

	// 后台登录口令之外的附加：允许只读口令（不填则同 ADMIN_TOKEN）
	AdminReadToken string

	// 开发模式：不触达真实通道，生成假二维码，可用管理端模拟支付
	Mock bool

	// New API 前端集成：前端产物目录（含 index.html），空则用内嵌 web/dist
	WebDir string
	// New API 服务地址（仅本地联调时由 pay-hub 反代使用）
	NewAPIBaseURL string
	// 是否由 pay-hub 反代 /api /v1 等接口。
	// 生产应为 false：由 Nginx 把这些前缀直连 New API，推理流量不经过本进程。
	NewAPIProxy bool
}

func env(key, def string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return def
}

func envInt(key string, def int) int {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}

func envFloat(key string, def float64) float64 {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		if f, err := strconv.ParseFloat(v, 64); err == nil {
			return f
		}
	}
	return def
}

func envBool(key string, def bool) bool {
	v := strings.ToLower(strings.TrimSpace(os.Getenv(key)))
	switch v {
	case "1", "true", "yes", "on":
		return true
	case "0", "false", "no", "off":
		return false
	}
	return def
}

func LoadConfig() *Config {
	base := strings.TrimRight(env("BASE_URL", "http://localhost:9219"), "/")
	prefix := strings.TrimSpace(env("PATH_PREFIX", ""))
	if prefix != "" {
		if !strings.HasPrefix(prefix, "/") {
			prefix = "/" + prefix
		}
		prefix = strings.TrimRight(prefix, "/")
	}
	appid := env("WX_APPID", "")
	c := &Config{
		Port:       env("PORT", "9219"),
		BaseURL:    base,
		PathPrefix: prefix,
		// 后台登录口令：优先 LOGIN_TOKEN，兼容旧的 ADMIN_TOKEN
		AdminToken: env("LOGIN_TOKEN", env("ADMIN_TOKEN", "")),
		StoreDir:   env("STORE_DIR", "./data"),

		EpayPID:      env("EPAY_PID", "1000"),
		EpayKey:      env("EPAY_KEY", ""),
		MinTopUp:     envFloat("MIN_TOPUP", 0.01),
		OrderNameTpl: strings.TrimSpace(env("ORDER_NAME_TPL", "AI API 服务费 ¥{money}")),
		OrderTTL:     envInt("ORDER_TTL_MINUTES", 30),
		AutoClose:    envBool("AUTO_CLOSE", true),

		WxMchID:          env("WXPAY_MCHID", ""),
		WxAppID:          env("WXPAY_APPID", appid),
		WxSerialNo:       env("WXPAY_SERIAL_NO", ""),
		WxPrivateKeyPath: env("WXPAY_PRIVATE_KEY_PATH", "./secrets/apiclient_key.pem"),
		WxAPIv3Key:       env("WXPAY_APIV3_KEY", ""),
		WxPlatformKey:    env("WXPAY_PLATFORM_KEY_PATH", ""),
		WxPayNotifyURL:   env("WXPAY_NOTIFY_URL", base+prefix+"/notify/wechat"),

		AliAppID:          env("ALIPAY_APPID", ""),
		AliPrivateKeyPath: env("ALIPAY_PRIVATE_KEY_PATH", "./secrets/alipay_private_key.pem"),
		AliPublicKeyPath:  env("ALIPAY_PUBLIC_KEY_PATH", "./secrets/alipay_public_key.pem"),
		AliGateway:        env("ALIPAY_GATEWAY", "https://openapi.alipay.com/gateway.do"),
		AliNotifyURL:      env("ALIPAY_NOTIFY_URL", base+prefix+"/notify/alipay"),
		AliMode:           strings.ToLower(env("ALIPAY_MODE", "auto")),

		MpAppID:     env("MP_APPID", appid),
		MpSecret:    env("MP_SECRET", ""),
		MpToken:     env("MP_TOKEN", ""),
		MpAESKey:    env("MP_AES_KEY", ""),
		MpQRTTL:     envInt("MP_QR_TTL", 600),
		MpSubscribe: envBool("MP_REQUIRE_SUBSCRIBE", true),

		OAuthClientID:     env("OAUTH_CLIENT_ID", "new-api"),
		OAuthClientSecret: env("OAUTH_CLIENT_SECRET", ""),
		AdminReadToken:    env("ADMIN_READ_TOKEN", ""),

		Mock: envBool("MOCK", false),

		// 前端产物默认取 PAYHUB 目录下的 web/dist；容器里可用 volume 挂载覆盖
		WebDir:        strings.TrimSpace(env("WEB_DIR", "web/dist")),
		NewAPIBaseURL: strings.TrimRight(env("NEWAPI_BASE_URL", "http://127.0.0.1:3000"), "/"),
		NewAPIProxy:   envBool("NEWAPI_PROXY", false),
	}
	c.mpQRTTLInit()
	return c
}

// Path 返回带前缀的内部路径，用于 302 / 前端 fetch。
func (c *Config) Path(p string) string {
	return c.PathPrefix + p
}

// URL 返回绝对地址（含前缀），用于给上游/微信填回调。
func (c *Config) URL(p string) string {
	return c.BaseURL + c.PathPrefix + p
}

func (c *Config) mpQRTTLInit() {
	if c.MpQRTTL < 60 {
		c.MpQRTTL = 60
	}
}
