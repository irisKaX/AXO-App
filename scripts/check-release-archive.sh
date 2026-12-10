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
pin="scripts/release-pins/$tag.sha256"
if [[ -f $pin ]]; then
  approved=$(cat "$pin")
  [[ $approved =~ ^[0-9a-f]{64}$ ]]
  echo "$approved  $archive" | sha256sum --check
elif [[ ${AXO_POLISH_REVIEW:-false} == true && $# == 0 && $tag != v0.6.1 ]]; then
  echo "Review candidate $tag: archive digest awaits explicit approval."
else
  echo "Missing approved release pin: $pin" >&2
  exit 1
fi

baseline=$(mktemp -d)
trap 'rm -rf -- "$baseline"' EXIT
gh release download v0.6.0 --pattern AXO-Extension-v0.6.0.zip --dir "$baseline"
xvfb-run -a -s '-screen 0 1280x900x24' bash scripts/check-release-profile.sh "$baseline/AXO-Extension-v0.6.0.zip" "$archive"
echo "archive=$archive" >> "$GITHUB_OUTPUT"
echo "sha256=$digest" >> "$GITHUB_OUTPUT"
