package db

import (
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"testing"
	"time"
)

func TestAccountSessionsPagesAndTargetedSignOut(t *testing.T) {
	_, d := openScratch(t, "session_pages")
	u := mustBreakGlass(t, d)
	if _, err := d.SetUserPassword(u.ID, "test-hash"); err != nil {
		t.Fatal(err)
	}
	peer, err := d.CreateUser(NewUser{Username: "separate"})
	if err != nil {
		t.Fatal(err)
	}
	ctx := t.Context()
	ref := func(id string) string { return fmt.Sprintf("%x", sha256.Sum256([]byte(id))) }
	create := func(id string, account int64, lifetime time.Duration) {
		t.Helper()
		if _, err := d.CreateSession(id, account, time.Now().Add(lifetime), "", ""); err != nil {
			t.Fatal(err)
		}
	}
	create("caller", u.ID, time.Hour)
	create("foreign", peer.ID, time.Hour)
	create("expired", u.ID, -time.Hour)
	ids := make(map[string]string)
	for i := range 42 {
		id := fmt.Sprintf("s%d", i)
		create(id, u.ID, time.Hour)
		ids[ref(id)] = id
	}
	for _, target := range []string{"", ref("caller"), ref("foreign"), ref("expired"), ref("missing")} {
		if n, err := d.RevokeSessionByRef(ctx, u.ID, "caller", "test-hash", target); !errors.Is(err, ErrSessionNotFound) || n != 0 {
			t.Fatalf("unsafe target accepted: %v", err)
		}
	}
	if _, err := d.RevokeSessionByRef(ctx, u.ID, "caller", "stale", ref("s0")); !errors.Is(err, ErrInactiveCaller) {
		t.Fatalf("stale password accepted: %v", err)
	}
	seen := make(map[string]bool)
	cursor := ""
	var selected string
	total := 43
	for page, size := range []int{20, 20, 5} {
		p, err := d.AccountSessionPage(ctx, u.ID, "caller", cursor)
		if err != nil || len(p.Sessions) != size || !p.Sessions[0].Current || p.Sessions[0].Ref != ref("caller") || p.Total != total {
			t.Fatalf("page %d: %d entries, total %d: %v", page, len(p.Sessions), p.Total, err)
		}
		for _, row := range p.Sessions[1:] {
			if row.Current || ids[row.Ref] == "" || seen[row.Ref] || row.Ref <= cursor {
				t.Fatal("foreign, repeated or unordered session")
			}
			seen[row.Ref] = true
			cursor = row.Ref
		}
		if page < 2 && p.Next != cursor || page == 2 && p.Next != "" {
			t.Fatalf("bad cursor on page %d", page)
		}
		if page == 0 {
			total--
			selected = ids[cursor]
			n, err := d.RevokeSessionByRef(ctx, u.ID, "caller", "test-hash", cursor)
			if n != 1 || err != nil {
				t.Fatalf("single sign-out: %d, %v", n, err)
			}
			if _, err = d.RevokeSessionByRef(ctx, u.ID, "caller", "test-hash", cursor); !errors.Is(err, ErrSessionNotFound) {
				t.Fatal("repeated sign-out succeeded")
			}
			if _, err = d.AccountSessionPage(ctx, u.ID, selected, cursor); !errors.Is(err, ErrInactiveCaller) {
				t.Fatal("revoked caller can request a later page")
			}
			if _, err = d.RevokeSessionByRef(ctx, u.ID, selected, "test-hash", ref("caller")); !errors.Is(err, ErrInactiveCaller) {
				t.Fatal("revoked caller can sign out the active caller")
			}
			if _, err := d.Exec(`UPDATE user_sessions SET last_seen_at=now() WHERE user_id=$1`, u.ID); err != nil {
				t.Fatal(err)
			}
		}
	}
	if len(seen) != len(ids) {
		t.Fatalf("missing rows: %d of %d", len(seen), len(ids))
	}
	for _, id := range []string{"caller", "foreign", "expired", selected} {
		row, err := d.GetSession(ctx, id)
		if err != nil || row == nil || (row.RevokedAt != nil) != (id == selected) {
			t.Fatalf("unexpected session change: %v", err)
		}
	}
}

