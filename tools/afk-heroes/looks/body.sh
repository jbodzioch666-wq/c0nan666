# body.sh workdir body step ... : a class's other shapes (first the Shieldwarden's, 2026-12-22; the Vowblade's 2026-12-23). Steps in order:
#   model   the TRELLIS model stood up, bent to its front picture, its hidden inside taken out
#   head    the Human's finished head (h/human4.npz, m/humanhead_warden.glb: heads.sh human) on it, the pictures laid on again
#   low     the emblems cut out of the pictures and the model laid flat under them (emblem.py), decimated, unwrapped, baked, weighted (Blender)
#   weigh   only low's last part, from stage 3's own weights (no Blender): hang.py, strayarm.py, finger.py, shorttip.py, then the hands' reading; `mat` after it packs it
#   paint   colours from the pictures, materials and masks (matmap.py), packed, tex.mask / lum / glow (mask.py)
#   mat     only paint's second half: matmap.py, pack, mask
#   sides   o/<body>_bL|bR.png: the finished model from its sides, for FLUX to paint over (pictures.sh sides)
#   lay     FLUX's side pictures s/<body>_bL|bR.png laid on; then `paint` again
# workdir (~/Tools/comfy-gen/afk-warden-grand/body is one): m/<body>_<seed>.glb and <body>.png, r/<body>_f.png _b.png and cut-outs (...m.png). Pictures, seeds, picks: pictures.sh.
# A body's own numbers and parameters: p_<body>.sh (with `keep=<head.npz>` the finished head of the class's present body is put on as it is - keephead.py, off_<body>.json, put_<body>.json - instead of a bust), and what there is of
<<<<<<< HEAD
# emb_ hang_ tip_ col_ press_ mat_<body>.json. A picture m/<body>.png, the model's; spec/<body>.json the joints.
=======
# emb_ hang_ stray_ finger_ tip_ col_ press_ mat_<body>.json. A picture m/<body>.png, the model's; spec/<body>.json the joints.
>>>>>>> looks2-vow
# WRAP: a command put before every Blender step (a lock).
L=$(cd "$(dirname "$0")" && pwd); T=$(cd "$L/.." && pwd); TW=$(cygpath -m "$T"); W=$1; n=$2; shift 2; cd "$W" || exit 1; mkdir -p b g; BL="$LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe"
bl() { local s=$1 l=$2; shift 2; rm -f "$l"; "$BL" -b --factory-startup -P "$(cygpath -w "$T/$s")" -- "$W/b" "$@"; until grep -q "^done\|Traceback" "$l" 2>/dev/null; do sleep 1; done; sleep 1; grep -v "Info\|^$\|Fra:" "$l" | tail -4; }
. "$L/p_$n.sh"   # this body's numbers
seed=${SEED:-$seed}; tris=${TRIS:-$tris}
for step in "$@"; do echo "== $n $step"; case $step in
model) rm -f b/${n}_*; $WRAP bash "$T/run1.sh" $n "$W/m/${n}_$seed.glb" "$W/m/$n.png" "$W/b" | tail -2; python "$TW/register.py" "$W/b" $n r/${n}_f.png r/${n}_b.png | tail -3; $WRAP bl hdet/hollow.py b/${n}_hollow.log $n 220 "[]"; for s in _s1.blend _V.npy _C.npz _fit.json; do cp b/$n$s b/$n$s.prebust; done;;
head) if [ -n "$keep" ]; then   # (no bust: only the body's own head goes, the finished one comes in `mat`)
    rm -f b/${n}_V_emb.npy b/${n}_emb?.npz b/${n}_side.npz b/${n}_body[LR].npz; for s in _s1.blend _V.npy _C.npz _fit.json; do cp b/$n$s.prebust b/$n$s; done; [ -f "$TW/looks/press_$n.json" ] && python "$TW/looks/press.py" b $n "$(cat "$TW/looks/press_$n.json")"
    NOBEND=1 python "$TW/register.py" b $n r/${n}_f.png r/${n}_b.png | tail -2   # (with the picture's own head still on: without it the pictures slide)
    python "$TW/looks/headoff.py" b $n "$(cat "$TW/looks/off_$n.json")"; [ -n "$LOOK" ] && exit
    $WRAP bl looks/headoff.py b/${n}_off.log $n; python "$TW/landmarks.py" b $n "$TW/spec/$n.json" > /dev/null; continue; fi
  rm -f b/${n}_V_emb.npy b/${n}_emb?.npz; for s in _s1.blend _V.npy _C.npz _fit.json; do cp b/$n$s.prebust b/$n$s; done; rm -f b/${n}_side.npz b/${n}_*orig* b/${n}_col_s2.png b/${n}_nrm_s2.png; [ -f "$TW/looks/col_$n.json" ] && python "$TW/looks/collar.py" b $n "$(cat "$TW/looks/col_$n.json")"; [ -f "$TW/looks/press_$n.json" ] && python "$TW/looks/press.py" b $n "$(cat "$TW/looks/press_$n.json")"; python "$TW/bust.py" b $n m/humanhead_warden.glb "$(cat "$TW/looks/bj_$n.json")"; [ -n "$LOOK" ] && exit
  $WRAP bl bust.py b/${n}_bust.log $n; $WRAP bl hdet/hollow.py b/${n}_hollow.log $n 160 "[]" bust 1500 below; NOBEND=1 python "$TW/register.py" b $n r/${n}_f.png r/${n}_b.png | tail -2; python "$TW/landmarks.py" b $n "$TW/spec/$n.json" > /dev/null;;
