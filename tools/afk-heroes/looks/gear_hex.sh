# gear_hex.sh workdir models | bake | paint [names] : circlets, wands and books of hex1 / hex3 / hex4 (2026-12-23). workdir ~/Tools/comfy-gen/afk-looks2/hex/gear: p pictures (pics_hex.sh), m models, g bakes. models: ComfyUI and bake: Blender, both under heavy.sh; paint: python only.
# Picks: wands 1201 3202 4200, books 1300 3301 4301, circlets 1402 3402 4401.
L=$(cd "$(dirname "$0")" && pwd); TW=$(cygpath -m "$L/.."); A=$TW/../../afk/art/heroes; cd "$1" || exit 1; mkdir -p g m; what=$2; shift 2; W="$*"; on() { [ -z "$W" ] || [[ " $W " == *" $1 "* ]]; }; CG=~/Tools/comfy-gen
mo() { on $1 || return 0; cp p/$2.png m/$1.png; (cd $CG/afk-headwear && python to3d_up.py "$(cygpath -m "$OLDPWD")/m/$1.png" --trellis --up 1024 --remesh 1024 --faces 800000 --seed ${3:-42} --out "$(cygpath -m "$OLDPWD")/m" | tail -1); }
case $what in
models)
  mo hex1_wand h1_wand_1201; mo hex1_grimoire h1_book_1300; mo hex1_helm h1_circlet_1402
  mo hex4_wand h4_wand_4200; mo hex4_grimoire h4_book_4301; mo hex4_helm h4_circlet_4401
  mo hex3_wand h3_wand_3202; mo hex3_grimoire h3_book_3301; mo hex3_helm h3_circlet_3402;;
bake)
  bake() { on $1 || return 0; echo "== $1"; bash "$L/../rungear.sh" m/$1_trellis.glb g $1 "$2" | tail -3; }
  for i in 1 3 4; do bake hex${i}_wand '{"len":0.46,"sizeAxis":"Y","origin":"grip","gripf":0.2,"tris":5000,"res":1024,"cage":0.0015,"gain":1.0,"smoothAngle":45}'; done
  # (the toggle and the crystal in its claw pressed nearer the cover)
  bake hex1_grimoire '{"len":0.27,"sizeAxis":"Y","origin":"centre","move":[["x","y","np.where(z > 0.027, 0.027 + 0.5 * (z - 0.027), z) + 0.005"]],"solid":0.003,"remesh":0.0013,"tris":6000,"res":1024,"cage":0.002,"gain":1.0,"smoothAngle":45}'
  bake hex3_grimoire '{"len":0.27,"sizeAxis":"Y","origin":"centre","solid":0.003,"remesh":0.0013,"tris":7000,"res":1024,"cage":0.002,"gain":1.0,"smoothAngle":45}'
  bake hex4_grimoire '{"len":0.27,"sizeAxis":"Y","origin":"centre","move":[["x","y","np.where(z > 0.026, 0.026 + 0.5 * (z - 0.026), z) + 0.0075"]],"solid":0.003,"remesh":0.0013,"tris":7000,"res":1024,"cage":0.002,"gain":1.0,"smoothAngle":45}'
  on hex4_grimoire && python "$TW/looks/hexbook.py" gem
  # (the rings: lower and thinner; hex4's hollow lies a little behind its middle)
  ring() { echo '{"len":0.19,"sizeAxis":"X","origin":"centre","move":[["x * (0.078 + (np.hypot(x, z - '$1') - 0.078) * '$2') / np.hypot(x, z - '$1')","y * '$3'","(z - '$1') * (0.078 + (np.hypot(x, z - '$1') - 0.078) * '$2') / np.hypot(x, z - '$1')"]],"remesh":0.0007,"tris":9000,"res":1024,"cage":0.0015,"gain":1.0,"smoothAngle":50}'; }
  bake hex1_helm "$(ring 0 0.6 0.55)"; bake hex3_helm "$(ring 0 0.6 0.7)"; bake hex4_helm "$(ring -0.0095 0.6 0.62)";;
