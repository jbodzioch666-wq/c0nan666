# lantern.sh workdir step ... : the pictures and models of the Lanternbearer's other shapes, lantern1 (tiers 1-3), lantern3 (7-9), lantern4 (10-12), 2026-12-23, before body.sh; steps fronts | backs | sides (ComfyUI must run: FLUX.2 klein edit), models (TRELLIS.2).
# Run each under the lock (heavy.sh "who" comfy -- bash lantern.sh ...). A record as much as a script: look at each picture before the next step. workdir ~/Tools/comfy-gen/afk-looks2/lantern/body
# Design pictures: ../../designs/picks/lantern1|3|4.png. The head is not made: it is the present Lanternbearer's own (keephead.py cut, keep_lantern.json).
W=$1; shift; cd "$W" || exit 1; W=$(pwd -W); mkdir -p p r m/t s o h; CG=~/Tools/comfy-gen; D=$CG/afk-looks2/designs/picks; T=$(cygpath -m "$(cd "$(dirname "$0")/.." && pwd)")
ed() { local n=$1 s=$2 k=$3 w=$4 h=$5 p=$6; shift 6; [ -z "$ONLY" ] || [[ " $ONLY " == *" $n "* ]] || return; python $CG/edit.py "$p" "$@" --n ${N:-$k} --w $w --h $h --seed $s --name $n --out p; }   # name, first seed, how many, size, prompt, pictures
t3() { [ -z "$ONLY" ] || [[ " $ONLY " == *" $1 "* ]] || return; python $CG/to3d.py "$W/m/$1.png" --trellis --remesh 1024 --faces 600000 --seed $2 --out "$W/m/t"; mv m/t/$1_trellis.glb m/$1_$2.glb; }
L="The light is soft, flat and even from all sides, an overcast light tent, without bright hot spots and without any dark reflections on the metal"
for step in "$@"; do case $step in
fronts)
  K="Keep this picture as it is: the same figure with the same lizard head, the same armour and clothes with every plate, border and ornament in its place, the same A-pose, the same framing and size, only sharper and more finely detailed. Change these things only: both hands are open and relaxed, covered in fine bronze brown reptile scales like the head, each finger ending in a short dark claw, the five fingers of each hand straight and spread a little apart, every finger clearly separate"
  ed f1 81100 5 1344 2016 "$K. The cream linen tunic is clean and whole, the grey brown quilted gambeson has neat diamond stitching, the ring mail collar on the shoulders is clean grey steel with a straight lower edge, no loose threads, no holes. $L." $D/lantern1.png
  ed f3 81300 5 1344 2016 "$K. The plates are clean neutral medium grey satin steel with their fluted rays, the borders and the suns polished gold, crisp; the long skirt of cream linen has its gold embroidered borders; behind its slits the legs wear dark steel ring mail down to the greaves; dark steel ring mail sleeves. $L." $D/lantern3.png
  # (lantern4's shoulder rays shortened in the picture first)
  python "$T/looks/shortray.py" $D/lantern4.png r/l4.png 0.42 17 '[[280,251.25,259.5,217],[241.25,282.5,210.75,259.5],[212.5,340,182.5,331.75],[560,248.75,580,214.5],[607.5,280,635.5,257.5],[637.5,337.5,668,329.25]]'
  ed f4 81400 5 1344 2016 "$K. The shoulder rays stay as short and thick as they are here. All white enamelled plates, the bracers and the greaves are now one even matt pale blue grey enamel, smooth, without reflections; the borders, the rays, the collar, the belt and the big sun on the breast with its amber stone stay polished gold, crisp. The long split skirt stays cream linen with its gold embroidered borders. In the open front of the skirt both legs are fully clothed from hip to knee in dark steel ring mail trousers, no bare skin. $L." r/l4.png
;;
esac; done
