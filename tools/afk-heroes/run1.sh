# run1.sh name raw.glb ref.png outdir [rotZ]: stage 1 in Blender, then the photo fit (the height: spec/<name>.json's `height`, else 1.75 m)
BL="$LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe"; H=$(cd "$(dirname "$0")" && pwd)
n=$1; O=$4; HT=$(python -c "import json,sys;print(json.load(open(sys.argv[1])).get('height',1.75))" "$H/spec/$n.json" 2>/dev/null || echo 1.75); mkdir -p "$O"; rm -f "${O:?}/${n:?}_s1.log"
"$BL" -b --factory-startup -P "$(cygpath -w $H/stage1.py)" -- "$(cygpath -w $2)" "$(cygpath -w $3)" "$(cygpath -w $O)" $n ${5:-0} $HT
while [ ! -f "$O/${n}_s1.log" ] || ! grep -q "^done\|Traceback" "$O/${n}_s1.log"; do sleep 3; done
cat "$O/${n}_s1.log" | grep -v "^$" | tail -8
python "$H/fit.py" "$O" $n "$3"
