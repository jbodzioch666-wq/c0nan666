# pyro.sh workdir body step ... : the Pyromancer's other shapes (2026-12-23). Pictures and models first: pictures_pyro.sh. Steps as in body.sh (model head low paint mat sides lay); `paint` and `mat` are this file's: cloth, not plate (clothmap.py, cloth_<body>.json).
# The Gnome is 1.085 m. Everything is made at a man's 1.75 m (the shorn model 1.726: his hair is not on it) and brought down by 0.62 just before it is packed (resize.py).
# Once: python looks/gnomehead.py ../../afk/art/heroes/pyro.js h/gnomehead.npz; python looks/resize.py h/gnomehead.npz h/gnome175.npz 1.612903
L=$(cd "$(dirname "$0")" && pwd); TW=$(cygpath -m "$L/.."); W=$1; n=$2; shift 2; cd "$W" || exit 1; . "$L/p_$n.sh"
for s in "$@"; do case $s in
paint) echo "== $n paint"; rm -f b/${n}_nrm_mm.png b/${n}_col_pb.png; python "$TW/photobake.py" b $n --bump $bump --tone $tone | grep -E "own|seen|fine|Err"; bash "$L/pyro.sh" "$W" $n mat;;
mat) echo "== $n mat"; [ -f "$L/hands_$n.json" ] && python "$TW/looks/handswap.py" b $n "$(cat "$TW/looks/hands_$n.json")" joints; python "$TW/looks/clothmap.py" b $n "$(cat "$TW/looks/cloth_$n.json")" || exit 1; python "$TW/looks/keephead.py" put b $n "$keep" "$(cat "$TW/looks/put_$n.json")" || exit 1; [ -f b/${n}_glow.png ] || rm -f b/k/${n}_glow.png
  [ -f "$L/still_$n.json" ] && python "$TW/looks/stillback.py" b/k $n "$(cat "$TW/looks/still_$n.json")"
  python "$TW/looks/resize.py" b/k $n 0.62; python "$TW/pack.py" b/k $n "$D" --height 1.085 ${quality:+--q $quality}
  python "$TW/mask.py" "$TW/../../afk/art/heroes/$n.js" --pic b/k/${n}_mask.png --vote 0 $hem $([ -f b/k/${n}_glow.png ] && echo --glow b/k/${n}_glow.png) --view g/${n}_mask.png | tail -2
  [ -f "$L/lum_$n.json" ] && python - "$TW/../../afk/art/heroes/$n.js" "$TW/looks/lum_$n.json" <<'PY'
import sys, re, json   # (tex.lum times these: below 1 the finish's colour comes out lighter: black velvet whose folds are to be seen)
s = open(sys.argv[1], newline='').read(); k = json.load(open(sys.argv[2])); f = lambda m: '"lum":' + json.dumps([round(a * b, 4) for a, b in zip(json.loads(m[1]), k)], separators=(',', ':')); s, c = re.subn(r'"lum":(\[[^\]]*\])', f, s); open(sys.argv[1], 'w', newline='').write(s); print('lum x', k, c)
PY
  ;;
hands) echo "== $n hands"; python "$TW/looks/handswap.py" b $n "$(cat "$TW/looks/hands_$n.json")" || exit 1; rm -f b/${n}_hs.log; "$LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe" -b --factory-startup -P "$(cygpath -w "$L/handswap.py")" -- "$W/b" $n; for i in $(seq 90); do grep -q "^done\|Traceback" b/${n}_hs.log 2>/dev/null && break; sleep 1; done; sleep 1; grep -v "Info" b/${n}_hs.log | tail -4;;   # (between model and head: a body whose hands came out a finger short)
*) bash "$L/body.sh" "$W" $n $s;;
esac; done
