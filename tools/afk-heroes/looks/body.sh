# body.sh workdir warden1|warden3|warden4 step ... : the Shieldwarden's other three shapes (Recruit, Guardian, Champion), 2026-12-22. Steps in order:
#   model   the TRELLIS model stood up, bent to its front picture, its hidden inside taken out
#   head    the Human's finished head (h/human4.npz, m/humanhead_warden.glb: heads.sh human) on it, the pictures laid on again
#   low     the emblems cut out of the pictures and the model laid flat under them (emblem.py), decimated, unwrapped, baked, weighted (Blender)
#   paint   colours from the pictures, materials and masks (matmap.py), packed, tex.mask / lum / glow (mask.py)
#   mat     only paint's second half: matmap.py, pack, mask
#   sides   o/<body>_bL|bR.png: the finished model from its sides, for FLUX to paint over (pictures.sh sides)
#   lay     FLUX's side pictures s/<body>_bL|bR.png laid on; then `paint` again
# workdir (~/Tools/comfy-gen/afk-warden-grand/body is one): m/<body>_<seed>.glb and <body>.png, r/<body>_f.png _b.png and cut-outs (...m.png). Pictures, seeds, picks: pictures.sh.
# WRAP: a command put before every Blender step (a lock).
L=$(cd "$(dirname "$0")" && pwd); T=$(cd "$L/.." && pwd); TW=$(cygpath -m "$T"); W=$1; n=$2; shift 2; cd "$W" || exit 1; mkdir -p b g; BL="$LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe"
bl() { local s=$1 l=$2; shift 2; rm -f "$l"; "$BL" -b --factory-startup -P "$(cygpath -w "$T/$s")" -- "$W/b" "$@"; until grep -q "^done\|Traceback" "$l" 2>/dev/null; do sleep 1; done; sleep 1; grep -v "Info\|^$\|Fra:" "$l" | tail -4; }
case $n in   # the TRELLIS seed, HEADZ (the chin), all triangles, the head's, tone, bump
warden4) seed=7; hz=1.49; tris=42000; bf=13000; tone=.72; bump=1.2; D="a Human Shieldwarden, third shape after the Soldier: the Champion, ridged steel plate with gold borders, a gold flame on breast and back";;
warden3) seed=p42; hz=1.49; tris=42000; bf=13000; tone=.72; bump=1.2; D="a Human Shieldwarden, the Guardian: steel plate with patterned brass borders, a brass tower with a flame, turrets on the shoulders, a crimson skirt";;
warden1) seed=11; hz=1.49; tris=40000; bf=13000; tone=.72; bump=1.6; D="a Human Shieldwarden, the Recruit: a quilted crimson gambeson, a round steel breast disc, small shoulder and knee plates, leather bracers and boots";;
esac
seed=${SEED:-$seed}; tris=${TRIS:-$tris}
for step in "$@"; do echo "== $n $step"; case $step in
model) rm -f b/${n}_*; $WRAP bash "$T/run1.sh" $n "$W/m/${n}_$seed.glb" "$W/m/$n.png" "$W/b" | tail -2; python "$TW/register.py" "$W/b" $n r/${n}_f.png r/${n}_b.png | tail -3; $WRAP bl hdet/hollow.py b/${n}_hollow.log $n 220 "[]"; for s in _s1.blend _V.npy _C.npz _fit.json; do cp b/$n$s b/$n$s.prebust; done;;
head) rm -f b/${n}_V_emb.npy b/${n}_emb?.npz; for s in _s1.blend _V.npy _C.npz _fit.json; do cp b/$n$s.prebust b/$n$s; done; rm -f b/${n}_side.npz b/${n}_*orig* b/${n}_col_s2.png b/${n}_nrm_s2.png; [ -f "$TW/looks/col_$n.json" ] && python "$TW/looks/collar.py" b $n "$(cat "$TW/looks/col_$n.json")"; [ -f "$TW/looks/press_$n.json" ] && python "$TW/looks/press.py" b $n "$(cat "$TW/looks/press_$n.json")"; python "$TW/bust.py" b $n m/humanhead_warden.glb "$(cat "$TW/looks/bj_$n.json")"; [ -n "$LOOK" ] && exit
  $WRAP bl bust.py b/${n}_bust.log $n; $WRAP bl hdet/hollow.py b/${n}_hollow.log $n 160 "[]" bust 1500 below; NOBEND=1 python "$TW/register.py" b $n r/${n}_f.png r/${n}_b.png | tail -2; python "$TW/landmarks.py" b $n "$TW/spec/$n.json" > /dev/null;;
low) rm -f b/${n}_*orig* b/${n}_col_s2.png b/${n}_nrm_s2.png b/${n}_col_pb.png b/${n}_nrm_mm.png;
  [ -f b/${n}_V_emb.npy ] && cp b/${n}_V_emb.npy b/${n}_V.npy; [ -f "$TW/looks/emb_$n.json" ] && python "$TW/looks/emblem.py" b $n "$(cat "$TW/looks/emb_$n.json")"
  export UVCHART=60 UVSPLIT=1 FACEZ=9 BUSTF=$bf BUSTSKIN=7000 HEADZ=$hz UVSMOOTH=8 UVRELAX=60; $WRAP bash "$T/run2.sh" $n "$W/b" $tris metal | grep -E "Error|done|bust|charts|unwrap|relaxed"; $WRAP bash "$T/run3.sh" $n "$W/b" | tail -4
  [ -f "$TW/looks/hang_$n.json" ] && python "$TW/looks/hang.py" b $n "$(cat "$TW/looks/hang_$n.json")"
  [ -f "$TW/looks/tip_$n.json" ] && python "$TW/looks/shorttip.py" b $n "$(cat "$TW/looks/tip_$n.json")"
  true;;
paint) rm -f b/${n}_nrm_mm.png b/${n}_col_pb.png; python "$TW/photobake.py" b $n --bump $bump --tone $tone | grep -E "own|seen|bust|fine|Err"; python "$TW/hdet/headmarks.py" b $n h/human4.npz "$(cat "$TW/looks/hm_$n.json")"; bash "$L/body.sh" "$W" $n mat;;
mat) python "$TW/looks/matmap.py" b $n "$(cat "$TW/looks/mat_$n.json")"; python "$TW/pack.py" b $n "$D"
  python "$TW/mask.py" "$TW/../../afk/art/heroes/$n.js" --pic b/${n}_mask.png --vote 0 $([ -f b/${n}_glow.png ] && echo --glow b/${n}_glow.png) --view g/${n}_mask.png | tail -1; python "$TW/looks/bigmask.py" "$TW/../../afk/art/heroes/$n.js" b/${n}_mask.png;;
sides) for s in L R; do python "$TW/hdet/headview.py" b $n o/${n}_b$s.png body $s | tail -1 > o/${n}_b$s.txt; done;;
lay) for s in L R; do python "$TW/hdet/bodyside.py" b $n $s o/${n}_b$s.png s/${n}_b$s.png "$(cut -d' ' -f2- o/${n}_b$s.txt)" 1.53; done;;
esac; done
