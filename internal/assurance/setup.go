package assurance

import (
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"os"
	"time"
)

// This format is a deployment input, never an account password or a bearer
// credential. The code is only returned to the local setup command.
type setupVerifier struct {
	Version   int       `json:"version"`
	Workspace string    `json:"workspace"`
	Salt      []byte    `json:"salt"`
	Verifier  []byte    `json:"verifier"`
	Expires   time.Time `json:"expires"`
}

func makeVerifier(workspace, code string) setupVerifier {
	salt := randomBytes(16)
	return setupVerifier{1, workspace, salt, passwordHash(code, salt), time.Now().UTC().Add(time.Hour)}
}

// GenerateSetup fails if a previous file exists, including a symlink. The
// parent directory is private. The non-root reporting UID needs read access
// to just the verifier via its read-only Docker secret mount.
func GenerateSetup(path, workspace string) (string, error) {
	if !slug.MatchString(workspace) {
		return "", errors.New("invalid workspace")
	}
	code := base64.RawURLEncoding.EncodeToString(randomBytes(32))
	data := makeVerifier(workspace, code)
	file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0644)
	if err != nil {
		return "", err
	}
	err = json.NewEncoder(file).Encode(data)
	closeErr := file.Close()
	if err != nil {
		return "", err
	}
	if closeErr != nil {
		return "", closeErr
	}
	return code, nil
}

func (s *Service) readSetup() (setupVerifier, error) {
	var v setupVerifier
	invalid := errors.New("missing, expired or invalid administrator setup verifier")
	file, err := os.Open(s.cfg.BootstrapFile)
	if err != nil {
		return v, invalid
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() || info.Size() > 1024 {
		return v, invalid
	}
	dec := json.NewDecoder(io.LimitReader(file, 1025))
	dec.DisallowUnknownFields()
	now := time.Now()
	if dec.Decode(&v) != nil || dec.Decode(new(any)) != io.EOF || v.Version != 1 || v.Workspace != s.space() ||
		len(v.Salt) != 16 || len(v.Verifier) != 32 || !v.Expires.After(now) || v.Expires.After(now.Add(time.Hour+time.Minute)) {
		return setupVerifier{}, invalid
	}
	return v, nil
}

// Only an unclaimed, expired setup can be refreshed. A password reset by a
// second administrator must never re-enable installation mode.
func (s *Service) provision(ctx context.Context, tx *sql.Tx, refresh bool) error {
	v, err := s.readSetup()
	if err != nil {
		return err
	}
	id := hex.EncodeToString(randomBytes(32))
	if refresh {
		err = tx.QueryRowContext(ctx, `UPDATE assurance_accounts SET salt=$2,verifier=$3,setup_expires_at=$4,failures=0,locked_until=NULL
  WHERE workspace=$1 AND username='admin' AND role='Administrator' AND enabled AND must_change AND setup_expires_at<=clock_timestamp() RETURNING id`,
			s.space(), v.Salt, v.Verifier, v.Expires).Scan(&id)
	} else {
		_, err = tx.ExecContext(ctx, `INSERT INTO assurance_accounts(workspace,id,username,role,salt,verifier,setup_expires_at)
    VALUES($1,$2,'admin','Administrator',$3,$4,$5)`, s.space(), id, v.Salt, v.Verifier, v.Expires)
	}
	if err != nil {
		return err
	}
	return s.event(ctx, tx, actor{Key: id, Role: admin}, "account_bootstrap", "created", nil)
}
