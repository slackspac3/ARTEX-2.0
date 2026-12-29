package db

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"
)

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
