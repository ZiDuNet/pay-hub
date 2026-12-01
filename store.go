package main

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

const (
	StatusPending = "pending"
	StatusPaid    = "paid"
	StatusClosed  = "closed"
)

// Order 一笔收款订单。金额一律用字符串元（"12.00"），避免浮点误差。
type Order struct {
	TradeNo    string `json:"trade_no"`     // 平台单号
	OutTradeNo string `json:"out_trade_no"` // 商户单号（New API 的 trade_no）
	Pid        string `json:"pid"`
	Type       string `json:"type"` // wxpay | alipay
	Mode       string `json:"mode"` // native | jsapi | h5 | precreate
	Name       string `json:"name"`
	Money      string `json:"money"`
	Status     string `json:"status"`
	UpstreamNo string `json:"upstream_no,omitempty"`
	CodeURL    string `json:"code_url,omitempty"`
	PrepayID   string `json:"prepay_id,omitempty"`
	OpenID     string `json:"open_id,omitempty"`
	NotifyURL  string `json:"notify_url,omitempty"`
	ReturnURL  string `json:"return_url,omitempty"`
	ClientIP   string `json:"client_ip,omitempty"`
	Source     string `json:"source,omitempty"` // epay | oauth | admin
	PayFrom    string `json:"pay_from,omitempty"`
	CreatedAt  int64  `json:"created_at"`
	PaidAt     int64  `json:"paid_at,omitempty"`
	ClosedAt   int64  `json:"closed_at,omitempty"`
	ExpireAt   int64  `json:"expire_at,omitempty"`
	Late       bool   `json:"late,omitempty"` // 超时关闭后才到账的补付

	NotifyTries int    `json:"notify_tries"`
	NotifyOK    bool   `json:"notify_ok"`
	NotifyErr   string `json:"notify_err,omitempty"`
	NotifyAt    int64  `json:"notify_at,omitempty"`
}

// Scene 一次「扫码登录」的临时票据。
type Scene struct {
	Key       string `json:"key"`
	OpenID    string `json:"open_id,omitempty"`
	Nickname  string `json:"nickname,omitempty"`
	HeadImg   string `json:"headimg,omitempty"`
	Status    string `json:"status"` // wait | scanned | done | used
	Redirect  string `json:"redirect,omitempty"`
	State     string `json:"state,omitempty"`
	Via       string `json:"via,omitempty"` // pc | wechat
	CreatedAt int64  `json:"created_at"`
	DoneAt    int64  `json:"done_at,omitempty"`
}

// AuthCode OAuth2 授权码 / 访问令牌。
type AuthCode struct {
	Code      string `json:"code"`
	OpenID    string `json:"open_id"`
	Nickname  string `json:"nickname,omitempty"`
	Redirect  string `json:"redirect"`
	ClientID  string `json:"client_id"`
	CreatedAt int64  `json:"created_at"`
	ExpiresAt int64  `json:"expires_at"`
}

type AccessToken struct {
	Token     string `json:"token"`
	OpenID    string `json:"open_id"`
	Nickname  string `json:"nickname"`
	HeadImg   string `json:"headimg"`
	CreatedAt int64  `json:"created_at"`
	ExpiresAt int64  `json:"expires_at"`
}

type StoreData struct {
	Orders  map[string]*Order       `json:"orders"`
	Scenes  map[string]*Scene       `json:"scenes"`
	Codes   map[string]*AuthCode    `json:"codes"`
	Tokens  map[string]*AccessToken `json:"tokens"`
	Updated int64                   `json:"updated"`
}

type Store struct {
	mu   sync.Mutex
	path string
	data StoreData
}

func NewStore(dir string) (*Store, error) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}
	s := &Store{path: filepath.Join(dir, "store.json")}
	s.data = StoreData{
		Orders: map[string]*Order{},
		Scenes: map[string]*Scene{},
		Codes:  map[string]*AuthCode{},
		Tokens: map[string]*AccessToken{},
	}
	if raw, err := os.ReadFile(s.path); err == nil {
		if err := json.Unmarshal(raw, &s.data); err != nil {
			return nil, err
		}
		if s.data.Orders == nil {
			s.data.Orders = map[string]*Order{}
		}
		if s.data.Scenes == nil {
			s.data.Scenes = map[string]*Scene{}
		}
		if s.data.Codes == nil {
			s.data.Codes = map[string]*AuthCode{}
		}
		if s.data.Tokens == nil {
			s.data.Tokens = map[string]*AccessToken{}
		}
	}
	return s, nil
}

