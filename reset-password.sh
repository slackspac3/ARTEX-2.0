#!/usr/bin/env bash
# ARTEX 2.0 Panel Password Recovery
#
# Reset an enrolled local ARTEX account only. Stop the panel first.
# Run from a trusted checkout. Use the database settings for that instance.
# A fresh database requires Set Up Administrator.
#
#   ./reset-password.sh -m local              Prompt twice and confirm the database
#   ./reset-password.sh -m local --password-stdin -y
#                                              Read one password from a protected pipe
#   --config FILE                              Read database settings from JSON
#   -H HOST -P PORT -U USER -d DATABASE        Select the PostgreSQL database
#   --sslmode MODE                             Set the PostgreSQL TLS mode
#   --dsn DSN                                  Use a password-free connection string
#   -m docker -c NAME --exec docker|compose    Existing legacy database only
#
# The helper uses the panel password policy and a fresh Argon2id salt.
# Supply a trusted absolute ARTEX_RESET_HASHER path or use Go from go.mod.
# New passwords never belong in command arguments, environment variables or logs.
# Database credentials are separate. Prefer protected configuration over arguments.
# Restart the panel after success. Existing ARTEX sessions are revoked.
set +x
set -euo pipefail
umask 077
unset NEWPASS NEWPASS2 ARTEX_RESET_NEWPASS RESET_HASH
PASS_KEY="auth.password_hash"
VERSION_KEY="auth.password_version"
FROM_STDIN=0

MODE=""            # local | docker (empty = auto-detect)
DSN=""
HOST="" PORT="" USER="" DBPASS="" DBNAME="" SSLMODE=""
CONFIG=""
CONTAINER=""       # postgres service/container name in docker mode (default postgres)
EXEC_KIND=""       # compose | docker (which exec to use in docker mode; empty = auto)
ASSUME_YES=0

die() { echo "error: $*" >&2; exit 1; }
info() { echo "· $*" >&2; }

usage() { sed -n '2,/^set +x$/p' "$0" | sed '$d; s/^# \{0,1\}//'; exit 0; }

# ---- Argument parsing -------------------------------------------------------
while [[ $# -gt 0 ]]; do
  case "$1" in
    -m|--mode)        MODE="${2:-}"; shift 2 ;;
    --dsn)            DSN="${2:-}"; shift 2 ;;
    -H|--host)        HOST="${2:-}"; shift 2 ;;
    -P|--port)        PORT="${2:-}"; shift 2 ;;
    -U|--user)        USER="${2:-}"; shift 2 ;;
    -W|--db-password) DBPASS="${2:-}"; shift 2 ;;
    -d|--dbname)      DBNAME="${2:-}"; shift 2 ;;
    --sslmode)        SSLMODE="${2:-}"; shift 2 ;;
    --config)         CONFIG="${2:-}"; shift 2 ;;
    -c|--container)   CONTAINER="${2:-}"; shift 2 ;;
    --exec)           EXEC_KIND="${2:-}"; shift 2 ;;
    --password-stdin) FROM_STDIN=1; shift ;;
    -p|--new-password) die "password arguments are disabled. Use the prompt or --password-stdin -y" ;;
    -y|--yes)         ASSUME_YES=1; shift ;;
    -h|--help)        usage ;;
    *) die "unknown argument (see -h for usage)" ;;
  esac
done
ARG_DBPASS="$DBPASS"

