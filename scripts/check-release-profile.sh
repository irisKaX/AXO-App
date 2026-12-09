#!/usr/bin/env bash
set -euo pipefail
stable=$(realpath "$1")
candidate=$(realpath "$2")
root=$(mktemp -d)
trap 'rm -rf -- "$root"' EXIT
export AXO_RC_ROOT="$root"
echo "ba7b3c73f760993d7ecb68cb5457ae442d3c52db6af75f5c8fac76f302466a36  $stable" | sha256sum --check
unzip -q "$stable" -d "$root/install"
AXO_RC_STAGE=baseline node scripts/check-bridge.mjs
cp -a "$root/active" "$root/backup"
mv "$root/install" "$root/stable"
unzip -q "$candidate" -d "$root/install"
candidate_status=0
AXO_RC_STAGE=candidate node scripts/check-bridge.mjs || candidate_status=$?
mv "$root/active" "$root/after-update"
mv "$root/install" "$root/candidate"
mv "$root/stable" "$root/install"
mv "$root/backup" "$root/active"
AXO_RC_STAGE=rollback node scripts/check-bridge.mjs
exit "$candidate_status"
