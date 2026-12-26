# tools/afk-octopus: the skin of the octopus kin

`python tools/afk-octopus/make.py <workdir> [--size 1024]` writes `afk/art/octopus.js` (2.9 MB; about 2 minutes at 2048, 25 s at 1024 for a look) and the three pictures (col, nrm, mr) into the work folder.
numpy, scipy and PIL only: no pictures, no models from outside, no graphics card. (`~/Tools/comfy-gen/afk-octopus` holds the last run's pictures.)

- The form is made of numbers: `AX` the bent line of head and sac, `RAD` its half widths along it, `big` the folds the mesh shows, `wid` an arm's taper (the same line stands in `octopus3d.js`: change both), `webat` the web.
  One closed skin: eight arms, the web between them, the body grown out of their loop, the mouth's side. On it suckers (two rows, 21 a row as cups, the rest painted), eyes with lids, the siphon, papillae.
  Barnacles (`barnacles`) and the crest (`crest`) are parts of their own at the end of the index list: `parts` in the file.
- The skin is a function of a point in space (`skin`, `noise.py`), so it goes on across the edges of the atlas (`CH`): every texel asks for the colour at its own place. Near the crown body, web and arms ask in the arm's own frame.
  Only one skin is baked, the giant's rust. The others are recoloured in the shader by its brightness (`LOOKS` in `afk/src/octopus3d.js`). mr: G roughness, R scars (Kraken), B small lights (the Thing Below, the herald).
- Bones: 0 the head, 1-3 the sac, then 24 an arm; weights are written here (`armw`, `bodyw`, `headshare`).
- Lengths are DC3D's tentacle rig's; y up, +z the face, the origin its head joint.

Look at it: `node tools/afk-motion/foe.js strips <dir> saltmarrow:4,brinewrack:r,drownchapel:r,abyss:e --n=6`, also `death` and `measure`. Test `octopus`.
