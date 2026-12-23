# The Vowblade's gear for three looks (vow1 Squire, vow3 Oathkeeper, vow4 High Vow), from the picture to afk/art/heroes/<name>.js; as gear.sh.
#   bash gear_vow.sh mattes | models | bake | paint [names]      work folder $WG (p pictures: pics_vow.sh, m models, g bakes); mattes, models: ComfyUI must run; bake: Blender; both under heavy.sh
H=$(cd "$(dirname "$0")" && pwd); export WG=${WG:-$HOME/Tools/comfy-gen/afk-looks2/vow/gear}; cd "$WG" || exit 1; mkdir -p p m g
what=$1; shift; W="$*"; on(){ [ -z "$W" ] || [[ " $W " == *" $1 "* ]]; }
model(){ on $1 || return 0; cp $2 m/$1.png; python ~/Tools/comfy-gen/afk-headwear/to3d_up.py m/$1.png --trellis --up 1024 --remesh 1024 --faces 800000 --seed ${3:-42} --out m; mv m/$1_trellis.glb m/$1.glb; }
bake(){ on $1 || return 0; echo "== $1"; bash "$H/../rungear.sh" m/$1.glb g vow${1#v} "$2"; }
paint(){ on $1 || return 0; n=vow${1#v}; python "$H/finish.py" g $n "$2" && { [ -z "$RAYS" ] || python "$H/rays.py" g $n "$RAYS"; } && { [ -z "$4" ] || python "$H/crown.py" g $n "$4"; } && python "$H/../packgear.py" g $n "$3" --col ${5:-2048} --mr 512 $6 | tail -1; }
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
  # (the helm came facing -X)
  bake v3_helm '{"len":0.27,"origin":"centre","rot":[["Y",90]],"tris":12000,"res":2048,"remesh":0.0012,"solid":0.003}'
  # (its head twice too long, the pyramids on its striking faces pressed flatter)
  bake v3_hammer '{"len":0.7,"origin":"grip","gripf":0.17,"tris":8000,"res":2048,"cage":0.006,"remesh":0.0011,"move":[["np.where(y>0.36,np.sign(x)*np.interp(abs(x),[0,0.195,0.27],[0,0.126,0.146]),x*0.52)","np.interp(y,[-0.2,0.365,0.6],[-0.2,0.365,0.535])","z*np.interp(y,[0.355,0.365],[0.52,0.64])"]]}'
  # (it came with the anvil on both sides: the back pressed flat; the face raised in three steps)
  bake v3_shield '{"len":0.66,"origin":"centre","tris":10000,"res":2048,"remesh":0.0015,"move":[["x","y","np.where((z<-0.011)&(np.hypot(x,y)<0.3),-0.011,z)"],["x","y","z+np.interp(np.hypot(x,y),[0,0.15,0.162,0.2,0.206,0.238,0.246,0.33],[0.034,0.032,0.022,0.02,0.011,0.009,0,0])"]]}'
  # (the crown's uneven points pressed down to its band: rays.py sets even ones)
  bake v4_helm '{"len":0.32,"origin":"centre","tris":10000,"res":2048,"remesh":0.0013,"solid":0.003,"move":[["x","np.where((y>0.062+0.12*z)&(np.hypot(x/0.96,z-0.005)>np.interp(y,[0.06,0.07,0.084,0.097,0.111,0.124,0.14],[0.112,0.106,0.1025,0.0975,0.087,0.072,0.05])),0.062+0.12*z+(y-0.062-0.12*z)*0.03,np.where(y>0.138,0.138+(y-0.138)*0.6,y))","z"]]}'
  bake v4_hammer '{"len":0.7,"origin":"grip","gripf":0.17,"tris":9000,"res":2048,"cage":0.006,"remesh":0.0011,"move":[["np.where(y>0.375,np.sign(x)*np.interp(abs(x),[0,0.06,0.104,0.125],[0,0.06,0.137,0.156]),x*np.interp(y,[0.03,0.06],[0.7,0.82]))","y","z*np.interp(y,[0.03,0.06,0.365,0.38],[0.7,0.82,0.82,0.86])"]]}'
  # (its front - what lies over a height told by the distance from the middle: measured half way between the raw front and back, farther out within 5 mm of the top of its little cell - drawn anew: a plain dome with sixteen even hollow flutes; the torn star goes with it, rays.py sets a clean one)
  bake v4_shield '{"len":0.68,"origin":"centre","tris":11000,"res":2048,"remesh":0.0015,"move":[["x","y","np.where((np.hypot(x,y)<0.274)&(z>np.where(np.hypot(x,y)<0.2,np.interp(np.hypot(x,y),[0,0.02,0.05,0.08,0.1,0.11,0.13,0.15,0.17,0.19,0.21],[0.059,0.058,0.054,0.047,0.0405,0.0375,0.031,0.0255,0.0185,0.0125,0.0045]),(lambda g,M:(np.maximum.at(M,g,z),M[g])[1])((np.hypot(x,y)/0.004).astype(int)*400+((np.arctan2(y,x)+3.1416)/6.2833*399.9).astype(int),np.full(99999,-9.0))-0.005)),np.interp(np.hypot(x,y),[0,0.05,0.08,0.11,0.155,0.2,0.24,0.262,0.274],[0.06,0.0575,0.054,0.0485,0.0365,0.0205,0.004,-0.0075,-0.0165])+np.interp(np.hypot(x,y),[0,0.03,0.2,0.25,0.274],[0,0,0.013,0.012,0.001])*(0.7-abs(np.sin(8*np.arctan2(y,x)))),z)"]]}'
;;
paint)
  paint v1_helm '{"force":[["1","steel"]],"part":[["((nx*x+nz*z)<-0.01)&(y<0.05)",[62,45,34],0.4,"leather"]],"wear":[0.5,0.03],"steel":[150,152,156,1.0],"relief":4,"rough":{"steel":0.5}}' "a squire's plain iron cap: hammered plates under riveted straps, a brow band, a short nose bar"
  paint v1_hammer '{"paint":[{"pic":"p/v1_hammer_1203.png","mask":"p/v1_hammer_1203_m.png","on":"both"}],"sides":true,"force":[["1","steel"]],"part":[["(y>0.5)&(np.hypot(x,z)<0.035)&(y<0.5765)",[92,68,44],0.5,"wood"],["(y>-0.05)&(y<0.468)",[150,116,78],0.9,"wood"],["(y>-0.03)&(y<0.135)",[88,56,38],0.9,"leather"]],"wear":[0.5,0.03],"rough":{"steel":0.55}}' "a crude smith's war hammer: a block of black iron on an ash haft with a leather wrap" '[["(y>0.46)&(r>0.03)",[0,0.52,0],5]]' 2048 --rot=Y,-90
  paint v1_shield '{"paint":[{"pic":"p/v1_shield_1301.png","mask":"p/v1_shield_1301_m.png","on":"front"}],"sides":true,"rest":[["1","wood"]],"force":[["(np.hypot(x,y)>0.294)|((np.hypot(x,y)<0.06)&(nz>0))","steel"],["(np.hypot(x,y)<0.294)&(nz>0)&(np.hypot(x,y)>0.06)&(B<-3)","cloth"]],"part":[["(np.hypot(x,y)<0.285)&(nz>0)&(np.hypot(x,y)>0.06)&(B>=-3)&(B<17)&(L>66)",[206,198,178],0.9,"wood"]],"bulge":[1.2,1.0,0.08],"cloth":[128,158,182,0.8],"blur":0.03,"rough":{"steel":0.52}}' "a small round shield of planks in faded pale blue paint with a worn white star, an iron boss and rim"
  RAYS='{"glow":1,"stars":[{"at":[0,0],"surf":[[0,0.0605],[0.05,0.0588],[0.08,0.0565],[0.11,0.0527],[0.155,0.0432],[0.2,0.0298],[0.24,0.0127]],"long":0.225,"short":0.165,"valley":0.078,"thick":0.017,"edge":0.004}]}' paint v4_shield '{"paint":[{"pic":"p/v4_shield_4300.png","mask":"p/v4_shield_4300_m.png","on":"front","only":"np.hypot(x,y)>0.285"}],"sides":true,"red":[90,99],"force":[["np.hypot(x,y)<0.287","steel"],["np.hypot(x,y)>=0.287","gold"]],"bulge":[1.6,1.6,0.25],"relief":1.5,"steel":[168,172,178,0.35],"part":[["(np.hypot(x,y)<0.27)&(nz>0)",[168,172,178],0.12,"steel"]],"glow":[["seam","y>9",0]]}' "a great round shield of fluted dark steel, rays from a large raised gold star, a gold rim"
  paint v3_helm '{"warm":[5,12],"force":[["(y>0.002)&(y<0.074)&(np.hypot(x/0.1,(z-0.003)/0.126)>1.0)","gold"]],"part":[["((nx*x+nz*z)<-0.02)&(y<0.09)",[62,45,34],0.4,"leather"]],"relief":3}' "a broad angular open helm of steel, a brass band of square knotwork, cheek plates edged with brass"
  paint v3_hammer '{"warm":[5,12],"part":[["(y>-0.075)&(y<0.345)",[74,40,30],0.8,"leather"]],"relief":3}' "a massive square-headed war hammer of steel framed in brass knotwork" '[["(y>0.36)&(r>0.03)",[0,0.45,0],3]]' 2048 --rot=Y,-90
  paint v3_shield '{"paint":[{"pic":"p/v3_shieldc_3322.png","mask":"p/v3_shieldc_3322_m.png","on":"front"}],"sides":true,"kinds":"model","red":[90,99],"force":[["(np.hypot(x,y)>0.246)","gold"]],"bulge":[1.2,1.0,0.12],"relief":3.2,"steel":[168,172,178,0.85],"part":[["(nz<-0.15)&(np.hypot(x,y)<0.3)",[70,46,34],0.4,"leather"]]}' "a thick round shield of stepped steel, a brass rim of square knotwork, a raised brass anvil under an eight-pointed star"
  RAYS='{"glow":1,"crown":{"base":[0.06,0.12],"band":[0.111,0.121,0.004],"dome":[[0.03,0.107],[0.07,0.103],[0.084,0.1],[0.097,0.092],[0.111,0.081],[0.124,0.063],[0.137,0.04]],"rays":[[0,0.074,0.034],[23,0.044,0.026],[46,0.06,0.031],[69,0.038,0.026],[92,0.048,0.029],[115,0.032,0.025],[138,0.036,0.026],[160,0.028,0.024],[180,0.03,0.026]],"thick":0.007}}' paint v4_helm '{"part":[["((nx*x+nz*z)<-0.02)&(y<0.07)",[30,28,34],0.4,"leather"]],"relief":3,"seam":[0.12,0.4],"glow":[["seam","1",0.8]]}' "an open helm of fluted dark steel edged with gold, a crown of gold star rays round its brow"
  paint v4_hammer '{"part":[["(y>-0.095)&(y<0.05)",[196,188,170],0.7,"leather"]],"relief":3,"seam":[0.12,0.4],"glow":[["gold","y>0.38",1],["seam","y>0.05",0.7]]}' "a ceremonial war hammer: gold stars on a barrel of dark steel, a fluted haft, a white leather grip" '[["(y>0.38)&(r>0.03)",[0,0.48,0],3]]' 2048 --rot=Y,-90
;;
esac
