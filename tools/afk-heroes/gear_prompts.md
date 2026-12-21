# Hero gear art: the pictures and the settings used (2026-12-20)

FLUX.2 klein (distilled, 4 steps) through `~/Tools/comfy-gen/gen.py "<prompt><S>" --n 4 --name hb2_<piece> --seed <s>`, the pick
through `~/Tools/comfy-gen/to3d.py out/<pick>.png --trellis` (TRELLIS.2: 20 s to 6 min each, 30-660 MB glb), then
`rungear.sh` (gear.py in Blender) and `packgear.py`.

S = ", a single object, isolated on a plain light grey background, studio lighting, whole object in frame with margin, photoreal
product photograph, realistic materials, worn and used, medieval, no text, no hands, no person"

| piece | prompt | pick | gear.py params |
| --- | --- | --- | --- |
| warden_helm | a medieval knight's visored great bascinet helmet, polished but battle-worn steel, rounded skull, pointed visor closed with eye slits and breathing holes, mail-free plate gorget, a narrow dark red leather trim band and brass rivets, front three-quarter view | hb2_helm_101 | `{"len":0.3,"sizeAxis":"Y","origin":"centre","tris":9000,"res":1024,"remesh":0.0018}`; packgear `--rot "Y,-90" --median 3` (the picture was a 3/4 view) |
| warden_cape | a medieval knight's long cloak, heavy dark crimson red wool cape, hanging straight down as if worn by an invisible person, seen from the back, falling from shoulder width to the calves in vertical folds, a steel clasp chain at the collar, slightly weathered hem | hb2_cape_202 | `{"len":1.1,"sizeAxis":"Y","origin":"top","rot":[["Y",180]],"sheet":[56,110],"sheetTop":0.04,"tris":12000,"res":1024,"metalSat":0.12,"gain":5,"cage":0.03,"project":"<the picture>","projBack":true}`; packgear `--fill` |
| warden_sword | a medieval knight's longsword, straight double-edged polished steel blade with a fuller, simple steel cross guard, grip wrapped in dark red leather, round steel pommel, standing upright, side view | hb2_sword_303 | `{"len":1.0,"sizeAxis":"Y","origin":"grip","gripf":0.1,"rot":[["Z",180]],"tris":5000,"res":1024,"cage":0.006,"remesh":0.0012}` |
| warden_shield | a medieval heater shield, front view, wooden shield faced in dark crimson red painted leather with a worn steel rim, emblem painted in pale silver: a simple tower gate with a single flame rising above it, battle-scarred paint | hb2_shield_401 | `{"len":0.78,"sizeAxis":"Y","origin":"centre","tris":6000,"res":1024,"remesh":0.0015,"solid":0.008,"metalSat":0.2,"project":"<the picture>"}`; packgear `--paint` |
| vow_helm | a dwarven warrior's open helmet with no visor and no face mask, the whole face opening wide and empty: a rounded steel dome with a raised crest ridge from front to back, a broad brass brow band with brass rivets, a short narrow nasal bar, two small steel cheek plates hanging at the sides, a short steel neck guard at the back, polished but battle-worn steel, seen from the front three-quarter view | hb3_helm_512 (500-503 came out as skull-face masks) | `{"len":0.3,"sizeAxis":"Y","origin":"centre","tris":9000,"res":1024,"remesh":0.0018}`; packgear `--rot "Y,-90" --median 3 --fill` (the face opening came out toward +X) |
| vow_hammer | a heavy one-handed dwarven warhammer, a large rectangular block-shaped steel hammer head with flat striking faces, brass corner studs and brass bands, an engraved geometric knot panel on its side, a thick wooden haft wrapped in dark brown leather with brass rings and a brass pommel, standing upright with the hammer head at the top, side view | hb3_hammer_600 | `{"len":0.78,"sizeAxis":"Y","origin":"grip","gripf":0.16,"tris":5000,"res":1024,"remesh":0.0025,"solid":0.006}` (TRELLIS turned it inside out; remesh alone left holes and confetti uvs) |
| vow_shield | a round dwarven shield, front view, thick wooden shield faced in pale blue painted leather with a broad brass rim and a domed steel boss in the centre, an emblem painted in gold around the boss: a simple anvil beneath a six-pointed star, brass rivets round the rim, battle-scarred worn paint | hb3_shield_702 | `{"len":0.66,"sizeAxis":"Y","origin":"centre","tris":6000,"res":1024,"remesh":0.0015,"solid":0.008,"metalSat":0.2,"project":"<the picture>"}`; the back painted as plain dark boards (texmap); packgear `--paint` |
| stalker_bow | a tall medieval longbow of dark polished yew wood, a single stave curved in a gentle even arc, thick limbs tapering to horn nock tips at both ends, a grip in the middle wrapped in dark green leather with a small arrow rest, unstrung with no bowstring, standing upright, side view showing its full curve (768x1344) | hb4_bow_802 | `{"len":1.0,"sizeAxis":"Y","origin":"centre","tris":5000,"res":1024,"solid":0.003,"remesh":0.0012,"metalSat":0.03,"cage":0.004}` (faces reversed by gear.py); body3d `holdBow` straightens it, finds the tips and grip, strings and bends it |
| stalker_quiver | a medieval archer's back quiver, a long tapered tube of dark brown tooled leather with panels of dark green dyed leather, brass fittings and a stitched seam, a leather shoulder strap with a brass buckle, full of about twelve wooden arrows with grey goose feather fletching sticking out of the top, standing upright, front three-quarter view | hb4_quiver_901 | `{"len":0.62,"sizeAxis":"Y","origin":"centre","rot":[["X",90]],"tris":7000,"res":1024,"remesh":0.0018,"metalSat":0.1}` (TRELLIS laid it along Z: without `rot X 90` the size axis was wrong and the remesh never ran: 86k tris, 7 MB) |
| hex_wand | a warlock's short magic wand of dark blackthorn wood, straight with a slight natural taper and knots, the handle wrapped in dark violet leather cord, a small blackened silver ferrule, its tip carved like a small clawed bone holding a small faceted deep violet crystal, standing upright with the crystal at the top, side view (768x1344) | hb5_wand_5600 | `{"len":0.46,"sizeAxis":"Y","origin":"grip","gripf":0.2,"tris":4000,"res":1024,"cage":0.003,"remesh":0.0007,"metalSat":0.12,"gain":2.4,"sat":0.75}` (the auto gain hit 4.0 on the dark wood and turned the violet cord neon pink: gain and sat set by hand) |
| hex_grimoire | a thick medieval grimoire, a closed heavy book bound in dark oxblood brown tooled leather with raised bands on the spine, blackened iron corner guards on all four corners, a blackened iron clasp strap across the fore edge, a small engraved iron sigil plate in the centre of the front cover, thick yellowed page edges, standing upright, front three-quarter view showing the front cover and the spine | hb5_book_5702 | `{"len":0.27,"sizeAxis":"Y","origin":"centre","tris":5000,"res":1024,"solid":0.004,"remesh":0.002,"metalSat":0.12,"project":"<the picture>"}` (without `solid` the remeshed block stalled at 8.5k faces with confetti uvs; TRELLIS made a 764 MB, 16 M point glb: 10 minutes in Blender) |

