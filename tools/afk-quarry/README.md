# The animals of skinning: from a picture to the game

`afk/src/quarry3d.js` lays one animal and builds one land a node (`skin1` Hare Meadow ... `skin12` Wyrm Graveyard). The animals come from here, one still mesh a file:
`afk/art/quarry/<node>.js`, loaded only when it is skinned (a missing file: the old carcass).

    W=~/Tools/comfy-gen/afk-quarry                                 # raw work files (as C:/... for Python): p pictures, m models, g bakes
    H=tools/afk-heroes/looks/heavy.sh                              # (the shared lock: ComfyUI and Blender take turns)
    COMFYLOG=$W/comfy.log bash $H "who" comfy -- python tools/afk-quarry/1_pictures.py $W [--n 3] [--from 0] [skin1 ...]
    COMFYLOG=$W/comfy.log bash $H "who" comfy -- bash tools/afk-quarry/2_models.sh $W skin1 ...      # the picked picture (PICK) through TRELLIS.2
    bash $H "who" -- bash tools/afk-quarry/3_bake.sh $W skin1 ...  # Blender: a low copy and its pictures, then pack.py (PACK=1: pack.py alone, no lock needed)
    node tools/afk-quarry/shoot.js --out=DIR [--cls=pyro] [--nodes=skin1,skin5] [--phone] [--close] [--cam=JSON] [--time]   # through the game's camera

- **beasts.py**: the words (`B`, `HOW`, `FLAT`, `OWN`), the pick (`PICK`), the bake (`GEAR`, `BAKE`), how it lies and looks (`PACK`: length, turn, roll, fur, colours).
- TRELLIS stands an animal up when it can (one stretched on its side became a running one): a picture of it resting on its belly or with its legs folded keeps the lie. It turns it to face +z.
- **pack.py** lays it down, looks for the place under the knife and measures the fur's length from how thick the body is there. `--look`: `g/<node>_top.png`, from above: red the knife,
  green the left hand, blue the hero. The knife is at the same spot of the world for all eight heroes (work3d.js `hideAt` lowers knife and hand by up to 23 and 18 cm).
- Light, ground, plants and weather: `LANDS` in quarry3d.js. Fur, shine, chips, stone: `BEASTS`.
- The last step of the lie: the least push over the ground that brings the skin itself to the blade's point as it lands (`TIP`, measured in the game). Test: `quarry` [--cls=pyro,reaver].
