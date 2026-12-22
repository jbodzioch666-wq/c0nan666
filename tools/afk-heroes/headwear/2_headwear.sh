# 2_headwear.sh workdir [reaver purse pyro hex] : the four classes' headwear (2026-12-22): m/<piece>_trellis.glb -> gear.py -> 3_maps.py -> afk/art/heroes/<piece>.js
# (workdir a C:/... path; the raw models and pictures: ~/Tools/comfy-gen/afk-headwear; each a minute in Blender, 6 GB)
T=$(cd "$(dirname "$0")/.." && pwd); TW=$(cygpath -m "$T"); cd "$1" || exit 1; shift; mkdir -p g
for q in ${*:-reaver purse pyro hex}; do case $q in
reaver)
bash "$T"/rungear.sh m/reaver_helm_trellis.glb g reaver_helm '{"len":0.28,"sizeAxis":"Y","origin":"centre","tris":11000,"res":1024,"remesh":0.0018,"cage":0.004,"gain":1.0,"smoothAngle":60}' | tail -2
python "$TW"/headwear/3_maps.py g reaver_helm '{"tone":0.6,"relief":3,"metal":[[0.03,0.08],0.35],"where":"(y > 0.054) | ((y > 0.034) & (z < 0.06))","metalTone":9,"fur":[[0.12,0.22],0.4]}'
python "$TW"/packgear.py g reaver_helm "a war cap of black hammered iron plates, a band and ear flaps of charcoal wolf fur";;
purse)
bash "$T"/rungear.sh m/purse_helm_trellis.glb g purse_helm '{"len":0.3,"sizeAxis":"Y","origin":"centre","tris":9000,"res":1024,"cut":"(y < -0.1 + 0.06*z) | ((y < 0.0) & (z > 0.072))","solid":0.002,"remesh":0.0018,"cage":0.004,"gain":1.0,"smoothAngle":60}' | tail -2
python "$TW"/headwear/3_maps.py g purse_helm '{"tone":4.0,"relief":2,"hue":[[0.1,0.066,0.045],0.35]}'
python "$TW"/packgear.py g purse_helm "a thief's close coif of dark stitched leather, open at the throat";;
pyro)
bash "$T"/rungear.sh m/pyro_helm_trellis.glb g pyro_helm '{"len":0.33,"sizeAxis":"Y","origin":"centre","rot":[["Y",12]],"tris":10000,"res":1024,"cut":"((y < -0.128) & (np.hypot(x, z) < 0.085)) | (y < -0.158 - 0.35*z)","solid":0.0065,"remesh":0.0024,"cage":0.005,"gain":1.0,"smoothAngle":60}' | tail -2
python "$TW"/headwear/3_maps.py g pyro_helm '{"tone":0.95,"draw":["x + np.tanh(x / 0.015) * 0.034 * np.clip((0.03 - y) / 0.08, 0, 1) * np.clip((z + 0.03) / 0.08, 0, 1)","z"],"relief":2,"specks":0.011,"hue":[[0.16,0.036,0.045],0.6],"scorch":["y + 0.158 + 0.35*z",0.012]}'
python "$TW"/packgear.py g pyro_helm "a fire mage's close hood of coarse ember red wool, its edges scorched black";;
hex)
bash "$T"/rungear.sh m/hex_helm_trellis.glb g hex_helm '{"len":0.2,"sizeAxis":"Y","origin":"centre","rot":[["Y",180]],"tris":9000,"res":1024,"cut":"(y < 0.0575) & ((z > -0.012) | (y < -0.078))","solid":0.0015,"remesh":0.0012,"cage":0.0025,"gain":1.0,"smoothAngle":55}' | tail -2
python "$TW"/headwear/3_maps.py g hex_helm '{"tone":2.4,"draw":["x * (1 - 1.2 * np.maximum(0.0575 - y, 0))","z + np.maximum(0.0575 - y, 0) * (0.2 + 0.075 * np.sin(x * 210) * np.clip(-z / 0.03, 0, 1))","y + 0.44 * np.maximum(0.0575 - y, 0)"],"relief":2,"metal":[[0.015,0.05],0.45],"only":[0.056,0.2],"metalMax":0.4,"metalTone":9,"pale":0.9,"gem":[0.035,0.006,0.065],"hue":[[0.07,0.038,0.08],0.5],"specks":0.006}'
python "$TW"/packgear.py g hex_helm "a warlock's circlet of blackened iron with bone points and a violet crystal in a bone claw, a short violet wool veil behind";;
esac; done
