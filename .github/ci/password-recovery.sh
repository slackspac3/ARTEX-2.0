#!/usr/bin/env bash
# Disposable PostgreSQL only. No external database, network, or company accounts.
set -euo pipefail
[[ $(id -un) == postgres && $(ls /sys/class/net) == lo && -x /kit/artex-password-hash ]]
umask 077
export HOME=/tmp/recovery PGDATA=/tmp/recovery/pg ARTEX_RESET_HASHER=/kit/artex-password-hash
mkdir "$HOME"
cd /src
if command -v go >/dev/null; then exit 1; fi
cp -R /kit "$HOME/broken"
chmod u+w "$HOME/broken/reset-password.sh"
printf '\n' >> "$HOME/broken/reset-password.sh"
if bash "$HOME/broken/recover-panel.sh" --help >"$HOME/result" 2>&1; then exit 1; fi
grep -Fq 'failed verification' "$HOME/result"
initdb --no-sync --auth-local=peer --auth-host=reject --no-locale -E UTF8 >/dev/null
pg_ctl -s -l "$HOME/log" -o "-F -k $HOME -c listen_addresses=''" -w start
trap 'pg_ctl -s -m fast stop' EXIT
export PGHOST="$HOME" PGUSER=postgres PGDATABASE=postgres
sql() { psql -XAtq -v ON_ERROR_STOP=1 "$@"; }
reset_panel() {
  ARTEX_RESET_HASHER=/missing bash /kit/recover-panel.sh -m local -H "$HOME" -U postgres -d postgres "$@" >"$HOME/result" 2>&1
}
sample='Example-only-42-秘密'
reject() {
  if printf '%s\n' "$1" | reset_panel --password-stdin -y; then
    echo "Unexpected reset success for $2" >&2
    exit 1
  fi
}
reset_ok() {
  printf '%s\n' "$sample" | reset_panel --password-stdin -y
  grep -Fq 'has been reset' "$HOME/result"
  if grep -Fq -e "$sample" -e '$argon2id' "$HOME/result"; then exit 1; fi
}

# A settings-only database must have an existing account.
sql <<'SQL'
CREATE TABLE settings(key text PRIMARY KEY, value text, updated_at timestamptz DEFAULT now());
SQL
reject "$sample" "empty settings"
sql -c "INSERT INTO settings VALUES ('auth.password_hash','legacy-fixture')"
reset_ok
[[ $(sql -c "SELECT value LIKE '\$argon2id\$%' FROM settings WHERE key='auth.password_hash'") == t ]]
sql -c "DELETE FROM settings WHERE key='auth.password_hash'"
sql -f db/migrations/0029_users.sql
reject "$sample" "unclaimed account"
sql <<'SQL'
UPDATE users SET password_hash='previous' WHERE username='ARTEX';
INSERT INTO users(username, password_hash) VALUES ('another','unrelated');
INSERT INTO user_sessions(id,user_id,expires_at)
  SELECT username,id,now()+interval '1 hour' FROM users;
ALTER TABLE user_sessions ADD CONSTRAINT simulated_failure CHECK(revoked_at IS NULL);
SQL
reject "$sample" "session write failure"
[[ $(sql -c "SELECT password_hash FROM users WHERE username='ARTEX'") == previous ]]
[[ $(sql -c "SELECT value FROM settings WHERE key='auth.password_version'") == 1 ]]
sql -c "ALTER TABLE user_sessions DROP CONSTRAINT simulated_failure"
sql -c "UPDATE users SET disabled_at=now() WHERE username='ARTEX'"
reject "$sample" "disabled account"
sql -c "UPDATE users SET disabled_at=NULL WHERE username='ARTEX'"
reject '12345678901234' "short input"
reject '                 ' "blank password"
reject "$(printf '%073d' 1)" "oversized password"
reject $'one line\nthen another' "two lines"
if reset_panel -p "$sample" -y </dev/null; then exit 1; fi
if reset_panel --password-stdin <<< "$sample"; then exit 1; fi
if printf '%s\n%s\n' "$sample" 'mismatch' | reset_panel -y; then exit 1; fi
[[ $(sql -c "SELECT count(*) FROM user_sessions WHERE revoked_at IS NULL") == 2 ]]
reset_ok
current() { sql -c "SELECT password_hash FROM users WHERE username='ARTEX'"; }
before=$(current)
[[ "$before" == '$argon2id$v=19$m=65536,t=3,p=1$'* ]]
[[ $(sql -c "SELECT value FROM settings WHERE key='auth.password_version'") == 2 ]]
[[ $(sql -c "SELECT id FROM user_sessions WHERE revoked_at IS NULL") == another ]]
[[ $(sql -c "SELECT password_hash FROM users WHERE username='another'") == unrelated ]]
[[ $(sql -c "SELECT count(*) FROM settings WHERE key='auth.password_hash'") == 0 ]]
printf '%s\n%s\ny\n' "$sample" "$sample" | reset_panel
[[ $(current) != "$before" ]]
[[ $(sql -c "SELECT value FROM settings WHERE key='auth.password_version'") == 3 ]]
echo "PASS recovery, enrolment guard, policy, fresh salts, isolated revocation and atomic rollback"
bash scripts/test-reset-password.sh
bash scripts/test-reset-password-env.sh
