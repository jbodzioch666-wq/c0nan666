# 2_models.sh workdir name ... : the picked pictures (params.json 'pick') through TRELLIS.2 (a running ComfyUI): workdir/m/<name>.glb
H=$(cd "$(dirname "$0")" && pwd); W=$1; shift; G=~/Tools/comfy-gen
for n in "$@"; do k=$(python -c "import json,sys; print(json.load(open(sys.argv[1]))[sys.argv[2]]['pick'])" "$(cygpath -m "$H")/params.json" $n | tr -d '\r')
python "$(cygpath -m $G)/afk-headwear/to3d_up.py" "$W/p/${n}_$k.png" --trellis --seed 42 --up 1024 --remesh 1024 --faces 800000 --out "$W/m" && mv -f "$W/m/${n}_${k}_trellis.glb" "$W/m/$n.glb"; done
