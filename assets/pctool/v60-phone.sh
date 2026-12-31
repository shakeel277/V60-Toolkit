#!/system/bin/sh
# Runs on the phone, as root. Prints one line per partition: file name|block device|size in bytes
# LUN 5 partitions are looked up on LUN 5 only, because other LUNs also have a last_parti.
S=${V60_SYS:-/sys}
MAIN="abl_a abl_b ftm op_a op_b modem_a modem_b sid_a sid_b"
NET="ALIGN_TO_128K_2 modemst1 modemst2 fsg fsc mdm1m9kefs1 mdm1m9kefs2 mdm1m9kefs3 last_parti"
table() {
  for u in $S/class/block/*/uevent; do
    d=${u%/uevent}
    [ -f "$d/partition" ] || continue
    pn=
    while IFS='=' read -r k v; do [ "$k" = PARTNAME ] && pn=$v; done < "$u"
    [ -n "$pn" ] || continue
    read -r sz < "$d/size"
    p=$(readlink -f "$d"); p=${p%/*}
    echo "$pn|${d##*/}|${p##*/}|$((sz * 512))"
  done
}
T=$(table)
disk=$(echo "$T" | while IFS='|' read -r n b k s; do [ "$n" = modemst1 ] && echo "$k"; done)
find1() { # name, disk or empty
  echo "$T" | while IFS='|' read -r n b k s; do
    if [ "$n" = "$1" ] && { [ -z "$2" ] || [ "$k" = "$2" ]; }; then echo "$n|$b|$s"; break; fi
  done
}
case "$1" in
  list)
    for n in $MAIN; do r=$(find1 $n ""); [ -n "$r" ] && echo "$r" || echo "missing|$n|0"; done
    for n in $NET; do r=$(find1 $n "$disk"); [ -n "$r" ] && echo "$r" || echo "missing|$n|0"; done ;;
  one) find1 "$2" "" ;;
  *) echo "use: list | one NAME" ;;
esac
