#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "$(uname -s)-$(uname -m)" != Darwin-arm64 ]]; then
  echo 'This development DMG must be built on an Apple Silicon Mac.' >&2
  exit 1
fi

mkdir -p _output
stage="$(mktemp -d "$PWD/_output/local-dmg.XXXXXX")"
trap 'rm -rf "$stage"' EXIT

CAGE_SIGNING_IDENTITY=- CAGE_BUILD_OUTPUT="$stage/Cage.app" bash scripts/build-app.sh
codesign --verify --deep --strict "$stage/Cage.app"
ln -s /Applications "$stage/Applications"

version="$(tr -d '\r\n' < VERSION)"
dmg="$PWD/_output/Cage-$version-macos-arm64-en.dmg"
bash scripts/create-macos-dmg.sh "$stage" -volname 'Cage' -ov "$dmg"
hdiutil verify "$dmg"
shasum -a 256 "$dmg"