func (s *Store) persistLocked() {
	s.data.Updated = time.Now().Unix()
	tmp := s.path + ".tmp"
	raw, err := json.MarshalIndent(&s.data, "", "  ")
	if err != nil {
		return
	}
	if err := os.WriteFile(tmp, raw, 0o600); err != nil {
		return
	}
	_ = os.Rename(tmp, s.path)
}

func (s *Store) Save() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.persistLocked()
}

// ---------- 订单 ----------

func (s *Store) CreateOrder(o *Order) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.data.Orders[o.TradeNo]; ok {
		return errors.New("trade_no exists")
	}
	for _, existing := range s.data.Orders {
		if existing.Pid == o.Pid && existing.OutTradeNo == o.OutTradeNo && existing.Status == StatusPaid {
			return errors.New("out_trade_no already paid")
		}
	}
	s.data.Orders[o.TradeNo] = o
	s.persistLocked()
	return nil
}

func (s *Store) GetOrder(tradeNo string) *Order {
	s.mu.Lock()
	defer s.mu.Unlock()
	if o, ok := s.data.Orders[tradeNo]; ok {
		cp := *o
		return &cp
	}
	return nil
}

func (s *Store) GetOrderByOut(pid, outTradeNo string) *Order {
	s.mu.Lock()
	defer s.mu.Unlock()
	var latest *Order
	for _, o := range s.data.Orders {
		if o.Pid == pid && o.OutTradeNo == outTradeNo {
			if latest == nil || o.CreatedAt > latest.CreatedAt {
				cp := *o
				latest = &cp
			}
		}
	}
	return latest
}

func (s *Store) GetOrderByUpstream(upstreamNo string) *Order {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, o := range s.data.Orders {
		if o.UpstreamNo != "" && o.UpstreamNo == upstreamNo {
			cp := *o
			return &cp
		}
	}
	return nil
}

// MarkPaid 幂等：已支付直接返回 false。
func (s *Store) MarkPaid(tradeNo, upstreamNo, payFrom string) (o *Order, changed bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	o, ok := s.data.Orders[tradeNo]
	if !ok {
		return nil, false
	}
	if o.Status == StatusPaid {
		cp := *o
		return &cp, false
	}
	if o.Status == StatusClosed {
		// 已超时关闭但用户仍然付了钱：照常入账，打个 late 标记，避免白丢钱
		o.Late = true
	}
	o.Status = StatusPaid
	o.PaidAt = time.Now().Unix()
	if upstreamNo != "" {
		o.UpstreamNo = upstreamNo
	}
	if payFrom != "" {
		o.PayFrom = payFrom
	}
	s.persistLocked()
	cp := *o
	return &cp, true
}

// CloseExpired 把已过期待支付订单置为 closed，返回本次关掉的订单（用于日志）。
func (s *Store) CloseExpired(now int64) []*Order {
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(s.data.Orders) == 0 {
		return nil
	}
	var out []*Order
	for _, o := range s.data.Orders {
		if o.Status == StatusPending && o.ExpireAt > 0 && o.ExpireAt <= now {
			o.Status = StatusClosed
			o.ClosedAt = now
			cp := *o
			out = append(out, &cp)
		}
	}
	if len(out) > 0 {
		sort.Slice(out, func(i, j int) bool { return out[i].ClosedAt > out[j].ClosedAt })
		s.persistLocked()
	}
	return out
}

func (s *Store) UpdateOrder(tradeNo string, fn func(*Order)) *Order {
	s.mu.Lock()
	defer s.mu.Unlock()
	o, ok := s.data.Orders[tradeNo]
	if !ok {
		return nil
	}
	fn(o)
	s.persistLocked()
	cp := *o
	return &cp
}

type OrderQuery struct {
	Keyword string
	Status  string
	Type    string
	From    int64 // 起始时间（含），0 表示不限
	To      int64 // 结束时间（不含），0 表示不限
	Late    int   // 1=只看超时补付，0=不限
	Limit   int
	Offset  int
}

func (s *Store) ListOrders(q OrderQuery) ([]*Order, int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	all := make([]*Order, 0, len(s.data.Orders))
	kw := strings.ToLower(strings.TrimSpace(q.Keyword))
	for _, o := range s.data.Orders {
		if q.Status != "" && o.Status != q.Status {
			continue
		}
		if q.Type != "" && o.Type != q.Type {
			continue
		}
		if q.From > 0 && o.CreatedAt < q.From {
			continue
		}
		if q.To > 0 && o.CreatedAt >= q.To {
			continue
		}
		if q.Late == 1 && !o.Late {
			continue
		}
		if kw != "" {
			hay := strings.ToLower(o.TradeNo + " " + o.OutTradeNo + " " + o.Name + " " + o.UpstreamNo)
			if !strings.Contains(hay, kw) {
				continue
			}
		}
		cp := *o
		all = append(all, &cp)
	}
	sort.Slice(all, func(i, j int) bool { return all[i].CreatedAt > all[j].CreatedAt })
	total := len(all)
	if q.Offset > 0 {
		if q.Offset >= len(all) {
			return []*Order{}, total
		}
		all = all[q.Offset:]
	}
	if q.Limit > 0 && len(all) > q.Limit {
		all = all[:q.Limit]
	}
	return all, total
}

