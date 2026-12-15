#!/usr/bin/env bash
# Construit l'APK sans Gradle, avec les outils du SDK Android (aapt2, javac, d8, zipalign, apksigner).
# Variables : ANDROID_HOME, VERSION_CODE, VERSION_NAME, KS (keystore), KS_PASS (mot de passe, jamais affiché).
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"; [ -n "$SDK" ] || { echo "ANDROID_HOME manquant"; exit 1; }
BT=$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)
PLAT=$(ls -d "$SDK"/platforms/android-* | grep -E 'android-[0-9]+$' | sort -V | tail -1); JAR="$PLAT/android.jar"; API=${PLAT##*-}
echo "build-tools: $BT  platform: $PLAT (API $API)"
OUT=build; rm -rf "$OUT"; mkdir -p "$OUT/classes" "$OUT/dex" "$OUT/gen"
"$BT/aapt2" compile --dir res -o "$OUT/res.zip"
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -R "$OUT/res.zip" --java "$OUT/gen" -o "$OUT/base.apk" \
  --version-code "${VERSION_CODE:-1}" --version-name "${VERSION_NAME:-1.0}" --min-sdk-version 24 --target-sdk-version "$API" --auto-add-overlay
javac -nowarn --release 11 -cp "$JAR" -d "$OUT/classes" $(find src "$OUT/gen" -name '*.java')
"$BT/d8" --release --min-api 24 --lib "$JAR" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
cp "$OUT/base.apk" "$OUT/unsigned.apk"; (cd "$OUT/dex" && zip -q -j ../unsigned.apk classes.dex)
"$BT/zipalign" -p -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
"$BT/apksigner" sign --ks "$KS" --ks-pass env:KS_PASS --key-pass env:KS_PASS --ks-key-alias zth --out "$OUT/zth-stats.apk" "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose "$OUT/zth-stats.apk" | head -5
"$BT/aapt2" dump badging "$OUT/zth-stats.apk" | head -4
ls -la "$OUT/zth-stats.apk"
