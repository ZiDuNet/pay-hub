#!/usr/bin/env bash
# 支付宝当面付下单探针：直接调 alipay.trade.precreate，打印完整 JSON 返回。
# 用途：区分「签名/密钥问题」和「产品未签约（ACCESS_FORBIDDEN）」。
# 用法：
#   ALIPAY_APPID=2021xxx ./alipay_probe.sh
# 依赖：openssl、curl、python3
set -euo pipefail

: "${ALIPAY_APPID:?请设置 ALIPAY_APPID}"
APPID="$ALIPAY_APPID"
PRIV="${ALIPAY_PRIVATE_KEY_PATH:-../secrets/alipay_private_key.pem}"
GW="${ALIPAY_GATEWAY:-https://openapi.alipay.com/gateway.do}"
TS=$(date '+%Y-%m-%d %H:%M:%S')
TRADE="PROBE$(date +%s)"
BIZ="{\"out_trade_no\":\"$TRADE\",\"total_amount\":\"0.01\",\"subject\":\"probe\",\"timeout_express\":\"10m\"}"

# 1) 按支付宝规则拼待签名串：剔除 sign / 空值，key 升序，k=v&
SIGNSTR=$(python3 - "$APPID" "$TS" "$BIZ" <<'PY'
import sys
appid, ts, biz = sys.argv[1], sys.argv[2], sys.argv[3]
p = {
  "app_id": appid, "method": "alipay.trade.precreate", "format": "JSON",
  "charset": "utf-8", "sign_type": "RSA2", "timestamp": ts, "version": "1.0",
  "biz_content": biz,
}
print("&".join(f"{k}={p[k]}" for k in sorted(p)))
PY
)

# 2) RSA2 签名（SHA256withRSA → base64）
SIGN=$(printf '%s' "$SIGNSTR" | openssl dgst -sha256 -sign "$PRIV" | openssl base64 -A)

echo "== 待签名串 =="; echo "$SIGNSTR"; echo
echo "== 调用 $GW =="

# 3) 表单 POST 并美化输出
curl -s "$GW" \
  --data-urlencode "app_id=$APPID" \
  --data-urlencode "method=alipay.trade.precreate" \
  --data-urlencode "format=JSON" \
  --data-urlencode "charset=utf-8" \
  --data-urlencode "sign_type=RSA2" \
  --data-urlencode "timestamp=$TS" \
  --data-urlencode "version=1.0" \
  --data-urlencode "biz_content=$BIZ" \
  --data-urlencode "sign=$SIGN" > /tmp/alipay_probe_resp.bin

# 支付宝出错时可能返回 GBK，统一转 UTF-8 后美化
python3 - <<'PYEOF'
import json
raw = open('/tmp/alipay_probe_resp.bin','rb').read()
for enc in ('utf-8','gbk'):
    try:
        text = raw.decode(enc); break
    except UnicodeDecodeError:
        continue
try:
    print(json.dumps(json.loads(text), ensure_ascii=False, indent=2))
except Exception:
    print(text)
PYEOF