Notes
- TRELLIS keeps the picture's camera: the side the picture shows faces +Z in the game frame (a back view of a cape: `rot Y 180`
  so its outer side faces the hero's back; an upright sword with the blade down: `rot Z 180`).
- `remesh` (a voxel size) for solid pieces: the raw surface's decimation stalls at 20-40k faces otherwise. Thin sheets (a
  shield's face) need `solid` first or the voxels lose them; a cape is a `sheet` (a shell cut by normals came out full of holes,
  and the raw cloth collapses into shards).
- The model's own colours are poor on thin or folded parts (the shield's face came out a blur of its emblem and its back):
  `project` lays the FLUX picture over the faces turned to its camera.
- Every prompt ends with: ", a single object, isolated on a plain light grey background, studio lighting, whole object in frame
  with margin, photoreal product photograph, realistic materials, worn and used, medieval, no text, no hands, no person".
- A shield's back: the projection and TRELLIS put the emblem on both sides; the back's texels (normal z < -0.3, inside the rim)
  are repainted plain (warden_shield, vow_shield).
- The raw models are huge (4-14 M points): a piece takes 1-10 minutes in Blender, most of it the Python island search.
- A piece TRELLIS lays along another axis than `sizeAxis` (the quiver came out lying along Z) is scaled by the wrong length and
  the remesh voxel is then too small to run: the log shows only "decimated" lines and no "remeshed". Check the raw glb's extents
  first and stand it up with `rot`.

