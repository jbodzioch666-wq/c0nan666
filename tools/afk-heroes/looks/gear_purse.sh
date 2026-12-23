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
  C='"origin":"centre","sizeAxis":"Y","tris":9000,"res":2048,"solid":0.002,"remesh":0.0016,"cage":0.004,"gain":1.0,"smoothAngle":60,"cut":"(y<-0.1+0.06*z)|(z>np.interp(y,[-0.03,0,0.02,0.035],[0.072,0.077,0.09,0.2]))","move":[["x*(1-0.13*np.clip(z/0.05,0,1)*np.clip((0.035-y)/0.07,0,1))","y","z"]]'
  bake p1_helm "{\"len\":0.3,$C}"
  bake p3_helm "{\"len\":0.3,$C}"
  bake p4_helm "{\"len\":0.3,$C}"
  # (the blades' pictures point down)
  for q in p1_dagger:0.4 p1_dirk:0.3 p3_dagger:0.4 p3_dirk:0.3 p4_dagger:0.42 p4_dirk:0.32; do bake ${q%:*} "{\"rot\":[[\"Z\",180]],\"len\":${q#*:},\"sizeAxis\":\"Y\",\"origin\":\"grip\",\"gripf\":0.15,\"tris\":3500,\"res\":1024,\"remesh\":0.0008,\"cage\":0.003}"; done
;;
paint)   # (the coifs: leather, `steel` the main leather; the blades: a grip of its own stuff, the picture on both sides, turned as in the bake)
  P(){ echo "\"paint\":[{\"pic\":\"p/$1.png\",\"mask\":\"p/$1_m.png\",\"on\":\"both\",\"flipy\":true,\"flipx\":true}],\"sides\":true"; }
  IN='["((nx*x+nz*(z-0.0)+ny*(y-0.0))<-0.01)",'
  paint p1_helm "{\"hide\":true,\"warm\":[90,99],\"red\":[90,99],\"steel\":[142,108,72,0.9],\"part\":[$IN[70,48,32],0.15,\"leather\"]],\"relief\":3}" "a close coif of patched light brown leather, open at the throat"
  paint p3_helm "{\"hide\":true,\"warm\":[90,99],\"red\":[90,99],\"steel\":[92,48,42,1.0],\"part\":[$IN[34,26,24],0.15,\"leather\"]],\"relief\":4}" "a close coif of tooled oxblood leather bound with black, a low ridge over the crown"
  paint p4_helm "{\"hide\":true,\"warm\":[8,15],\"red\":[90,99],\"clean\":60,\"steel\":[50,50,56,1.0],\"gold\":[190,152,92,0.7],\"raise\":3,\"part\":[$IN[60,20,44],0.15,\"leather\"]],\"relief\":3}" "a close coif of black leather, pale gold piping fanning back from the brow, a plum lining"
  paint p1_dagger "{$(P p1_dagger_1201),\"force\":[[\"1\",\"steel\"]],\"part\":[[\"y<0.064\",[150,128,96],0.9,\"leather\"],[\"y<-0.044\",[104,72,48],0.9,\"wood\"]],\"rough\":{\"steel\":0.52},\"relief\":1.5}" "a pocketed kitchen knife ground to a point, its grip bound in cord" "" 1024
  paint p1_dirk "{$(P p1_dirk_1250),\"force\":[[\"1\",\"steel\"]],\"part\":[[\"y<0.054\",[146,112,76],1.1,\"leather\"]],\"rough\":{\"steel\":0.5}}" "a short dirk with a grip of stag horn" "" 1024
  paint p3_dagger "{$(P p3_dagger_1322),\"force\":[[\"1\",\"steel\"]],\"part\":[[\"(y<0.036)&(y>-0.046)\",[34,29,28],0.9,\"leather\"]],\"relief\":4}" "a long narrow dagger of dark steel, a corded black grip" "" 1024
  paint p3_dirk "{$(P p3_dirk_1353),\"force\":[[\"1\",\"steel\"]],\"part\":[[\"(y<0.038)&(y>-0.012)\",[34,29,28],0.9,\"leather\"]],\"relief\":3}" "a leaf-bladed throwing dirk with a ring for a pommel" "" 1024
  paint p4_dagger "{$(P p4_dagger_1420),\"warm\":[7,14],\"red\":[90,99],\"clean\":30,\"part\":[[\"(y<0.056)&(y>-0.036)&(B<7)\",[30,28,32],0.9,\"leather\"]],\"gold\":[190,152,92,0.7],\"seam\":[0.2,0.5],\"glow\":[[\"gold\",\"y>0.075\",1]]}" "a slim dagger of dark steel, a gold line down its blade, feathers for a guard, a gold crescent" "" 1024
  paint p4_dirk "{$(P p4_dirk_1452),\"warm\":[7,14],\"red\":[90,99],\"clean\":30,\"part\":[[\"(y<0.072)&(y>-0.024)&(B<7)\",[30,28,32],0.9,\"leather\"]],\"gold\":[190,152,92,0.7],\"seam\":[0.2,0.5],\"glow\":[[\"gold\",\"y>0.095\",1]]}" "a short dirk of dark steel, a gold line down its blade, feathers for a guard" "" 1024
;;
esac
