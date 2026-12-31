#!/usr/bin/env bash
# ARTEX 2.0 Panel Key Rotation
#
#   scripts/rotate-secrets.sh --check [--artex-bin PATH]
#   scripts/rotate-secrets.sh [--key-dir DIR] [--artex-bin PATH] [--files-only]
#
# Use a private ARTEX_PG_DSN, component database settings or ARTEX_CONFIG.
# The legacy --dsn DSN argument is visible in process listings. Avoid it.
# ARTEX_JWT_KEY_DIR defaults to ./keys. Specify the actual panel directory.
# --artex-bin overrides ARTEX_BIN, then artex on PATH, then the source checkout.
#
# --check reads migration history without staging files or changing PostgreSQL.
# An older executable can lack migrations. A newer one can have pending migrations.
# This helper refuses both. Legacy helpers may perform a schema upgrade.
# Use the matching executable and confirm the backup before rotation.
# Stop all panel writers before rotating. Restarting alone does not rotate keys.
# --files-only deliberately skips PostgreSQL and does not revoke database sessions.
# It can make existing data unreadable. Use only for isolated file provisioning.
# Review the recovery instructions in docs/OPS.md before proceeding.
set +x
set -euo pipefail
umask 077

KEY_DIR="${ARTEX_JWT_KEY_DIR:-./keys}"
DSN="${ARTEX_PG_DSN:-}"
ARTEX_BIN="${ARTEX_BIN:-}"
FILES_ONLY=0
CHECK_ONLY=0

usage() {
  awk 'NR==1 {next} !/^#/ {exit} {sub(/^# ?/, ""); print}' "$0"
}

fail() {
  printf '[rotate-secrets] %s\n' "$1" >&2
  exit "${2:-1}"
}

while [ $# -gt 0 ]; do
  case "$1" in
    --key-dir|--dsn|--artex-bin)
      [ -n "${2:-}" ] || fail "Option requires a value." 2
      case "$1" in
        --key-dir) KEY_DIR="$2" ;;
        --dsn) DSN="$2" ;;
        --artex-bin) ARTEX_BIN="$2" ;;
      esac
      shift 2 ;;
    --files-only) FILES_ONLY=1; shift ;;
    --check) CHECK_ONLY=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) fail "Unknown argument. See --help." 2 ;;
  esac
done

has_db_config() {
  [ -n "$DSN" ] \
    || [ -n "${ARTEX_PG_HOST:-}" ] \
    || [ -n "${ARTEX_PG_USER:-}" ] \
    || [ -n "${ARTEX_PG_DBNAME:-}" ] \
    || [ -n "${ARTEX_CONFIG:-}" ]
}

# Keep connection errors, secret material and command output out of logs.
# The two exact acknowledgments also reject a no-op or an incompatible helper.
run_database() {
  if [ -n "$ARTEX_BIN" ]; then
    "$ARTEX_BIN" "$@"
  else
    (cd "$REPO_ROOT" && go run ./cmd/artex "$@")
  fi
}

if [ "$CHECK_ONLY" -eq 1 ] && [ "$FILES_ONLY" -eq 1 ]; then
  fail "--check needs database access and cannot be combined with --files-only." 2
fi
[ -z "${ARTEX_SECRET_KEY:-}" ] || fail "An environment-managed encryption key needs a separate rotation procedure." 2

WITH_DB=0
if [ "$FILES_ONLY" -eq 0 ] && has_db_config; then
  WITH_DB=1
  if [ -n "$DSN" ]; then
    export ARTEX_PG_DSN="$DSN"
  fi
  if [ -z "$ARTEX_BIN" ]; then
    ARTEX_BIN="$(command -v artex || true)"
  fi
  if [ -z "$ARTEX_BIN" ]; then
    REPO_ROOT="$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)"
    if [ -f "${ARTEX_CONFIG:-}" ]; then
      ARTEX_CONFIG="$(CDPATH='' cd -- "$(dirname -- "$ARTEX_CONFIG")" && pwd)/$(basename -- "$ARTEX_CONFIG")"
      export ARTEX_CONFIG
    fi
  fi
  status=0
  result=$(run_database -check-rotation 2>/dev/null) || status=$?
  if [ "$status" -ne 0 ]; then
    case "$status" in
      3) reason="The migration history is incompatible or the executable is older." ;;
      4) reason="The executable has pending migrations. Schedule a separate schema upgrade." ;;
      *) reason="Verify database access and that the executable supports --check." ;;
    esac
    fail "Preflight failed. No keys were replaced. $reason Use a matching --artex-bin." "$status"
  fi
  [ "$result" = "ARTEX_ROTATION_SCHEMA_MATCH" ] || fail "No matching preflight acknowledgment. No keys were replaced."
  if [ "$CHECK_ONLY" -eq 1 ]; then
    echo "[rotate-secrets] Migration history matches. No keys or database records changed."
    exit 0
  fi
