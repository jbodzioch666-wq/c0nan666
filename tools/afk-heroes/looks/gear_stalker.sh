# gear_stalker.sh workdir step n ... : the Stalker's gear of her shapes n (1 3 4), after models_stalker.sh. workdir/gear: r/ pictures and cut-outs, m/ models, h/ views, g/ bakes.
#   paint n   every point of cloak, raised and lowered hood painted from the pictures (paintglb.py), cut apart (cloakart.py)        no lock
#   strap n   the quiver's strap cut from its flat picture                                                                        no lock
#   low n     made small and baked (Blender: under heavy.sh)
#   apaint n / abake n (heavy) / afin n   the same for bow, arrow and quiver (ONLY=bow: one of them)
#   fin n     finished, packed, masked                                                                                              no lock
W=$1; T=$(cygpath -m "$(cd "$(dirname "$0")/.." && pwd)"); cd "$W/gear" || exit 1; W=$(cygpath -m "$PWD"); shift; st=$1; shift; N=$T/stalker_new; H=$T/../../afk/art/heroes; mkdir -p h g m; BL="$LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe"
for n in "$@"; do HEM=; . "$T/looks/g_stalker$n.sh"; case $st in
strap) python $N/strap.py p/sk_${STRAP[0]}.png ${STRAP[@]:1:4} 0 $H/stalker${n}_strap.js stalker${n}_strap "$DS"; rm strap.png; python $T/mask.py $H/stalker${n}_strap.js "${MS[@]}" | tail -1;;
paint) echo '{"yaw":0,"match":0,"views":[{"pic":"r/cloak'$n'f.png","mask":"r/cloak'$n'fm.png","yaw":0,"lo":0.1,"hi":0.45,"edge":3.5},{"pic":"r/cloak'$n'b.png","mask":"r/cloak'$n'bm.png","yaw":180,"lo":0.1,"hi":0.45,"edge":3.5}]}' > h/cloak$n.json
  echo '{"yaw":0,"match":0,"views":[{"pic":"r/hood'$n'b.png","mask":"r/hood'$n'bm.png","yaw":180,"lo":0.1,"hi":0.45,"edge":2}]}' > h/hood$n.json
  for x in cloak hood; do python $N/paintglb.py m/$x$n.glb m/$x${n}_p.glb h/$x$n.json h/$x$n.jpg | tail -2; done; python $N/cloakart.py cut m/cloak${n}_p.glb m/hood${n}_p.glb g stalker$n "$CUT";;
low) for x in cloak hood_up hood_down; do f=3600; r=1024; [ $x = cloak ] && f=${FACES:-11000} && r=2048; echo '{"faces":['$f'],"calm":[2],"uv":[1.0],"smooth":8,"chart":30,"res":'$r',"cage":0.006,"ray":0.025,"gap":0.002,"gear":1}' > h/low_stalker${n}_$x.json; l=g/stalker${n}_${x}_low.log; rm -f $l g/stalker${n}_${x}_*_raw.*
  "$BL" -b --factory-startup -P "$(cygpath -w $N/low.py)" -- $W/g stalker${n}_$x $W/h/low_stalker${n}_$x.json; until grep -q "^done\|Traceback" $l 2>/dev/null; do sleep 1; done; sleep 2; grep "faces\|Trace\|Error" $l | tail -3; done;;
apaint) for x in ${ONLY:-bow arrow quiver}; do V='h/'$x$n.json; python - $x $n > $V <<'P'
import sys, json
x, n = sys.argv[1:]; f, m = f'r/{x}{n}f.png', f'r/{x}{n}fm.png'; v = lambda yaw, flip, lo, hi: dict(pic=f, mask=m, yaw=yaw, lo=lo, hi=hi, **({'flip': 1} if flip else {}), **({'edge': 2} if x == 'quiver' else {'field': 1.5}))
turned = x == 'bow' and n in '14'   # (these two TRELLIS turned about: their front shows the picture mirrored)
print(json.dumps({'yaw': 0, 'match': 0, 'views': [v(0, turned, .05, .4), v(180, not turned, .05, .4)] if x == 'bow' else [v(a, 0, .3, .7) for a in ((0, 90, 180, 270) if n == '1' else (0, 180))] if x == 'arrow' else [v(0, 0, .1, .42), v(180, 1, .1, .42)]}))
P
  python $N/paintglb.py m/$x$n.glb m/$x${n}_p.glb $V h/$x$n.jpg | tail -3; done;;
abake) for x in ${ONLY:-bow arrow quiver}; do eval "B=\$B_$x"; bash $T/rungear.sh m/$x${n}_p.glb g stalker${n}_$x "$B" | tail -3; done;;
afin) for x in ${ONLY:-bow arrow quiver}; do f=stalker${n}_$x; python -c "import json,sys; q=json.load(open(sys.argv[1]))[sys.argv[2]]; json.dump(q['p'],open('h/fin_'+sys.argv[2]+'.json','w')); open('h/fin_'+sys.argv[2]+'.txt','w').write(q['what'])" $T/looks/afin_stalker.json $x$n
  python $T/looks/clothgear.py g $f "$(cat h/fin_$x$n.json)" | tail -1; r="--col 1536 --nrm 1024"; [ $x = arrow ] && r="--col 512 --nrm 512 --mr 256"; python $T/packgear.py g $f "$(cat h/fin_$x$n.txt)" $r | tail -1; python $T/mask.py $H/$f.js --pic g/${f}_mask.png | tail -1; done;;
fin) p=stalker$n; v='"views":{"pkl":"m/cloak'$n'_p_views.pkl","s":1.41,"o":[0,0.262,-0.008]}'
  for x in ${ONLY:-cloak hood_up hood_down}; do f=${p}_$x; k=$HOOD; d="the cloak's hood, raised: $DH"; r="768 768"; case $x in cloak) k=$CLOAK; d=$DC; r="1536 1024";; hood_down) d="the cloak's hood, thrown back: $DH"; v='"views":{"pkl":"m/hood'$n'_p_views.pkl","s":0.7,"o":[0,0.40,0.035]}';; esac
    python $N/gearfin.py g $f "{$k,$v}" | tail -1; rm -f g/${f}_*_g.*; python $T/looks/clothgear.py g $f "$(python -c "import json,sys; print(json.dumps(json.load(open(sys.argv[1]))[sys.argv[2]]))" $T/looks/cloaks_stalker.json $x$n)" | tail -1
    python $N/cloakart.py pack g $f "$d" $r $([ $x = cloak ] && echo $HEM) | tail -1; python $T/mask.py $H/$f.js --pic g/${f}_mask.png --hem 0.05 $([ -f g/${f}_glow.png ] && echo --glow g/${f}_glow.png) | tail -1; done;;
esac; done
