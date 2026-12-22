# run.sh : the user's Half-Orc head (afk-user-heads/halforc_sheet.jpg, halforc_back.png) on reaver and orcwork (2026-12-22). Run it in an empty work
# folder; about 12 minutes, 8 GB. Needs ~/Tools/comfy-gen/afk-orc-head: pics/ (the views x3 and FLUX's sharper copies), r/ (cut-outs: matte.py),
# m/head_t_s42_trellis.glb and head_b_s42_trellis.glb (TRELLIS --seed 42 --remesh 1024 --faces 1200000 of pics.py's head_t.png and
# head_b.png), bodies/ (both bodies after orc_hl/run.sh's register.py: _C.npz _V.npy _front.npz _back.npz _fit.json _s1.blend).
O=$(cd "$(dirname "$0")" && pwd); OW=$(cygpath -m "$O"); T=$(cygpath -m "$O/.."); S=~/Tools/comfy-gen/afk-orc-head; H=$(cygpath -m $S)/m/orc_head; W=$(cygpath -m "$PWD"); BL="$LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe"
mkdir -p b b0; cp $S/bodies/* b0/; cp b0/* b/; p() { python "$OW/$1.py" "${@:2}" || exit 1; }; wait_() { until grep -q "^done\|Trace" $1 2>/dev/null; do sleep 1; done; tail -2 $1; }
p fuse front q side back; p nape; p warp; p warpb; p merge; p unify; p paint
rm -f b/lowhead.log; "$BL" -b --factory-startup -P "$(cygpath -w "$O/lowhead.py")" -- "$W" 20000; wait_ b/lowhead.log
fit() { for n in reaver orcwork; do for x in C.npz V.npy s1.blend; do cp b0/${n}_$x b/; done; done
python $T/bust.py b reaver ${H}_reaver.glb '{"at":'"$(python -c "import json;print(json.dumps(json.load(open('b/place.json'))['reaver']))")"',"clear":[[-0.3,1.4],[-0.135,1.4],[-0.125,1.44],[-0.09,1.5],[-0.04,1.56],[0.0,1.585],[0.2,1.7]],"x":0.115,"nearz":1.40,"near":0.004,"dark":0.13,"viewz":1.55}'; python oldneck.py; p oldneck
python $T/bust.py b orcwork ${H}_orcwork.glb '{"at":'"$(python -c "import json;print(json.dumps(json.load(open('b/place.json'))['orcwork']))")"',"clear":[[-0.3,1.4],[-0.09,1.4],[-0.07,1.45],[-0.04,1.51],[0.0,1.54],[0.05,1.565],[0.2,1.6]],"x":0.13,"nearz":1.40,"near":0.003,"keepcol":[[1,1,1,0.035],[0.609,0.259,0.132,0.12]],"keepz":1.6,"skin":[[0.39,0.345,0.265,0.05],1.40,0.1],"viewz":1.55}'; p collar; }
fit; p export; fit   # (once for the bodies' own surface, which the braids are laid on; once with the head as laid)
export UVCHART=60 FACEZ=9 FACES=38000 BUSTF=15000 HEADK=1.9
for x in "reaver 1.415 14 .72" "orcwork 1.425 8 .70"; do set -- $x; n=$1; rm -f b/${n}_bust.log b/${n}_side.npz b/${n}_*orig* b/${n}_col_s2.png b/${n}_nrm_s2.png
"$BL" -b --factory-startup -P "$(cygpath -w "$T/bust.py")" -- "$W/b" $n; wait_ b/${n}_bust.log
HEADZ=$2 UVSMOOTH=$3 BUSTLO=$W/b/${n}_bustlo.npz bash "$T/run2.sh" $n $W/b $FACES; bash "$T/run3.sh" $n $W/b; cp b/${n}_rig.json b/${n}_rig0.json
python "$T/photobake.py" b $n --bump 2.0 --tone $4; p headtex $n .74; p weights $n; done
python "$T/pack.py" b reaver "a Half-Orc Bloodreaver with the user's own head: olive skin, small tusks, dark brown hair in a bun with braids, a charcoal wolf-fur mantle, dark leather jerkin, a kilt of leather strips"
python "$T/pack.py" b orcwork "a Half-Orc in work clothes with the user's own head: a linen shirt, a laced dark leather vest, wool trousers, boots"
p icon
