#!/usr/bin/env bash
# Build only the panel password policy helper. Never read a password or contact a database.
set -euo pipefail
umask 022
dest=${1:?Supply a new absolute output directory}
[[ "$dest" = /* && $# == 1 ]] || exit 2
cd -- "$(dirname -- "$0")/.."
revision=$(git rev-parse --verify HEAD)
[[ "$revision" =~ ^[0-9a-f]{40}$ ]]
inputs=(go.mod go.sum reset-password.sh scripts/build-recovery-kit.sh scripts/recover-panel.sh cmd/artex-password-hash internal/passwordstore)
untracked=$(git ls-files --others -- "${inputs[@]}")
[[ -z "$untracked" ]] && git diff --quiet HEAD -- "${inputs[@]}" || {
  echo 'Use a clean checkout for the recovery kit.' >&2
  exit 1
}
mkdir -- "$dest"
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 GOWORK=off go build -trimpath -buildvcs=false -mod=readonly -ldflags='-s -w' \
  -o "$dest/artex-password-hash" ./cmd/artex-password-hash
install -m 0755 scripts/recover-panel.sh reset-password.sh "$dest/"
printf '{"revision":"%s","platform":"linux-amd64"}\n' "$revision" > "$dest/recovery.json"
(cd "$dest" && sha256sum artex-password-hash recover-panel.sh reset-password.sh recovery.json > SHA256SUMS)