type Stats struct {
	TodayCount   int     `json:"today_count"`
	TodayMoney   float64 `json:"today_money"`
	TodayPaid    int     `json:"today_paid"`
	TodayPaidAmt float64 `json:"today_paid_amt"`
	TotalCount   int     `json:"total_count"`
	TotalPaidAmt float64 `json:"total_paid_amt"`
	Pending      int     `json:"pending"`
	PaidRate     float64 `json:"paid_rate"`
	WxCount      int     `json:"wx_count"`
	AliCount     int     `json:"ali_count"`
	NotifyFailed int     `json:"notify_failed"`
	PendingAmt   float64 `json:"pending_amt"`
	TodayClosed  int     `json:"today_closed"`
	TotalClosed  int     `json:"total_closed"`
	LatePaid     int     `json:"late_paid"`
	AvgPaidAmt   float64 `json:"avg_paid_amt"`
	LoginsToday  int     `json:"logins_today"`
	LoginsTotal  int     `json:"logins_total"`
}

// DayStat 单日汇总（后台趋势图用）。
type DayStat struct {
	Date    string  `json:"date"`
	Count   int     `json:"count"`
	Paid    int     `json:"paid"`
	Money   float64 `json:"money"`
	PaidAmt float64 `json:"paid_amt"`
	Closed  int     `json:"closed"`
}

// Trend 返回最近 days 天（含今天）的逐日汇总，按日期升序。
func (s *Store) Trend(days int) []DayStat {
	if days <= 0 {
		days = 7
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now()
	loc := now.Location()
	type acc struct {
		count, paid, closed int
		money, paidAmt      float64
	}
	buckets := map[string]*acc{}
	out := make([]DayStat, 0, days)
	for i := days - 1; i >= 0; i-- {
		d := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, loc).AddDate(0, 0, -i)
		key := d.Format("2006-01-02")
		buckets[key] = &acc{}
		out = append(out, DayStat{Date: key})
	}
	for _, o := range s.data.Orders {
		t := time.Unix(o.CreatedAt, 0).In(loc)
		key := time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, loc).Format("2006-01-02")
		b, ok := buckets[key]
		if !ok {
			continue
		}
		b.count++
		if o.Status == StatusPaid {
			b.paid++
			b.paidAmt += parseFen(o.Money)
		}
		if o.Status == StatusClosed {
			b.closed++
		}
		b.money += parseFen(o.Money)
	}
	for i := range out {
		if b, ok := buckets[out[i].Date]; ok {
			out[i].Count, out[i].Paid, out[i].Closed = b.count, b.paid, b.closed
			out[i].Money, out[i].PaidAmt = b.money, b.paidAmt
		}
	}
	return out
}

func (s *Store) Stats() Stats {
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now()
	dayStart := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location()).Unix()
	var st Stats
	for _, o := range s.data.Orders {
		st.TotalCount++
		if o.CreatedAt >= dayStart {
			st.TodayCount++
			st.TodayMoney += parseFen(o.Money)
		}
		if o.Status == StatusPaid {
			st.TotalPaidAmt += parseFen(o.Money)
			if o.CreatedAt >= dayStart {
				st.TodayPaid++
				st.TodayPaidAmt += parseFen(o.Money)
			}
			if o.Type == "wxpay" {
				st.WxCount++
			} else {
				st.AliCount++
			}
		} else if o.Status == StatusPending {
			st.Pending++
			st.PendingAmt += parseFen(o.Money)
		} else if o.Status == StatusClosed {
			st.TotalClosed++
			if o.CreatedAt >= dayStart {
				st.TodayClosed++
			}
		}
		if o.Late && o.Status == StatusPaid {
			st.LatePaid++
		}
		if o.Status == StatusPaid && !o.NotifyOK && o.NotifyTries > 0 {
			st.NotifyFailed++
		}
	}
	paidTotal := st.WxCount + st.AliCount
	if st.TotalCount > 0 {
		st.PaidRate = float64(paidTotal) / float64(st.TotalCount) * 100
	}
	if paidTotal > 0 {
		st.AvgPaidAmt = st.TotalPaidAmt / float64(paidTotal)
	}
	for _, sc := range s.data.Scenes {
		st.LoginsTotal++
		if sc.CreatedAt >= dayStart {
			st.LoginsToday++
		}
	}
	return st
}

