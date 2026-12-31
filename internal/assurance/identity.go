package assurance

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/Autumn-27/artex/internal/passwordstore"
)

const (
	prefix      = "/api/assurance/"
	cookieName  = "__Host-art-assurance"
	admin       = "Administrator"
	reviewer    = "Reviewer"
	publisher   = "Publisher"
	auditor     = "Auditor"
	executive   = "Executive"
	sessionLife = 30 * time.Minute
)

type actor struct {
	Key      string    `json:"-"`
	Role     string    `json:"role"`
	Expires  time.Time `json:"expires"`
	Username string    `json:"username"`
}

var errDenied = errors.New("access denied")
var usernamePattern = regexp.MustCompile(`^[a-z][a-z0-9_.-]{2,63}$`)

func validPassword(password string) bool {
	return passwordstore.Valid(password)
}

// Bound concurrent memory for password checks, including unknown usernames.
var passwordWorkers = make(chan struct{}, 4)

func passwordSlot(w http.ResponseWriter) bool {
	select {
	case passwordWorkers <- struct{}{}:
		return true
	default:
		w.Header().Set("Retry-After", "2")
		deny(w, http.StatusTooManyRequests)
		return false
	}
}
func passwordHash(password string, salt []byte) []byte {
	// Local password format v1. Account upgrades must keep this version readable.
	return passwordstore.Derive(password, salt)
}
func randomBytes(n int) []byte {
	b := make([]byte, n)
	rand.Read(b)
	return b
}
func newAccount(ctx context.Context, tx *sql.Tx, workspace, name, role, password string) (string, error) {
	id := hex.EncodeToString(randomBytes(32))
	salt := randomBytes(16)
	res, err := tx.ExecContext(ctx, `INSERT INTO assurance_accounts(workspace,id,username,role,salt,verifier)
 VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(workspace,username) DO NOTHING`, workspace, id, name, role, salt, passwordHash(password, salt))
	if err != nil {
		return "", err
	}
	if n, err := res.RowsAffected(); err != nil || n != 1 {
		return "", errConflict
	}
	return id, nil
}

func parseAccountRequest(w http.ResponseWriter, r *http.Request, dst any) bool {
	typ, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
	dec.DisallowUnknownFields()
	if err != nil || typ != "application/json" || dec.Decode(dst) != nil || dec.Decode(new(any)) != io.EOF {
		deny(w, 400)
		return false
	}
	return true
}

type credentials struct {
	Username    string `json:"username"`
	Password    string `json:"password"`
	NewPassword string `json:"newPassword"`
}

// Login and password changes serialize with resets, revocation and role changes.
// A temporary credential cannot create any session before rotation succeeds.
func (s *Service) authenticateLocal(w http.ResponseWriter, r *http.Request, self *actor) {
	var c credentials
	if !parseAccountRequest(w, r, &c) {
		return
	}
	client, wait := s.signIns.begin(s.signInSource(r), time.Now())
	if client == nil {
		retrySignIn(w, wait)
		return
	}
	result := unchanged
	defer func() { s.signIns.finish(client, result, time.Now()) }()
	select {
	case verificationWorkers <- struct{}{}:
		defer func() { <-verificationWorkers }()
	default:
		retrySignIn(w, 2*time.Second)
		return
	}
	if !passwordSlot(w) {
		return
	}
	defer func() { <-passwordWorkers }()
	ctx, cancel := context.WithTimeout(r.Context(), 12*time.Second)
	defer cancel()
	name := strings.ToLower(strings.TrimSpace(c.Username))
	if self != nil {
		if c.Username != "" || c.NewPassword == "" {
			deny(w, 400)
			return
		}
		name = self.Username
	}
	if !usernamePattern.MatchString(name) {
		result = rejectedPassword
		deny(w, 401)
		return
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		unavailable(w)
		return
	}
	defer tx.Rollback()
	var p actor
	var salt, verifier []byte
	var enabled, rotate bool
	var setupExpires sql.NullTime
	err = tx.QueryRowContext(ctx, `SELECT id,role,salt,verifier,enabled,must_change,setup_expires_at
 FROM assurance_accounts WHERE workspace=$1 AND username=$2 FOR UPDATE`, s.space(), name).Scan(&p.Key, &p.Role, &salt, &verifier, &enabled, &rotate, &setupExpires)
	missing := errors.Is(err, sql.ErrNoRows)
	if err != nil && !missing {
		unavailable(w)
		return
	}
	if missing {
		salt = make([]byte, 16)
		verifier = make([]byte, 32)
	}
	match := subtle.ConstantTimeCompare(passwordHash(c.Password, salt), verifier) == 1 && len(verifier) == 32 && len(salt) == 16
	if missing || !enabled || !s.allowedRole(p.Role) || setupExpires.Valid && !setupExpires.Time.After(time.Now()) {
		result = rejectedPassword
		deny(w, 401)
		return
	}
	if self != nil && (p.Key != self.Key || rotate || !s.activeSession(ctx, tx, r, *self)) {
		deny(w, 401)
		return
	}
	if !match {
		result = rejectedPassword
		// Keep the legacy counter for compatibility, but never block every
		// source on the basis of failures attributed to an account name.
		_, err = tx.ExecContext(ctx, `UPDATE assurance_accounts SET failures=least(failures+1,5),locked_until=NULL
   WHERE workspace=$1 AND id=$2`, s.space(), p.Key)
		if err != nil || s.event(ctx, tx, p, "sign_in", "denied", nil) != nil || tx.Commit() != nil {
			unavailable(w)
			return
		}
		deny(w, 401)
		return
	}
	if rotate && c.NewPassword == "" {
		deny(w, http.StatusPreconditionRequired)
		return
	}
	if rotate || self != nil {
		if !validPassword(c.NewPassword) || c.NewPassword == c.Password {
			deny(w, 400)
			return
		}
		if s.replacePassword(ctx, tx, p.Key, c.NewPassword, false) != nil || s.event(ctx, tx, p, "password_change", "allowed", nil) != nil {
			unavailable(w)
			return
		}
		if self != nil {
			if tx.Commit() != nil {
				unavailable(w)
				return
			}
			clearCookie(w)
			result = verifiedPassword
			w.WriteHeader(204)
			return
		}
	} else if c.NewPassword != "" {
		deny(w, 400)
		return
	}
	if _, err = tx.ExecContext(ctx, `UPDATE assurance_accounts SET failures=0,locked_until=NULL WHERE workspace=$1 AND id=$2`, s.space(), p.Key); err != nil {
		unavailable(w)
		return
	}
	if old, e := r.Cookie(cookieName); e == nil {
		if _, err = tx.ExecContext(ctx, `DELETE FROM assurance_sessions WHERE digest=$1 AND workspace=$2`, digest(old.Value), s.space()); err != nil {
			unavailable(w)
			return
		}
	}
	raw := base64.RawURLEncoding.EncodeToString(randomBytes(32))
	p.Expires = time.Now().Add(sessionLife).UTC()
	_, err = tx.ExecContext(ctx, `INSERT INTO assurance_sessions(digest,workspace,actor,role,expires_at,context_id)
 VALUES ($1,$2,$3,$4,$5,'local-v1')`, digest(raw), s.space(), p.Key, p.Role, p.Expires)
	if err != nil || s.event(ctx, tx, p, "sign_in", "allowed", nil) != nil || tx.Commit() != nil {
		unavailable(w)
		return
	}
	result = verifiedPassword
	http.SetCookie(w, &http.Cookie{Name: cookieName, Value: raw, Secure: true, HttpOnly: true, SameSite: http.SameSiteStrictMode, Path: "/", Expires: p.Expires})
	w.WriteHeader(http.StatusNoContent)
}

