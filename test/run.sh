#!/bin/bash
# Runs the engine on a fake LG V60 partition tree. Needs: mksh toybox adb fastboot unzip bzip2 xz-utils android-sdk-libsparse-utils libandroid-json-java
set -e
export LC_ALL=C.UTF-8
cd "$(dirname "$0")/.."
./test/permissions.sh
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin" "$T/cls" "$T/root"; chmod 755 "$T"
for a in cat readlink id touch rm mkdir sha256sum sync echo true chmod ls head df tar du find stat chown mv wc nsenter sleep yes setsid; do ln -s "${TOYBOX:-$(command -v toybox)}" "$T/bin/$a"; done
# Some toybox builds leave sha256sum out; Android has it.
"$T/bin/sha256sum" </dev/null >/dev/null 2>&1 || ln -sf "$(command -v sha256sum)" "$T/bin/sha256sum"
ln -s "$(command -v dd)" "$T/bin/dd"; ln -s "$(command -v mksh)" "$T/bin/sh"; ln -s "$(command -v unzip)" "$T/bin/unzip"
cat > "$T/bin/getprop" <<'P'
#!/bin/sh
case $1 in ro.boot.slot_suffix) echo _b;; ro.product.model) echo LM-V600;; ro.product.device) echo timelm;; ro.build.version.release) echo 16;; ro.serialno) echo LMV600TEST;; '') echo '[ro.product.device]: [timelm]'; echo '[ro.serialno]: [LMV600TEST]'; echo '[x.imei]: [356789012345678]';; esac
P
chmod +x "$T/bin/getprop"
javac -nowarn -source 8 -target 8 -cp /usr/share/java/com.android.json.jar:libs/xz-1.9.jar -d "$T/cls" src/dev/lgv60/toolkit/core/*.java test/dev/lgv60/toolkit/core/*.java 2>&1 | grep -v -E '^(warning|Note|Picked|[0-9]+ warning)' || true
java -cp "$T/cls:/usr/share/java/com.android.json.jar:libs/xz-1.9.jar" dev.lgv60.toolkit.core.Tests "$T/root" "$T/bin" 2>&1 | grep -v '^Picked'
[ ${PIPESTATUS[0]} = 0 ]

echo "PC tool for Linux, with Google's adb"
export V60_SYS="$T/root2/sys"
mkdir -p "$T/root2" "$T/pc" /data/local/tmp; cp assets/pctool/* "$T/pc/"
# On a phone the devices are in /dev/block; here they are in the fake tree.
sed -i "s#/dev/block/#$T/root2/dev/#g" "$T/pc/v60-pc-tool.sh"
phone() { java -cp "$T/cls:/usr/share/java/com.android.json.jar:libs/xz-1.9.jar" dev.lgv60.toolkit.core.PcTool "$T/root2" "$T/bin" $1 > "$T/port" 2>/dev/null & P=$!; for i in $(seq 50); do [ -s "$T/port" ] && break; sleep 0.2; done; adb connect 127.0.0.1:$(cat "$T/port") >/dev/null; }
phone device
printf '1\n0\n' | bash "$T/pc/v60-pc-tool.sh" > "$T/out" 2>&1 || true
D=$(ls -d "$T"/pc/V60_*); n=$(cd "$D" && sha256sum -c SHA256SUMS.txt | grep -c OK)
cmp "$D/last_parti.img" "$T/root2/dev/sdf9" && cmp "$D/modemst1.img" "$T/root2/dev/sdf2"
[ "$n" = 18 ] && grep -q 'Backup finished' "$T/out" && echo "  ok  18 partitions saved to the PC, last_parti from LUN 5" || { cat "$T/out"; exit 1; }
kill $P; adb disconnect >/dev/null; rm -rf "$T/root2" "$T/port"; mkdir -p "$T/root2"
phone sideload
head -c 3000000 /dev/urandom > "$T/rom.zip"
printf '2\n%s\n0\n' "$T/rom.zip" | bash "$T/pc/v60-pc-tool.sh" > "$T/out" 2>&1 || true
sleep 1; cmp "$T/rom.zip" "$T/root2/sideloaded.zip" && echo "  ok  ROM ZIP sideloaded from the PC"
kill $P; adb kill-server
echo "All good"
