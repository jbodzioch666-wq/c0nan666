# run2.sh name outdir faces [metal]
BL="$LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe"; H=$(cd "$(dirname "$0")" && pwd)
n=$1; O=$2; rm -f "${O:?}/${n:?}_s2.log"
"$BL" -b --factory-startup -P "$(cygpath -w $H/stage2.py)" -- "$(cygpath -w $O)" $n $3 $4
while [ ! -f "$O/${n}_s2.log" ] || ! grep -q "^done\|Traceback" "$O/${n}_s2.log"; do sleep 3; done
grep -v "^$" "$O/${n}_s2.log" | grep -v "^Fra:\|Info:" | tail -12