func TestAccountSessionsOwnershipAndScope(t *testing.T) {
	_, d := openScratch(t, "account_sessions")
	u := mustBreakGlass(t, d)
	if _, err := d.SetUserPassword(u.ID, "test-hash"); err != nil {
		t.Fatal(err)
	}
	peer, err := d.CreateUser(NewUser{Username: "separate"})
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	create := func(id string, user int64, exp time.Time) {
		t.Helper()
		if _, err := d.CreateSession(id, user, exp, "Firefox/1", "192.0.2.3"); err != nil {
			t.Fatal(err)
		}
	}
	future := time.Now().Add(time.Hour)
	create("current", u.ID, future)
	create("other-account", peer.ID, future)
	create("expired", u.ID, time.Now().Add(-time.Hour))
	create("ended", u.ID, future)
	if _, err = d.RevokeSession("ended"); err != nil {
		t.Fatal(err)
	}
	for i := range 24 {
		create(fmt.Sprintf("s%d", i), u.ID, future)
	}
	for _, invalid := range []string{"other-account", "expired", "ended", "missing", ""} {
		if rows, _, err := d.AccountSessions(ctx, u.ID, invalid); !errors.Is(err, ErrInactiveCaller) || len(rows) != 0 {
			t.Fatalf("unexpected access %q: %v", invalid, err)
		}
		if _, err := d.RevokeOtherSessions(ctx, u.ID, invalid, "test-hash"); !errors.Is(err, ErrInactiveCaller) {
			t.Fatalf("unexpected revoke %q: %v", invalid, err)
		}
	}
	if _, err := d.RevokeOtherSessions(ctx, u.ID, "current", "stale-hash"); !errors.Is(err, ErrInactiveCaller) {
		t.Fatalf("stale password accepted: %v", err)
	}
	rows, total, err := d.AccountSessions(ctx, u.ID, "current")
	if err != nil || len(rows) != 20 || !rows[0].Current || total != 25 {
		t.Fatalf("snapshot length %d total %d: %v", len(rows), total, err)
	}
	for _, want := range []int64{24, 0} {
		if n, err := d.RevokeOtherSessions(ctx, u.ID, "current", "test-hash"); err != nil || n != want {
			t.Fatalf("revoke %d want %d: %v", n, want, err)
		}
	}
	for _, id := range []string{"current", "other-account", "expired"} {
		if row, err := d.GetSession(ctx, id); err != nil || row == nil || row.RevokedAt != nil {
			t.Fatalf("unexpected change to %q: %v", id, err)
		}
	}
	if _, err = d.DisableUser(peer.ID); err != nil {
		t.Fatal(err)
	}
	if _, _, err = d.AccountSessions(ctx, peer.ID, "other-account"); !errors.Is(err, ErrInactiveCaller) {
		t.Fatalf("disabled: %v", err)
	}
}

func TestAccountSessionsCompetingRevocations(t *testing.T) {
	_, d := openScratch(t, "account_race")
	u := mustBreakGlass(t, d)
	if _, err := d.SetUserPassword(u.ID, "test-hash"); err != nil {
		t.Fatal(err)
	}
	for _, id := range []string{"a", "b"} {
		if _, err := d.CreateSession(id, u.ID, time.Now().Add(time.Hour), "", ""); err != nil {
			t.Fatal(err)
		}
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	done := make(chan error, 2)
	for _, id := range []string{"a", "b"} {
		go func() {
			_, err := d.RevokeOtherSessions(ctx, u.ID, id, "test-hash")
			done <- err
		}()
	}
	a, b := <-done, <-done
	if a != nil {
		a, b = b, a
	}
	if a != nil || !errors.Is(b, ErrInactiveCaller) {
		t.Fatalf("want one winner, one invalid caller, got %v, %v", a, b)
	}
}
