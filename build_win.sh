#!/bin/bash
# Windows-adapted build of V60-Toolkit.apk using local Android SDK build-tools.
# Uses aapt.exe, aidl.exe, d8.bat, apksigner.bat, zipalign.exe from build-tools/34.0.0
# and android-33/android.jar as the platform JAR.
set -euo pipefail
cd "$(dirname "$0")"

BT="$LOCALAPPDATA/Android/Sdk/build-tools/34.0.0"
PLATFORM="$LOCALAPPDATA/Android/Sdk/platforms/android-33"
JAR="$PLATFORM/android.jar"

AAPT="$BT/aapt.exe"
AIDL="$BT/aidl.exe"
ZIPALIGN="$BT/zipalign.exe"
APKSIGNER_BAT="$BT/apksigner.bat"
D8_BAT="$BT/d8.bat"

B=build; rm -rf $B; mkdir -p $B/gen $B/cls $B/res $B/stub
cp -r res/. $B/res/

# aapt: generate R.java
"$AAPT" package -f -m -J $B/gen -M AndroidManifest.xml -S $B/res -I "$JAR"

# aidl: compile shizuku AIDL
for f in aidl/moe/shizuku/server/*.aidl; do
    "$AIDL" -p"$PLATFORM/framework.aidl" -Iaidl -o$B/gen "$f"
done

# javac: compile stubs
javac -nowarn -encoding UTF-8 -source 8 -target 8 -bootclasspath "$JAR" -d $B/stub $(find stubs -name '*.java') 2>&1 | grep -vE '^(Picked|warning: \[options\]|Note:|[0-9]+ warnings?)' || true

# javac: compile main source + generated
javac -nowarn -g:source,lines -encoding UTF-8 -source 8 -target 8 -bootclasspath "$JAR" -cp "$B/stub;libs/xz-1.9.jar" -d $B/cls $(find src $B/gen -name '*.java') 2>&1 | grep -vE '^(Picked|warning: \[options\]|Note:|[0-9]+ warnings?)' || true

[ -f $B/cls/dev/lgv60/toolkit/MainActivity.class ]

# d8: dex compilation (jar the classes first; d8 on Windows wants an archive)
(cd $B/cls && jar cf ../classes.jar .)
mkdir -p $B/dexout
cmd //c "$D8_BAT" --min-api 26 --output "$B/dexout" "$B/classes.jar" "libs/xz-1.9.jar" 2>&1 | grep -v '^Picked' || true
cp $B/dexout/classes.dex $B/classes.dex

[ -f $B/classes.dex ]

# aapt: package resources + assets into raw.apk
"$AAPT" package -f -0 arsc -0 woff2 -M AndroidManifest.xml -S $B/res -A assets -I "$JAR" -F $B/raw.apk

# aapt: add classes.dex to raw.apk
(cd $B && "$AAPT" add raw.apk classes.dex >/dev/null)

# zipalign
"$ZIPALIGN" -f 4 $B/raw.apk $B/aligned.apk

# sign
if [ -z "${KEYSTORE:-}" ]; then
    KEYSTORE=$B/test.jks; KEYSTORE_PASS=throwaway
    keytool -genkeypair -keystore $KEYSTORE -storepass $KEYSTORE_PASS -alias v60 -keyalg RSA -keysize 3072 -validity 12000 -dname "CN=V60 Toolkit test" 2>/dev/null
fi

KEYSTORE_PASS=$KEYSTORE_PASS cmd //c "$APKSIGNER_BAT" sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS --min-sdk-version 28 --v2-signing-enabled true --v3-signing-enabled true --out V60-Toolkit.apk $B/aligned.apk 2>&1 | grep -v '^Picked' || true

rm -f V60-Toolkit.apk.idsig

cmd //c "$APKSIGNER_BAT" verify --min-sdk-version 28 V60-Toolkit.apk 2>&1 | grep -v '^Picked' || true

ls -l V60-Toolkit.apk