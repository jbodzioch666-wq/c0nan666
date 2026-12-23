# gear_stalker.sh workdir step n ... : the Stalker's gear of her shapes n (1 3 4), after models_stalker.sh. workdir/gear: r/ pictures and cut-outs, m/ models, h/ views, g/ bakes.
#   paint n   every point of cloak, raised and lowered hood painted from the pictures (paintglb.py), cut apart (cloakart.py)        no lock
#   strap n   the quiver's strap cut from its flat picture                                                                        no lock
#   low n     made small and baked (Blender: under heavy.sh)
#   fin n     finished, packed, masked                                                                                              no lock
W=$1; T=$(cygpath -m "$(cd "$(dirname "$0")/.." && pwd)"); cd "$W/gear" || exit 1; W=$(cygpath -m "$PWD"); shift; st=$1; shift; N=$T/stalker_new; H=$T/../../afk/art/heroes; mkdir -p h g m; BL="$LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe"
for n in "$@"; do . "$T/looks/g_stalker$n.sh"; case $st in
strap) python $N/strap.py p/sk_${STRAP[0]}.png ${STRAP[@]:1:4} 0 $H/stalker${n}_strap.js stalker${n}_strap "$DS"; rm strap.png; python $T/mask.py $H/stalker${n}_strap.js "${MS[@]}" | tail -1;;
paint) echo '{"yaw":0,"match":0,"views":[{"pic":"r/cloak'$n'f.png","mask":"r/cloak'$n'fm.png","yaw":0,"lo":0.1,"hi":0.45,"edge":3.5},{"pic":"r/cloak'$n'b.png","mask":"r/cloak'$n'bm.png","yaw":180,"lo":0.1,"hi":0.45,"edge":3.5}]}' > h/cloak$n.json
  echo '{"yaw":0,"match":0,"views":[{"pic":"r/hood'$n'b.png","mask":"r/hood'$n'bm.png","yaw":180,"lo":0.1,"hi":0.45,"edge":2}]}' > h/hood$n.json
  for x in cloak hood; do python $N/paintglb.py m/$x$n.glb m/$x${n}_p.glb h/$x$n.json h/$x$n.jpg | tail -2; done; python $N/cloakart.py cut m/cloak${n}_p.glb m/hood${n}_p.glb g stalker$n "$CUT";;
low) for x in cloak hood_up hood_down; do f=3600; r=1024; [ $x = cloak ] && f=${FACES:-11000} && r=2048; echo '{"faces":['$f'],"calm":[2],"uv":[1.0],"smooth":8,"chart":30,"res":'$r',"cage":0.006,"ray":0.025,"gap":0.002,"gear":1}' > h/low_stalker${n}_$x.json; l=g/stalker${n}_${x}_low.log; rm -f $l g/stalker${n}_${x}_*_raw.*
  "$BL" -b --factory-startup -P "$(cygpath -w $N/low.py)" -- $W/g stalker${n}_$x $W/h/low_stalker${n}_$x.json; until grep -q "^done\|Traceback" $l 2>/dev/null; do sleep 1; done; sleep 2; grep "faces\|Trace\|Error" $l | tail -3; done;;
fin) p=stalker$n; v='"views":{"pkl":"m/cloak'$n'_p_views.pkl","s":1.41,"o":[0,0.262,-0.008]}'
  python $N/gearfin.py g ${p}_cloak "{$CLOAK,$v}"; python $N/cloakart.py pack g ${p}_cloak "$DC" 1536 1024; python $T/mask.py $H/${p}_cloak.js "${MC[@]}" --hem 0.05 --view g/${p}_cloak_mask.png | tail -1
  python $N/gearfin.py g ${p}_hood_up "{$HOOD,$v}"; python $N/cloakart.py pack g ${p}_hood_up "the cloak's hood, raised: $DH" 768 768
  python $N/gearfin.py g ${p}_hood_down "{$HOOD,"'"views":{"pkl":"m/hood'$n'_p_views.pkl","s":0.7,"o":[0,0.40,0.035]}}'; python $N/cloakart.py pack g ${p}_hood_down "the cloak's hood, thrown back: $DH" 768 768
  for x in up down; do python $T/mask.py $H/${p}_hood_$x.js "${MH[@]}" --hem 0.05 --view g/${p}_hood_${x}_mask.png | tail -1; done;;
esac; done
