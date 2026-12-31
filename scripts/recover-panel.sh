#!/usr/bin/env bash
# Run only inside the verified Linux x86-64 kit, from a private directory.
set +x
set -euo pipefail
umask 077
kit=$(cd -P -- "$(dirname -- "$0")" && pwd -P)
[[ $(uname -sm) == 'Linux x86_64' ]] || { echo 'The recovery kit requires Linux x86-64.' >&2; exit 1; }
(
  cd -- "$kit" || exit 1
  for file in SHA256SUMS artex-password-hash recover-panel.sh reset-password.sh recovery.json; do
    [[ -f "$file" && ! -L "$file" ]] || exit 1
  done
  actual=$(sha256sum artex-password-hash recover-panel.sh reset-password.sh recovery.json) || exit 1
  [[ "$actual" == "$(cat SHA256SUMS)" ]]
) || { echo 'Recovery files failed verification. No changes made.' >&2; exit 1; }
export ARTEX_RESET_HASHER="$kit/artex-password-hash"
[[ -x "$ARTEX_RESET_HASHER" ]] || { echo 'After verifying the kit, run chmod 700 on artex-password-hash.' >&2; exit 1; }
exec bash "$kit/reset-password.sh" "$@"
