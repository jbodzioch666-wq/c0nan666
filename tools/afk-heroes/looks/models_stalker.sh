# models_stalker.sh workdir what ... : TRELLIS.2 on the picked pictures of pictures_stalker.sh (ComfyUI must run), about two to three minutes each: under heavy.sh, a few a turn.
# cloak<n> hood<n> (cloak standing, hood raised; the lowered hood) bow<n> arrow<n> quiver<n> : gear/m/<what>.glb from gear/r/<what>f.png     body<n> : body/m/stalker<n>_42.glb from body/m/stalker<n>.png     mattes: every picture in gear/r and body/r cut out (<x>m.png)
W=$1; cd "$W" || exit 1; W=$(cygpath -m "$PWD"); shift; CG=~/Tools/comfy-gen; T=$(cygpath -m "$(cd "$OLDPWD" && cd "$(dirname "$0")/.." && pwd)")
t3() { python $CG/to3d.py "$W/$1.png" --trellis --remesh 1024 --faces $3 --seed 42 --out "$W/t" | tail -1; mv "t/$(basename $1)_trellis.glb" $2.glb && ls -la $2.glb; }
for x in "$@"; do echo "== $x $(date +%T)"; case $x in
mattes) A=(); for f in gear/r/*.png body/r/*_[fb].png; do case $f in *m.png) ;; *) [ -f "$f" ] && [ ! -f "${f%.png}m.png" ] && A+=("$f" "${f%.png}m.png");; esac; done; [ ${#A[@]} -gt 0 ] && python "$T/matte.py" "${A[@]}" | tail -2;;
cloak*) t3 gear/r/${x}f gear/m/$x 900000;; hood*) t3 gear/r/${x}b gear/m/$x 600000;;
body*) n=stalker${x#body}; t3 body/m/$n body/m/${n}_42 600000;;
*) t3 gear/r/${x}f gear/m/$x 600000;; esac; done
