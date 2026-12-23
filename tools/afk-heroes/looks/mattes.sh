# bash mattes.sh p/x.png ... -> p/x_m.png (the piece cut out of its picture; ComfyUI must be up)
A=(); for f in "$@"; do [ -f "${f%.png}_m.png" ] || A+=("$f" "${f%.png}_m.png"); done
[ ${#A[@]} -gt 0 ] && python "$(dirname "$0")/../matte.py" "${A[@]}"
