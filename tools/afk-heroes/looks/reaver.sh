# reaver.sh workdir body step ... : the Bloodreaver's other shapes (2026-12-23). Pictures and models first: pictures_reaver.sh. Steps as in body.sh (model, then `set` (setbody.py, set_<body>.json), head low weigh sides lay); `paint` and `mat` are this file's: leather, fur, cloth and metal told by clothmap.py (cloth_<body>.json:
# main leather, trim metal, second fur or dyed cloth, own what keeps its colour, skin). Once: the head, 20000 triangles joined on as a mesh of its own (the user's design), taken out whole:
#   python keephead.py cut ../../../afk/art/heroes/reaver.js h/reaverhead.npz '{"box":[1.36,0.2],"hue":[-20,42],"sat":0.2,"all":1.6,"piece":20000}'                       (its braids lie out on the mantle)
#   python keephead.py cut ../../../afk/art/heroes/orcwork.js h/orchead.npz '{"box":[1.36,0.2],"hue":[-20,42],"sat":0.2,"all":1.6,"piece":20000,"like":"h/reaverhead.npz"}'   (its braids hang down; brought to the reaver's place)
L=$(cd "$(dirname "$0")" && pwd); TW=$(cygpath -m "$L/.."); W=$1; n=$2; shift 2; cd "$W" || exit 1; . "$L/p_$n.sh"
for s in "$@"; do case $s in
paint) echo "== $n paint"; rm -f b/${n}_nrm_mm.png b/${n}_col_pb.png; python "$TW/photobake.py" b $n --bump $bump --tone $tone | grep -E "own|seen|fine|Err"; bash "$L/reaver.sh" "$W" $n mat;;
mat) echo "== $n mat"; python "$TW/looks/clothmap.py" b $n "$(cat "$TW/looks/cloth_$n.json")" || exit 1; [ -f b/${n}_glow.png ] || rm -f b/k/${n}_glow.png
  python "$TW/looks/keephead.py" put b $n "$keep" "$(cat "$TW/looks/put_$n.json")" || exit 1; [ -f "$L/part_$n.json" ] && { python "$TW/looks/addpart.py" b/k $n "$(cat "$TW/looks/part_$n.json")" || exit 1; }
  python "$TW/pack.py" b/k $n "$D" ${quality:+--q $quality}
  python "$TW/mask.py" "$TW/../../afk/art/heroes/$n.js" --pic b/k/${n}_mask.png --vote 0 "${maskopt[@]}" $([ -f b/k/${n}_glow.png ] && echo --glow b/k/${n}_glow.png) --view g/${n}_mask.png | tail -2;;
set) python "$TW/looks/setbody.py" b $n "$(cat "$TW/looks/set_$n.json")";;
*) bash "$L/body.sh" "$W" $n $s;;
esac; done
