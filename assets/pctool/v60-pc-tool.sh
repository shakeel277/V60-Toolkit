#!/bin/bash
# V60 Toolkit for Linux and macOS. Needs adb and fastboot (Android platform-tools).
cd "$(dirname "$0")" || exit 1
PATH="$PWD:$PWD/platform-tools:$PATH"
command -v adb >/dev/null || { echo "adb was not found. Put the platform-tools folder next to this file."; exit 1; }
sum() { if command -v sha256sum >/dev/null; then sha256sum; else shasum -a 256; fi | cut -c1-64; }

connect() {
  STATE=$(adb get-state 2>/dev/null)
  case "$STATE" in device|recovery) ;; *) echo "No phone with USB debugging was found (state: ${STATE:-none})."; return 1 ;; esac
  SU=; TMP=/data/local/tmp
  if [ "$(adb shell id -u </dev/null | tr -d '\r\n')" != 0 ]; then
    SU=1
    [ "$(adb shell "su -c 'id -u'" </dev/null | tr -d '\r\n')" = 0 ] || { echo "The phone did not give root. Allow root for Shell, or start a custom recovery with ADB on."; return 1; }
  fi
  adb shell "[ -d $TMP ]" </dev/null || TMP=/tmp
  adb push v60-phone.sh $TMP/v60-phone.sh >/dev/null || return 1
}
# The commands below never contain single quotes, so this quoting is enough.
text() { if [ -n "$SU" ]; then adb shell "su -c '$1'" </dev/null; else adb shell "$1" </dev/null; fi | tr -d '\r'; }
raw() { if [ -n "$SU" ]; then adb exec-out "su -c '$1'" </dev/null; else adb exec-out "$1" </dev/null; fi; }

save() { # name device size folder
  local try here there
  for try in 1 2; do
    there=$(text "dd if=/dev/block/$2 bs=1048576 2>/dev/null | sha256sum" | cut -c1-64)
    raw "dd if=/dev/block/$2 bs=1048576 2>/dev/null" > "$4/$1.img"
    here=$(sum < "$4/$1.img")
    if [ "$(wc -c < "$4/$1.img" | tr -d ' ')" = "$3" ] && [ "$here" = "$there" ]; then
      echo "$here  $1.img" >> "$4/SHA256SUMS.txt"; echo "  saved   $1"; return 0
    fi
  done
  mv "$4/$1.img" "$4/$1.BAD.img"; echo "  FAILED  $1"; return 1
}

backup() {
  connect || return
  local d="V60_$(date +%Y-%m-%d_%H-%M-%S)" n b s bad=0
  mkdir -p "$d"
  while IFS='|' read -r n b s <&3; do
    [ -n "$n" ] || continue
    if [ "$n" = missing ]; then echo "  not on this phone: $b"; continue; fi
    save "$n" "$b" "$s" "$d" || bad=1
  done 3< <(text "sh $TMP/v60-phone.sh list")
  [ $bad = 0 ] && echo "Backup finished: $PWD/$d" || echo "Some partitions failed. Do not rely on this backup for them: $PWD/$d"
  echo "Keep it private: it holds this phone's IMEI data."
}

restart() {
  echo " 1 System   2 Recovery   3 Sideload   4 Bootloader (fastboot)   5 Fastbootd"
  read -r -p "Choose: " c
  case $c in 1) adb reboot ;; 2) adb reboot recovery ;; 3) adb reboot sideload ;; 4) adb reboot bootloader ;; 5) adb reboot fastboot ;; esac
}

sideload() {
  read -r -p "ROM ZIP file: " f; f=${f%\"}; f=${f#\"}
  [ -f "$f" ] || { echo "File not found."; return; }
  if [ "$(adb get-state 2>/dev/null)" != sideload ]; then
    echo "Restarting to sideload. If the phone stops at the recovery menu, choose Apply update, then Apply from ADB."
    adb reboot sideload 2>/dev/null; adb wait-for-sideload
  fi
  adb sideload "$f"
}

flashboot() {
  read -r -p "boot.img file: " f; f=${f%\"}; f=${f#\"}
  [ "$(head -c 8 "$f" 2>/dev/null)" = 'ANDROID!' ] || { echo "This is not an Android boot image."; return; }
  if connect; then
    slot=$(text "getprop ro.boot.slot_suffix"); part="boot$slot"
    d="boot-backup_$(date +%Y-%m-%d_%H-%M-%S)"; mkdir -p "$d"
    IFS='|' read -r n b s < <(text "sh $TMP/v60-phone.sh one $part")
    [ -n "$b" ] && save "$n" "$b" "$s" "$d" || { echo "The backup failed, so nothing was flashed."; return; }
    echo "Old $part saved in $PWD/$d"
    adb reboot bootloader
  else
    read -r -p "No backup is possible now. Flash without one? Type yes: " y; [ "$y" = yes ] || return
    slot=$(fastboot getvar current-slot 2>&1 | sed -n 's/^current-slot: *_*//p' | tr -d '\r'); part="boot${slot:+_$slot}"
  fi
  echo "Waiting for fastboot..."
  fastboot flash "$part" "$f" && fastboot reboot
}

while true; do
  echo
  echo "V60 Toolkit for PC, by Dark - www.lgv60.dev"
  echo " 1  Back up the 18 partitions to this PC"
  echo " 2  Flash a ROM ZIP (sideload)"
  echo " 3  Flash a boot image, with a backup first"
  echo " 4  Restart the phone"
  echo " 5  Show connected phones"
  echo " 0  Exit"
  read -r -p "Choose: " c || exit 0
  case $c in 1) backup ;; 2) sideload ;; 3) flashboot ;; 4) restart ;; 5) adb devices -l; fastboot devices ;; 0) exit 0 ;; esac
done
