# The mounts' tack

What a mount wears that is a thing of its own (the saddle) is made here by image-to-3D; straps, cloths and leaves are laid on the animal by `afk/src/mount3d.js`.

1. `python 1_pictures.py <workdir>` pictures (FLUX, a running ComfyUI), words and seeds in `pieces.py`
2. `bash 2_models.sh <workdir> saddle_71000` models (TRELLIS.2)
3. `bash 3_bake.sh <workdir> saddle 71000` bake in Blender and pack: `afk/art/props/mt_<name>.js` (`PACK=1`: pack again only)

Steps 1 to 3 run under `../afk-heroes/looks/heavy.sh`. Work folder: `~/Tools/comfy-gen/afk-mounts`.

A new mount is a line in `MOUNTS` in mount3d.js: a DC3D creature (`dc`, no download) with a `coat` and a `tack`, or a still model of `art/props` (`still`) with `bones` and `weigh`. Its button on the Collection page comes with the line.
