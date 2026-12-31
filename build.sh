#!/bin/bash
# Builds V60-Toolkit.apk with the tools in Ubuntu's own packages; no Android Studio and no Gradle.
#   sudo apt-get install aapt aidl apksigner zipalign dalvik-exchange android-sdk-platform-23 android-framework-res default-jdk-headless
# Signing: set KEYSTORE and KEYSTORE_PASS. Without them a throwaway key is made, and such an APK cannot update an installed one.
set -euo pipefail
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
RES=/usr/share/android-framework-res/framework-res.apk
B=build; rm -rf $B; mkdir -p $B/gen $B/cls $B/res $B/stub
cp -r res/. $B/res/
aapt package -f -m -J $B/gen -M AndroidManifest.xml -S $B/res -I $RES
for f in aidl/moe/shizuku/server/*.aidl; do aidl -p/usr/lib/android-sdk/platforms/android-23/framework.aidl -Iaidl -o$B/gen "$f"; done
# The shape of Android classes that are newer than this SDK; they are on the phone, not in the app.
javac -nowarn -encoding UTF-8 -source 8 -target 8 -bootclasspath $JAR -d $B/stub $(find stubs -name '*.java') 2>&1 | grep -vE '^(Picked|warning: \[options\]|Note:|[0-9]+ warnings?)' || true
javac -nowarn -g:source,lines -encoding UTF-8 -source 8 -target 8 -bootclasspath $JAR -cp $B/stub:libs/xz-1.9.jar -d $B/cls $(find src $B/gen -name '*.java') 2>&1 | grep -vE '^(Picked|warning: \[options\]|Note:|[0-9]+ warnings?)' || true
[ -f $B/cls/dev/lgv60/toolkit/MainActivity.class ]
dalvik-exchange --dex --min-sdk-version=26 --output=$B/classes.dex $B/cls libs/xz-1.9.jar 2>&1 | grep -v '^Picked' || true
[ -f $B/classes.dex ]
aapt package -f -0 arsc -0 woff2 -M AndroidManifest.xml -S $B/res -A assets -I $RES -F $B/raw.apk
(cd $B && aapt add raw.apk classes.dex >/dev/null)
zipalign -f 4 $B/raw.apk $B/aligned.apk
if [ -z "${KEYSTORE:-}" ]; then
  KEYSTORE=$B/test.jks; KEYSTORE_PASS=throwaway
  keytool -genkeypair -keystore $KEYSTORE -storepass $KEYSTORE_PASS -alias v60 -keyalg RSA -keysize 3072 -validity 12000 -dname "CN=V60 Toolkit test" 2>/dev/null
fi
KEYSTORE_PASS=$KEYSTORE_PASS apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS --min-sdk-version 28 --v2-signing-enabled true --v3-signing-enabled true --out V60-Toolkit.apk $B/aligned.apk 2>&1 | grep -v '^Picked' || true
rm -f V60-Toolkit.apk.idsig
apksigner verify --min-sdk-version 28 V60-Toolkit.apk 2>&1 | grep -v '^Picked' || true
ls -l V60-Toolkit.apk
