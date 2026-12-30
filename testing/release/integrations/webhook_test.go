package integrations

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"testing"
	"time"

	"github.com/Autumn-27/artex/notify"
)

// Verify the application adapter against the same receiver contract as the
// external delivery probe, using a local disposable HTTP receiver only.
func TestReleaseWebhook(t *testing.T) {
	fixture, err := os.ReadFile("delivery.json")
	if err != nil {
		t.Fatal(err)
	}
	var want map[string]string
	if err := json.Unmarshal(fixture, &want); err != nil {
		t.Fatal(err)
	}
	channel, ok := notify.Get(notify.KindWebhook)
	if !ok {
		t.Fatal("Missing webhook adapter")
	}
	t.Setenv(notify.AllowLocalTargetsEnv, "1")
	for _, tc := range []struct {
		name      string
		code      int
		permanent bool
		retry     time.Duration
	}{
		{"accepted", 202, false, 0},
		{"invalid credential", 401, true, 0},
		{"rate limited", 429, false, 3 * time.Second},
		{"receiver unavailable", 503, false, 3 * time.Second},
	} {
		t.Run(tc.name, func(t *testing.T) {
			receiver := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.Method != "POST" || r.Header.Get("Authorization") != "Bearer fixture" || r.URL.RawQuery != "" {
					t.Error("Unexpected delivery method or credential placement")
				}
				b, err := io.ReadAll(r.Body)
				var got map[string]string
				if err != nil || json.Unmarshal(b, &got) != nil || !reflect.DeepEqual(got, want) {
					t.Error("Delivery contains missing, changed or private fields")
				}
				w.Header().Set("Retry-After", "3")
				w.WriteHeader(tc.code)
			}))
			defer receiver.Close()
			cfg := map[string]any{
				"url":           receiver.URL,
				"headers":       map[string]any{"Authorization": "Bearer fixture"},
				"body_template": `{"event":"release-check","id":{{json (index .Items 0).Name}},"message":{{json (index .Items 0).Summary}}}`,
			}
			msg := notify.Message{Items: []notify.Item{{
				Name: want["id"], Summary: want["message"],
				FindingID: 93, Assets: []string{"private synthetic case"}, DetailURL: "https://example.invalid/private",
			}}}
			count, err := channel.Send(t.Context(), cfg, msg)
			if tc.code == 202 {
				if err != nil || count != 1 {
					t.Fatal("Accepted message was not counted")
				}
			} else if count != 0 || err == nil || notify.IsPermanent(err) != tc.permanent || notify.RetryAfter(err) != tc.retry {
				t.Fatal("Incorrect delivery count or retry classification")
			}
		})
	}
}
