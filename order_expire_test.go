package main

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func newTestStore(t *testing.T) *Store {
	t.Helper()
	s, err := NewStore(t.TempDir())
	if err != nil {
		t.Fatalf("NewStore: %v", err)
	}
	return s
}

// 超时未付的 pending 单被关闭；未到期的保持 pending；已支付的绝不能被关。
func TestCloseExpired(t *testing.T) {
	s := newTestStore(t)
	now := time.Now().Unix()
	_ = s.CreateOrder(&Order{TradeNo: "EXPIRED", OutTradeNo: "A", Money: "7.00", Status: StatusPending, ExpireAt: now - 1})
	_ = s.CreateOrder(&Order{TradeNo: "ALIVE", OutTradeNo: "B", Money: "7.00", Status: StatusPending, ExpireAt: now + 600})
	_ = s.CreateOrder(&Order{TradeNo: "PAID", OutTradeNo: "C", Money: "7.00", Status: StatusPending, ExpireAt: now - 1})
	s.MarkPaid("PAID", "UP1", "alipay")

	closed := s.CloseExpired(now)
	if len(closed) != 1 || closed[0].TradeNo != "EXPIRED" {
		t.Fatalf("应只关闭 EXPIRED，实际 %+v", closed)
	}
	if got := s.GetOrder("EXPIRED").Status; got != StatusClosed {
		t.Fatalf("EXPIRED 状态应为 closed，实际 %s", got)
	}
	if got := s.GetOrder("ALIVE").Status; got != StatusPending {
		t.Fatalf("ALIVE 不应被关闭，实际 %s", got)
	}
	if got := s.GetOrder("PAID").Status; got != StatusPaid {
		t.Fatalf("PAID 不应被关闭，实际 %s", got)
	}
	// 幂等：再扫一次不应重复关闭
	if again := s.CloseExpired(now); len(again) != 0 {
		t.Fatalf("第二次扫描应无动作，实际 %d", len(again))
	}
}

// 关闭后用户仍然付款：照常入账并打 late 标记，钱不能白丢。
func TestMarkPaidAfterClosedIsLate(t *testing.T) {
	s := newTestStore(t)
	now := time.Now().Unix()
	_ = s.CreateOrder(&Order{TradeNo: "T1", OutTradeNo: "X", Money: "1.00", Status: StatusPending, ExpireAt: now - 1})
	s.CloseExpired(now)

	o, changed := s.MarkPaid("T1", "UP9", "alipay")
	if !changed {
		t.Fatal("关闭后的补付也应入账")
	}
	if o.Status != StatusPaid || !o.Late {
		t.Fatalf("应为 paid 且 late=true，实际 status=%s late=%v", o.Status, o.Late)
	}
	// 重复回调幂等
	if _, changed := s.MarkPaid("T1", "UP9", "alipay"); changed {
		t.Fatal("重复回调不应再次变更")
	}
}

// 持久化后重新加载，关闭状态与 late 标记不能丢。
func TestCloseExpiredPersisted(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "store.json")
	s, err := NewStore(dir)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().Unix()
	_ = s.CreateOrder(&Order{TradeNo: "T1", OutTradeNo: "X", Money: "1.00", Status: StatusPending, ExpireAt: now - 1})
	s.CloseExpired(now)

	if _, err := os.Stat(path); err != nil {
		t.Fatalf("store 文件应存在: %v", err)
	}
	s2, err := NewStore(dir)
	if err != nil {
		t.Fatal(err)
	}
	if got := s2.GetOrder("T1"); got == nil || got.Status != StatusClosed || got.ClosedAt == 0 {
		t.Fatalf("重载后应仍为 closed 且有 closed_at，实际 %+v", got)
	}
}
