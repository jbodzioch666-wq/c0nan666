# 3_bake.sh workdir name seed : workdir/m/<name>_<seed>.glb -> ../afk-heroes/gear.py in Blender -> pack.py -> afk/art/props/mt_<name>.js   (PACK=1: only the packing)
H=$(cd "$(dirname "$0")" && pwd); HW=$(cygpath -m "$H"); W=$1; n=$2; export PYTHONDONTWRITEBYTECODE=1
[ -z "$PACK" ] && { J=$(python "$HW/pack.py" --gear $n | tr -d '\r'); bash "$H/../afk-heroes/rungear.sh" "$W/m/${n}_$3.glb" "$W/g" $n "$J" | tail -4; }
python "$HW/pack.py" "$W/g" $n
