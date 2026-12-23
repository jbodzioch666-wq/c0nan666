# The Cutpurse's gear for three looks (purse1 Pickpocket, purse3, purse4): coif, dagger, dirk, from the picture to afk/art/heroes/<name>.js; as gear_vow.sh.
#   bash gear_purse.sh mattes | models | bake | paint [names]      work folder $WG (p pictures: pics_purse.sh, m models, g bakes); mattes, models: ComfyUI must run; bake: Blender; all three under heavy.sh
H=$(cd "$(dirname "$0")" && pwd); export WG=${WG:-$HOME/Tools/comfy-gen/afk-looks2/purse/gear}; cd "$WG" || exit 1; mkdir -p p m g
what=$1; shift; W="$*"; on(){ [ -z "$W" ] || [[ " $W " == *" $1 "* ]]; }
model(){ on $1 || return 0; cp $2 m/$1.png; python ~/Tools/comfy-gen/afk-headwear/to3d_up.py m/$1.png --trellis --up 1024 --remesh 1024 --faces ${4:-800000} --seed ${3:-42} --out m | tail -1; mv m/$1_trellis.glb m/$1.glb; }
bake(){ on $1 || return 0; echo "== $1"; bash "$H/../rungear.sh" m/$1.glb g purse${1#p} "$2"; }
paint(){ on $1 || return 0; n=purse${1#p}; python "$H/finish.py" g $n "$2" && python "$H/../packgear.py" g $n "$3" --col ${5:-2048} --mr 512 $6 | tail -1; }
case $what in
mattes) bash "$H/mattes.sh" p/p1_helm_1102.png p/p3_helm_1300.png p/p4_helm_1403.png p/p1_dagger_1201.png p/p1_dirk_1250.png p/p3_dagger_1322.png p/p3_dirk_1353.png p/p4_dagger_1420.png p/p4_dirk_1452.png;;
models)
  model p1_helm p/p1_helm_1102.png
  model p3_helm p/p3_helm_1300.png
  model p4_helm p/p4_helm_1403.png
  model p1_dagger p/p1_dagger_1201.png 42 400000
  model p1_dirk p/p1_dirk_1250.png 42 400000
  model p3_dagger p/p3_dagger_1322.png 42 400000
  model p3_dirk p/p3_dirk_1353.png 42 400000
  model p4_dagger p/p4_dagger_1420.png 42 400000
  model p4_dirk p/p4_dirk_1452.png 42 400000
;;
bake)   # (the coifs keep the present coif's cut - the throat open, the nape down to a slant - and so its fit)
  C='"origin":"centre","sizeAxis":"Y","tris":9000,"res":2048,"solid":0.002,"remesh":0.0016,"cage":0.004,"gain":1.0,"smoothAngle":60,"cut":"(y<-0.1+0.06*z)|((y<0.0)&(z>0.072))"'
  bake p1_helm "{\"len\":0.3,$C}"
  bake p3_helm "{\"len\":0.3,$C}"
  bake p4_helm "{\"len\":0.3,$C}"
  # (the blades' pictures point down)
  for q in p1_dagger:0.4 p1_dirk:0.3 p3_dagger:0.4 p3_dirk:0.3 p4_dagger:0.42 p4_dirk:0.32; do bake ${q%:*} "{\"rot\":[[\"Z\",180]],\"len\":${q#*:},\"sizeAxis\":\"Y\",\"origin\":\"grip\",\"gripf\":0.15,\"tris\":3500,\"res\":1024,\"remesh\":0.0008,\"cage\":0.003}"; done
;;
esac
