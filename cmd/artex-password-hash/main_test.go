package main

import (
	"bytes"
	"strings"
	"testing"

	"github.com/Autumn-27/artex/internal/passwordstore"
)

func TestResetPolicy(t *testing.T) {
	for _, s := range []string{"", strings.Repeat("a", 14), strings.Repeat(" ", 18), strings.Repeat("名", 25), "A string with a \x00 control", "A sample with an invalid byte \xff", "never read two\npasswords", strings.Repeat("a", 73) + "\r\n", strings.Repeat("a", 71) + "\n\n"} {
		var b bytes.Buffer
		if hash(strings.NewReader(s), &b) == nil || b.Len() != 0 {
			t.Fatal("invalid input reached output")
		}
	}
	for _, password := range []string{strings.Repeat("界", 15), strings.Repeat("界", 24), "  keep $ symbols & spaces  "} {
		var prev string
		for _, end := range []string{"", "\n", "\r\n"} {
			var b bytes.Buffer
			if err := hash(strings.NewReader(password+end), &b); err != nil {
				t.Fatal(err)
			}
			if ok, old := passwordstore.Verify(b.String(), password); !ok || old || !strings.HasPrefix(b.String(), "$argon2id$") || prev == b.String() {
				t.Fatal("reset did not produce a fresh current panel verifier")
			}
			prev = b.String()
		}
	}
}
