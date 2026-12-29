#!/usr/bin/env bash
# Everything a release has, in the directory named: the APKs, the AAB, and the signed manifest that
# installed apps look for a newer version in. Upload all of it to the release of the tag.
#
# Those who take versions before the latest release read the manifest from `updates/` on main: copy
# latest.json and latest.json.sig there once the release is public.
set -euo pipefail

cd "$(dirname "$0")/.."
out="${1:?the directory to write to}"
key="${UPDATE_KEY_FILE:-android/update.secret}"
[[ -f "$key" ]] || { echo "Missing $key, which the manifest is signed with (nsh keygen)." >&2; exit 1; }

version=$(jq -r .version nsh.json)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$out"

for abi in arm64-v8a armeabi-v7a x86_64; do
  scripts/package-android.sh --abi "$abi" -o "$work"
  # The file names of the releases up to v1.18.1, which Obtainium users may filter on.
  mv "$work/Novelty.apk" "$out/app-$abi-release.apk"
  mv "$work/Novelty-$version-android-"*.apk "$out/"
done
scripts/package-android.sh --format aab --abi arm64-v8a,armeabi-v7a,x86_64 -o "$work"
mv "$work/Novelty.aab" "$out/app-release.aab"

nsh update-manifest "$out/Novelty-$version-android-"*.apk --key "$key" -o "$out" \
  --base-url "https://github.com/L4Ph/Novelty/releases/download/v$version" \
  --link "android=https://play.google.com/store/apps/details?id=moe.l4ph.novelty"
