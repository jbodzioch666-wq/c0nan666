# run.sh workdir : everything after the pictures and raw models (1_pictures.sh, 2_models.sh): the three bodies, the staff, afk/art/foes/mummy.js (Blender, about 8 minutes)
H=$(cd "$(dirname "$0")" && pwd); T=$H/../afk-heroes; W=$(cygpath -m "$1"); M=$(cygpath -m "$H"); . "$H/picks.sh"; mkdir -p "$W/b"
for q in "mummy $BODY $BACK" "mummyking $ROYAL $BACKR" "mummypriest $PRIEST $BACKP"; do set -- $q
  bash "$T/run1.sh" $1 "$W/m/$1.glb" "$W/p/$2.png" "$W/b"; python "$(cygpath -m "$T/register.py")" "$W/b" $1 "$W/p/$2.png" "$W/p/$3.png"; bash "$H/4_body.sh" "$W" $1; done
bash "$T/rungear.sh" "$W/m/staff.glb" "$W/b" staff "{\"len\":1.62,\"sizeAxis\":\"Y\",\"origin\":\"grip\",\"gripf\":0.56,\"tris\":2200,\"res\":1024,\"remesh\":0.008,\"project\":\"$W/p/$STAFF.png\"}"
python "$M/staff.py" "$W/b"; python "$M/pack.py" "$W/b"
