#!/bin/bash
# the kit monsters' hands made again: bash tools/mob3d/hands/make.sh [kits...] (none: all). Needs NODE_PATH (playwright) and THREE_JS as the tests do; about 20 s.
# KEEPGEO=1: the weapons and grips of work/geo.json as they are (only the bake again). Look at the sheets after (README)
set -e
D=$(cd "$(dirname "$0")" && (pwd -W 2>/dev/null || pwd)); export HANDS_WORK=${HANDS_WORK:-$D/work}; mkdir -p "$HANDS_WORK"; cd "$D/../../.."
[ -n "$KEEPGEO" ] || ZGEO="$HANDS_WORK/geo.json" node tools/tests/run.js --headed zkithands
node "$D/bake.js" "$@"; node "$D/pack.js"; ${PYTHON:-python} "$D/table.py"