elif [ "$CHECK_ONLY" -eq 1 ]; then
  fail "Preflight requires explicit database configuration." 2
fi

[ ! -L "$KEY_DIR" ] || fail "Choose a real key directory, not a symbolic link."
if [ "$WITH_DB" -eq 0 ] && [ "$FILES_ONLY" -eq 0 ] && [ -e "$KEY_DIR/secret.key" ]; then
  fail "Existing keys require database re-encryption. Supply protected database configuration."
fi
mkdir -p -- "$KEY_DIR"
KEY_DIR="$(CDPATH='' cd -- "$KEY_DIR" && pwd -P)"
[ "$KEY_DIR" != / ] || fail "A private key directory is required."
chmod 0700 "$KEY_DIR"
JWT_PATH="$KEY_DIR/jwt.key"
SECRET_PATH="$KEY_DIR/secret.key"
for key in "$JWT_PATH" "$SECRET_PATH"; do
  if [ -L "$key" ] || { [ -e "$key" ] && [ ! -f "$key" ]; }; then
    fail "Each key must be a regular file. Review the key directory."
  fi
done

# This private directory also serialises rotation attempts in this key directory.
STAGE="$KEY_DIR/.rotation-pending"
mkdir -m 0700 "$STAGE" 2>/dev/null || fail "Cannot reserve .rotation-pending. Inspect any previous attempt before retrying."
TMP_JWT="$STAGE/jwt.key"
TMP_SECRET="$STAGE/secret.key"
KEEP_STAGE=0
cleanup() {
  if [ "$KEEP_STAGE" -eq 1 ]; then
    echo "[rotate-secrets] Keep the service stopped. Protect .rotation-pending and verify both the database and files before recovery. See docs/OPS.md." >&2
  else
    rm -f "$TMP_JWT" "$TMP_SECRET"
    rmdir "$STAGE"
  fi
}
trap cleanup EXIT

gen_jwt_key() {
  # 32 bytes hex = 64 alphanumeric chars (satisfies loadOrCreateJWTKey >= 32 bytes)
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 32
  else
    python3 -c 'import secrets; print(secrets.token_hex(32))'
  fi
}

gen_secret_key() {
  # 32 random bytes base64-encoded (matches db.ParseSecretKey / loadSecretKey)
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -base64 32
  else
    python3 -c 'import base64, os; print(base64.b64encode(os.urandom(32)).decode("ascii"))'
  fi
}

gen_jwt_key > "$TMP_JWT"
gen_secret_key > "$TMP_SECRET"
chmod 0600 "$TMP_JWT" "$TMP_SECRET"

if [ "$WITH_DB" -eq 1 ]; then
  OLD_SECRET_FOR_DB="$SECRET_PATH"
  if [ ! -f "$OLD_SECRET_FOR_DB" ]; then
    OLD_SECRET_FOR_DB="$TMP_SECRET"
  fi
  # A lost response can follow a commit. Retain the candidate keys if the
  # outcome is uncertain or file publication fails after a database change.
  KEEP_STAGE=1
  status=0
  result=$(run_database -rotate-secrets -rotate-old-secret-file "$OLD_SECRET_FOR_DB" -rotate-new-secret-file "$TMP_SECRET" 2>/dev/null) || status=$?
  if [ "$status" -ne 0 ]; then
    fail "Database rotation was not confirmed. The active key files were not replaced." "$status"
  fi
  [ "$result" = "ARTEX_ROTATION_COMMITTED" ] || fail "Database commit was not confirmed. The active key files were not replaced."
fi

# Individual file renames are atomic. Neither spans the database commit.
KEEP_STAGE=1
mv -f "$TMP_SECRET" "$SECRET_PATH"
mv -f "$TMP_JWT" "$JWT_PATH"
chmod 0600 "$SECRET_PATH" "$JWT_PATH"
chmod 0700 "$KEY_DIR"

if command -v python3 >/dev/null 2>&1; then
  python3 - "$KEY_DIR" <<'PY'
import os, sys
fd = os.open(sys.argv[1], os.O_RDONLY)
try:
    os.fsync(fd)
finally:
    os.close(fd)
PY
fi

KEEP_STAGE=0
rmdir "$STAGE"
trap - EXIT
if [ "$WITH_DB" -eq 1 ]; then
  echo "[rotate-secrets] Database rotation committed and panel keys replaced. Restart every panel replica and verify sign-in."
  echo "[rotate-secrets] Assurance Center sessions are separate."
else
  echo "[rotate-secrets] Key files created or replaced only. No database values or session rows changed."
fi
