# The mounts' tack

What a mount wears that is a thing of its own (the saddle) is made here by image-to-3D; straps, cloths and leaves are laid on the animal by `afk/src/mount3d.js`.

1. `python 1_pictures.py <workdir>` pictures (FLUX, a running ComfyUI), words and seeds in `pieces.py`
2. `bash 2_models.sh <workdir> saddle_71000` models (TRELLIS.2)
3. `bash 3_bake.sh <workdir> saddle 71000` bake in Blender and pack: `afk/art/props/mt_<name>.js` (`PACK=1`: pack again only)

Steps 1 to 3 run under `../afk-heroes/looks/heavy.sh`. Work folder: `~/Tools/comfy-gen/afk-mounts`.

A new mount is a line in `MOUNTS` in mount3d.js: a DC3D creature (`dc`, no download) with a `coat` and a `tack`, or a still model of `art/props` (`still`) with `bones` and `weigh`. Its button on the Collection page comes with the line.

## beasts/ (2026-12-24): the eight mounts of `afk/src/mount3d_more.js`

`beasts.py` holds everything (prompts, seeds, picks, gear.py's and packprop.py's numbers, which model goes in which file); work folder `~/Tools/comfy-gen/afk-mounts2` (p, m, g, o).
`1_pictures.py`, `2_models.sh`, `3_bake.sh <work> [names]` under the heavy lock (`tools/afk-heroes/looks/heavy.sh`), then `python pack.py <work> [names]` (no lock) writes `art/props/mt_land.js`, `mt_vault.js`, `mt_wing.js`.
`bend.py`, run by pack.py: heads TRELLIS made looking aside turned to the front (camel, ram), the ray's wings evened and its lobes shortened, the seahorse's loose ring drawn out to the end of its tail, the ram's nape.
gear.py: `uvChart` lays a fur or bone animal's atlas out in big pieces (its confetti took the texture's room); a thin or hairy model wants `remesh` with `solid`, or loose bits stay.
