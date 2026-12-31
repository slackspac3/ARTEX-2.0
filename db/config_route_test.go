package db

import (
	"encoding/json"
	"errors"
	"fmt"
	"testing"
	"time"
)

func TestSyncCredentialsStale(t *testing.T) {
	d, err := Open(testDSN(t))
	if err != nil {
		SkipPGUnavailable(t, err)
	}
	defer d.Close()
	d.SetMaxOpenConns(1)
	if _, err := d.Exec(`CREATE TEMP TABLE mcp_servers (LIKE mcp_servers INCLUDING ALL);
		CREATE TEMP TABLE mcp_tools_cache (LIKE mcp_tools_cache INCLUDING ALL)`); err != nil {
		t.Fatal(err)
	}
	for _, change := range []string{"URL", "key", "TLS"} {
		t.Run(change, func(t *testing.T) {
			if _, err := d.Exec(`TRUNCATE pg_temp.mcp_servers`); err != nil {
				t.Fatal(err)
			}
			initial := MCPServer{Name: "synthetic", Transport: "http", URL: "https://old.example", Env: json.RawMessage(`{"X-API-Key":"synthetic-original"}`)}
			id, err := d.SaveMCP(&initial)
			if err != nil {
				t.Fatal(err)
			}
			initial.ID = id
			move := initial
			if change == "URL" {
				move.URL = "https://new.example"
			}
			if change == "TLS" {
				move.Insecure = true
			} else {
				move.Env = json.RawMessage(`{"X-API-Key":"synthetic-rotated"}`)
			}
			if _, err := d.SaveMCP(&move); err != nil {
				t.Fatal(err)
			}
			if _, err := d.SaveSyncCredentials(&initial, initial.URL, initial.Env); !errors.Is(err, ErrSyncCredentialsChanged) {
				t.Fatal("stale configuration was not rejected")
			}
			got, err := d.ListMCP()
			if err != nil || len(got) != 1 || got[0].URL != move.URL || got[0].Insecure != move.Insecure || string(got[0].Env) != string(move.Env) {
				t.Fatal("a stale save changed the newer credentials or destination")
			}
		})
	}
}

func TestSaveProfileKeyAndHintFollowRoute(t *testing.T) {
	d, err := Open(testDSN(t))
	if err != nil {
		SkipPGUnavailable(t, err)
	}
	defer d.Close()
	const base = "http://127.0.0.1:40101/v1"
	const proxy = "http://127.0.0.1:40102"
	for _, tc := range []struct {
		name, format, url, proxy, key, wantKey, wantHint string
	}{
		{"same route", "openai", base, proxy, " ", "synthetic-1111", "…1111"},
		{"rotation", "openai", base, proxy, "synthetic-2222", "synthetic-2222", "…2222"},
		{"provider", "ollama", base, proxy, "", "", ""},
		{"endpoint", "openai", base + "/new", proxy, "", "", ""},
		{"proxy", "openai", base, "http://127.0.0.1:40103", "", "", ""},
		{"remove proxy", "openai", base, "", "", "", ""},
		{"new route and key", "ollama", base, "", "synthetic-3333", "synthetic-3333", "…3333"},
		{"short replacement", "ollama", base, "", "abc", "abc", ""},
		{"four character replacement", "ollama", base, "", "abcd", "abcd", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			p := LLMProfile{Name: fmt.Sprintf("route-%d", time.Now().UnixNano()), Model: "old", Format: "openai",
				BaseURL: base, Proxy: proxy, APIKey: "synthetic-1111"}
			id, err := d.SaveProfile(&p)
			if err != nil {
				t.Fatal(err)
			}
			defer deleteTestProfile(t, d, id)
			p.ID, p.Model, p.APIKeyHint = id, "updated", "…1111"
			p.Format, p.BaseURL, p.Proxy, p.APIKey = tc.format, tc.url, tc.proxy, tc.key
			if _, err := d.SaveProfile(&p); err != nil {
				t.Fatal(err)
			}
			got, err := d.ProfileByID(id)
			if err != nil || got == nil || got.Model != p.Model || got.Format != p.Format || got.BaseURL != p.BaseURL || got.Proxy != p.Proxy {
				t.Fatalf("profile edit not persisted: %v", err)
			}
			var hint string
			if err := d.QueryRow(`SELECT COALESCE(api_key_hint,'') FROM llm_profiles WHERE id=$1`, id).Scan(&hint); err != nil {
				t.Fatal(err)
			}
			if got.APIKey != tc.wantKey || hint != tc.wantHint {
				t.Fatal("stored key or hint did not follow the saved route")
			}
			list, err := d.ListProfiles()
			if err != nil {
				t.Fatal(err)
			}
			want := tc.wantHint
			if tc.wantKey != "" && want == "" {
				want = "••••"
			}
			found := false
			for _, row := range list {
				if row.ID == id {
					found = true
					if row.APIKey != "" || row.APIKeyHint != want {
						t.Fatal("the profile list must distinguish hidden keys from absent keys")
					}
				}
			}
			if !found {
				t.Fatal("profile absent from list")
			}
		})
	}
}

