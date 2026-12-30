#!/usr/bin/env bash
# Run from the repository root. Every call creates its own isolated container.
set -euo pipefail
suite=$1
image=local/pg-test:ci
params=(--rm --network none --cap-drop ALL --security-opt no-new-privileges
        --pids-limit 600 --shm-size 256m)
if [[ $suite != ui ]]; then params+=(-v "$2:/suite.test:ro"); fi
if [[ $suite == permissions || $suite == panel ]]; then
  params+=(-v "$PWD/.github/ci/postgres-tests.sh:/src/.github/ci/postgres-tests.sh:ro")
fi
case "$suite" in
  server|db|assurance)
    params+=(-v "$PWD:/src:ro")
    if [[ $suite == server ]]; then
      for sub in tasks spill/tasks transcripts; do
        params+=(--tmpfs "/qa-mounts/$sub:rw,nosuid,nodev,noexec,mode=1777,size=8m")
      done
    fi
    ;;
  permissions)
    # Container root only. Mount no checkout, host directory or Docker socket.
    # FSETID preserves the group-inheritance bit when changing directory owners.
    params+=(--user 0:0 --cap-add CHOWN --cap-add DAC_OVERRIDE --cap-add FOWNER --cap-add FSETID
             --cap-add SETUID --cap-add SETGID)
    ;;
  panel|ui)
    image=local/panel-test:ci
    for dir in out scripts node_modules/playwright-core; do
      params+=(-v "$PWD/web/$dir:/src/web/$dir:ro")
    done
    if [[ $suite == ui ]]; then
      exec docker run "${params[@]}" --entrypoint node "$image" /src/web/scripts/verify-built-ui.mjs
    fi
    ;;
  *) echo "Unknown test suite" >&2; exit 2 ;;
esac
exec docker run "${params[@]}" "$image" "$suite"
