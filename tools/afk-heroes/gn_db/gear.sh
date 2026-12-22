# gear.sh workdir : the Pyromancer's staff and censer, the Lanternbearer's mace and lantern (2026-12-21): m/<piece>_trellis.glb -> afk/art/heroes/
T=$(cd "$(dirname "$0")/.." && pwd); TW=$(cygpath -m "$T"); W=$1; cd "$W" || exit 1; mkdir -p g; rm -f g/*_orig.png
bash "$T/rungear.sh" m/mace_trellis.glb g lantern_mace '{"len":0.7,"sizeAxis":"Y","origin":"grip","gripf":0.15,"tris":7000,"res":1024,"cage":0.003,"metalSat":0.16,"gain":1.0,"sat":0.7,"smoothAngle":35}' | tail -2
bash "$T/rungear.sh" m/relic_trellis.glb g lantern_relic '{"len":0.44,"sizeAxis":"Y","origin":"top","tris":9000,"res":1024,"cage":0.002,"metalSat":0.2,"brass":[0.3,0.2,0.5],"gain":1.0,"sat":0.9,"smoothAngle":40}' | tail -2
bash "$T/rungear.sh" m/censer_trellis.glb g pyro_censer '{"len":0.28,"sizeAxis":"Y","origin":"top","rot":[["Y",-90]],"tris":10000,"res":1024,"cage":0.0012,"metalSat":0.2,"brass":[0.3,0.03],"gain":2.4,"sat":1.0,"smoothAngle":50}' | tail -2
bash "$T/rungear.sh" m/staff_trellis.glb g pyro_staff '{"len":1.3,"sizeAxis":"Y","origin":"grip","gripf":0.25,"tris":9000,"res":1024,"cage":0.003,"metalSat":0.2,"gain":1.0,"ember":[0.875,0.066],"crack":0.06,"smoothAngle":45}' | tail -2
# (the mace's grip came out maroon: brown leather)
python - <<'PY'
from PIL import Image; import numpy as np
p='g/lantern_mace_col.png'; a=np.asarray(Image.open(p).convert('RGB'))/255.; mx,mn=a.max(2),a.min(2); s=(mx-mn)/np.maximum(mx,1e-3); w=np.clip((s-.35)/.2,0,1)[...,None]*(a[...,:1]>a[...,1:2]*1.6); L=a.mean(2,keepdims=True); b=np.clip(L*np.array([1.5,.95,.62]),0,1); Image.fromarray(((a*(1-w)+b*w)*255).astype(np.uint8)).save(p)
PY
python "$TW/panefix.py" g lantern_relic --lmin 0.68 --dim 0.5 --grow 4
python "$TW/packgear.py" g lantern_mace "a flanged steel mace, seven standing blades round a core, a leather-wrapped grip" --fill
python "$TW/packgear.py" g lantern_relic "a hand lantern of blackened iron with lit amber panes, a brass foot and a tall carrying handle" --fill
python "$TW/packgear.py" g pyro_censer "a pierced brass censer on three link chains" --fill
python "$TW/packgear.py" g pyro_staff "a gnarled blackened oak staff, an iron cage of four claws round a cracked ember"   # (no --fill: the black wood would take the ember's orange)