func TestSaveProfileKeyChecksLockedProxy(t *testing.T) {
	t.Run("direct save clears stale key", func(t *testing.T) { checkLockedProfileProxy(t, false) })
	t.Run("legacy save rejects stale edit", func(t *testing.T) { checkLockedProfileProxy(t, true) })
}

func checkLockedProfileProxy(t *testing.T, requireKey bool) {
	t.Helper()
	dsn := testDSN(t)
	d, err := Open(dsn)
	if err != nil {
		SkipPGUnavailable(t, err)
	}
	defer d.Close()
	p := LLMProfile{Name: fmt.Sprintf("route-lock-%d", time.Now().UnixNano()), Format: "ollama", Model: "m",
		BaseURL: "http://127.0.0.1:40104/v1", APIKey: "synthetic-1111"}
	id, err := d.SaveProfile(&p)
	if err != nil {
		t.Fatal(err)
	}
	defer deleteTestProfile(t, d, id)
	p.ID, p.APIKey, p.RequireKeyOnRouteChange = id, "", requireKey
	writer, pid := openSingleConnectionTestDB(t, dsn)
	tx, err := d.Begin()
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	// The pending edit changes only the proxy and its credentials. The
	// stale blank-key save must check the version that wins the row lock.
	proxy, err := sealSecret(colLLMProxy, "http://127.0.0.1:40105")
	if err != nil {
		t.Fatal(err)
	}
	key, err := sealSecret(colLLMKey, "synthetic-2222")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(`UPDATE llm_profiles SET proxy=$1,api_key=$2,api_key_hint='…2222' WHERE id=$3`, proxy, key, id); err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() {
		_, err := writer.SaveProfile(&p)
		done <- err
	}()
	if err := waitForBackendBlock(d, pid, done); err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(); err != nil {
		t.Fatal(err)
	}
	err = waitForMutationResult(done)
	if requireKey {
		if !errors.Is(err, ErrLLMProfileRouteKeyRequired) {
			t.Fatalf("expected a route key error, got %v", err)
		}
		var unchanged bool
		if err := d.QueryRow(`SELECT proxy=$2 AND api_key=$3 AND api_key_hint='…2222'
			FROM llm_profiles WHERE id=$1`, id, proxy, key).Scan(&unchanged); err != nil || !unchanged {
			t.Fatalf("refused edit changed the concurrent route: %v", err)
		}
		return
	}
	if err != nil {
		t.Fatal(err)
	}
	var cleared bool
	if err := d.QueryRow(`SELECT COALESCE(proxy,'')='' AND COALESCE(api_key,'')='' AND COALESCE(api_key_hint,'')=''
		FROM llm_profiles WHERE id=$1`, id).Scan(&cleared); err != nil || !cleared {
		t.Fatalf("stale edit retained the concurrent route's key or hint: %v", err)
	}
}
