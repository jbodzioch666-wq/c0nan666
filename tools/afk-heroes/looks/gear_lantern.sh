# The Lanternbearer's gear for three looks (lantern1 Wayfarer, lantern3 Sunward, lantern4 Dawn), from the picture to afk/art/heroes/<name>.js; as gear_vow.sh.
#   bash gear_lantern.sh bake | paint [names]      work folder $WG (p pictures: pics_lantern.sh, m models: TRELLIS.2 to3d_up.py seed 42, g bakes); bake: Blender, under heavy.sh
# Picks: l1_helm_11103, l1_mace_11200, l1_relic_11303, l3_helmb_13110, l3_maceb_13210, l3_relic_13301, l4_helmb_14112, l4_maceb_14213, l4_relicb_14311
H=$(cd "$(dirname "$0")" && pwd); export WG=${WG:-$HOME/Tools/comfy-gen/afk-looks2/lantern/gear}; cd "$WG" || exit 1; mkdir -p p m g
what=$1; shift; W="$*"; on(){ [ -z "$W" ] || [[ " $W " == *" $1 "* ]]; }
bake(){ on $1 || return 0; echo "== $1"; bash "$H/../rungear.sh" m/$1.glb g lantern${1#l} "$2"; }
paint(){ on $1 || return 0; n=lantern${1#l}; python "$H/finish.py" g $n "$2" && { [ -z "$LIT" ] || python "$H/flame.py" g $n "$LIT"; } && python "$H/../packgear.py" g $n "$3" --col ${4:-2048} --mr 512 $5 | tail -1; }
case $what in
bake)
  bake l1_helm '{"len":0.17,"origin":"centre","tris":8000,"res":2048,"remesh":0.0011,"solid":0.003}'
  bake l1_mace '{"len":0.7,"origin":"grip","gripf":0.15,"tris":6000,"res":2048,"cage":0.006,"remesh":0.0011,"move":[["x*np.interp(y,[0.38,0.42],[0.82,0.8])","np.interp(y,[-0.2,0.4,0.6],[-0.2,0.41,0.575])","z*np.interp(y,[0.38,0.42],[0.82,0.8])"]]}'
  bake l1_relic '{"len":0.44,"origin":"top","tris":9000,"res":2048,"cage":0.003,"remesh":0.001}'
  bake l3_relic '{"len":0.44,"origin":"top","tris":9000,"res":2048,"cage":0.003,"remesh":0.001}'
  # (both helms: what hangs under the band - cheek plates, neck guard - drawn up to half its length: snout, jaw spines and ears stay free)
  bake l3_helm '{"len":0.217,"origin":"centre","tris":10000,"res":2048,"remesh":0.0012,"solid":0.003,"move":[["x","np.where(y<-0.034,-0.034+(y+0.034)*0.55,y)","z"]]}'
  # (its front lay along +X)
  bake l4_helm '{"len":0.235,"origin":"centre","rot":[["Y",-90]],"tris":10000,"res":2048,"remesh":0.0012,"solid":0.003,"move":[["x","np.where(y<-0.036,-0.036+(y+0.036)*0.5,y)","z"]]}'
  bake l3_mace '{"len":0.7,"origin":"grip","gripf":0.15,"tris":9000,"res":2048,"cage":0.004,"remesh":0.0009,"move":[["x*np.interp(y,[0.3,0.33],[0.85,0.64])","y","z*np.interp(y,[0.3,0.33],[0.85,0.64])"]]}'
  bake l4_mace '{"len":0.7,"origin":"grip","gripf":0.15,"tris":8000,"res":2048,"cage":0.005,"remesh":0.0011,"move":[["x*np.interp(y,[0.3,0.36],[1.0,0.88])","y","z*np.interp(y,[0.3,0.36],[1.0,0.75])"]]}'
  bake l4_relic '{"len":0.46,"origin":"top","tris":11000,"res":2048,"cage":0.002,"remesh":0.0009}'
  # (a sheet of all: python ../../looks/... see worn_gear.js)
;;
paint)
  paint l1_helm '{"force":[["1","steel"]],"part":[["(B>6)&(y<-0.03)",[198,188,166],0.9,"cloth"]],"wear":[0.5,0.03],"steel":[150,152,156,1.0],"relief":4,"rough":{"steel":0.5}}' "a plain round iron skullcap with a riveted brow band over a quilted linen edge" 1024
  paint l1_mace '{"force":[["1","steel"]],"part":[["(y>-0.2)&(y<0.401)",[178,148,106],0.9,"wood"],["(y>-0.098)&(y<0.0875)",[92,60,40],0.9,"leather"]],"wear":[0.5,0.03],"steel":[120,122,126,1.0],"rough":{"steel":0.55}}' "a wayfarer's mace: a round iron head with blunt knobs on an ash handle, a leather wrap" 1024
  LIT='[{"where":"(nz>0.2)&(z>0.03)&(np.minimum(np.hypot(x,y+0.299)-0.003,np.hypot(np.hypot(x,y+0.299)-0.0305,0.0305*(((np.arctan2(y+0.299,x)/(2*np.pi)*10)%1)-0.5)*2*np.pi/10))<0.0056)","at":[0,-0.299,0],"r":[0.03,0.03,9],"lo":[236,150,56],"hi":[255,226,150],"deep":0}]' paint l1_relic '{"force":[["1","steel"]],"wear":[0.5,0.03],"steel":[136,138,142,1.0],"relief":3,"rough":{"steel":0.55}}' "a small pierced tin lantern with a wire bail, a sun of holes in its door"
  LIT='[{"where":"(abs(A)<9)&(B<12)&(L>62)&(y>-0.41)&(y<-0.205)&(abs(ny)<0.3)","at":[0,-0.315,0],"r":[9,0.062,9],"lo":[196,104,34],"hi":[255,218,136],"deep":0.2}]' paint l3_relic '{"warm":[5,12],"relief":3}' "a six-sided lantern of steel and gold with a roof fluted like sun rays and amber panes"
  paint l3_helm '{"warm":[5,12],"part":[["((nx*x+nz*z)<-0.02)&(y<0.05)",[62,45,34],0.4,"leather"]],"relief":3}' "a low steel helm fluted in rays from a golden sun on the brow, a thick gold band, short cheek plates and neck guard"
  paint l3_mace '{"warm":[5,12],"part":[["(y>-0.05)&(y<0.159)",[84,54,38],0.8,"leather"]],"relief":3}' "a mace of seven gold-edged flanges round a ribbed steel shaft, a gold pommel"
  LIT='[{"where":"(A>22)&(L<75)","at":[0,0.02,0.12],"r":[0.02,0.025,9],"lo":[196,84,14],"hi":[255,196,90],"deep":0.8}]' paint l4_helm '{"warm":[8,16],"part":[["((nx*x+nz*z)<-0.02)&(y<0.05)",[58,48,44],0.4,"leather"]],"steel":[206,212,218,0.5],"relief":2}' "an open helm of white enamel with a crown of broad gold points round the brow and an amber stone"
  LIT='[{"where":"(np.hypot(x/0.88,y-0.467)<0.0335)&(abs(z)>0.028)","at":[0,0.467,0],"r":[0.03,0.03,9],"lo":[206,92,16],"hi":[255,206,110],"deep":0.3}]' paint l4_mace '{"warm":[4,10],"force":[["(y>0.085)&(y<0.315)","steel"]],"part":[["(y>-0.055)&(y<0.085)",[196,188,170],0.7,"leather"]],"steel":[206,212,218,0.5],"relief":2}' "a golden sun on a white enamelled shaft, short thick rays, an amber stone in the middle"
  LIT='[{"where":"(np.hypot(x,z)<0.044)&(y<-0.16)&(y>-0.415)&(A>14)","at":[0,-0.32,0],"r":[9,0.075,9],"lo":[204,84,16],"hi":[255,210,110],"deep":0.2}]' paint l4_relic '{"warm":[8,16],"steel":[206,212,218,0.5],"relief":2}' "a tall golden sun-shrine lantern: a cage of gold bars round a pillar of amber flame, a domed roof and foot of white enamel"
;;
esac
