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
  server|db|assurance|performance|metrics|privacy|chronology|storage|rotation|service|denials|limits)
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
    params+=(-v "$PWD/docs/package-maintenance.md:/src/docs/package-maintenance.md:ro")
    for dir in out scripts node_modules/playwright-core; do
      params+=(-v "$PWD/web/$dir:/src/web/$dir:ro")
    done
    if [[ $suite == ui ]]; then
      exec docker run "${params[@]}" --entrypoint node "$image" /src/web/scripts/verify-built-ui.mjs
    fi
    ;;
  *) echo "Unknown test suite" >&2; exit 2 ;;
esac
docker run "${params[@]}" "$image" "$suite" | while IFS= read -r line; do
  printf '%s\n' "$line"
  if [[ $suite == performance && -n ${GITHUB_OUTPUT:-} && $line =~ ^PERFORMANCE(\ [a-z0-9_]+=[0-9]+)+$ ]]; then
    for pair in ${line#PERFORMANCE }; do
      printf '%s\n' "$pair" >> "$GITHUB_OUTPUT"
    done
  fi
  if [[ -n ${GITHUB_OUTPUT:-} && $line =~ ^coverage:\ ([0-9]+([.][0-9]+)?)% ]]; then
    printf '%s_pct=%s\n' "$suite" "${BASH_REMATCH[1]}" >> "$GITHUB_OUTPUT"
  fi
  # Only publish numeric totals outside the logs. Keep arbitrary output
  # from a failed test out of the Markdown job summary.
  if [[ -n ${GITHUB_STEP_SUMMARY:-} && $line =~ ^Top-level\ tests\ passed\ ([0-9]+),\ skipped\ ([0-9]+)$ ]]; then
    passed=${BASH_REMATCH[1]}
    skipped=${BASH_REMATCH[2]}
    if [[ -n ${GITHUB_OUTPUT:-} ]]; then
      printf '%s_passed=%s\n%s_skipped=%s\n' "$suite" "$passed" "$suite" "$skipped" >> "$GITHUB_OUTPUT"
    fi
    case "$suite" in
      server) title="Server Tests" ;;
      db) title="Database Tests" ;;
      permissions) title="Linux Permission Tests" ;;
      assurance) title="Assurance Tests" ;;
      metrics) title="Model Usage Tests" ;;
      privacy) title="Privacy Tests" ;;
      chronology) title="Archive Ordering Tests" ;;
      storage) title="Archive Cancellation Tests" ;;
      rotation) title="Panel Key Rotation Tests" ;;
      denials) title="Approval Denial Tests" ;;
      limits) title="Rate Limit Tests" ;;
      service) title="Service Error Tests" ;;
      performance) title="Performance Tests" ;;
      panel) title="Panel Account Tests" ;;
    esac
    printf '### %s\n\nTop-level tests passed %s, skipped %s. [Coverage and skip reasons](https://github.com/slackspac3/ARTEX-2.0/blob/%s/docs/reporting-verification.md#how-to-read-skips)\n\n' \
      "$title" "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}" "${GITHUB_SHA:-main}" >> "$GITHUB_STEP_SUMMARY"
  fi
done
