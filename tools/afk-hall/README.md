# The great hall's showpieces

`1_pictures.py` (FLUX) -> `../afk-bronze/2_models.sh` (TRELLIS) -> `3_pack.py` (with `2_low.py` in Blender) -> `afk/art/hall/grand.js`; `4_medals.py` the medals; choices in `picks.json`.

## A piece with pictures of its own (2026-12-25: the pelt, the turtle shell, Ashpelt's collar)

`python 5_fine.py <workdir> [--only a,b] [--look dir]` puts the pieces of picks.json "fine" into grand.js (3_pack.py runs it at its end). Work files: `<workdir>/trophies2/` p (pictures), m (raw models), v (views), low.

1. Picture: gen.py with 1_pictures.py's ending. Kept: `shell_b_85303`, `collar_d_87001` (the collar cut out on white: with a soft shadow in its opening TRELLIS closed it with a plate), painted over with `paint_c_87200`; the pelt `pelt_c_85603` (a skin rug from above, a cream felt border), then edit.py with a spotted one beside it: `pelt_g_85950`.
2. Model: `to3d_up.py <picture> --trellis --seed 42 --up 1024 --remesh 1024 --faces 900000` (60-100 s): its colours are fine enough to be used all round. Things seen flat come out lying: `pitch` 90 and a `roll`.
3. 5_low.py: about 10000 triangles, what no eye in the hall reaches left out, a layout of its own. Fur needs `voxel` (one closed skin), or the collapse tears it.
4. Did the model lose its markings (the pelt)? `python view.py <workdir> <piece>` draws it from the front, edit.py paints over that ("keeping its exact outline"), `"paint": "<picture>"` lays it on. No fitting needed.
5. Colours in picks.json: `gamma` (below 1 darker), `sat`, `dye` [[r, g, b, width], factor], `brass` (what is metal, by its colour), `rough`, `env`.
