#!/usr/bin/env bash
# Regression tests for scripts/rotate-secrets.sh (no PostgreSQL instance required).
set -euo pipefail
cd "$(dirname "$0")/.."
# Never inherit a caller's database, key directory or helper overrides.
unset ARTEX_PG_DSN ARTEX_PG_HOST ARTEX_PG_USER ARTEX_PG_DBNAME ARTEX_PG_PASSWORD ARTEX_CONFIG ARTEX_SECRET_KEY ARTEX_JWT_KEY_DIR ARTEX_BIN
umask 077

TMP_ROOT=$(mktemp -d)
trap 'rm -rf "$TMP_ROOT"' EXIT

make_key_dir() {
  local dir="$1"
  mkdir -p "$dir"
  printf '%s\n' "oldjwtkey0123456789abcdef0123456789" > "$dir/jwt.key"
  printf '%s\n' "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" > "$dir/secret.key"
}

# 1. Existing secret.key without DSN/DB env and without --files-only must fail closed
# and keep both existing keys intact with no leftover staged files.
D1="$TMP_ROOT/d1"
make_key_dir "$D1"
status=0
env -u ARTEX_PG_DSN -u ARTEX_PG_HOST -u ARTEX_PG_USER -u ARTEX_PG_DBNAME -u ARTEX_PG_PASSWORD -u ARTEX_CONFIG \
  bash scripts/rotate-secrets.sh --key-dir "$D1" > "$TMP_ROOT/d1.log" 2>&1 || status=$?
if [ "$status" -eq 0 ]; then
  echo "FAIL: expected non-zero exit when rotating existing secret.key without DB config or --files-only" >&2
  exit 1
fi
if [ "$(cat "$D1/secret.key")" != "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" ]; then
  echo "FAIL: existing secret.key was overwritten despite missing DB config" >&2
  exit 1
fi
if [ "$(cat "$D1/jwt.key")" != "oldjwtkey0123456789abcdef0123456789" ]; then
  echo "FAIL: existing jwt.key was overwritten despite missing DB config" >&2
  exit 1
fi
if find "$D1" -maxdepth 1 -name '.*.new.*' | grep -q .; then
  echo "FAIL: staged temp files were left behind in $D1" >&2
  exit 1
fi

# 2. Component PG env (ARTEX_PG_HOST) without ARTEX_PG_DSN invokes artex -rotate-secrets
# and respects DB rotation failure before replacing key files.
D2="$TMP_ROOT/d2"
make_key_dir "$D2"
STUB="$TMP_ROOT/artex-stub.sh"
cat > "$STUB" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' "$*" > "$ROTATE_LOG"
printf '%s\n' "${ARTEX_PG_DSN:-}" >> "$ROTATE_LOG"
printf '%s\n' "${ARTEX_PG_HOST:-}" >> "$ROTATE_LOG"
echo "fixture-sensitive-message" >&2
case "$1" in
  -check-rotation)
    if [ "${STUB_CHECK:-0}" != 0 ]; then
      echo "fixture-sensitive-message"
      exit "$STUB_CHECK"
    fi
    echo ARTEX_ROTATION_SCHEMA_MATCH ;;
  -rotate-secrets)
    test "$2" = -rotate-old-secret-file && test "$4" = -rotate-new-secret-file || exit 11
    test -f "$3" && test -f "$5" || exit 12
    if [ "${STUB_EXIT:-0}" != 0 ]; then
      echo "fixture-sensitive-message"
      exit "$STUB_EXIT"
    fi
    echo ARTEX_ROTATION_COMMITTED ;;
  *) exit 14 ;;
esac
EOF
chmod +x "$STUB"

status=0
ROTATE_LOG="$TMP_ROOT/d2-stub.log" STUB_EXIT=2 \
  ARTEX_PG_HOST="pg.internal" ARTEX_PG_USER="artex" ARTEX_PG_DBNAME="artex" \
  bash scripts/rotate-secrets.sh --key-dir "$D2" --artex-bin "$STUB" > "$TMP_ROOT/d2.log" 2>&1 || status=$?
if [ "$status" -eq 0 ]; then
  echo "FAIL: expected failure when DB rotation exits non-zero" >&2
  exit 1
fi
if [ "$status" -ne 2 ] || ! grep -q 'not confirmed' "$TMP_ROOT/d2.log" || grep -q 'fixture-sensitive-message' "$TMP_ROOT/d2.log"; then
  echo "FAIL: rotation failure disclosure or exit status" >&2
  exit 1
