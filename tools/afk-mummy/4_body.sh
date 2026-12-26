# 4_body.sh workdir name [faces]: a rank's body from its raw model and pictures to <name>_rig.json and its maps (Blender twice, about 1 minute): run1.sh and register.py first (run.sh)
H=$(cd "$(dirname "$0")" && pwd); T=$H/../afk-heroes; TW=$(cygpath -m "$T"); B=$1/b; n=$2; rm -f "$B/$n"_*orig* "$B/$n"_col_s2.png "$B/$n"_nrm_s2.png "$B/$n"_col_clean.png
HEADZ=1.41 UVSMOOTH=8 UVCHART=${UVCHART:-60} UVSPLIT=1 bash "$T/run2.sh" $n "$B" ${3:-25000} metal | grep -E "rror|lo faces"; bash "$T/run3.sh" $n "$B" | tail -2 | head -1
bash "$H/5_paint.sh" "$1" $n
