# 2_models.sh workdir name_seed ... : pictures through TRELLIS.2 (a running ComfyUI): workdir/m/<name>_<seed>.glb
W=$1; shift; G=~/Tools/comfy-gen; mkdir -p "$W/m"
for n in "$@"; do python "$(cygpath -m $G)/afk-headwear/to3d_up.py" "$W/p/$n.png" --trellis --seed 42 --up 1024 --remesh 1024 --faces 800000 --out "$W/m" && mv -f "$W/m/${n}_trellis.glb" "$W/m/$n.glb"; done
