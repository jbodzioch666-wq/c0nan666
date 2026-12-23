# 3_bake.sh workdir name ... : workdir/m/<name>.glb -> ../afk-heroes/gear.py in Blender -> pack.py -> afk/art/props/rl_<name>.js   (PACK=1: only the packing)
H=$(cd "$(dirname "$0")" && pwd); HW=$(cygpath -m "$H"); W=$1; shift; export PYTHONDONTWRITEBYTECODE=1
for n in "$@"; do
[ -z "$PACK" ] && { J=$(python "$HW/pack.py" --gear $n | tr -d '\r'); bash "$H/../afk-heroes/rungear.sh" "$W/m/$n.glb" "$W/g" $n "$J" | tail -2; }
python "$HW/pack.py" "$W/g" $n; done
