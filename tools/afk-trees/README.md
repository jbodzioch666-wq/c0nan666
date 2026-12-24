# The woods of woodcutting: from a picture to the game

`afk/src/trees3d.js` grows the trees from numbers (`SPEC`: trunk, lobes, roots, boughs, how the sprays hang); the pictures on them come from here,
one file a wood: `afk/art/trees/<wood>.js` (0.4 to 1.2 MB, loaded only when that wood is cut).

    W=~/Tools/comfy-gen/afk-trees                                  # raw work files (as C:/... for Python)
    COMFYLOG=$W/comfy.log bash tools/afk-heroes/looks/heavy.sh "who" comfy -- python tools/afk-trees/1_pictures.py $W [--n 4] [wood[:kind] ...]
    python tools/afk-trees/2_pack.py $W afk/art/trees [wood ...]   # check sheets in $W/s/<wood>.png
    node tools/afk-trees/shoot.js --out=DIR [--cls=pyro] [--tiers=1,6] [--phone] [--close] [--banner]   # through the game's camera

1. **Words** (`woods.py`, `WOODS`): for each species a prompt a kind: `bark` (a flat scan, grain upright), `cut` (the sawn face from above), `spray0`,
   `spray1` (one twig hanging straight down, alone on a plain ground: white for dark leaves, black for light ones; `bg` says which), `fall` (single leaves
   laid apart). The seed is fixed: the same words give the same picture. `1_pictures.py` makes what is missing (delete a picture to have it made again).
2. **Pick** (`PICK`): which seed, and how it is treated: `tone` the mean colour it is brought to (measured on the painted log icon, a little darker than
   the icon: the scene's light is strong), `crop`, `crack` (colour in the deep places), `rough`, `glint`, `leaf` (gain r g b), `lsat`, `fronds` (parts of a picture).
3. **Pack**: bark made to tile, its height read from its brightness, normal and roughness from the height; the sprays cut out by their ground's colour, their
   edge colours drawn outward (no pale rim), laid in one atlas with their cells and aspect; each fallen leaf found by itself; the chips' colour from the cut.
   `h` is a small height field for the trunk's own relief.
4. **Grow**: a line in `SPEC`. Look at desktop, phone and `--close`, beside `afk/icons/log<tier>.webp`.

What went wrong before: leaves come out far too pale if left as bright as their picture; a bark whose picture has boards or straight lines reads as planks (say
"living tree, not boards"); normals of a noisy bark make the file too big and the trunk glitter.

**Other plants** (herbs, fibre): the same steps hold. A plant is a few stems (`limb`) and cards (`spray`), so it wants `spray` pictures of its leaves, flowers and
whole stalks, no `bark` or `cut`; `leaves()` in `2_pack.py` and `leafMat` (soft edges, light through the leaf, sway) can be used as they are. Give the plant's tier and
place to a manager like `AFKTrees.create`: built out of sight, shaders and pictures on the card first, then shown in one frame. One held in the hand is one more
mesh of the same geometry without the sway (`aS.y` 0).
