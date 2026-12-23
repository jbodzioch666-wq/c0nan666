# The Shieldwarden's gear for three looks (warden1 Recruit, warden3 Guardian, warden4 Champion), from the picture to afk/art/heroes/<name>.js.
#   bash gear.sh pictures | models | bake | paint [names]      work folder $WG (p pictures, m models, g bakes)
# pictures and models: ComfyUI must run; bake: Blender; paint: python only (finish.py or cape.py, then packgear.py). Picks and notes: ../gear_prompts.md.
H=$(cd "$(dirname "$0")" && pwd); WG=${WG:-$HOME/Tools/comfy-gen/afk-warden-grand/gear}; cd "$WG" || exit 1; mkdir -p p m g
what=$1; shift; W="$*"; on(){ [ -z "$W" ] || [[ " $W " == *" $1 "* ]]; }
model(){ on $1 || return 0; cp $2 m/$1.png; python ~/Tools/comfy-gen/afk-headwear/to3d_up.py m/$1.png --trellis --up 1024 --remesh 1024 --faces 800000 --seed ${3:-42} --out m; mv m/$1_trellis.glb m/$1.glb; }
bake(){ on $1 || return 0; echo "== $1"; bash "$H/../rungear.sh" m/$1.glb g warden${1#w} "$2"; }
paint(){ on $1 || return 0; n=warden${1#w}; python "$H/finish.py" g $n "$2" && python "$H/../packgear.py" g $n "$3" --col ${4:-2048} --mr 512 | tail -1; }
cape(){ on $1 || return 0; n=warden${1#w}; python "$H/cape.py" g $n "$2" && python "$H/../packgear.py" g $n "$3" --col 2048 --mr 512 | tail -1; }
case $what in
pictures)   # (seeds give the same pictures again; the picks are named here)
  N=4 bash "$H/pics.sh"; N=6 bash "$H/pics2.sh" w4_swordb w3_swordb w1_swordb w1_helmk; N=4 bash "$H/pics2.sh" w4_helmc w3_helmc w3_shieldb
  python "$H/bigger.py" p/w4_shield_9302.png p/w4_shield_big.png 0.37 0.2 0.63 0.404 2.0 0.5 0.41 fill --clear; python "$H/bigger.py" p/w3_shieldb_9711.png p/w3_shield_big.png 0.38 0.22 0.62 0.50 1.5 0.5 0.43 fill --clear
  N=2 bash "$H/pics2.sh" w4_shieldc w3_shieldc; bash "$H/mattes.sh" p/w4_shieldc_9320.png p/w3_shieldc_9720.png p/w4_swordb_9213.png p/w3_swordb_9614.png p/w1_swordb_9962.png p/w1_shield_9971.png
  python "$H/mirror.py" p/w4_shieldc_9320.png p/w4_shield_even.png l; bash "$H/mattes.sh" p/w4_shield_even.png; python "$H/tint.py" p/w3_shieldc_9720.png p/w3_shield_tinted.png
;;
models)
  model w4_helm p/w4_helmc_9123.png
  model w4_sword p/w4_swordb_9213.png
  model w4_shield p/w4_shield_even.png
  model w3_helm p/w3_helmc_9520.png
  model w3_sword p/w3_swordb_9614.png
  model w3_shield p/w3_shield_tinted.png
  model w1_helm p/w1_helmk_9912.png
  model w1_sword p/w1_swordb_9962.png
  model w1_shield p/w1_shield_9971.png
;;
bake)
  # (the helm: the gold horn TRELLIS put behind is pressed flat onto the skull; the sword's grip and blade made slimmer)
  bake w4_helm '{"len":0.35,"origin":"centre","tris":12000,"res":2048,"remesh":0.0013,"move":[["x","y","np.where((y>-0.044)&(y<0.0665)&(z<-0.02),np.maximum(z,np.interp(y,[-0.044,0,0.035,0.0665],[-0.0865,-0.093,-0.093,-0.0875])+np.interp(abs(x),[0,0.0175,0.035,0.0525,0.07,0.0875],[0,0.0063,0.014,0.0238,0.0385,0.0612])+0.0013*np.cos(x*700)),z)"]]}'
  bake w4_sword '{"len":1.0,"origin":"grip","gripf":0.12,"rot":[["Z",180]],"tris":6000,"res":2048,"cage":0.006,"remesh":0.0011,"move":[["x*np.interp(y,[-0.055,-0.035,0.1,0.122,0.165,0.185],[1,0.76,0.76,1,1,0.84])","y","z*np.interp(y,[-0.055,-0.035,0.1,0.122],[1,0.76,0.76,1])"]]}'
  bake w4_shield '{"len":0.86,"origin":"centre","tris":8000,"res":2048,"remesh":0.0016}'
  bake w3_helm '{"len":0.3,"origin":"centre","tris":15000,"res":2048,"remesh":0.0012,"solid":0.004,"move":[["x*np.interp(y,[-0.15,0.02,0.15],[1,0.98,0.83])","y","z*np.interp(y,[-0.15,0.02,0.15],[1,0.98,0.85])"]]}'
  bake w3_sword '{"len":1.0,"origin":"grip","gripf":0.12,"rot":[["Z",180]],"tris":6000,"res":2048,"cage":0.006,"remesh":0.0011,"move":[["x*np.interp(y,[-0.05,-0.035,0.09,0.11],[1,0.76,0.76,1])","y","z*np.interp(y,[-0.05,-0.035,0.09,0.11],[1,0.76,0.76,1])"]]}'
  bake w3_shield '{"len":0.82,"origin":"centre","tris":9000,"res":2048,"remesh":0.0016}'
  bake w1_helm '{"len":0.3,"origin":"centre","tris":8000,"res":2048,"remesh":0.0012,"solid":0.004,"cut":"(y<0.0325)&(np.hypot(x,z)<0.112)|(y<0.0)","move":[["x*0.93","y","z*1.06"]]}'
  bake w1_sword '{"len":0.86,"origin":"grip","gripf":0.125,"rot":[["Z",180]],"tris":5000,"res":2048,"cage":0.006,"remesh":0.001,"move":[["x*np.interp(y,[-0.05,-0.035,0.085,0.1],[0.9,0.78,0.78,1])","y","z*np.interp(y,[-0.05,-0.035,0.085,0.1],[0.9,0.78,0.78,1])"]]}'
  bake w1_shield '{"len":0.62,"origin":"centre","tris":6000,"res":2048,"remesh":0.0015}'
;;
paint)
  paint w4_helm '{"force":[["(y>-0.044)&(y<0.066)&(z<-0.045)&(abs(x)<0.075)","steel"]],"part":[["((nx*x+nz*(z-0.02))<-0.012)&(y<0.11)",[16,15,17],0.2,"dark"]],"patch":{"x":0.081,"y0":-0.052,"y1":0.082,"drop":"(y>-0.047)&(y<0.076)&(z<-0.04)&(abs(x)<0.076)","ridge":[0.0008,690]},"liner":[-0.11,0.075,80,0.004],"seam":[0.12,0.4],"glow":[["seam","1",0.8]]}' "a closed helm of ridged dark steel with gold edges and a low crest of gold flames"
  paint w4_sword '{"paint":[{"pic":"p/w4_swordb_9213.png","mask":"p/w4_swordb_9213_m.png","on":"both","flipy":true}],"sides":true,"redis":"leather","part":[["(y>-0.047)&(y<0.112)",[88,26,26],0.6,"leather"],["np.min([abs(y-q) for q in (-0.009,-0.003,0.026,0.032,0.072)],0)<0.0014",[186,138,62],0.5,"gold"],["y<-0.047",[186,138,62],0.6,"gold"],["y>0.176",[168,172,178],0.5,"steel"]],"flat":"y>0.2","glow":[["place","(abs(x)<0.0045)&(y>0.19)&(y<0.78)",1],["seam","y<0.18",0.6]]}' "a longsword: a ridged blade, a dark steel guard edged with gold, a flame-shaped gold pommel"
  paint w4_shield '{"paint":[{"pic":"p/w4_shield_even.png","mask":"p/w4_shield_even_m.png","on":"front"}],"sides":true,"kinds":"model","red":[90,99],"bulge":[2.2,1.0,0.12],"relief":3.2,"steel":[168,172,178,0.85],"part":[["nz<-0.15",[58,42,32],0.4,"leather"]],"seam":[0.55,1.0],"glow":[["gold","(abs(x)<0.14)&(y>-0.12)&(y<0.26)",1],["seam","nz>0.3",0.7]]}' "a large pointed shield of fluted dark steel with a gold edge and a raised gold flame"
  paint w3_helm '{"part":[["((nx*x+nz*z)<-0.02)&(y<0.115)",[16,15,17],0.2,"dark"]],"liner":[-0.1,0.09,100,0.003],"axis":0}' "a closed great helm of bright steel, brass bands and a low battlement round its crown"
  paint w3_sword '{"paint":[{"pic":"p/w3_swordb_9614.png","mask":"p/w3_swordb_9614_m.png","on":"both","flipy":true}],"sides":true,"redis":"leather","relief":4,"force":[["y>0.16","steel"]],"part":[["(y>-0.046)&(y<0.112)",[74,38,30],0.7,"leather"],["(y<-0.047)|((y>0.118)&(y<0.157))",[186,138,62],0.7,"gold"]]}' "a broad longsword with an engraved fuller and a cast brass guard"
  paint w3_shield '{"paint":[{"pic":"p/w3_shieldc_9720.png","mask":"p/w3_shieldc_9720_m.png","on":"front"}],"sides":true,"kinds":"model","red":[90,99],"bulge":[2.2,1.0,0.12],"relief":3.2,"steel":[168,172,178,0.85],"part":[["nz<-0.15",[70,46,34],0.4,"leather"]]}' "a tall heater shield of bright steel with a cast brass border and a raised brass tower with a flame"
  paint w1_helm '{"force":[["1","steel"]],"part":[["((nx*x+nz*z)<-0.01)&(y>0.028)&(np.hypot(x,z)<0.09)",[62,45,34],0.4,"leather"]],"strap":{"w":0.013,"pts":[[0.0665,0.044,0.0135],[0.0635,0.015,0.0165],[0.0615,-0.015,0.0225],[0.061,-0.045,0.0295],[0.0585,-0.075,0.037],[0.0535,-0.1,0.0425],[0.042,-0.124,0.047],[0.023,-0.14,0.05],[0,-0.1475,0.051]]},"wear":[0.5,0.03],"rough":{"steel":0.52}}' "a foot soldier's plain iron kettle hat"
  paint w1_sword '{"paint":[{"pic":"p/w1_swordb_9962.png","mask":"p/w1_swordb_9962_m.png","on":"both","flipy":true}],"sides":true,"redis":"leather","force":[["y>0.135","steel"]],"part":[["(y>-0.046)&(y<0.103)",[96,62,42],0.8,"leather"],["(y<-0.046)|((y>=0.103)&(y<=0.135))",[84,84,88],0.6,"steel"]],"rough":{"steel":0.5}}' "a short plain arming sword, its blade worn, the guard and pommel of black iron"
  paint w1_shield '{"paint":[{"pic":"p/w1_shield_9971.png","mask":"p/w1_shield_9971_m.png","on":"front"}],"sides":true,"red":[7,13],"rest":[["(np.hypot(x,y)<0.264)&((np.hypot(x,y)>0.072)|(nz<0))","wood"]],"force":[["(np.hypot(x,y)>0.268)|((np.hypot(x,y)<0.07)&(nz>0))","steel"]],"bulge":[1.2,1.0,0.08],"cloth":[108,38,36,0.8],"blur":0.03,"rough":{"steel":0.52}}' "a round shield of planks in faded red paint with an iron boss and rim"
  cape w4_cape '{"col":[92,11,23],"gold":[190,146,70],"top":0.215,"hem":0.3,"band":{"pic":"p/w4_band_9430.png","box":[0.5,0.2,0.965,0.94],"h":0.235,"n":0.93},"braid":{"box":[0.06,0.79,0.94,0.845],"w":0.014},"velvet":0.09,"deep":0.42}' "a deep crimson velvet cape with a wide border of gold flames"
  cape w3_cape '{"col":[106,20,30],"gold":[190,146,70],"top":0.215,"hem":0.285,"folds":7.5,"fold":0.03,"deep":0.4,"band":{"pic":"p/w3_band_9833.png","box":[0.487,0.4,0.955,0.895],"h":0.15,"n":0.98,"up":0.004},"braid":{"box":[0.07,0.795,0.93,0.895],"w":0.02},"velvet":0.03}' "a heavy crimson wool cape with a woven gold border of leaves"
;;
esac
exit 0