paint)
  paint() { on $1 || return 0; echo "== $1"; python "$TW/looks/clothgear.py" g $1 "$2" && python "$TW/packgear.py" g $1 "$3" --col 1024 --mr 512 | tail -1 && python "$TW/mask.py" "$A/$1.js" --pic g/$1_mask.png --vote 0 $4 $([ -f g/$1_glow.png ] && echo --glow g/$1_glow.png) --view g/$1_view.png | tail -1; }
  # (the wands wear the model's own colours, the place says what is what: the pictures did not lie true on them)
  paint hex1_wand '{"kinds":[["((y>-0.062)&(y<0.0285))|((y>0.310)&(y<0.338))","second"],["y>=0.338","own"]],"tint":[["y>=0.338",[214,200,172],0.7,0.8],["((y>-0.062)&(y<0.0285))|((y>0.310)&(y<0.338))",[150,128,96],0.8,0.8],["((y<=-0.062)|((y>=0.0285)&(y<=0.310)))",[136,98,62],0.55,1]],"relief":3}' "a peeled blackthorn wand, a bone knuckle at its tip, wrapped in waxed cord"
  B3='((np.abs(y-0.3064)<0.0045)|(np.abs(y-0.254)<0.0045)|(np.abs(y-0.1125)<0.0045)|(np.abs(y-0.0849)<0.0045)|(y<-0.0566))'
  paint hex3_wand '{"kinds":[["(y>-0.0566)&(y<0.0283)","own"],["'"$B3"'","metal"],["y>0.3234","own"]],"tint":[["(y>=0.0283)&(y<=0.3234)&~'"$B3"'",[36,33,40],1,0.3],["'"$B3"'",[176,178,186],0.9,0.3],["(y>-0.0566)&(y<0.0283)",[176,162,132],0.8,0.8],["(y>0.3234)&(B>-15)",[222,214,196],0.7,0.8],["(y>0.3234)&(B<=-15)",[122,60,190],0.9,0.6]],"glow":[["(y>0.3234)&(B<=-15)",1]],"rough":{"own":0.6},"relief":1}' "a black wand with silver bands, a bone crescent round a violet stone at its tip"
  paint hex4_wand '{"kinds":[["(y>0.0276)&(y<0.246)","own"],["(y<=0.0276)&(y>-0.0632)","second"],["y>=0.246","trim"],["y<=-0.0632","trim"],["(y>0.2936)&(A>18)","own"]],"tint":[["(y>0.0276)&(y<0.246)",[206,192,162],0.75,1],["((y>=0.246)&~((y>0.2936)&(A>18)))|(y<=0.0276)",[40,38,42],0.9,0.5],["(y>0.2936)&(A>18)",[136,62,206],0.9,0.8]],"glow":[["(y>0.2936)&(A>18)",0.9]],"rough":{"own":0.55},"relief":1}' "a wand of joined bone, a violet crystal in a black iron claw"
  paint hex1_grimoire '{"kinds":[["(L>42)&(B>12)","own"]],"tint":[["(L<=42)",[70,38,36],0.45,1]],"rough":{"main":0.7},"relief":2}' "a worn oxblood leather book tied with cord and a bone toggle"
  [ -f p/hex3_cover.png ] || python "$TW/looks/hexbook.py" moons
  RIM='(np.abs(z)>0.022)&(np.abs(nz)>0.6)&(x>-0.0765)&(x<0.0995)&(np.abs(y)<0.127)&(np.minimum(x+0.0895,0.1085-x)+0.135-np.abs(y)>0.056)&~((np.abs(y-0.0055)<0.0085)&(x<-0.05))&~((z>0)&(np.hypot(x-0.009,y-0.0035)<0.0255))'
  paint hex3_grimoire '{"paint":[{"pic":"p/hex3_cover.png","mask":"p/hex3_cover_m.png","on":"front","only":"'"$RIM"'"},{"pic":"p/hex3_cover.png","mask":"p/hex3_cover_m.png","on":"back","flipx":true,"only":"'"$RIM"'"}],"kinds":[["(L>42)&(np.hypot(A,B)<16)","metal"],["(L>42)&(np.hypot(A,B)>=16)&(B>5)","own"]],"tint":[["(L>42)&(np.hypot(A,B)<16)",[172,174,182],0.8,0.6],["(L>42)&(A>8)&(B>8)&(x>0.06)",[196,178,144],0.9,0.9]],"rough":{"own":0.6},"relief":1}' "a violet velvet book, moon phases in silver, silver corners, a moonstone"
  paint hex4_grimoire '{"kinds":[["(L>40)&(B>8)","own"],["(L>38)&(np.hypot(A,B)<8)","metal"],["(B<-12)&(z>0.03)","own"],["(nx>0.7)&(x>0.08)&(x<0.1035)&(np.abs(y)<0.129)","own"]],"tint":[["(L<=38)&~((B<-12)&(z>0.03))",[42,39,44],0.6,1],["(B<-12)&(z>0.03)",[136,62,206],0.85,0.8],["(nx>0.7)&(x>0.08)&(x<0.1035)&(np.abs(y)<0.129)",[166,148,114],0.95,0.12]],"glow":[["(B<-12)&(z>0.03)",0.8]],"rough":{"own":0.55,"main":0.6},"relief":1}' "a black leather book tooled in silver, a violet crystal in a bone claw"
  paint hex1_helm '{"kinds":[["True","second"],["(L>34)&(B>4)","own"]],"tint":[["(L<=34)|(B<=4)",[58,54,60],0.8,1]],"relief":1}' "a brow band of charcoal wool between two cords, a bone plate in front"
  paint hex3_helm '{"kinds":[["True","metal"],["B>9","own"],["(A>16)&(z>0)","own"]],"tint":[["(B<=9)&(A<=16)",[168,170,178],0.8,0.8],["(A>16)&(z>0)",[126,58,196],0.9,0.7],["(A>16)&(z<0)&(np.abs(x)<0.03)",[168,170,178],1,0.2],["(B>9)&(z>0)",[206,190,158],0.8,0.8]],"glow":[["(A>16)&(z>0)",1]],"rough":{"own":0.5},"relief":1}' "a silver circlet with moon phases, a violet eye and small bone beads"
  paint hex4_helm '{"kinds":[["True","own"]],"tint":[["(L>45)&(B>5)",[206,192,164],0.7,1],["(L<30)&(A<12)",[40,38,42],0.8,0.8],["((A>9)|(B<-9))&(z>0.06)",[140,70,208],0.75,0.9]],"glow":[["((A>9)|(B<-9))&(z>0.06)&(L>12)",0.9]],"rough":{"own":0.55},"relief":1}' "a circlet of bone ribs on black leather, a violet crystal in black iron"
;;
esac
