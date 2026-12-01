package main

import (
	"crypto"
	"crypto/md5"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/hex"
	"encoding/pem"
	"errors"
	"fmt"
	"math/big"
	"os"
	"sort"
	"strings"
	"time"
)

// ---------- 通用 ----------

func randomHex(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%d", time.Now().UnixNano())
	}
	return hex.EncodeToString(b)
}

func md5Hex(s string) string {
	sum := md5.Sum([]byte(s))
	return hex.EncodeToString(sum[:])
}

// signContent 生成待签名字符串：剔除 sign/sign_type 与空值，按参数名 ASCII 升序，k=v 用 & 连接。
func signContent(params map[string]string, exclude ...string) string {
	skip := map[string]bool{}
	for _, k := range exclude {
		skip[k] = true
	}
	keys := make([]string, 0, len(params))
	for k, v := range params {
		if skip[k] || strings.TrimSpace(v) == "" {
			continue
		}
		keys = append(keys, k)
	}
	sort.Strings(keys)
	parts := make([]string, 0, len(keys))
	for _, k := range keys {
		parts = append(parts, k+"="+params[k])
	}
	return strings.Join(parts, "&")
}

// epaySign 彩虹易支付 MD5 签名：待签名串末尾直接拼 key。
func epaySign(params map[string]string, key string) string {
	return md5Hex(signContent(params, "sign", "sign_type") + key)
}

func epayVerify(params map[string]string, key string) bool {
	sign := strings.ToLower(strings.TrimSpace(params["sign"]))
	if sign == "" {
		return false
	}
	return sign == epaySign(params, key)
}

// ---------- RSA ----------

func loadPrivateKey(path string) (*rsa.PrivateKey, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	block, _ := pem.Decode(raw)
	if block == nil {
		// 支付宝密钥工具常给纯 Base64（无头尾），这里兜底包一层再解析
		if der, err := decodeRawBase64(raw); err == nil {
			if k, err := x509.ParsePKCS8PrivateKey(der); err == nil {
				if rk, ok := k.(*rsa.PrivateKey); ok {
					return rk, nil
				}
			}
			return x509.ParsePKCS1PrivateKey(der)
		}
		return nil, errors.New("private key: no PEM block in " + path)
	}
	if k, err := x509.ParsePKCS8PrivateKey(block.Bytes); err == nil {
		if rk, ok := k.(*rsa.PrivateKey); ok {
			return rk, nil
		}
		return nil, errors.New("private key: not an RSA key")
	}
	return x509.ParsePKCS1PrivateKey(block.Bytes)
}

func loadPublicKey(path string) (*rsa.PublicKey, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	return parsePublicKeyPEM(raw, path)
}

func parsePublicKeyPEM(raw []byte, name string) (*rsa.PublicKey, error) {
	block, _ := pem.Decode(raw)
	if block == nil {
		if der, err := decodeRawBase64(raw); err == nil {
			if pk, err := x509.ParsePKIXPublicKey(der); err == nil {
				if rk, ok := pk.(*rsa.PublicKey); ok {
					return rk, nil
				}
			}
			if rk, err := x509.ParsePKCS1PublicKey(der); err == nil {
				return rk, nil
			}
			if cert, err := x509.ParseCertificate(der); err == nil {
				if rk, ok := cert.PublicKey.(*rsa.PublicKey); ok {
					return rk, nil
				}
			}
		}
		return nil, errors.New("public key: no PEM block in " + name)
	}
	// 可能是证书
	if strings.Contains(block.Type, "CERTIFICATE") {
		cert, err := x509.ParseCertificate(block.Bytes)
		if err != nil {
			return nil, err
		}
		pk, ok := cert.PublicKey.(*rsa.PublicKey)
		if !ok {
			return nil, errors.New("certificate: not an RSA key")
		}
		return pk, nil
	}
	if pk, err := x509.ParsePKIXPublicKey(block.Bytes); err == nil {
		if rk, ok := pk.(*rsa.PublicKey); ok {
			return rk, nil
		}
		return nil, errors.New("public key: not RSA")
	}
	if cert, err := x509.ParseCertificate(block.Bytes); err == nil {
		if rk, ok := cert.PublicKey.(*rsa.PublicKey); ok {
			return rk, nil
		}
	}
	return x509.ParsePKCS1PublicKey(block.Bytes)
}

// decodeRawBase64 支持「只有一串 Base64、没有 PEM 头尾」的密钥文件。
func decodeRawBase64(raw []byte) ([]byte, error) {
	s := strings.NewReplacer("\n", "", "\r", "", " ", "", "\t", "").Replace(string(raw))
	if s == "" {
		return nil, errors.New("empty key")
	}
	return base64.StdEncoding.DecodeString(s)
}

// rsaSignSHA256 返回 base64(SHA256withRSA)
func rsaSignSHA256(key *rsa.PrivateKey, content string) (string, error) {
	if key == nil {
		return "", errors.New("rsa: 私钥为空")
	}
	h := sha256.Sum256([]byte(content))
	sig, err := rsa.SignPKCS1v15(rand.Reader, key, crypto.SHA256, h[:])
	if err != nil {
		return "", err
	}
	return base64.StdEncoding.EncodeToString(sig), nil
}

func rsaVerifySHA256(key *rsa.PublicKey, content, signB64 string) error {
	sig, err := base64.StdEncoding.DecodeString(signB64)
	if err != nil {
		return err
	}
	h := sha256.Sum256([]byte(content))
	return rsa.VerifyPKCS1v15(key, crypto.SHA256, h[:], sig)
}

// alipaySign 支付宝 RSA2：全部参数（除 sign）排序后拼接，用应用私钥 SHA256withRSA。
func alipaySign(params map[string]string, key *rsa.PrivateKey) (string, error) {
	if key == nil {
		return "", errors.New("alipay: 应用私钥未加载（检查 ALIPAY_PRIVATE_KEY_PATH）")
	}
	return rsaSignSHA256(key, signContent(params, "sign"))
}

func alipayVerify(params map[string]string, key *rsa.PublicKey) error {
	sign := params["sign"]
	if sign == "" {
		return errors.New("notify: empty sign")
	}
	// 通知验签需剔除 sign 与 sign_type
	return rsaVerifySHA256(key, signContent(params, "sign", "sign_type"), sign)
}

// ---------- 金额 ----------

// moneyToFen "12.34" -> 1234
func moneyToFen(money string) (int64, error) {
	money = strings.TrimSpace(money)
	if money == "" {
		return 0, errors.New("empty amount")
	}
	parts := strings.SplitN(money, ".", 2)
	yuan := parts[0]
	cent := "00"
	if len(parts) == 2 {
		cent = parts[1]
		if len(cent) == 1 {
			cent += "0"
		}
		if len(cent) > 2 {
			cent = cent[:2]
		}
	}
	y, ok := new(big.Int).SetString(yuan, 10)
	if !ok {
		return 0, errors.New("bad amount: " + money)
	}
	c, ok := new(big.Int).SetString(cent, 10)
	if !ok {
		return 0, errors.New("bad amount: " + money)
	}
	total := new(big.Int).Mul(y, big.NewInt(100))
	total.Add(total, c)
	return total.Int64(), nil
}

func fenToMoney(fen int64) string {
	if fen < 0 {
		fen = 0
	}
	return fmt.Sprintf("%d.%02d", fen/100, fen%100)
}

func normalizeMoney(money string) (string, bool) {
	fen, err := moneyToFen(money)
	if err != nil || fen <= 0 {
		return "", false
	}
	return fenToMoney(fen), true
}
