#!/usr/bin/env bash
# Makes the release signing key for Otto Android and writes apps/android/keystore.properties.
#
# Run it yourself, once, from anywhere:   apps/android/scripts/make-keystore.sh
#
# It asks for every password; nothing is generated or stored anywhere else. Both files it makes
# (the .jks keystore and keystore.properties) are git-ignored and must never be committed.
# Back the keystore and its password up somewhere safe: without them, no update can be published.
set -euo pipefail

ANDROID_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROPS="$ANDROID_DIR/keystore.properties"

if ! command -v keytool >/dev/null 2>&1; then
  echo "keytool not found. It comes with the JDK (JDK 17 for this project); put its bin folder on PATH." >&2
  exit 1
fi

if [[ -e "$PROPS" ]]; then
  echo "$PROPS already exists. Move it away first if you really want a new key." >&2
  exit 1
fi

read -r -p "Keystore file name, inside apps/android [otto-release.jks]: " STORE_NAME
STORE_NAME="${STORE_NAME:-otto-release.jks}"
case "$STORE_NAME" in
  */*) echo "Give a file name only; the keystore goes in apps/android." >&2; exit 1 ;;
  *.jks) ;;
  *) echo "The name must end in .jks (that is what .gitignore keeps out of git)." >&2; exit 1 ;;
esac
STORE_PATH="$ANDROID_DIR/$STORE_NAME"
if [[ -e "$STORE_PATH" ]]; then
  echo "$STORE_PATH already exists. Not touching it." >&2
  exit 1
fi

read -r -p "Key alias [otto]: " ALIAS
ALIAS="${ALIAS:-otto}"

# PKCS12 keystores (the JDK default) use one password for the store and the key.
while true; do
  read -r -s -p "Keystore password (at least 6 characters, not shown): " PASS; echo
  read -r -s -p "Same password again: " PASS2; echo
  if [[ "$PASS" != "$PASS2" ]]; then echo "They do not match. Try again."; continue; fi
  if [[ ${#PASS} -lt 6 ]]; then echo "Too short. keytool needs at least 6 characters."; continue; fi
  break
done
unset PASS2

echo
echo "keytool will now ask for the name and organisation on the certificate."
# Passwords go through the environment, never on the command line (where ps could see them).
export OTTO_KS_PASS="$PASS"
keytool -genkeypair -v \
  -keystore "$STORE_PATH" \
  -storetype PKCS12 \
  -alias "$ALIAS" \
  -keyalg RSA -keysize 4096 \
  -validity 10000 \
  -storepass:env OTTO_KS_PASS \
  -keypass:env OTTO_KS_PASS
unset OTTO_KS_PASS

umask 077
{
  echo "# Release signing for Otto Android. Git-ignored: never commit this file or the keystore."
  echo "storeFile=$STORE_NAME"
  echo "storePassword=$PASS"
  echo "keyAlias=$ALIAS"
  echo "keyPassword=$PASS"
} > "$PROPS"
unset PASS
chmod 600 "$PROPS" "$STORE_PATH"

echo
echo "Made $STORE_PATH and $PROPS."
echo "Release builds are now signed with this key:  ./gradlew :app:assembleRelease"
echo "Back up the keystore and its password. Losing them means no more updates to the same app."
