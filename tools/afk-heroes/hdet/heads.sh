# heads.sh workdir tief|dwarf|human : the heads made apart from their bodies (art round 3, 2026-12-22), after run.sh made the bodies. The steps as they were run by hand; checked by bash -n only.
# workdir: b/ of run.sh; m/tiefq_42.glb, m/tiefb_42.glb (TRELLIS of the Tiefling's three-quarter and back pictures, clothes edited to white), h/tiefling_{f,q,s,b}.png + ...m.png (the user's
# own four views and their cut-outs, enlarged), m/dwarfb_42.glb + h/dwarf_b.png + h/dwarf_bhm.png (the Dwarf's hair from behind: model, picture, the hair's cut-out). Configs: heads/*.json.
H=$(cd "$(dirname "$0")" && pwd); TW=$(cygpath -m "$H/.."); T=$H/..; W=$1; cd "$W" || exit 1; J=$TW/hdet/heads; BL="$LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe"
bl() { s=$1; l=$2; shift 2; rm -f "$l"; "$BL" -b --factory-startup -P "$(cygpath -w "$H/$s")" -- "$W/b" "$@"; until grep -q "^done\|Traceback" "$l" 2>/dev/null; do sleep 1; done; sleep 1; tail -2 "$l"; }
fresh() { rm -f b/$1_*orig* b/$1_col_s2.png b/$1_nrm_s2.png; }
if [ "$2" = tief ]; then
  python "$TW/hdet/headpaint.py" "$J/tief.json"   # (the front model bent to the pictures)
  python "$TW/hdet/headgraft.py" h/tief.npz m/tiefb_42.glb h/tiefg.npz "$(cat "$J/graft_tief.json")"; python "$TW/hdet/solid.py" h/tiefg.npz h/tiefs.npz "$(cat "$J/solid_tief.json")"; python "$TW/hdet/faceshape.py" h/tiefs.npz h/tiefss.npz "$J/shape_tief.json"; python "$TW/hdet/headpaint.py" "$J/tief4.json"
  for n in hex tfwork; do
    [ $n = hex ] && { c=1.487; l=-0.034; x=-0.007; z=1.475; D="a Tiefling Hexbinder, red skin, two tall ridged dark horns, yellow eyes, black hair half tied in a bun, a knee-length dark violet wool coat over a charcoal tunic, belts with pouches and bone charms"; } || { c=1.477; l=-0.018; x=-0.0085; z=1.465; D="a Tiefling in work clothes, red skin, two tall ridged dark horns, yellow eyes, black hair half tied in a bun: a linen shirt, a brown leather vest, wool trousers, boots"; }
    python "$TW/hdet/headout.py" h/tief4.npz m/tiefhead_$n.glb "{\"s\":0.485,\"neck\":[0.005,0.02,0.19],\"z0\":0.25,\"z1\":0.02,\"zh\":0.1,\"hair\":[0.32,1.9],\"cloth\":0.35,\"x\":$x,\"chin\":[0.24,$c],\"lobe\":[0.023,$l]}"   # (its AT line goes into bj_*.json)
    rm -f b/${n}_side.npz; fresh $n; python "$TW/bust.py" b $n m/tiefhead_$n.glb "$(cat "$J/bj_$n.json")"; bl ../bust.py b/${n}_bust.log $n; bl hollow.py b/${n}_hollow.log $n 160 "[]" bust 1500 below; NOBEND=1 python "$TW/register.py" b $n r/${n}_f.png r/${n}_b.png
    UVCHART=60 FACEZ=9 BUSTF=21000 BUSTSKIN=9000 HEADZ=$z UVSMOOTH=10 bash "$T/run2.sh" $n "$W/b" 41000; bash "$T/run3.sh" $n "$W/b"; python "$TW/photobake.py" b $n --bump 2.0 --tone .8; python "$TW/hdet/headmarks.py" b $n h/tief4.npz "$(cat "$J/hm_$n.json")"; python "$TW/pack.py" b $n "$D"
  done
