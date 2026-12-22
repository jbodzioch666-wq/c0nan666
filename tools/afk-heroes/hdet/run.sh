# run.sh workdir [body ...] : the Wood Elf, Tiefling, Dwarf and Human bodies from their models and pictures to afk/art/heroes/ (2026-12-22; about 4 minutes a body).
# workdir (a C:/... path; ~/Tools/comfy-gen/afk-hdet is one): m/<body>_trellis.glb, m/<body>.png (the picture it was made from); r/<body>_f.png, _b.png and their cut-outs
# (...m.png); o/<body>_sr.png + .txt + m.png and s/<body>.png (headview.py's render of the head and FLUX's painting over it), o/<body>_bL/bR (.png .txt m.png) and s/<body>_bL/bR.png
# (the same for the whole sides). tfwork wears hex's head: make hex first. Written from the steps as they were run by hand; checked by bash -n only.
H=$(cd "$(dirname "$0")" && pwd); T=$H/..; TW=$(cygpath -m "$T"); W=$1; shift; cd "$W" || exit 1; mkdir -p b; BL="$LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe"
bl() { s=$1; l=$2; shift 2; rm -f "$l"; "$BL" -b --factory-startup -P "$(cygpath -w "$H/$s")" -- "$W/b" "$@"; until grep -q "^done\|Traceback" "$l" 2>/dev/null; do sleep 1; done; sleep 1; tail -2 "$l"; }
E_LINE='[[1.15,0.118],[1.25,0.119],[1.35,0.128],[1.4,0.122],[1.45,0.113],[1.48,0.1],[1.5,0.085],[1.53,0.075],[1.55,0.084],[1.6,0.10],[1.65,0.108],[1.7,0.103],[1.75,0.1]]'
S_LINE='[[1.10,0.07],[1.2,0.093],[1.27,0.10],[1.3,0.15],[1.33,0.166],[1.45,0.168],[1.505,0.155],[1.512,0.09],[1.55,0.10],[1.6,0.113],[1.65,0.1165],[1.7,0.107],[1.72,0.095],[1.75,0.085]]'
for n in ${*:-stalker elfwork hex tfwork vow dwork warden base}; do
  case $n in   # HEADZ (the chin), the eyes' height, tone, bump, the profile used above, the sides used below, metal
  stalker) A="1.51 1.627 .7 2 1.46 1.47"; D="a Wood Elf Stalker, dark green and brown leather, a short leather skirt, knee guards, tall boots, two long braids, the hood down";;
  elfwork) A="1.51 1.625 .7 2 1.46 1.47"; D="a Wood Elf in work clothes: a linen shirt, a laced green leather vest, wool trousers, tall boots";;
  hex) A="1.475 1.625 .8 2 1.47 1.47"; D="a Tiefling Hexbinder, a knee-length dark violet wool coat over a charcoal tunic, belts with pouches and bone charms, ram's horns";;
  tfwork) A="1.47 1.614 .8 2 1.44 1.47"; D="a Tiefling in work clothes: a linen shirt, a brown leather vest, wool trousers, boots";;
  vow) A="1.47 1.608 .72 1 1.47 1.40 metal"; D="a Dwarf Vowblade, steel plate with brass trim over a pale blue tabard, a red-brown beard and braids";;
  dwork) A="1.47 1.616 .72 1 1.46 1.40"; D="a Dwarf in work clothes: a linen shirt, a laced brown leather vest, wool trousers, boots";;
  warden) A="1.50 1.632 .72 2 1.51 1.53 metal"; D="a Human Shieldwarden, steel plate over a dark red surcoat";;
  base) A="1.49 1.635 .72 2 1.46 1.47"; D="a Human in work clothes: a linen shirt, a buttoned brown leather vest, dark trousers, boots";;
  esac; set -- $A; hz=$1; eye=$2; tone=$3; bump=$4; zc=$5; top=$6; mt=$7
  bash "$T/run1.sh" $n "$W/m/${n}_trellis.glb" "$W/m/$n.png" "$W/b" | tail -1
  [ $n = stalker ] && bl cut.py b/stalker_cut.log stalker "[{\"line\":$S_LINE,\"x\":0.08,\"z\":[1.1,1.74]}]"; [ $n = elfwork ] && bl cut.py b/elfwork_cut.log elfwork "[{\"line\":$E_LINE,\"x\":0.07,\"z\":[1.13,1.72]}]"   # (TRELLIS's third braid)
  python "$TW/register.py" "$W/b" $n r/${n}_f.png r/${n}_b.png | tail -3
  bx='[]'; [ $n = hex ] && bx='[[0.055,0.11,0.045,0.09,1.555,1.588]]'; bl hollow.py b/${n}_hollow.log $n 220 "$bx"
  if [ $n = tfwork ]; then bl headput.py b/tfwork_put.log tfwork hex -0.0015 0.016 -0.010 '{"cut":[[-0.2,1.455],[-0.09,1.462],[-0.05,1.485],[0.0,1.51],[0.05,1.535],[0.2,1.55]],"over":0.008}'; NOBEND=1 python "$TW/register.py" "$W/b" tfwork r/tfwork_f.png r/tfwork_b.png | tail -2; fi
  python "$TW/hdet/sidepic.py" o/${n}_sr.png s/$n.png r/${n}_s.png; read z0 k tx ty < o/${n}_sr.txt; SIDEONLY=1 python "$TW/register.py" "$W/b" $n r/${n}_f.png r/${n}_b.png r/${n}_s.png $zc $k $tx $ty
  for s in L R; do python "$TW/hdet/bodyside.py" b $n $s o/${n}_b$s.png s/${n}_b$s.png "$(cut -d' ' -f2- o/${n}_b$s.txt)" $top; done
  rm -f b/${n}_*orig* b/${n}_col_s2.png b/${n}_nrm_s2.png; UVSPLIT=1 HEADZ=$hz UVSMOOTH=8 bash "$T/run2.sh" $n "$W/b" 30000 $mt | grep -E "uvsplit|Error|done"; bash "$T/run3.sh" $n "$W/b" | tail -2
  python "$TW/photobake.py" b $n --bump $bump --tone $tone && python "$TW/texfix.py" b $n --eye $eye --photo --normals --nrad 0.012 | tail -1; python "$TW/pack.py" b $n "$D"
done
