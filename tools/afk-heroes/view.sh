# view.sh file.blend obj outprefix views [joints.json] [W H orthoH camZ]
BL="$LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe"; H=$(cd "$(dirname "$0")" && pwd)
rm -f "${3:?}_view.log"; A=(); for x in "${@:5}"; do if [ -e "$x" ]; then A+=("$(cygpath -w "$x")"); else A+=("$x"); fi; done
"$BL" -b --factory-startup -P "$(cygpath -w $H/view.py)" -- "$(cygpath -w $1)" $2 "$(cygpath -w $3)" $4 "${A[@]}"
while [ ! -f "$3_view.log" ] || ! grep -q "^done\|Traceback\|Error" "$3_view.log"; do sleep 2; done; grep -E "Traceback|Error" -A5 "$3_view.log" | head