## Body references (FLUX.2 klein edit, `~/Tools/comfy-gen/edit.py`, 1024x1536)

- stalker (seed 400, from the user's pick `4_stalker.png`): "Image 1 shows a character. Show the same wood elf woman with the same
  face, the same pointed ears, the same two long braids, the same dark green and brown leather armour, short leather skirt, knee
  guards and tall boots, her hood down on her back, now standing in an A-pose: both arms straight and held out and down about 40
  degrees away from the body, hands open and empty with relaxed fingers, nothing in her hands, no bow, legs a little apart, facing
  the camera straight on, full body from head to boots in frame, plain light grey studio background, photoreal, realistic" (pick
  hb4_ref_402).
- elfwork (seed 420, an edit of the Stalker A-pose reference): the same woman, the same A-pose, "an undyed linen shirt with the
  sleeves rolled up to the elbows, a laced sleeveless vest of soft dark green leather, a plain brown leather belt, fitted brown wool
  trousers, and soft brown leather boots to mid-calf, no armour, no hood, no weapons" (pick hb4_work_421).
- Both: TRELLIS `--remesh 768 --faces 400000`, `run2.sh <name> <dir> 30000` (no metal), `texfix.py --eye 1.64 / 1.635 --photo`.
  The elves' heads came out 1.5 cm low against the photo: fit.py now fits the head on its own (`head` in the fit json, HEADFIT
  env, 0.26 m by default) and stage2 blends to it under the chin; the middle of the face takes the photo whatever the ray test
  says, and its creases join the face island (they were baked grey from the model's own colours). `texfix --photo` skips the
  skin-tone fixes (they grey-patched a clean photo face) and flattens the face's normal map fully.

- hex (seed 5102 then two edits, from `gen.py` 1024x1536): "Full body photograph of a medieval fantasy tiefling warlock, a man in his
  thirties ... a medieval knee-length robe-coat of dark violet wool layered over a charcoal grey wool tunic, ... a wide leather belt
  and a second thin belt across the waist with small leather pouches and little bone charms ... Standing in an A-pose ..." (pick
  hb5_hex_5102); FLUX klein would not make the skin red or the horns lie back from a text prompt (it drew human skin and tall horns
  out to the sides): an edit made the skin "a deeper dusky red-mauve colour all over" (hb5_hexe_5201), a second edit at
  `--w 1024 --h 1536` the horns "two small dark grey ridged horns like a young ram's, each growing from above a temple, curling
  tightly back and down close around the side of the head above the ear, hugging the skull, compact" (pick hb5_hexg_5306). Asking
  for horns "swept back" kept giving horns that stood up: the ram's curl is what stays inside the head's outline.
- tfwork (seed 5500, an edit of the hex A-pose reference): the same man, horns, skin and A-pose, "an undyed linen shirt with the
  sleeves rolled up to the elbows, a laced sleeveless work vest of dark brown leather, a plain brown leather belt, fitted grey-brown
  wool trousers, and worn brown leather boots to mid-calf" (pick hb5_work_5502).
- Both: TRELLIS `--remesh 768 --faces 400000`, `run2.sh <name> <dir> 30000`, spec/hex.json (skirt [0.53, 0.92, 0.09] for the coat),
  `texfix.py --eye 1.618 / 1.63 --photo --nrad 0.03 --pale` (white and grey-blue blotches at the nape and behind the ears: the
  backdrop under the hair), then `bgfix.py` (a white streak of backdrop down the inside of a trouser leg). The first `--pale` took
  the cream linen collar for a blotch and painted it brown: it now fills only cold (grey or blue-white) texels.