low) rm -f b/${n}_*orig* b/${n}_col_s2.png b/${n}_nrm_s2.png b/${n}_col_pb.png b/${n}_nrm_mm.png;
  [ -f b/${n}_V_emb.npy ] && cp b/${n}_V_emb.npy b/${n}_V.npy; [ -f "$TW/looks/emb_$n.json" ] && python "$TW/looks/emblem.py" b $n "$(cat "$TW/looks/emb_$n.json")"
<<<<<<< HEAD
  export UVCHART=60 UVSPLIT=1 FACEZ=9 BUSTF=$bf BUSTSKIN=7000 HEADZ=$hz UVSMOOTH=8 UVRELAX=60; [ -n "$keep" ] && export HEADZ=2.5 KEEPHEAD="$W/$keep" KEEPSHARE=${share:-0.32}; $WRAP bash "$T/run2.sh" $n "$W/b" $tris metal | grep -E "Error|done|bust|charts|unwrap|relaxed"; $WRAP bash "$T/run3.sh" $n "$W/b" | tail -4
  [ -f "$TW/looks/hang_$n.json" ] && python "$TW/looks/hang.py" b $n "$(cat "$TW/looks/hang_$n.json")"
  [ -n "$keep" ] && python "$TW/looks/strayarm.py" b $n
  [ -f "$TW/looks/tip_$n.json" ] && python "$TW/looks/shorttip.py" b $n "$(cat "$TW/looks/tip_$n.json")"
  node "$TW/looks/handcheck.js" b $n | grep labels;;
paint) rm -f b/${n}_nrm_mm.png b/${n}_col_pb.png; python "$TW/photobake.py" b $n --bump $bump --tone $tone | grep -E "own|seen|bust|fine|Err"; [ -z "$keep" ] && python "$TW/hdet/headmarks.py" b $n h/human4.npz "$(cat "$TW/looks/hm_$n.json")"; bash "$L/body.sh" "$W" $n mat;;
mat) python "$TW/looks/matmap.py" b $n "$(cat "$TW/looks/mat_$n.json")"; B=b; [ -n "$keep" ] && { B=b/k; python "$TW/looks/keephead.py" put b $n "$keep" "$(cat "$TW/looks/put_$n.json" 2>/dev/null || echo {})" || exit 1; }; python "$TW/pack.py" $B $n "$D"
=======
  export UVCHART=60 UVSPLIT=1 FACEZ=9 BUSTF=$bf BUSTSKIN=7000 HEADZ=$hz UVSMOOTH=8 UVRELAX=60; [ -n "$keep" ] && export HEADZ=2.5 KEEPHEAD="$W/$keep" KEEPSHARE=${share:-0.32}; $WRAP bash "$T/run2.sh" $n "$W/b" $tris metal | grep -E "Error|done|bust|charts|unwrap|relaxed"; $WRAP bash "$T/run3.sh" $n "$W/b" | tail -4; cp b/${n}_rig.json b/${n}_rig_s3.json; bash "$L/body.sh" "$W" $n weigh;;
weigh) cp b/${n}_rig_s3.json b/${n}_rig.json
  [ -f "$TW/looks/hang_$n.json" ] && python "$TW/looks/hang.py" b $n "$(cat "$TW/looks/hang_$n.json")"
  [ -n "$keep" ] && python "$TW/looks/strayarm.py" b $n "$(cat "$TW/looks/stray_$n.json" 2>/dev/null || echo {})"
  [ -f "$TW/looks/finger_$n.json" ] && python "$TW/looks/finger.py" b $n "$(cat "$TW/looks/finger_$n.json")"
  [ -f "$TW/looks/tip_$n.json" ] && python "$TW/looks/shorttip.py" b $n "$(cat "$TW/looks/tip_$n.json")"
  node "$TW/looks/handcheck.js" b $n | grep labels;;
paint) rm -f b/${n}_nrm_mm.png b/${n}_col_pb.png; python "$TW/photobake.py" b $n --bump $bump --tone $tone | grep -E "own|seen|bust|fine|Err"; [ -z "$keep" ] && python "$TW/hdet/headmarks.py" b $n h/human4.npz "$(cat "$TW/looks/hm_$n.json")"; bash "$L/body.sh" "$W" $n mat;;
mat) python "$TW/looks/matmap.py" b $n "$(cat "$TW/looks/mat_$n.json")"; B=b; [ -n "$keep" ] && { B=b/k; python "$TW/looks/keephead.py" put b $n "$keep" "$(cat "$TW/looks/put_$n.json" 2>/dev/null || echo {})" || exit 1; }; python "$TW/pack.py" $B $n "$D" ${quality:+--q $quality}
>>>>>>> looks2-vow
  python "$TW/mask.py" "$TW/../../afk/art/heroes/$n.js" --pic $B/${n}_mask.png --vote 0 $([ -f $B/${n}_glow.png ] && echo --glow $B/${n}_glow.png) --view g/${n}_mask.png | tail -1; python "$TW/looks/bigmask.py" "$TW/../../afk/art/heroes/$n.js" $B/${n}_mask.png;;
sides) for s in L R; do python "$TW/hdet/headview.py" b $n o/${n}_b$s.png body $s | tail -1 > o/${n}_b$s.txt; done;;
lay) for s in L R; do python "$TW/hdet/bodyside.py" b $n $s o/${n}_b$s.png s/${n}_b$s.png "$(cut -d' ' -f2- o/${n}_b$s.txt)" 1.53; done;;
esac; done
