#!/usr/bin/env bash
set -euo pipefail

version=$(node -p "require('./extension/manifest.json').version")
tag=${1:-v$version}
[[ $tag == "v$version" ]]
archive="AXO-Extension-$tag.zip"
unzip -tq "$archive"
cmp extension/manifest.json <(unzip -p "$archive" manifest.json)
digest=$(sha256sum "$archive" | cut -d' ' -f1)
echo "$digest  $archive"
if [[ $tag == v0.6.1 ]]; then
  # The exact native archive accepted in #24 by Iris (8/8).
  echo "30fce817b60b2c42d29146eb4356583bd6efb619cafdb8ee45d94ee913579ddd  $archive" | sha256sum --check
fi

baseline=$(mktemp -d)
trap 'rm -rf -- "$baseline"' EXIT
gh release download v0.6.0 --pattern AXO-Extension-v0.6.0.zip --dir "$baseline"
xvfb-run -a -s '-screen 0 1280x900x24' bash scripts/check-release-profile.sh "$baseline/AXO-Extension-v0.6.0.zip" "$archive"
echo "archive=$archive" >> "$GITHUB_OUTPUT"
echo "sha256=$digest" >> "$GITHUB_OUTPUT"
