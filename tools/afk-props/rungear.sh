# rungear.sh raw.glb outdir name 'params json' : propgear.py in Blender, waits for it, shows the log's end
BL="$LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe"; H=$(cd "$(dirname "$0")" && pwd)
O=$2; n=$3; mkdir -p "$O"; O=$(cd "$O" && pwd); rm -f "${O:?}/${n:?}_gear.log"
"$BL" -b --factory-startup -P "$(cygpath -w $H/propgear.py)" -- "$(cygpath -w $1)" "$(cygpath -w $O)" $n "$4"
T0=$SECONDS; while [ ! -f "$O/${n}_gear.log" ] || ! grep -q "^done\|Traceback" "$O/${n}_gear.log"; do sleep 2; [ $((SECONDS-T0)) -gt 1500 ] && { echo TIMEOUT; break; }; done
grep -v "^$" "$O/${n}_gear.log" | grep -v "^Fra:\|Info:\|Deprecat" | tail -12
