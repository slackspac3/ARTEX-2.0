// Command artex-password-hash is the private stdin filter used by reset-password.sh.
// Its output is a sensitive verifier. Do not log it.
package main

import (
	"bytes"
	"fmt"
	"io"
	"os"

	"github.com/Autumn-27/artex/internal/passwordstore"
)

func hash(in io.Reader, out io.Writer) error {
	// Permit one optional terminal LF or CRLF, but never truncate a password.
	b, err := io.ReadAll(io.LimitReader(in, passwordstore.MaxBytes+3))
	if err != nil {
		return err
	}
	defer clear(b)
	if bytes.HasSuffix(b, []byte("\n")) {
		b = bytes.TrimSuffix(b, []byte("\n"))
		b = bytes.TrimSuffix(b, []byte("\r"))
	}
	encoded, err := passwordstore.Hash(string(b))
	if err != nil {
		return err
	}
	_, err = io.WriteString(out, encoded)
	return err
}

func main() {
	if len(os.Args) != 1 || hash(os.Stdin, os.Stdout) != nil {
		fmt.Fprintf(os.Stderr, "Could not hash password. Use one line with at least %d characters and at most %d UTF-8 bytes. Control characters and blank passwords are invalid.\n", passwordstore.MinCharacters, passwordstore.MaxBytes)
		os.Exit(1)
	}
}