# The server trims these (config.Path, config.PostgresDSN), but not the password.
for var in ARTEX_CONFIG ARTEX_PG_DSN ARTEX_PG_HOST ARTEX_PG_PORT ARTEX_PG_USER ARTEX_PG_DBNAME ARTEX_PG_SSLMODE; do
  val="${!var:-}"
  val="${val#"${val%%[![:space:]]*}"}"; val="${val%"${val##*[![:space:]]}"}"
  [[ -n "${!var:-}" ]] && printf -v "$var" '%s' "$val"
done

# ---- Read database.* from config.json (local mode only, and only when no explicit connection is given) -----
# Prefer python3 for parsing (robust); fall back to grep when python3 is missing (config.json is a flat per-key file).
read_config_json() {
  local path="$1"
  [[ -f "$path" ]] || return 1
  if command -v python3 >/dev/null 2>&1; then
    python3 - "$path" <<'PY'
import json, sys
try:
    d = json.load(open(sys.argv[1])).get("database", {})
except Exception:
    sys.exit(1)
# Supports a direct dsn, or individual fields
dsn = d.get("dsn")
if dsn is not None and not isinstance(dsn, str):
    sys.exit("error: database.dsn in " + sys.argv[1] + " is not a string")
if (dsn or "").strip():
    print("DSN\t" + dsn.strip()); sys.exit(0)
for k in ("host","port","user","password","dbname","sslmode"):
    if d.get(k) is not None:
        print(k.upper() + "\t" + str(d[k]))
PY
  else
    # Minimal fallback: grep key by key (values are strings or numbers)
    # A backslash can spell the dsn key as an escape, which grep does not decode.
    if grep -qF '\' "$path" || tr '\r\n' '  ' < "$path" \
        | grep -oiE '"dsn"[[:space:]]*:[[:space:]]*("[^"]*"|[^[:space:],}]+)' \
        | grep -vE ':[[:space:]]*("[[:space:]]*"|null)$' > /dev/null; then
      echo "error: $path sets database.dsn or holds a backslash escape, which needs python3 to read; install python3 or pass --dsn" >&2
      return 1
    fi
    local k
    for k in host port user password dbname sslmode; do
      local v
      v=$(grep -oE "\"$k\"[[:space:]]*:[[:space:]]*(\"[^\"]*\"|[0-9]+)" "$path" 2>/dev/null \
            | head -1 | sed -E "s/.*:[[:space:]]*//; s/^\"//; s/\"$//") || true
      [[ -n "$v" ]] && echo -e "${k^^}\t$v"
    done
  fi
}

apply_config_fields() {
  local key val
  while IFS=$'\t' read -r key val; do
    [[ -z "$key" ]] && continue
    case "$key" in
      DSN)      [[ -z "$DSN" ]] && DSN="$val" ;;
      HOST)     [[ -z "$HOST" ]] && HOST="$val" ;;
      PORT)     [[ -z "$PORT" ]] && PORT="$val" ;;
      USER)     [[ -z "$USER" ]] && USER="$val" ;;
      PASSWORD) [[ -z "$DBPASS" ]] && DBPASS="$val" ;;
      DBNAME)   [[ -z "$DBNAME" ]] && DBNAME="$val" ;;
      SSLMODE)  [[ -z "$SSLMODE" ]] && SSLMODE="$val" ;;
    esac
  done
}

percent_decode() {
  local s="${1//\\/\\\\}"
  printf '%b' "${s//%/\\x}"
}

