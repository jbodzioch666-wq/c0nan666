# The item pictures of Depthcrawl AFK

Two ways, one look (one object, soft key light, a thin warm rim light, a very dark brown-black ground, 128 x 128 WebP).

## Worn weapons and armour: photographed

`node tools/afk-icons/shoot.js` takes the 3D pieces the heroes wear (`page.js`, `parts.js`; its header has the options).

## Rings, amulets and the five tools: painted

`paint.py` holds the design of every tier it made, the family's prompt and the picks. FLUX.2 klein through ComfyUI, on this PC only.

    W=~/Tools/comfy-gen/afk-icons-tiers          # ref/ full-size pictures to start from, p/ what was drawn
    LOCK=... bash tools/afk-heroes/looks/heavy.sh "icons" comfy -- python tools/afk-icons/paint.py $W draw [--way edit] [--n 4] [keys]
    python tools/afk-icons/paint.py $W cands out.png [keys]     # look, then write the names into PICKS
    python tools/afk-icons/paint.py $W pack                     # afk/icons/<key>.webp
    python tools/afk-icons/paint.py $W sheet <outdir>           # all 7 kinds x 12 tiers at 128, 64, 44 and 32 px

- `--way edit` (a picture of the same kind given along, "replace the object in image 1 with ...") keeps angle, size and light; `gen` (words only) is freer and often tilts the piece another way.
- The metal's words are those the bars were painted with, the gem's those of the gem, a rod's wood that of the plank: the picture has to be known by them in a bag. Look at the 32 px sheet, next to its neighbours.
- Tiers 1 to 6, 8 and 10 of most kinds are from the first icon rounds (2026-12-20), made with the same family prompt (their designs are not in the table).
- A new picture needs no change in `icons.js` (`<kind><tier>.webp` for all 12 tiers). Test: `icons-gear`.
