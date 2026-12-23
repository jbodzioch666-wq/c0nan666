# hex.sh workdir body step ... : the Hexbinder's other shapes (2026-12-23). Pictures and models first: pictures_hex.sh. Steps as in body.sh (model head low weigh sides lay); `paint` and `mat` are this file's: cloth, not plate (clothmap.py, cloth_<body>.json), as pyro.sh, without its change of size.
# Once: python looks/hexhead.py ../../afk/art/heroes/hex.js h/hexhead.npz (the user's own head as it is, its glowing eyes too)
L=$(cd "$(dirname "$0")" && pwd); TW=$(cygpath -m "$L/.."); W=$1; n=$2; shift 2; cd "$W" || exit 1; . "$L/p_$n.sh"
for s in "$@"; do case $s in
paint) echo "== $n paint"; rm -f b/${n}_nrm_mm.png b/${n}_col_pb.png; python "$TW/photobake.py" b $n --bump $bump --tone $tone | grep -E "own|seen|fine|Err"; bash "$L/hex.sh" "$W" $n mat;;
mat) echo "== $n mat"; python "$TW/looks/clothmap.py" b $n "$(cat "$TW/looks/cloth_$n.json")" || exit 1; [ $n = hex3 ] && { python "$TW/looks/hex3hem.py" b $n || exit 1; }; rm -f b/k/${n}_glow.png; python "$TW/looks/keephead.py" put b $n "$keep" "$(cat "$TW/looks/put_$n.json")" || exit 1
  [ -f "$TW/looks/ball_$n.json" ] && python "$TW/looks/shoulderball.py" b/k $n "$(cat "$TW/looks/ball_$n.json")"
  python "$TW/pack.py" b/k $n "$D" ${quality:+--q $quality}
  python "$TW/mask.py" "$TW/../../afk/art/heroes/$n.js" --pic b/k/${n}_mask.png --vote 0 $hem $([ -f b/k/${n}_glow.png ] && echo --glow b/k/${n}_glow.png) --view g/${n}_mask.png | tail -2;;
weigh) bash "$L/body.sh" "$W" $n weigh; [ -f "$L/plates_$n.json" ] && python "$TW/looks/plates.py" b $n "$(cat "$TW/looks/plates_$n.json")";;
*) bash "$L/body.sh" "$W" $n $s;;
esac; done
