#!/usr/bin/env bash
set -euo pipefail

# No host database connection is accepted. Run only in the isolated test image.
test "$(id -un)" = postgres
test "$(ls /sys/class/net)" = lo
export HOME=/tmp/sandbox PGDATA=/tmp/pgdata
mkdir -p "$HOME"
umask 077
password=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')
printf '%s\n' "$password" > "$HOME/password"
initdb --no-sync --auth-local=peer --auth-host=scram-sha-256 --pwfile="$HOME/password" --no-locale -E UTF8 >/dev/null
umask 022
pg_ctl -s -l /tmp/postgres.log -o "-F -k /tmp -c listen_addresses=127.0.0.1 -c max_connections=250 -c synchronous_commit=off" -w start
trap 'pg_ctl -s -m fast stop' EXIT
createdb -h /tmp artextest
dsn="postgres://postgres:$password@127.0.0.1:5432/artextest?sslmode=disable"

case "$1" in
  server)
    export ARTEX_PG_DSN="$dsn"
    cd /src/server
    ;;
  assurance)
    export ARTEX_ASSURANCE_TEST_DSN="$dsn"
    cd /src/internal/assurance
    ;;
  *) exit 2 ;;
esac

# Avoid publishing generated test credentials or fixture content in Actions logs.
/suite.test -test.v -test.parallel=4 -test.timeout=30m > /tmp/results 2>&1 || {
  grep -E '^ *(--- FAIL:|panic: test timed out)' /tmp/results || true
  echo "Test process failed in $1. Reproduce locally for private diagnostics."
  exit 1
}
grep -qx PASS /tmp/results
if [[ $1 == assurance ]]; then
  grep -q -- '--- PASS: TestPostgresReview/EngagementReports ' /tmp/results
  grep -q -- '--- PASS: TestManualAccounts ' /tmp/results
else
  grep -q -- '--- PASS: TestAccountAccessEndToEnd ' /tmp/results
fi
awk '/^--- PASS:/ {passed++} /^--- SKIP:/ {skipped++}
     END {printf "Top-level tests passed %d, skipped %d\n", passed, skipped}' /tmp/results