func parseFen(money string) float64 {
	fen, err := moneyToFen(money)
	if err != nil {
		return 0
	}
	return float64(fen) / 100
}

// ---------- 扫码场景 ----------

func (s *Store) CreateScene(key, redirect, state, via string) *Scene {
	s.mu.Lock()
	defer s.mu.Unlock()
	sc := &Scene{Key: key, Status: "wait", Redirect: redirect, State: state, Via: via, CreatedAt: time.Now().Unix()}
	s.data.Scenes[key] = sc
	s.pruneScenesLocked()
	s.persistLocked()
	cp := *sc
	return &cp
}

func (s *Store) GetScene(key string) *Scene {
	s.mu.Lock()
	defer s.mu.Unlock()
	if sc, ok := s.data.Scenes[key]; ok {
		cp := *sc
		return &cp
	}
	return nil
}

// BindScene 事件回调里把 openid 绑到 scene 上。
func (s *Store) BindScene(key, openid, nickname, headimg string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	sc, ok := s.data.Scenes[key]
	if !ok {
		return false
	}
	if sc.Status == "done" || sc.Status == "used" {
		return false
	}
	sc.OpenID = openid
	sc.Status = "done"
	sc.DoneAt = time.Now().Unix()
	if nickname != "" {
		sc.Nickname = nickname
	}
	if headimg != "" {
		sc.HeadImg = headimg
	}
	s.persistLocked()
	return true
}

func (s *Store) ConsumeScene(key string) *Scene {
	s.mu.Lock()
	defer s.mu.Unlock()
	sc, ok := s.data.Scenes[key]
	if !ok || sc.Status != "done" {
		return nil
	}
	sc.Status = "used"
	s.persistLocked()
	cp := *sc
	return &cp
}

func (s *Store) ListScenes(limit int) []*Scene {
	s.mu.Lock()
	defer s.mu.Unlock()
	all := make([]*Scene, 0, len(s.data.Scenes))
	for _, sc := range s.data.Scenes {
		cp := *sc
		all = append(all, &cp)
	}
	sort.Slice(all, func(i, j int) bool { return all[i].CreatedAt > all[j].CreatedAt })
	if limit > 0 && len(all) > limit {
		all = all[:limit]
	}
	return all
}

func (s *Store) pruneScenesLocked() {
	cut := time.Now().Add(-24 * time.Hour).Unix()
	for k, sc := range s.data.Scenes {
		if sc.CreatedAt < cut {
			delete(s.data.Scenes, k)
		}
	}
}

// ---------- OAuth code / token ----------

func (s *Store) CreateCode(c *AuthCode) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.data.Codes[c.Code] = c
	s.persistLocked()
}

func (s *Store) TakeCode(code string) *AuthCode {
	s.mu.Lock()
	defer s.mu.Unlock()
	c, ok := s.data.Codes[code]
	if !ok {
		return nil
	}
	delete(s.data.Codes, code)
	s.persistLocked()
	if time.Now().Unix() > c.ExpiresAt {
		return nil
	}
	cp := *c
	return &cp
}

func (s *Store) CreateToken(t *AccessToken) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.data.Tokens[t.Token] = t
	s.persistLocked()
}

func (s *Store) GetToken(tok string) *AccessToken {
	s.mu.Lock()
	defer s.mu.Unlock()
	t, ok := s.data.Tokens[tok]
	if !ok {
		return nil
	}
	if time.Now().Unix() > t.ExpiresAt {
		return nil
	}
	cp := *t
	return &cp
}

// IssueCode 生成一次性授权码。
func (s *Store) IssueCode(openid, nickname string, ttl time.Duration) string {
	code := randomHex(16)
	now := time.Now()
	s.CreateCode(&AuthCode{Code: code, OpenID: openid, Nickname: nickname, CreatedAt: now.Unix(), ExpiresAt: now.Add(ttl).Unix()})
	return code
}

// IssueToken 生成访问令牌。
func (s *Store) IssueToken(openid, nickname, headimg string, ttl time.Duration) *AccessToken {
	now := time.Now()
	t := &AccessToken{
		Token: "at_" + randomHex(20), OpenID: openid, Nickname: nickname, HeadImg: headimg,
		CreatedAt: now.Unix(), ExpiresAt: now.Add(ttl).Unix(),
	}
	s.CreateToken(t)
	return t
}
