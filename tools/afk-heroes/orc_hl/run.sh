# run.sh workdir : the four bodies from their raw models and pictures to afk/art/heroes/ (2026-12-21; about 12 minutes).
# workdir (a C:/... path): m/<body>_trellis.glb and m/<body>.png (the model and the picture it was made from), r/<body>_f.png, _b.png,
# r/orc_s.png, r/hl_s.png and each one's cut-out (...m.png, matte.py); r/<body>_tusk.png for the two orcs.
T=$(cd "$(dirname "$0")/.." && pwd); TW=$(cygpath -m "$T"); W=$1; cd "$W" || exit 1; mkdir -p b; BL="$LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe"
for n in reaver orcwork; do cp r/${n}_tusk.png b/; done
for n in reaver orcwork purse hlwork; do bash "$T/run1.sh" $n "$W/m/${n}_trellis.glb" "$W/m/$n.png" "$W/b" | tail -1; done
for n in reaver orcwork purse hlwork; do python "$TW/register.py" "$W/b" $n r/${n}_f.png r/${n}_b.png | tail -3 & done; wait
# the work body's head (the better mesh of the same man) on the Bloodreaver, its shirt collar turned into the mantle's dark lining
rm -f b/reaver_swap.log; "$BL" -b --factory-startup -P "$(cygpath -w "$T/headswap.py")" -- "$W/b" reaver orcwork 0.0035 -0.055 -0.010 \
 '{"plane":[[-0.2,1.41],[-0.14,1.41],[-0.12,1.385],[0.2,1.385]],"clear":[[-0.3,1.4],[-0.108,1.4],[-0.1,1.49],[-0.06,1.535],[-0.04,1.575],[0.06,1.605],[0.2,1.62]],"x":0.12,"pale":0.3,"neck":1.5,"lining":1}'
until grep -q "^done\|Trace" b/reaver_swap.log 2>/dev/null; do sleep 1; done; tail -2 b/reaver_swap.log
NOBEND=1 python "$TW/register.py" "$W/b" reaver r/reaver_f.png r/reaver_b.png | tail -2
side() { SIDEONLY=1 python "$TW/register.py" "$W/b" $1 r/$1_f.png r/$1_b.png r/$2_s.png $3 $4 $5 $6 $7; }
side reaver orc 1.44 2350 798 4131 0.06; side orcwork orc 1.44 2350 670 4155; side purse hl 1.00 3800 630 4600; side hlwork hl 1.00 3800 636 4600
body() {   # name, HEADZ (the chin), UVSMOOTH, the eyes' height, tone, description
  rm -f b/$1_*orig* b/$1_col_s2.png b/$1_nrm_s2.png; HEADZ=$2 UVSMOOTH=$3 bash "$T/run2.sh" $1 "$W/b" 30000 | grep -E "Error|done"; bash "$T/run3.sh" $1 "$W/b" | tail -2
  python "$TW/photobake.py" b $1 --bump 2.0 --tone $5 && python "$TW/texfix.py" b $1 --eye $4 --photo --normals --nrad 0.012 | tail -1; python "$TW/pack.py" b $1 "$6"; }
body reaver 1.43 20 1.585 0.72 "a Half-Orc Bloodreaver, grey-green skin, small tusks, a black hair knot, a charcoal wolf-fur mantle, dark leather jerkin, a kilt of leather strips"
body orcwork 1.446 8 1.593 0.70 "a Half-Orc in work clothes: a linen shirt, a laced dark leather vest, wool trousers, boots"
body purse 0.99 8 1.092 0.62 "a Halfling Cutpurse, a small grown man with short chestnut curls, dark leather jerkin, a grey wool hooded cloak, belt pouches"
body hlwork 0.995 8 1.092 0.62 "a Halfling in work clothes: a linen shirt, a brown wool waistcoat, wool trousers, boots"