elif [ "$2" = human ]; then   # (h/human0.npz: m/humanq_42.glb turned 42 degrees to face forward, its ears' middle at x 0, chin at z 0.24, crown at 0.80, the white shirt left out)
  python "$TW/hdet/headpaint.py" "$J/human1.json"; python "$TW/hdet/solid.py" h/human1.npz h/humans.npz "$(cat "$J/solid_human.json")"; python "$TW/hdet/faceshape.py" h/humans.npz h/humanss.npz "$J/shape_human.json"; python "$TW/hdet/headpaint.py" "$J/human4.json"
  for n in base warden; do
    [ $n = base ] && { mt=; D="a Human in work clothes, full brown hair swept to the side, a short brown beard, blue-grey eyes: a linen shirt, a buttoned brown leather vest, dark trousers, boots"; } || { mt=metal; D="a Human Shieldwarden, full brown hair swept to the side, a short brown beard, blue-grey eyes: steel plate over a dark red surcoat"; }
    python "$TW/hdet/headout.py" h/human4.npz m/humanhead_$n.glb "$(cat "$J/ho_$n.json")"; rm -f b/${n}_side.npz; fresh $n; python "$TW/bust.py" b $n m/humanhead_$n.glb "$(cat "$J/bj_$n.json")"; bl ../bust.py b/${n}_bust.log $n; bl hollow.py b/${n}_hollow.log $n 160 "[]" bust 1500 below
    NOBEND=1 python "$TW/register.py" b $n r/${n}_f.png r/${n}_b.png; python "$TW/landmarks.py" b $n "$TW/spec/$n.json"
    UVCHART=60 UVSPLIT=1 FACEZ=9 BUSTF=16000 BUSTSKIN=8000 HEADZ=1.49 UVSMOOTH=8 bash "$T/run2.sh" $n "$W/b" $([ $n = warden ] && echo 39000 || echo 38000) $mt; bash "$T/run3.sh" $n "$W/b"; python "$TW/photobake.py" b $n --bump 1.6 --tone .72; python "$TW/hdet/headmarks.py" b $n h/human4.npz "$(cat "$J/hm_$n.json")"; python "$TW/pack.py" b $n "$D"
  done
else
  python "$TW/hdet/headpaint.py" "$J/dwarf.json"; python "$TW/hdet/solid.py" h/dwarfhair.npz h/dwarfhairs.npz '{"r":0.028,"R":0.05,"deep":0.008}'; python "$TW/hdet/headpaint.py" "$J/dwarf2.json"   # (a wide ball: TRELLIS makes loose locks as thin snakes)
  for n in vow dwork; do
    [ $n = vow ] && { e=1.608; mt=metal; D="a Dwarf Vowblade, steel plate with brass trim over a pale blue tabard, a red-brown beard and braids, long wavy hair"; } || { e=1.616; mt=; D="a Dwarf in work clothes: a linen shirt, a laced brown leather vest, wool trousers, boots, long wavy red-brown hair"; }
    fresh $n; python "$TW/hdet/hairback.py" b $n h/dwarfhair2.npz "$(cat "$J/dwj.json")"; bl ../bust.py b/${n}_bust.log $n; bl hollow.py b/${n}_hollow.log $n 160 "[]" bust 1200
    UVCHART=60 UVSPLIT=1 BUSTF=14000 HEADZ=1.47 UVSMOOTH=8 bash "$T/run2.sh" $n "$W/b" 42000 $mt; bash "$T/run3.sh" $n "$W/b"; python "$TW/photobake.py" b $n --bump 1.0 --tone .72; python "$TW/texfix.py" b $n --eye $e --photo --normals --nrad 0.012; python "$TW/hdet/loosehair.py" b $n; python "$TW/hdet/hairseam.py" b $n "$(cat "$J/seam_$n.json")"; python "$TW/pack.py" b $n "$D"
  done
fi
