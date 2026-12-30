#!/usr/bin/env bash
# Fetch our own immutable artifact by ID, without extracting or executing its contents.
set -euo pipefail
case "$GITHUB_JOB" in
  supply) kind=reporting-inventory ;;
  audit) kind=dependency-audit ;;
  release_check) kind=verified-reporting ;;
  dashboard) kind=testing-coverage ;;
  *) echo "Unexpected artifact job" >&2; exit 1 ;;
esac
[[ $ARTIFACT_ID =~ ^[1-9][0-9]*$ ]] || exit 1
[[ $ARTIFACT_SHA =~ ^(sha256:)?[a-fA-F0-9]{64}$ ]] || exit 1
archive=$(mktemp "$RUNNER_TEMP/download-XXXXXXXX.zip")
trap 'rm -f -- "$archive"' EXIT
for attempt in 1 2 3; do
  if gh api --hostname github.com "repos/$GITHUB_REPOSITORY/actions/artifacts/$ARTIFACT_ID/zip" > "$archive"; then
    break
  fi
  if [[ $attempt == 3 ]]; then exit 1; fi
  sleep "$((attempt * 4))"
done
unset GH_TOKEN
python3 -B scripts/verify_ci_download.py "$archive" \
  --sha256 "$ARTIFACT_SHA" --revision "$GITHUB_SHA" --kind "$kind"