# split_dsn sets DSN_NOPASS to the DSN without its password and DSN_PASS to the
# password, so the password reaches psql through PGPASSWORD and not its argv.
# A DSN whose password cannot be told apart is refused, without printing it.
split_dsn() {
  local dsn="$1" re q="'" hosts
  DSN_NOPASS="$dsn"; DSN_PASS=""
  if [[ "$dsn" =~ ^(postgres(ql)?://)(.*)$ ]]; then
    local scheme="${BASH_REMATCH[1]}" rest="${BASH_REMATCH[3]}" authority tail userinfo
    authority="${rest%%[/?#]*}"; tail="${rest:${#authority}}"
    if [[ "$authority" == *@* ]]; then
      userinfo="${authority%@*}"; authority="${authority##*@}"
      if [[ "$userinfo" == *:* ]]; then
        DSN_PASS="$(percent_decode "${userinfo#*:}")"
        userinfo="${userinfo%%:*}"
      fi
      authority="$userinfo@$authority"
    fi
    hosts="$(printf '%s' "${authority##*@}" | sed -E 's/\[[^]]*\]//g')"
    if [[ "$hosts" =~ :[0-9]*[^0-9,] || "${tail%%[?#]*}" == *@* ]]; then
      die "cannot read the DSN; percent-encode the reserved characters in its password (/ is %2F, ? is %3F, # is %23, @ is %40)"
    fi
    re='^(.*[?&])password=([^&#]*)&?(.*)$'
    if [[ "$tail" =~ $re ]]; then
      DSN_PASS="$(percent_decode "${BASH_REMATCH[2]}")"
      tail="${BASH_REMATCH[1]}${BASH_REMATCH[3]}"
      tail="${tail%[?&]}"
    fi
    [[ ! "$tail" =~ [?\&]password= ]] || die "the DSN sets password more than once"
    DSN_NOPASS="$scheme$authority$tail"
    return 0
  fi
  [[ ! "$dsn" =~ ^[^=[:space:]]*:// ]] || die "the DSN must start with postgres:// or postgresql://, or hold key=value pairs"
  re="^(.*[[:space:]])password[[:space:]]*=[[:space:]]*(${q}(([^${q}\\\\]|\\\\.)*)${q}|(([^${q}[:space:]\\\\]|\\\\.)([^[:space:]\\\\]|\\\\.)*)?)([[:space:]].*)?\$"
  if [[ " $dsn" =~ $re ]]; then
    if [[ "${BASH_REMATCH[2]:0:1}" == "$q" ]]; then
      DSN_PASS="$(printf '%s' "${BASH_REMATCH[3]}" | sed -E 's/\\(.)/\1/g')"
    else
      DSN_PASS="$(printf '%s' "${BASH_REMATCH[5]}" | sed -E 's/\\(.)/\1/g')"
    fi
    DSN_NOPASS="${BASH_REMATCH[1]}${BASH_REMATCH[8]}"
    DSN_NOPASS="$(printf '%s' "$DSN_NOPASS" | sed -E 's/[[:space:]]+/ /g; s/^ //; s/ $//')"
  fi
  re='(^|[[:space:]])password[[:space:]]*='
  [[ ! "$DSN_NOPASS" =~ $re ]] || die "cannot read the password in the DSN; set it once and close its quotes"
}

# The server assembles its DSN from these parts and ignores the config file when
# any of them is set (config.PostgresDSN), so the script does the same.
has_pg_env_parts() {
  [[ -n "${ARTEX_PG_HOST:-}${ARTEX_PG_PORT:-}${ARTEX_PG_USER:-}${ARTEX_PG_PASSWORD:-}${ARTEX_PG_DBNAME:-}${ARTEX_PG_SSLMODE:-}" ]]
}

# ---- Auto-detect mode ---------------------------------------------------------
if [[ -z "$MODE" ]]; then
  if [[ -n "$DSN$HOST$USER$DBNAME$CONFIG" || -n "${ARTEX_PG_DSN:-}${ARTEX_CONFIG:-}" ]] || has_pg_env_parts || [[ -f config.json ]]; then
    MODE="local"
  elif command -v docker >/dev/null 2>&1 && [[ -f docker-compose.yml ]]; then
    MODE="docker"
  else
    MODE="local"
  fi
fi
[[ "$MODE" == local || "$MODE" == docker ]] || die "invalid deployment mode"
[[ -z "$EXEC_KIND" || "$EXEC_KIND" == docker || "$EXEC_KIND" == compose ]] || die "invalid execution mode"
info "deployment mode: $MODE"

# Run the same policy and hasher as the panel, even for an older database.
# Only the encoded verifier crosses into psql. No plaintext SQL or shell fallback.
hash_password() {
  if [[ -n "${ARTEX_RESET_HASHER:-}" ]]; then
    [[ "$ARTEX_RESET_HASHER" = /* && -x "$ARTEX_RESET_HASHER" ]] || die "ARTEX_RESET_HASHER must name a trusted absolute executable"
    "$ARTEX_RESET_HASHER"
  else
    command -v go >/dev/null || die "Go is required unless ARTEX_RESET_HASHER is configured"
    (cd -- "$(dirname -- "$0")" && GOWORK=off go run -buildvcs=false -mod=readonly ./cmd/artex-password-hash)
  fi
}

if (( FROM_STDIN )); then
  (( ASSUME_YES )) || die "--password-stdin requires --yes and an independently verified database"
  [[ ! -t 0 ]] || die "use the hidden prompt for interactive input"
  RESET_HASH=$(hash_password) || die "no changes made"
else
  IFS= read -r -s -p "Enter New ARTEX Password: " NEWPASS || die "password input cancelled"
  echo >&2
  IFS= read -r -s -p "Confirm New Password: " NEWPASS2 || die "password confirmation cancelled"
  echo >&2
  [[ "$NEWPASS" == "$NEWPASS2" ]] || die "the two entries do not match"
  RESET_HASH=$(printf '%s' "$NEWPASS" | hash_password) || die "no changes made"
  unset NEWPASS NEWPASS2
fi
format='^\$argon2id\$v=19\$m=[0-9]+,t=[0-9]+,p=[0-9]+\$[a-zA-Z0-9+/]{22}\$[a-zA-Z0-9+/]{43}$'
[[ "$RESET_HASH" =~ $format ]] || die "invalid verifier from the password helper"

# COPY sends the verifier as data, outside SQL statements. Never print this input.
SQL=$(cat <<SQL
BEGIN;
CREATE TEMP TABLE artex_reset_input (verifier text NOT NULL) ON COMMIT DROP;
COPY artex_reset_input (verifier) FROM STDIN;
$RESET_HASH
\\.
DO \$\$
DECLARE
  account_id bigint;
BEGIN
  IF to_regclass('users') IS NOT NULL THEN
    UPDATE users SET password_hash = i.verifier, updated_at = now()
      FROM pg_temp.artex_reset_input i
      WHERE lower(username) = 'artex' AND source = 'local'
        AND disabled_at IS NULL AND coalesce(password_hash, '') <> ''
      RETURNING id INTO account_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'no enrolled local ARTEX account';
    END IF;
    DELETE FROM settings WHERE key = '$PASS_KEY';
  ELSE
    -- Before migration 0029 only a previously enrolled setting can be reset.
    UPDATE settings SET value = i.verifier, updated_at = now()
      FROM pg_temp.artex_reset_input i
      WHERE key = '$PASS_KEY' AND coalesce(value, '') <> '';
    IF NOT FOUND THEN
      RAISE EXCEPTION 'no enrolled legacy ARTEX account';
    END IF;
  END IF;
  INSERT INTO settings(key, value) VALUES ('$VERSION_KEY', '1')
    ON CONFLICT (key) DO UPDATE
    SET value = (settings.value::bigint + 1)::text, updated_at = now();
  IF account_id IS NOT NULL THEN
    UPDATE user_sessions SET revoked_at = now()
      WHERE revoked_at IS NULL AND user_id = account_id;
  END IF;
END
\$\$;
COMMIT;
SQL
)
unset RESET_HASH

# ---- Execute ------------------------------------------------------------------
if [[ "$MODE" == "local" ]]; then
  # Connection info priority: command line > --dsn/$ARTEX_PG_DSN > $ARTEX_PG_* > config.json
  if [[ -z "$DSN" && -z "$HOST$USER$DBNAME" ]]; then
    [[ -n "${ARTEX_PG_DSN:-}" ]] && DSN="$ARTEX_PG_DSN"
  fi
  if [[ -z "$DSN" && -z "$HOST$USER$DBNAME" ]] && has_pg_env_parts; then
    info "reading database config from the ARTEX_PG_* environment variables"
    HOST="${ARTEX_PG_HOST:-}"; USER="${ARTEX_PG_USER:-}"; DBNAME="${ARTEX_PG_DBNAME:-}"
    PORT="${PORT:-${ARTEX_PG_PORT:-}}"; SSLMODE="${SSLMODE:-${ARTEX_PG_SSLMODE:-}}"
    DBPASS="${DBPASS:-${ARTEX_PG_PASSWORD:-}}"
  elif [[ -z "$DSN" && -z "$HOST$USER$DBNAME" ]]; then
    cfg="${CONFIG:-${ARTEX_CONFIG:-config.json}}"
    if [[ -f "$cfg" ]]; then
      info "reading database config from $cfg"
      apply_config_fields < <(read_config_json "$cfg")
    fi
  fi

  command -v psql >/dev/null 2>&1 || die "psql not found on this machine (install postgresql-client, or use -m docker instead)"

  declare -a PSQL_ARGS=()
  if [[ -n "$DSN" ]]; then
    # The password goes to psql through PGPASSWORD, so it shows up neither in
    # the process list nor in the target line below.
    split_dsn "$DSN"
    PSQL_ARGS=("$DSN_NOPASS")
    [[ -n "$DSN_PASS" ]] && export PGPASSWORD="$DSN_PASS"
    target="the configured DSN (connection details hidden)"
  else
    # Like pgx on the server, fall back to libpq's own variables, but only once
    # some source gave a connection: the server refuses to start without one.
    if [[ -n "$HOST$USER$DBNAME" ]] || has_pg_env_parts; then
      if [[ -z "$USER" ]]; then
        # With no user the server's URL has no user info either, so it drops the
        # ARTEX_PG_*/config password and pgx keeps the inherited PGPASSWORD.
        USER="${PGUSER:-}"; DBPASS="$ARG_DBPASS"
      fi
      DBNAME="${DBNAME:-${PGDATABASE:-}}"
    fi
    [[ -n "$USER"   ]] || die "missing database user (-U, ARTEX_PG_USER or PGUSER) or a valid config.json/DSN"
    [[ -n "$DBNAME" ]] || die "missing database name (-d, ARTEX_PG_DBNAME or PGDATABASE) or a valid config.json/DSN"
    HOST="${HOST:-127.0.0.1}"; PORT="${PORT:-5432}"; SSLMODE="${SSLMODE:-disable}"
    HOST="${HOST#[}"; HOST="${HOST%]}"
    PSQL_ARGS=(-h "$HOST" -p "$PORT" -U "$USER")
    # psql -d expands a value holding "=" as a connection string; PGDATABASE is
    # always taken as a plain name, like the server's URL path.
    export PGDATABASE="$DBNAME"
    [[ -n "$SSLMODE" ]] && export PGSSLMODE="$SSLMODE"
    [[ -n "$DBPASS" ]] && export PGPASSWORD="$DBPASS"
    target="$USER@$HOST:$PORT/$DBNAME"
  fi

  info "target database: $target"
  if [[ "$ASSUME_YES" -ne 1 ]]; then
    read -r -p "Reset the ARTEX password in this database? [y/N] " ans
    [[ "$ans" == "y" || "$ans" == "Y" ]] || die "cancelled"
  fi

  if ! printf '%s\n' "$SQL" | psql "${PSQL_ARGS[@]}" -X -v ON_ERROR_STOP=1 -q >/dev/null 2>&1; then
    die "reset failed. Check database connectivity, permissions, schema and the enrolled local ARTEX account. No success was confirmed."
  fi

else
  # ---- docker ----
  command -v docker >/dev/null 2>&1 || die "docker not found"
  CONTAINER="${CONTAINER:-postgres}"

  # Detect an available Compose v2 command (prefer CLI plugin, fall back to standalone v2)
  declare -a COMPOSE_CMD=()
  detect_compose() {
    local ver
    if docker compose version >/dev/null 2>&1; then
      COMPOSE_CMD=(docker compose)
      return 0
    elif command -v docker-compose >/dev/null 2>&1; then
      ver="$(docker-compose --version 2>/dev/null || true)"
      if [[ "$ver" =~ version[[:space:]]+v?([2-9]|[1-9][0-9]+)\. ]]; then
        COMPOSE_CMD=(docker-compose)
        return 0
      fi
    fi
    return 1
  }

  # Choose the exec method: prefer compose exec (service name), otherwise docker exec (container name)
  if [[ -z "$EXEC_KIND" ]]; then
    if detect_compose && [[ -f docker-compose.yml ]]; then
      EXEC_KIND="compose"
    else
      EXEC_KIND="docker"
    fi
  elif [[ "$EXEC_KIND" == "compose" ]]; then
    detect_compose || die "--exec compose was specified, but neither 'docker compose' nor standalone 'docker-compose' v2 was detected"
  fi

  # psql credentials inside the container: command line first, then POSTGRES_* from .env, then compose defaults (artex)
  # .env is Compose data, not shell code: sourcing it would run a value such as
  # abc&def. Read only the key asked for. As in Compose, a variable already in
  # the environment wins over the file.
  # Succeeds if $1 holds an unescaped quote character $2.
  closes_quote() {
    local bs='\' rest
    rest="${1//"$bs$bs"/}"
    rest="${rest//"$bs$2"/}"
    [[ "$rest" == *"$2"* ]]
  }
  # The result goes to REPLY: $(...) would drop trailing newlines.
  env_value() {
    local key="$1" line v="" re bare quoted open="" q first=1 rest dd='$$' d='$'
    REPLY=""
    if [[ -n "${!key+x}" ]]; then REPLY="${!key}"; return 0; fi
    [[ -f .env ]] || return 0
    # As in scripts/backup.sh: KEY=value, or KEY: value with space after the colon.
    re="^[[:space:]]*(export[[:space:]]+)?${key}[[:space:]]*(=|:([[:space:]]|$))[[:space:]]*(.*)$"
    bare="^[[:space:]]*(export[[:space:]]+)?${key}[[:space:]]*:[^[:space:]]"
    quoted="^[[:space:]]*(export[[:space:]]+)?[^#=:[:space:]]+[[:space:]]*[=:][[:space:]]*([\"'])(.*)$"
    while IFS= read -r line || [[ -n "$line" ]]; do
      line="${line%$'\r'}"
      # Compose skips a UTF-8 byte order mark at the start of the file.
      if [[ -n "$first" ]]; then line="${line#$'\xef\xbb\xbf'}"; first=""; fi
      # Lines inside a multiline quoted value are data, not assignments.
      if [[ -n "$open" ]]; then
        if closes_quote "$line" "$open"; then open=""; fi
        continue
      fi
      # KEY:value is refused, so that it never falls back to a default.
      if [[ "$line" =~ $bare ]]; then return 1; fi
      if [[ "$line" =~ $re ]]; then v="${BASH_REMATCH[4]}"; fi
      if [[ "$line" =~ $quoted ]]; then
        q="${BASH_REMATCH[2]}"
        if ! closes_quote "${BASH_REMATCH[3]}" "$q"; then open="$q"; fi
      fi
    done < .env || return 1
    [[ -z "$open" ]] || return 1
    if [[ "$v" =~ ^\'([^\']*)\'[[:space:]]*(#.*)?$ ]]; then
      v="${BASH_REMATCH[1]}"
    else
      if [[ "$v" =~ ^\"([^\"]*)\"[[:space:]]*(#.*)?$ ]]; then
        v="${BASH_REMATCH[1]}"
      else
        v="${v%%[[:space:]]#*}"
        v="${v%"${v##*[![:space:]]}"}"
        [[ "$v" != [\'\"]* ]] || return 1
      fi
      # $$ is a literal $. Interpolation and backslash escapes are refused.
      rest="${v//"$dd"/}"
      [[ "$rest" != *[\$\\]* ]] || return 1
      v="${v//"$dd"/$d}"
    fi
    REPLY="$v"
  }
  unreadable() { die "cannot read $1 from .env; pass $2 instead"; }
  DUSER="$USER"
  if [[ -z "$DUSER" ]]; then
    env_value POSTGRES_USER || unreadable POSTGRES_USER -U
    DUSER="$REPLY"
  fi
  DUSER="${DUSER:-artex}"
  DNAME="$DBNAME"
  if [[ -z "$DNAME" ]]; then
    env_value POSTGRES_DB || unreadable POSTGRES_DB -d
    DNAME="$REPLY"
  fi
  DNAME="${DNAME:-artex}"
  [[ -n "$DBPASS" ]] && export PGPASSWORD="$DBPASS"
  if [[ -z "${PGPASSWORD:-}" ]]; then
    env_value POSTGRES_PASSWORD || unreadable POSTGRES_PASSWORD -W
    [[ -z "$REPLY" ]] || export PGPASSWORD="$REPLY"
  fi
  # Like in local mode, PGDATABASE keeps a name holding "=" a plain name.
  export PGDATABASE="$DNAME"

  info "target: psql -U $DUSER -d $DNAME inside container $CONTAINER (exec=$EXEC_KIND)"
  if [[ "$ASSUME_YES" -ne 1 ]]; then
    read -r -p "Reset the ARTEX password in this container database? [y/N] " ans
    [[ "$ans" == "y" || "$ans" == "Y" ]] || die "cancelled"
  fi

  # -e with a name only (no value) → inherited from the current environment, so the password never appears in the docker command argv.
  declare -a EXEC_CMD
  if [[ "$EXEC_KIND" == "compose" ]]; then
    EXEC_CMD=("${COMPOSE_CMD[@]}" exec -T -e PGPASSWORD -e PGDATABASE "$CONTAINER"
              psql -U "$DUSER" -X -v ON_ERROR_STOP=1 -q)
  else
    EXEC_CMD=(docker exec -i -e PGPASSWORD -e PGDATABASE "$CONTAINER"
              psql -U "$DUSER" -X -v ON_ERROR_STOP=1 -q)
  fi

  if ! printf '%s\n' "$SQL" | "${EXEC_CMD[@]}" >/dev/null 2>&1; then
    die "reset failed. Check database connectivity, permissions, schema and the enrolled local ARTEX account. No success was confirmed."
  fi
fi

unset SQL
echo "✓ The administrator password has been reset. Restart ARTEX 2.0 and sign in as ARTEX with the new password. Sessions from before the restart stop working."
