# 3_bake.sh workdir name ... : workdir/m/<name>.glb -> gear.py in Blender (params.json 'gear' over the defaults) -> packprop.py -> afk/art/props/<name>.js
# (PACK=1: only the packing again)
H=$(cd "$(dirname "$0")" && pwd); HW=$(cygpath -m "$H"); W=$1; shift; export PYTHONDONTWRITEBYTECODE=1
for n in "$@"; do
[ -z "$PACK" ] && { J=$(python "$HW/gearargs.py" $n | tr -d '\r'); bash "$H/../afk-heroes/rungear.sh" "$W/m/$n.glb" "$W/g" $n "$J" | tail -${TAIL:-3}; }
python "$HW/packprop.py" "$W/g" $n; done