fi
test -s "$D2/.rotation-pending/secret.key" && test -s "$D2/.rotation-pending/jwt.key"
test "$(cat "$D2/jwt.key")" = oldjwtkey0123456789abcdef0123456789
if ! grep -q '^-rotate-secrets ' "$TMP_ROOT/d2-stub.log"; then
  echo "FAIL: ARTEX_PG_HOST did not invoke artex -rotate-secrets" >&2
  exit 1
fi
if [ "$(cat "$D2/secret.key")" != "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" ]; then
  echo "FAIL: secret.key overwritten after failed DB rotation" >&2
  exit 1
fi

# 3. Succeeding component PG env rotation replaces both keys.
D3="$TMP_ROOT/d3"
make_key_dir "$D3"
ROTATE_LOG="$TMP_ROOT/d3-stub.log" STUB_EXIT=0 \
  ARTEX_PG_HOST="pg.internal" ARTEX_PG_USER="artex" ARTEX_PG_DBNAME="artex" \
  bash scripts/rotate-secrets.sh --key-dir "$D3" --artex-bin "$STUB" > "$TMP_ROOT/d3.log" 2>&1
grep -q 'Database rotation committed' "$TMP_ROOT/d3.log"
grep -q 'Assurance Center sessions are separate' "$TMP_ROOT/d3.log"
test ! -e "$D3/.rotation-pending"
if [ "$(cat "$D3/secret.key")" = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" ]; then
  echo "FAIL: secret.key did not rotate after successful DB rotation" >&2
  exit 1
fi
if [ "$(cat "$D3/jwt.key")" = "oldjwtkey0123456789abcdef0123456789" ]; then
  echo "FAIL: jwt.key did not rotate after successful DB rotation" >&2
  exit 1
fi

# 4. --files-only still rotates both keys without DB config and leaves no extra files.
D4="$TMP_ROOT/d4"
make_key_dir "$D4"
env -u ARTEX_PG_DSN -u ARTEX_PG_HOST -u ARTEX_PG_USER -u ARTEX_PG_DBNAME -u ARTEX_PG_PASSWORD -u ARTEX_CONFIG \
  bash scripts/rotate-secrets.sh --key-dir "$D4" --files-only > "$TMP_ROOT/d4.log" 2>&1
grep -q 'No database values or session rows changed' "$TMP_ROOT/d4.log"
if [ "$(cat "$D4/secret.key")" = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" ]; then
  echo "FAIL: --files-only did not rotate secret.key" >&2
  exit 1
fi
count=$(find "$D4" -maxdepth 1 -mindepth 1 | wc -l | tr -d ' ')
if [ "$count" -ne 2 ]; then
  echo "FAIL: expected exactly 2 files in $D4, got $count" >&2
  exit 1
fi

# 5. A relative --key-dir names a directory under the caller's directory, also when
# the binary runs through `go run` from the repository root.
D5="$TMP_ROOT/d5"
make_key_dir "$D5/keys"
REPO_ROOT="$PWD"
STUB_BIN="$TMP_ROOT/stub-bin"
mkdir -p "$STUB_BIN"
cat > "$STUB_BIN/go" <<'EOF'
#!/usr/bin/env bash
[ -z "${ARTEX_CONFIG:-}" ] || [ -f "$ARTEX_CONFIG" ] || { echo "ARTEX_CONFIG: $ARTEX_CONFIG not found from $PWD" >&2; exit 2; }
while [ $# -gt 0 ]; do
  case "$1" in
    -check-rotation) echo ARTEX_ROTATION_SCHEMA_MATCH; exit 0 ;;
    -rotate-secrets) echo ARTEX_ROTATION_COMMITTED ;;
    -rotate-old-secret-file|-rotate-new-secret-file)
      [ -f "$2" ] || { echo "$1: $2 not found from $PWD" >&2; exit 2; }
      shift ;;
  esac
  shift
done
EOF
chmod +x "$STUB_BIN/go"
status=0
(cd "$D5" && env -u ARTEX_BIN -u ARTEX_CONFIG PATH="$STUB_BIN:/usr/bin:/bin" ARTEX_PG_HOST="pg.internal" \
  bash "$REPO_ROOT/scripts/rotate-secrets.sh" --key-dir keys) > "$TMP_ROOT/d5.log" 2>&1 || status=$?
if [ "$status" -ne 0 ]; then
  echo "FAIL: a relative --key-dir did not rotate from outside the repository root" >&2
  cat "$TMP_ROOT/d5.log" >&2
  exit 1
