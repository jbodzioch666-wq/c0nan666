# The mummies

`afk/art/foes/mummy.js`: three bodies (common, royal, priest) and a staff, worn by `afk/src/foeskin3d.js` on DC3D's joints. Work folder `~/Tools/comfy-gen/afk-mummy` (p pictures, m raw models, b bodies).

1. `comfy.sh LOG bash 1_pictures.sh W thin wrap ...`: its own ComfyUI for one command, watched: it stops itself when Windows has under 3 GB of commit left. FLUX holds 7-9 GB, TRELLIS up to 11: start at 12 and 13 GB free.
   Order: `thin` the corpse, `wrap` its linen, `royal` and `priest` over that one figure ("Keep this mummy exactly as it is, add only ..."; other words lost the skull or the linen), the backs, `staff`, `matte`. The chosen ones: `picks.sh`.
2. `comfy.sh LOG bash 2_models.sh W`: TRELLIS, one model at a time.
3. `run.sh W`: bodies (`4_body.sh`: 25000 triangles, weights by `../afk-heroes/spec/mummy*.json`, painted from front and back), staff (`staff.py`: thinner), `pack.py`.
   `5_paint.sh W name`: only colours and maps again. `3_maps.py`: broad tone from the raw model (the pictures' tones jump at the shoulders), dirt, gold, the ember.
   `cloth.py`: where torn ends are sewn on (`ENDS`); the long cloths are found by colour (spec `cloths`), and faces the model grew between cloth and leg are cut out.
   `hands.js`: the fingers' bones and three poses, by the game's own hands3d.js. `pack.py` takes the hips off the shins.

Look: `node look.js OUT [--ranks=barrows:2,barrows:e,necropolis:4] [--parts=round,close,game,phone,card,ms] [--old=1]`; motion: `../afk-motion/foe.js strips|death OUT barrows:2,...`. `rigdump.js`: DC3D's joints in numbers.
