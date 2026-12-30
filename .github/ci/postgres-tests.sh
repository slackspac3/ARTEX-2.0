#!/usr/bin/env bash
set -euo pipefail

# No host database connection is accepted. Run only in the isolated test image.
test "$(ls /sys/class/net)" = lo
export HOME=/tmp/sandbox PGDATA=/tmp/pgdata
mkdir -p "$HOME"
pg=()
if [[ $1 == permissions ]]; then
  test "$(id -u)" = 0
  pg=(gosu postgres)
  chown postgres "$HOME"
else
  test "$(id -un)" = postgres
fi
umask 077
password=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')
printf '%s\n' "$password" > "$HOME/password"
if [[ $1 == permissions ]]; then chown postgres "$HOME/password"; fi
"${pg[@]}" initdb --no-sync --auth-local=peer --auth-host=scram-sha-256 --pwfile="$HOME/password" --no-locale -E UTF8 >/dev/null
umask 022
"${pg[@]}" pg_ctl -s -l /tmp/postgres.log -o "-F -k /tmp -c listen_addresses=127.0.0.1 -c max_connections=250 -c synchronous_commit=off" -w start
trap '"${pg[@]}" pg_ctl -s -m fast stop' EXIT
"${pg[@]}" createdb -h /tmp artextest
dsn="postgres://postgres:$password@127.0.0.1:5432/artextest?sslmode=disable"

args=()
permission_tests='^(Test.*AsRoot|TestOpenJepaDirRefusesAnotherOwner|TestExecDropShimInheritsNoNewPrivs)$'
case "$1" in
  server)
    export ARTEX_PG_DSN="$dsn"
    export ARTEX_TEST_PREMOUNTED=1
    required=(TestAccountAccessEndToEnd TestStageTaskFilesAcrossMounts TestConnectWithoutPasswordRealPG)
    cd /src/server
    ;;
  db)
    export ARTEX_PG_DSN="$dsn"
    # The password migration test uses its own connection and temporary users table.
    export ARTEX_ASSURANCE_TEST_DSN="$dsn"
    required=(TestAccountSessionsOwnershipAndScope TestAccountSessionsCompetingRevocations TestPasswordHashUpgrade TestReportingMigrationUpgradeAndReopen)
    cd /src/db
    ;;
  permissions)
    export ARTEX_PG_DSN="$dsn"
    required=(TestExecDropShimInheritsNoNewPrivs TestExecutorPyExecAsRoot TestOpenJepaDirRefusesAnotherOwner)
    args=(-test.run "$permission_tests")
    cd /tmp
    ;;
  panel)
    export ARTEX_PG_DSN="$dsn"
    export ARTEX_TEST_DISPOSABLE_PANEL=1
    required=(TestPanelBrowser)
    args=(-test.run '^TestPanelBrowser$')
    cd /tmp
    ;;
  performance)
    export ARTEX_ASSURANCE_TEST_DSN="$dsn"
    required=(TestReportingReadPerformance)
    args=(-test.run '^TestReportingReadPerformance$')
    cd /src/internal/assurance
    ;;
  assurance)
    export ARTEX_ASSURANCE_TEST_DSN="$dsn"
    required=(TestPostgresReview/EngagementReports TestManualAccounts)
    cd /src/internal/assurance
    ;;
  *) exit 2 ;;
esac

# Avoid publishing generated test credentials or fixture content in Actions logs.
/suite.test -test.v -test.parallel=4 -test.timeout=30m "${args[@]}" > /tmp/results 2>&1 || {
  grep -E '^ *(--- FAIL:|panic: test timed out|Panel check failed during )' /tmp/results || true
  echo "Test process failed in $1. Reproduce locally for private diagnostics."
  exit 1
}
grep -qx PASS /tmp/results
case "$1" in
  server|db|assurance) grep -E '^coverage: [0-9]+([.][0-9]+)?% of statements' /tmp/results ;;
esac
if [[ $1 == performance ]]; then
  grep -E '^PERFORMANCE( [a-z0-9_]+=[0-9]+)+$' /tmp/results
fi
for name in "${required[@]}"; do
  grep -Fq -- "--- PASS: $name " /tmp/results || { echo "Missing required test pass for $name"; exit 1; }
done
# The permission tests must pass in their own container. The parent checks
# the child helper. The remaining two integrations require external services.
# Never publish fixture text or test credentials.
awk -v suite="$1" -v permissions="$permission_tests" '
  /^--- PASS:/ {passed++}
  /^--- SKIP:/ {
    skipped++
    if (suite == "server" && ($3 ~ permissions ||
        $3 ~ /^(TestExecDropShimNoNewPrivsHelper|TestLiveContextReview|TestTaskArchiveSandboxDocker)$/)) {
      print "Expected skip", $3
    } else {
      print "Unexpected skip", $3
      unexpected++
    }
  }
  END {
    printf "Top-level tests passed %d, skipped %d\n", passed, skipped
    if (unexpected || !passed) exit 1
  }' /tmp/results
