#!/usr/bin/env bash
# Package a signed Android APK/AAB with the keystore described by key.properties.
# NSH uses a single keystore password for the store and key; keep keyPassword
# equal to storePassword (or change it with keytool -keypasswd).
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
props="${ANDROID_KEY_PROPERTIES:-}"
if [[ -z "$props" ]]; then
  for candidate in "$root/android/key.properties" "$root/android/app/key.properties"; do
    if [[ -f "$candidate" ]]; then
      props="$candidate"
      break
    fi
  done
fi

if [[ -z "$props" || ! -f "$props" ]]; then
  echo "Missing android/key.properties (see android/key.properties.example)." >&2
  echo "NSH does not use Gradle key.properties directly; this script maps it to nsh package flags." >&2
  exit 1
fi

get_prop() {
  local key="$1"
  local line
  line=$(grep -E "^[[:space:]]*${key}[[:space:]]*=" "$props" | tail -n 1 || true)
  [[ -n "$line" ]] || return 1
  line="${line#*=}"
  # Trim leading/trailing whitespace and CR.
  line="${line%$'\r'}"
  line="${line#"${line%%[![:space:]]*}"}"
  line="${line%"${line##*[![:space:]]}"}"
  printf '%s' "$line"
}

store_password=$(get_prop storePassword) || { echo "storePassword missing in $props" >&2; exit 1; }
key_alias=$(get_prop keyAlias) || { echo "keyAlias missing in $props" >&2; exit 1; }
store_file=$(get_prop storeFile) || { echo "storeFile missing in $props" >&2; exit 1; }
key_password=$(get_prop keyPassword || true)

if [[ -n "${key_password:-}" && "$key_password" != "$store_password" ]]; then
  echo "warning: keyPassword differs from storePassword; NSH uses --keystore-password for both." >&2
fi

if [[ "$store_file" = /* ]]; then
  keystore="$store_file"
else
  keystore="$(dirname "$props")/$store_file"
fi
if [[ ! -f "$keystore" ]]; then
  echo "Keystore not found: $keystore" >&2
  exit 1
fi

export NSH_KEYSTORE_PASSWORD="$store_password"
exec nsh package --target android --keystore "$keystore" --key-alias "$key_alias" "$@"
