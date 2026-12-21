# run3.sh name outdir : the joints (landmarks.py with spec/<name>.json), then stage 3 in Blender
BL="$LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe"; H=$(cd "$(dirname "$0")" && pwd)
n=$1; O=$2; python "$H/landmarks.py" "$O" $n "$H/spec/$n.json" > /dev/null; rm -f "${O:?}/${n:?}_s3.log"
"$BL" -b --factory-startup -P "$(cygpath -w $H/stage3.py)" -- "$(cygpath -w $O)" $n
T0=$SECONDS; while [ ! -f "$O/${n}_s3.log" ] || ! grep -q "^done\|Traceback" "$O/${n}_s3.log"; do sleep 3; [ $((SECONDS-T0)) -gt 900 ] && { echo TIMEOUT; break; }; done
grep -v "^$" "$O/${n}_s3.log" | grep -v "^Fra:\|Info:\|Deprecat\|use_nodes" | tail -8
