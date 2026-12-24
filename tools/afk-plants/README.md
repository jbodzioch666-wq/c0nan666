# The plants of herbalism: from a picture to the game

`afk/src/plants3d.js` grows the twelve herbs and twelve fibre plants (`SPEC`: height, stalks a clump, lean; the root, the mushroom, the moss and the vine have shapes of
their own), the bundle, and the sheaf in the reaper's left fist. The pictures on them come from here, one file a plant: `afk/art/plants/<plant>.js`, loaded only when it is picked.

    W=~/Tools/comfy-gen/afk-plants                                 # raw work files (as C:/... for Python)
    COMFYLOG=$W/comfy.log bash tools/afk-heroes/looks/heavy.sh "who" comfy -- python tools/afk-plants/1_pictures.py $W [--n 2] [plant[:kind] ...]
    python tools/afk-plants/2_pack.py $W afk/art/plants [plant ...]    # check sheets in $W/s/<plant>.png
    node tools/afk-plants/shoot.js --out=DIR [--cls=pyro] [--nodes=herb1,fibre6] [--phone] [--close] [--hand]   # through the game's camera

1. **Words** (`plants.py`, `PLANTS`): `st` four whole stalks side by side, not touching, on plain white (or black for pale ones); `low` leaves at the foot; `cap`, `gill` (a mushroom from
   above and from below), `top` (moss from above), `skin` (a flat scan of a root or stem). The seed is fixed.
2. **Pick** (`PICK`): the seed of each kind, and how it is treated: `leaf` gain r g b, `sat`, `use` which of the stalks, `tall` the least height of a stalk, `trim`, `key`, `chip` the flecks' colour, `skint`, `skinbox` the part of the scan, `capsat`, `capk`, `gillk`, `topk`, `lowk`.
3. **Pack**: each stalk found by itself and cut out, the place of its foot noted, everything in one 1024 picture. Uses `key()` and `uri()` of `tools/afk-trees/2_pack.py`.
4. **Grow**: a line in `SPEC`. Look at desktop, phone, `--close` and `--hand` beside `afk/icons/<plant>.webp`.

`shoot.js` closes its browser whatever happens: one left open fills the graphics card and makes FLUX twenty times slower.
