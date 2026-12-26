# 2_models.sh workdir [mummy mummyking mummypriest staff] : the raw models from the pictures chosen (a running ComfyUI: comfy.sh, RESERVE=5) -> m/<name>.glb
H=$(cd "$(dirname "$0")" && pwd); W=$1; shift; . "$H/picks.sh"; mkdir -p "$W/m"
for n in ${@:-mummy mummyking mummypriest staff}; do case $n in mummy) p=$BODY;; mummyking) p=$ROYAL;; mummypriest) p=$PRIEST;; staff) p=$STAFF;; esac
  [ -f "$W/m/$n.glb" ] && continue; rm -rf "$W/m/t"; python "$(cygpath -m ~/Tools/comfy-gen/afk-headwear/to3d_up.py)" "$W/p/$p.png" --trellis --seed ${SEED:-42} --up 1024 --remesh 1024 --faces 500000 --out "$W/m/t"; g=$(ls "$W"/m/t/*.glb 2>/dev/null | head -1); [ -n "$g" ] && mv "$g" "$W/m/$n.glb" && echo "$n.glb"; rm -rf "$W/m/t"; done
