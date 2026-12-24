#!/bin/bash
# the raw models (TRELLIS.2, a running ComfyUI: through tools/afk-heroes/looks/heavy.sh): bash 2_models.sh <workdir as C:/...> <picture's name>... -> <workdir>/m/<name>_trellis.glb
W=$1; shift
for n in "$@"; do [ -f $W/m/${n}_trellis.glb ] || python $HOME/Tools/comfy-gen/afk-headwear/to3d_up.py $W/p/$n.png --trellis --seed 42 --up 1024 --remesh 640 --faces 300000 --out $W/m; echo "$n $(date +%T)"; done
