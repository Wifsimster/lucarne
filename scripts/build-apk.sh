#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

CERT_SHA256=fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c
ARCHS=${LUCARNE_APK_ARCHS:-arm64-v8a,armeabi-v7a}
BUILT=apps/expo/android/app/build/outputs/apk/release/app-release.apk

if [[ $# -ne 1 ]]; then
  cat >&2 <<USAGE
usage: scripts/build-apk.sh <sortie.apk>
Compile l'APK Android TV signé. LUCARNE_APK_ARCHS=armeabi-v7a limite les architectures.
Refuse un APK signé par une autre clé : les appareils refuseraient la mise à jour.
USAGE
  exit 2
fi
[[ -n ${ANDROID_HOME:-} ]] || { echo "ANDROID_HOME n'est pas défini" >&2; exit 1; }

VERSION=$(node -p "require('./apps/expo/package.json').version")
SAVED=$(mktemp)
cp apps/expo/package.json "$SAVED"
trap 'cp "$SAVED" apps/expo/package.json; rm -f "$SAVED"' EXIT

export EXPO_TV=1 EXPO_NO_TELEMETRY=1 CI=1
(cd apps/expo && corepack yarn expo prebuild --platform android --no-install </dev/null)
(cd apps/expo/android && NODE_ENV=production ./gradlew :app:assembleRelease \
  -PreactNativeArchitectures="$ARCHS" --max-workers=4 </dev/null)

TOOLS=$(find "$ANDROID_HOME/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -n 1)
SIGNERS=$("$TOOLS/apksigner" verify --print-certs "$BUILT" | sed -n 's/.*certificate SHA-256 digest: //p' | sort -u)
[[ $SIGNERS == "$CERT_SHA256" ]] || { echo "APK signé par une autre clé : $SIGNERS" >&2; exit 1; }
BADGING=$("$TOOLS/aapt2" dump badging "$BUILT")
[[ $BADGING == *"versionName='$VERSION'"* ]] || { echo "l'APK ne porte pas la version $VERSION" >&2; exit 1; }

cp "$BUILT" "$1"
echo "$1 : lucarne $VERSION ($ARCHS)"
