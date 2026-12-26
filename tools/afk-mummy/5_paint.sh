# 5_paint.sh workdir name: the texture and maps again on the body as it is (30 s; 4_body.sh does it too)
H=$(cd "$(dirname "$0")" && pwd); TW=$(cygpath -m "$H/../afk-heroes"); B=$1/b; n=$2; [ -e "$B/${n}_col_s2.png" ] && cp "$B/${n}_col_s2.png" "$B/${n}_col.png"; [ -e "$B/${n}_nrm_s2.png" ] && cp "$B/${n}_nrm_s2.png" "$B/${n}_nrm.png"; [ -e "$B/${n}_rig_orig.json" ] && cp "$B/${n}_rig_orig.json" "$B/${n}_rig.json"
rm -f "$B/${n}"_col_orig.png "$B/${n}"_nrm_orig.png "$B/${n}"_col_clean.png "$B/${n}"_rig_orig.json
python "$TW/photobake.py" "$B" $n --bump 2.0 --tone 0.92 | tail -1; python "$TW/texfix.py" "$B" $n --eye 1.62 --photo --normals | tail -1; python "$(cygpath -m "$H/3_maps.py")" "$B" $n
