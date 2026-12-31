package sandbox

import (
	"bytes"
	"context"
	"errors"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
)

func TestServiceErrorPrivacy(t *testing.T) {
	var attempts atomic.Int32
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		attempts.Add(1)
		w.WriteHeader(http.StatusForbidden)
		_, _ = io.WriteString(w, `{"reason":"Forbidden","message":"private-response-marker"}`)
	}))
	defer s.Close()
	path := filepath.Join(t.TempDir(), "token")
	write := func(token string) {
		t.Helper()
		if err := os.WriteFile(path, []byte(token), 0600); err != nil {
			t.Fatal(err)
		}
	}
	c := &kubeClient{apiServer: s.URL, http: s.Client(), tokenPath: path}
	var buf bytes.Buffer
	defer log.SetOutput(log.Writer())
	log.SetOutput(&buf)
	read := func() error { return c.do(context.Background(), http.MethodGet, "/private-path-marker", nil, nil) }
	write("  \n\t")
	if !errors.Is(read(), errKubeTokenEmpty) || attempts.Load() != 0 {
		t.Fatal("blank credential did not stop before the request")
	}
	write("synthetic-token-marker")
	err := read()
	if err == nil || !isKubeStatus(err, 403) || attempts.Load() != 1 {
		t.Fatal("missing status after token replacement")
	}
	for _, value := range []string{"private-response-marker", "synthetic-token-marker", "private-path-marker"} {
		if strings.Contains(buf.String()+err.Error(), value) {
			t.Error("unexpected sensitive detail in logs or returned error")
		}
	}
}
