# The great hall's showpieces

`1_pictures.py` (FLUX) -> `../afk-bronze/2_models.sh` (TRELLIS) -> `3_pack.py` (with `2_low.py` in Blender) -> `afk/art/hall/grand.js`; `4_medals.py` the medals; choices in `picks.json`.

## A piece with pictures of its own (2026-12-25: fifteen trophies)

`python 5_fine.py <workdir> [--only a,b] [--look dir]` puts the pieces of picks.json "fine" into grand.js, those marked `"two"` into grand2.js (their ids also in `TWO`, showcase3d.js; 3_pack.py runs it at its end). Work files: `<workdir>/trophies2/` p (pictures), m (raw models), v (views), low.

1. Picture: gen.py with 1_pictures.py's ending. Kept: `shell_b_85303`, `collar_d_87001` (the collar cut out on white: with a soft shadow in its opening TRELLIS closed it with a plate), painted over with `paint_c_87200`; the pelt `pelt_c_85603` (a skin rug from above, a cream felt border), then edit.py with a spotted one beside it: `pelt_g_85950`.
2. Model: `to3d_up.py <picture> --trellis --seed 42 --up 1024 --remesh 1024 --faces 900000` (60-100 s): its colours are fine enough to be used all round. Things seen flat come out lying: `pitch` 90 and a `roll`.
3. 5_low.py: about 10000 triangles, what no eye in the hall reaches left out, a layout of its own. Fur needs `voxel` (one closed skin), or the collapse tears it.
4. Did the model lose its markings (the pelt)? `python view.py <workdir> <piece>` draws it from the front, edit.py paints over that ("keeping its exact outline"), `"paint": "<picture>"` lays it on. No fitting needed. `"own": 1`: what the paint does not reach keeps the model's colours (the hat's inner brim), not the nearest paint's.
5. Colours in picks.json: `gamma` (below 1 darker), `sat`, `dye` [[r, g, b, width], factor], `brass` (what is metal, by its colour), `metal` (all of it, 0..1), `rough`, `env`, `glow` [least red over blue, all of it, strength] and `lit` (what shines by itself, no light), `carve` (what is `brass` lies in a groove),
   `turn` (which side is the front, before the paint), `show` (turned once more after it).
6. `python 6_icons.py --only=a,b` photographs the finished pieces for `afk/icons/<id>.webp` (nothing to cut out: no halo, no shadow).

Learned on the ten: look at the raw model from behind too, the better side is often there (the claw, the mane, both `turn`ed). TRELLIS gives washed-out colours to bone, hair and glowing things: step 4 cures all of them. A mane or a fist easily becomes a face: ask for
no straps, studs or knuckle rows, and look at it small. FLUX draws "runes" as real script: ask for zigzags, rings and bars, or draw them on the view yourself (the knuckle) and let edit.py make them stone. Loose hair runs TRELLIS out of memory: ask for heavy clay-like locks. White pieces want `gamma` 0.6 to 0.8 in the hall.
