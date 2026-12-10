#!/usr/bin/env bash
set -euo pipefail
stable=$(realpath "$1")
candidate=$(realpath "$2")
root=$(mktemp -d)
trap 'rm -rf -- "$root"' EXIT
export AXO_RC_ROOT="$root"
echo "ba7b3c73f760993d7ecb68cb5457ae442d3c52db6af75f5c8fac76f302466a36  $stable" | sha256sum --check
unzip -q "$stable" -d "$root/install"
verify_stage() {
  echo "Starting Chrome profile stage: $1"
  # Also bound synchronous X11 tools and browser shutdown, which are outside the CDP promise deadline.
  AXO_RC_STAGE="$1" timeout --verbose --kill-after=5s 135s node scripts/check-bridge.mjs
}
verify_stage baseline
cp -a "$root/active" "$root/backup"
mv "$root/install" "$root/stable"
unzip -q "$candidate" -d "$root/install"
candidate_status=0
verify_stage candidate || candidate_status=$?
mv "$root/active" "$root/after-update"
mv "$root/install" "$root/candidate"
mv "$root/stable" "$root/install"
mv "$root/backup" "$root/active"
verify_stage rollback
exit "$candidate_status"
