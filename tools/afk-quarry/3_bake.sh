# 3_bake.sh workdir name ... : workdir/m/<name>.glb -> ../afk-heroes/gear.py in Blender (low copy, colour, normals) -> pack.py -> afk/art/quarry/<name>.js
# (PACK=1: only the packing again. Blender takes its turn: call it through ../afk-heroes/looks/heavy.sh)
H=$(cd "$(dirname "$0")" && pwd); HW=$(cygpath -m "$H"); W=$1; shift; export PYTHONDONTWRITEBYTECODE=1
for n in "$@"; do
[ -z "$PACK" ] && { J=$(python "$HW/gearargs.py" "$W/m/$n.glb" $n | tr -d '\r'); bash "$H/../afk-heroes/rungear.sh" "$W/m/$n.glb" "$W/g" $n "$J" | tail -${TAIL:-3}; }
[ -z "$BAKE" ] && python "$HW/pack.py" "$W/g" $n --look; done
