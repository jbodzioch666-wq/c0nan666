# The Vowblade's gear for three looks (vow1 Squire, vow3 Oathkeeper, vow4 High Vow), from the picture to afk/art/heroes/<name>.js; as gear.sh.
#   bash gear_vow.sh mattes | models | bake | paint [names]      work folder $WG (p pictures: pics_vow.sh, m models, g bakes); mattes, models: ComfyUI must run; bake: Blender; both under heavy.sh
H=$(cd "$(dirname "$0")" && pwd); export WG=${WG:-$HOME/Tools/comfy-gen/afk-looks2/vow/gear}; cd "$WG" || exit 1; mkdir -p p m g
what=$1; shift; W="$*"; on(){ [ -z "$W" ] || [[ " $W " == *" $1 "* ]]; }
model(){ on $1 || return 0; cp $2 m/$1.png; python ~/Tools/comfy-gen/afk-headwear/to3d_up.py m/$1.png --trellis --up 1024 --remesh 1024 --faces 800000 --seed ${3:-42} --out m; mv m/$1_trellis.glb m/$1.glb; }
bake(){ on $1 || return 0; echo "== $1"; bash "$H/../rungear.sh" m/$1.glb g vow${1#v} "$2"; }
paint(){ on $1 || return 0; n=vow${1#v}; python "$H/finish.py" g $n "$2" && { [ -z "$4" ] || python "$H/crown.py" g $n "$4"; } && python "$H/../packgear.py" g $n "$3" --col ${5:-2048} --mr 512 $6 | tail -1; }
case $what in
mattes)
  bash "$H/mattes.sh" p/v1_hammer_1203.png p/v1_shield_1301.png p/v4_hammer_4203.png p/v4_shield_4300.png p/v3_shieldc_3322.png p/v3_hammerb_3212.png p/v3_helmb_3114.png
  for q in v3_shieldc_3322:v3_shield v3_hammerb_3212:v3_hammer v3_helmb_3114:v3_helm; do python "$H/tint.py" p/${q%:*}.png p/${q#*:}_tinted.png; done
;;
models)
  model v1_helm p/v1_helmb_1112.png
  model v1_hammer p/v1_hammer_1203.png
  model v1_shield p/v1_shield_1301.png
  model v3_helm p/v3_helm_tinted.png
  model v3_hammer p/v3_hammer_tinted.png
  model v3_shield p/v3_shield_tinted.png
  model v4_hammer p/v4_hammer_4203.png
  model v4_shield p/v4_shield_4300.png p/v3_shieldc_3322.png p/v3_hammerb_3212.png p/v3_helmb_3114.png
  for q in v3_shieldc_3322:v3_shield v3_hammerb_3212:v3_hammer v3_helmb_3114:v3_helm; do python "$H/tint.py" p/${q%:*}.png p/${q#*:}_tinted.png; done
;;
bake)
  # (all hammers: the picture's frame, head along X, until packgear turns them: --rot; hafts made slimmer than drawn, for the fist)
  bake v1_helm '{"len":0.17,"origin":"centre","tris":9000,"res":2048,"remesh":0.0011,"solid":0.003,"cut":"(y<-0.0745)&((z<0.1)|(abs(x)>0.03))","move":[["np.where((y<-0.07)&(z>0.1)&(abs(x)<0.03),x*np.interp(y,[-0.086,-0.07],[0.72,1]),x)","np.where((y<-0.07)&(z>0.1)&(abs(x)<0.03),-0.07+(y+0.07)*2.9,y)","np.where((y<-0.07)&(z>0.1)&(abs(x)<0.03),z-(y+0.07)*0.9,z)"]]}'
  bake v1_hammer '{"len":0.7,"origin":"grip","gripf":0.17,"tris":5000,"res":2048,"cage":0.006,"remesh":0.0011,"move":[["x*np.interp(y,[0.44,0.47],[0.62,1.12])","y","z*np.interp(y,[0.44,0.47],[0.62,1.12])"]]}'
  bake v1_shield '{"len":0.66,"origin":"centre","tris":7000,"res":2048,"remesh":0.0015}'
  bake v4_shield '{"len":0.68,"origin":"centre","tris":10000,"res":2048,"remesh":0.0015}'
;;
paint)
  paint v1_helm '{"force":[["1","steel"]],"part":[["((nx*x+nz*z)<-0.01)&(y<0.05)",[62,45,34],0.4,"leather"]],"wear":[0.5,0.03],"steel":[150,152,156,1.0],"relief":4,"rough":{"steel":0.5}}' "a squire's plain iron cap: hammered plates under riveted straps, a brow band, a short nose bar"
  paint v1_hammer '{"paint":[{"pic":"p/v1_hammer_1203.png","mask":"p/v1_hammer_1203_m.png","on":"both"}],"sides":true,"force":[["1","steel"]],"part":[["(y>0.5)&(np.hypot(x,z)<0.035)&(y<0.5765)",[92,68,44],0.5,"wood"],["(y>-0.05)&(y<0.468)",[150,116,78],0.9,"wood"],["(y>-0.03)&(y<0.135)",[88,56,38],0.9,"leather"]],"wear":[0.5,0.03],"rough":{"steel":0.55}}' "a crude smith's war hammer: a block of black iron on an ash haft with a leather wrap" '[["(y>0.46)&(r>0.03)",[0,0.52,0],5]]' 2048 --rot=Y,-90
  paint v1_shield '{"paint":[{"pic":"p/v1_shield_1301.png","mask":"p/v1_shield_1301_m.png","on":"front"}],"sides":true,"rest":[["1","wood"]],"force":[["(np.hypot(x,y)>0.294)|((np.hypot(x,y)<0.06)&(nz>0))","steel"],["(np.hypot(x,y)<0.294)&(nz>0)&(np.hypot(x,y)>0.06)&(B<-3)","cloth"]],"part":[["(np.hypot(x,y)<0.285)&(nz>0)&(np.hypot(x,y)>0.06)&(B>=-3)&(B<17)&(L>66)",[206,198,178],0.9,"wood"]],"bulge":[1.2,1.0,0.08],"cloth":[128,158,182,0.8],"blur":0.03,"rough":{"steel":0.52}}' "a small round shield of planks in faded pale blue paint with a worn white star, an iron boss and rim"
  paint v4_shield '{"paint":[{"pic":"p/v4_shield_4300.png","mask":"p/v4_shield_4300_m.png","on":"front"}],"sides":true,"kinds":"model","red":[90,99],"bulge":[1.2,1.0,0.12],"relief":3.2,"steel":[168,172,178,0.85],"seam":[0.55,1.0],"glow":[["gold","np.hypot(x,y)<0.2",1],["seam","nz>0.3",0.7]]}' "a great round shield of fluted dark steel, rays from a large raised gold star, a gold rim"
;;
esac