fi
if [ "$(cat "$D5/keys/secret.key")" = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" ]; then
  echo "FAIL: secret.key under a relative --key-dir did not rotate" >&2
  exit 1
fi

# 6. The same holds for a relative ARTEX_CONFIG.
D6="$TMP_ROOT/d6"
make_key_dir "$D6/keys"
printf '%s\n' '{"database":{"host":"pg.internal","user":"artex","dbname":"artex"}}' > "$D6/config.json"
status=0
(cd "$D6" && env -u ARTEX_BIN -u ARTEX_PG_DSN -u ARTEX_PG_HOST -u ARTEX_PG_USER -u ARTEX_PG_DBNAME \
  PATH="$STUB_BIN:/usr/bin:/bin" ARTEX_CONFIG=config.json \
  bash "$REPO_ROOT/scripts/rotate-secrets.sh") > "$TMP_ROOT/d6.log" 2>&1 || status=$?
if [ "$status" -ne 0 ]; then
  echo "FAIL: a relative ARTEX_CONFIG did not rotate from outside the repository root" >&2
  cat "$TMP_ROOT/d6.log" >&2
  exit 1
fi

# 7. Older, newer and unsupported binaries fail before changing files.
D7="$TMP_ROOT/d7"
make_key_dir "$D7"
for expected in 3 4 27; do
  status=0
  ROTATE_LOG="$TMP_ROOT/check.log" STUB_CHECK="$expected" ARTEX_PG_DSN="fixture-sensitive-dsn" \
    bash scripts/rotate-secrets.sh --key-dir "$D7" --artex-bin "$STUB" > "$TMP_ROOT/fail.log" 2>&1 || status=$?
  test "$status" -eq "$expected"
  test "$(head -n 1 "$TMP_ROOT/check.log")" = "-check-rotation"
  grep -q 'No keys were replaced' "$TMP_ROOT/fail.log"
  if grep -q 'fixture-sensitive' "$TMP_ROOT/fail.log"; then exit 1; fi
  test "$(cat "$D7/secret.key")" = AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=
  test "$(cat "$D7/jwt.key")" = oldjwtkey0123456789abcdef0123456789
  test ! -e "$D7/.rotation-pending"
done
# A successful standalone check never creates a key directory or calls rotation.
ROTATE_LOG="$TMP_ROOT/check.log" ARTEX_PG_HOST="pg.internal" \
  bash scripts/rotate-secrets.sh --check --key-dir "$TMP_ROOT/absent" --artex-bin "$STUB" > "$TMP_ROOT/check-only.log"
test "$(head -n 1 "$TMP_ROOT/check.log")" = "-check-rotation"
test ! -e "$TMP_ROOT/absent"
grep -q 'Migration history matches' "$TMP_ROOT/check-only.log"
bash scripts/rotate-secrets.sh --help > "$TMP_ROOT/help.log"
grep -q 'older executable' "$TMP_ROOT/help.log"
grep -q 'pending migrations' "$TMP_ROOT/help.log"
if grep -q 'set +x' "$TMP_ROOT/help.log"; then exit 1; fi

# An unrecognised helper, conflicting options and an environment key fail safely.
if ARTEX_PG_HOST=fixture bash scripts/rotate-secrets.sh --key-dir "$D7" --artex-bin /bin/true > /dev/null 2>&1; then exit 1; fi
if bash scripts/rotate-secrets.sh --check --files-only --key-dir "$D7" > /dev/null 2>&1; then exit 1; fi
if ARTEX_SECRET_KEY=fixture bash scripts/rotate-secrets.sh --key-dir "$D7" --files-only > /dev/null 2>&1; then exit 1; fi
test "$(cat "$D7/secret.key")" = AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=

# 8. Simulate a commit acknowledgment followed by failed publication.
D8="$TMP_ROOT/d8"
make_key_dir "$D8"
printf '%s\n' '#!/usr/bin/env bash' 'exit 31' > "$STUB_BIN/mv"
chmod +x "$STUB_BIN/mv"
status=0
PATH="$STUB_BIN:$PATH" ROTATE_LOG="$TMP_ROOT/d8-stub.log" ARTEX_PG_HOST="pg.internal" \
  bash scripts/rotate-secrets.sh --key-dir "$D8" --artex-bin "$STUB" > "$TMP_ROOT/d8.log" 2>&1 || status=$?
test "$status" -eq 31
grep -q 'Keep the service stopped' "$TMP_ROOT/d8.log"
test -s "$D8/.rotation-pending/secret.key"
test -s "$D8/.rotation-pending/jwt.key"
cp "$D8/.rotation-pending/secret.key" "$TMP_ROOT/retained"
if bash scripts/rotate-secrets.sh --key-dir "$D8" --files-only > /dev/null 2>&1; then exit 1; fi
cmp "$D8/.rotation-pending/secret.key" "$TMP_ROOT/retained"
test "$(cat "$D8/secret.key")" = AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=

echo "PASS: panel rotation preflight, redaction, database failure, file publication and recovery safeguards"
