# 3_bake.sh workdir name ... : workdir/m/<name>_<PICK>.glb -> ../../afk-heroes/gear.py in Blender (low copy, colour, normals) -> workdir/g; then pack.py
H=$(cd "$(dirname "$0")" && pwd); HW=$(cygpath -m "$H"); W=$1; shift; export PYTHONDONTWRITEBYTECODE=1
for n in "$@"; do J=$(cd "$HW" && python -c "import json,sys;from beasts import *;n=sys.argv[1];print(PICK[n]);print(json.dumps(dict(GEAR,**BAKE[n])))" $n | tr -d '\r')
bash "$H/../../afk-heroes/rungear.sh" "$W/m/${n}_$(echo "$J" | head -1).glb" "$W/g" $n "$(echo "$J" | tail -1)" | tail -4; done