func (s *Service) replacePassword(ctx context.Context, tx *sql.Tx, id, password string, temporary bool) error {
	salt := randomBytes(16)
	if _, err := tx.ExecContext(ctx, `UPDATE assurance_accounts SET salt=$1,verifier=$2,must_change=$3,setup_expires_at=NULL,failures=0,locked_until=NULL WHERE workspace=$4 AND id=$5`, salt, passwordHash(password, salt), temporary, s.space(), id); err != nil {
		return err
	}
	return s.revoke(ctx, tx, id)
}
func (s *Service) revoke(ctx context.Context, tx *sql.Tx, id string) error {
	_, err := tx.ExecContext(ctx, `DELETE FROM assurance_sessions WHERE workspace=$1 AND actor=$2`, s.space(), id)
	return err
}

type queryRow interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

func (s *Service) readSession(ctx context.Context, db queryRow, r *http.Request) (actor, error) {
	c, err := r.Cookie(cookieName)
	if err != nil || len(c.Value) != 43 {
		return actor{}, errDenied
	}
	var p actor
	err = db.QueryRowContext(ctx, `SELECT s.actor,s.role,s.expires_at,a.username FROM assurance_sessions s
 JOIN assurance_accounts a ON s.workspace=a.workspace AND s.actor=a.id AND s.role=a.role
 JOIN assurance_workspace w ON s.workspace=w.workspace
 WHERE s.digest=$1 AND s.workspace=$2 AND s.context_id='local-v1' AND s.expires_at>now()
 AND a.enabled AND NOT a.must_change AND w.tenant='local' AND w.client='password' AND w.audience='v1'`, digest(c.Value), s.space()).Scan(&p.Key, &p.Role, &p.Expires, &p.Username)
	if errors.Is(err, sql.ErrNoRows) || err == nil && !s.allowedRole(p.Role) {
		return actor{}, errDenied
	}
	return p, err
}
func (s *Service) activeSession(ctx context.Context, tx *sql.Tx, r *http.Request, p actor) bool {
	a, err := s.readSession(ctx, tx, r)
	return err == nil && p.Key == a.Key && p.Role == a.Role
}
func (s *Service) session(ctx context.Context, r *http.Request) (actor, error) {
	return s.readSession(ctx, s.db, r)
}
func clearCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{Name: cookieName, Path: "/", Secure: true, HttpOnly: true, MaxAge: -1, SameSite: http.SameSiteStrictMode})
}

func (s *Service) signOut(w http.ResponseWriter, r *http.Request, p actor) bool {
	c, err := r.Cookie(cookieName)
	if err != nil {
		return false
	}
	_, err = s.db.ExecContext(r.Context(), `DELETE FROM assurance_sessions WHERE workspace=$1 AND digest=$2`, s.space(), digest(c.Value))
	if err != nil {
		return false
	}
	clearCookie(w)
	return s.event(r.Context(), s.db, p, "sign_out", "success", nil) == nil
}

func reply(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
func unavailable(w http.ResponseWriter) {
	reply(w, 503, map[string]string{"error": "The review service is unavailable."})
}
func deny(w http.ResponseWriter, status int) {
	reply(w, status, map[string]string{"error": "Access is restricted."})
}
