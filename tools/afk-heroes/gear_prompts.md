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

- reaver (seed 6100, `gen.py` 1024x1536): "Full body photograph of a medieval fantasy half-orc barbarian warrior, a powerfully built
  broad-shouldered man in his thirties with grey-green skin, a heavy brow ridge, a broad nose, two small yellowed lower tusks rising
  from his lower jaw over the upper lip, dark eyes, a stern weathered face, black hair shaved at the sides with a long braided
  topknot, a short dark beard. He wears a heavy dark grey wolf fur mantle over both shoulders, a sleeveless dark brown leather jerkin
  with a laced front and riveted leather straps crossing the chest, bare muscular arms, thick dark leather bracers over cloth wraps
  on the forearms, a thick wide leather belt with an iron buckle, a knee-length kilt of overlapping dark leather strips over dark
  leather trousers, heavy fur-trimmed leather boots. Standing in an A-pose: ..." (the hex prompt's A-pose words). FLUX made the
  grey-green skin and the tusks from the text this time (no edit needed), but the arms only about 18 degrees out: an edit (seed
  6200) "the same half-orc man with exactly the same face ... now standing in a wider A-pose: both arms straight and raised further
  out to the sides, about 40 degrees away from the body, the hands clearly apart from the kilt, ... a clear gap between the legs"
  (pick hb6_reavera_6202).
- orcwork (seed 6300, an edit of hb6_reavera_6202): the same man, skin, small tusks, topknot and A-pose, "an undyed linen shirt
  with the sleeves rolled up to the elbows, a laced sleeveless work vest of dark brown leather, a plain brown leather belt, fitted
  grey-brown wool trousers, and worn brown leather boots to mid-calf, no fur, no armour, no bracers, no kilt, no weapons" (pick
  hb6_work_6302).
- Both: TRELLIS `--remesh 768 --faces 400000`, `run2.sh <name> <dir> 30000` (no metal), spec/reaver.json (skirt [0.55, 0.95, 0.1]
  for the kilt; the kilt pulled landmarks.py's auto depth for the hips 10 cm forward: `yoff` puts them back), spec/orcwork.json,
  `texfix.py --eye 1.595 / 1.588 --photo --nrad 0.03`, then:
  - `furfix.py b reaver --l0 0.36 --tone 0.27`: the mantle's back came out near-white (the backdrop's colours projected onto the
    fur from behind); pale neutral texels below the neck are brought to the fur's tone. It still renders pale from behind in the
    key light (lighting, not the texture: about 105 grey).
  - `skinfix.py b reaver --rg 1.85` / `b orcwork --rg 1.85 --y1 1.12 --lmax 0.68` (spare the linen sleeves): the bake left the arms
    tan and the hands pink against a grey-green face.
  - `tuskfix.py b reaver --y1 1.545 --keep 0.25` and `b orcwork --y0 1.485 --y1 1.538 --x0 0 --x1 0.06 --zf 0.14 --keep 0.3
    --grow 0.02`: TRELLIS made the small tusks into ivory spikes 6-8 cm out of the mouth, pointing forward and down to the
    collar (orcwork's whole muzzle stood out). Painting the texture did nothing: the spikes are geometry, their texels sit at the
    lip. tuskfix presses the points back toward the face in the rig file (after every texfix, which rewrites the rig).
- reaver_axe (seed 6400, `gen.py` 768x1344, the gear suffix): "a heavy two-handed medieval greataxe, a long straight haft of dark
  weathered ash wood wrapped in dark brown leather strips at the grip and below the head, an iron butt cap, a broad single bearded
  axe head of dark blackened forged iron with a long curved cutting edge, the edge worn bright and nicked, hammer marks on the
  cheeks, a short square back spike, standing upright with the axe head at the top, side view" (pick hb6_axe_6400). gear.py
  `{"len":1.4, "sizeAxis":"Y", "origin":"grip", "gripf":0.3, "tris":5000, "res":1024, "cage":0.006, "solid":0.004,
  "remesh":0.0016, "metalSat":0.12, "gain":1.45, "sat":0.85}` (TRELLIS turned it inside out: gear.py's flip). The bake's auto
  gain (2.8) made the blackened iron pale silver and the haft orange; gain 1.45 / sat 0.85 and `project` with the picture still
  left it pale: the metal texels (the metal map's B) were darkened x0.38 by hand (the brightest edge texels kept at x0.8) before
  packgear.
- A barbarian half-helm (seed 6500, 6 pictures: "a simple rounded cap of dark blackened hammered iron ... a short nasal bar, no
  visor, the face opening wide and empty, a band of thick dark grey wolf fur round the rim, two short curved grey horns"): every
  one came out closed over the face (cheek plates, a mask): not used, the set has no helm.
- Traps: DC3D's Barbarian is one-handed (a Battleaxe basis; DC3D's weapon table has no greataxe, so a 'Greataxe' basis falls back
  to the sword): the set's `fit.weapon.two` sets the rig's two-hand flags instead. Probing the texture by a triangle's vertex uvs
  misleads at island borders (sample inside the triangle). A probe page that leaves a full-window canvas on top blocks the
  new-game clicks.

## Halfling Cutpurse (`purse`, `hlwork`, 2026-12-21)

- Bodies are made at the race's height (spec `height`: 1.19 for the Halfling; run1.sh passes it to stage1.py, stage2's
  HEADZ defaults to 1.45 x height / 1.75 (0.94 was used), pack.py writes `h`).
- purse (seed 7100, `gen.py` 1024x1536, 6 pictures): "Full body photograph of a medieval fantasy halfling thief, a short
  stocky grown man in his late thirties, small of stature with short sturdy legs, broad hands and a slightly large head for
  his body, a realistic weathered adult face with crow's feet, a strong nose, light stubble on the jaw, shrewd hazel eyes,
  thick curly chestnut-brown hair to the ears, ears slightly pointed at the tips. He wears a fitted dark charcoal-brown
  leather jerkin with a row of small iron buckles down the front, a short dark grey wool hooded cloak with the hood down on
  his shoulders, a wide leather belt with two knife sheaths and several small leather pouches, fingerless dark leather
  gloves, dark wool trousers and soft dark leather boots to the calf, no armour, no weapons in hand. Standing in an A-pose:
  (the hex A-pose words), plain light grey studio background, even studio lighting, photoreal, realistic, film still, no
  text" (pick hb7_purse_7102). ("grown man in his late thirties", "crow's feet", "stubble" keep it from reading as a child.)
- hlwork (`edit.py` of 7102, seed 7200, 4 pictures): "the same halfling man with exactly the same face, the same curly
  chestnut-brown hair, the same stubble and the same short stocky build ... same A-pose ... an undyed linen shirt with the
  sleeves rolled up to the elbows, a buttoned sleeveless waistcoat of brown wool, a plain brown leather belt, fitted
  grey-brown wool trousers, and worn brown leather boots to mid-calf, no cloak, no hood, no gloves, no pouches, no knives,
  no weapons" (pick hb7_work_7202).
- Both: TRELLIS `--remesh 768 --faces 400000` (99 s / 48 s), stage1 at 1.19, fit IoU 0.79 / 0.71 (the floor shadow in the
  mask lowers it; the outline fits), spec/purse.json (skirt [0.37, 0.6, 0.06] for the jerkin's hem) and spec/hlwork.json,
  `texfix.py --eye 1.063 / 1.073 --photo --nrad 0.03`, `bgfix.py --zmax 0.97` (1708 / 14581 texels), then (a script since removed) `hairfix.py b purse
  --ytop 1.13 --yback 0.985` and `b hlwork --ytop 1.14 --yback 0.99` (the back hair came out grey-green with a pale crown).
- purse_dagger (seed 7300, 768x1344, the gear suffix): "a medieval long dagger, a straight narrow double-edged polished steel
  blade with a central ridge tapering to a sharp point, a plain straight steel cross-guard, a grip wrapped in dark brown
  leather cord, a small round steel pommel, standing upright with the point at the top, side view" (pick hb7_dagger_7300).
  gear.py `{"len":0.4, "sizeAxis":"Y", "origin":"grip", "gripf":0.13, "tris":4000, "res":1024, "cage":0.003,
  "remesh":0.0006, "metalSat":0.12, "gain":1.7, "sat":0.75}` (inside out: flipped).
- purse_dirk (seed 7400): "a plain medieval dirk, a short straight single-edged steel knife blade with a slightly clipped
  point, a small plain steel cross-guard, a short grip of dark wood wrapped in dark leather, a plain steel butt cap, standing
  upright with the point at the top, side view" (pick hb7_dirk_7403). Same params with len 0.3, gripf 0.17, tris 3500,
  remesh 0.0005.
- A hood (seed 7500, 6 pictures: "a medieval rogue's hood of thick dark charcoal grey wool, a close-fitting rounded cowl ...
  the face opening wide and empty, short neck flap ending at the collar"): all came with neck capes; TRELLIS ran on 7502,
  not used (the cloak's hood lies down on the shoulders already).
- Traps: the bake's auto gain (2.45) made the steel pale and the leather grip maroon (gain 1.7 / sat 0.75). `hairfix`'s first
  try blurred the weight in texture space: on a confetti atlas every island is smaller than the blur and nothing changed
  (soft edges in 3D instead); a dry run must save nothing (it had written `_col_hair.png` over bgfix's result). HEADZ (the
  face's band in stage2) is a height: for a short body it must scale. work3d's stations and keys were made for a man:
  cooking and enchanting were out of a Halfling's (and a Dwarf's) reach even on DC3D's own figure (see work3d `small`).

## Gnome Pyromancer (`pyro`, `gnwork`, 2026-12-21; bodies and gear since remade, see the last section; hairfix.py is gone)

- Height 1.085 m (DC3D's gnome dcH 0.5332 against a man's 0.86 at 1.75 m); spec `height` 1.085, HEADZ 0.88 (the chin, read off
  the grid), `HEADFIT=0`.
- pyro (seed 8100, `gen.py` 1024x1536, 6 pictures): "Full body photograph of a medieval fantasy gnome fire mage, a small slight
  grown man in his fifties, only about three and a half feet tall with an adult's proportions, slender limbs, a realistic
  weathered adult face with deep crow's feet and forehead lines, a long straight narrow nose, sharp high cheekbones, a narrow
  pointed chin with a short neatly trimmed white beard, keen pale grey eyes under bushy white brows, wild swept-back white hair,
  large ears with slightly pointed tips. He wears layered robes: a long under-robe of deep ember red wool falling to the ankles
  with a singed and charred blackened hem, over it a shorter open charcoal black wool over-robe with scorched edges, a short
  padded dark red tabard-like mantle over the shoulders and chest, a wide brown leather belt with small leather pouches and
  three small glass vials in loops, brown leather bracers on the forearms, soft dark brown leather boots, no hat, no hood, no
  goggles, no armour, no weapons in hand. Standing in an A-pose: (the stalker's A-pose words), plain light grey studio
  background, even studio lighting, photoreal, realistic, film still, no text" (pick hb8_pyro_8103; all six were good adult
  faces: "in his fifties", "crow's feet" and "an adult's proportions" kept the child look away; the robe came out knee
  length).
- gnwork (`edit.py` of 8103, seed 8200, 4 pictures): "the same small gnome man with exactly the same face, the same long
  straight nose, the same short white beard, the same wild swept-back white hair, the same large pointed ears and the same
  small slight build and height, in exactly the same A-pose ... an undyed linen shirt with the sleeves rolled up to the
  elbows, a buttoned sleeveless waistcoat of brown wool, a plain brown leather belt, fitted grey-brown wool trousers, and worn
  brown leather boots to mid-calf, no robe, no mantle, no bracers, no pouches, no vials, no weapons" (pick hb8_work_8201).
- Both: TRELLIS `--remesh 768 --faces 400000` (81 s / 54 s), stage1 at 1.085, fit IoU 0.83 / 0.75, `run2.sh <n> b 30000` with
  `HEADZ=0.88` (and `UVSMOOTH=8` for pyro), spec/pyro.json (skirt [0.2, 0.55, 0.06] for the robe; ankles 3.5 cm forward by
  `yoff`) and spec/gnwork.json, `texfix.py --eye 0.972 / 0.977 --photo --nrad 0.03`, `hairfix.py b <n> --ytop 1.035 --yback
  0.93 --xback 0.07 --ref 1.05,1.08 --lmax 1.15` (the back of the white hair was cold blue-white).
- pyro_staff (seed 8300, `gen.py` 768x1344, the gear suffix): "a fire mage's tall walking staff, a long straight-ish shaft of
  gnarled dark blackened oak wood with knots, an iron ferrule shod at the bottom end, a band of dark leather wrapped round the
  middle as a grip, at the top a forged blackened iron cage of four curved iron claws holding a rough dull ember-orange glowing
  stone the size of a plum, standing upright with the iron cage at the top, side view" (pick hb8_staff_8301: two leather
  bands, the lower one at a quarter of the length is the grip). gear.py `{"len":1.3, "sizeAxis":"Y", "origin":"grip",
  "gripf":0.25, "tris":5000, "res":1024, "cage":0.006, "remesh":0.0015, "metalSat":0.15, "gain":1.6, "sat":0.85}` (inside out:
  flipped; metal share 0.22); packgear `--fill`.
- pyro_censer (seed 8400, 1024x1024): "a small medieval hanging censer, a round pierced brass incense burner the size of an
  apple with a domed lid full of small cut-out holes, faint smoke, blackened soot on the brass, three short fine iron chains
  rising from its rim to a small iron ring at the top, hanging straight down from the ring, side view" (pick hb8_censer_8400:
  it came with a single chain, the easiest for TRELLIS). gear.py `{"len":0.28, "sizeAxis":"Y", "origin":"top", "tris":5000,
  "res":1024, "cage":0.003, "remesh":0.0007, "metalSat":0.55, "gain":1.5, "sat":0.9}` (metalSat 0.55: the brass counts as
  metal and takes the tier tint; a 263 MB, 5.5 M point glb: rungear.sh now waits 25 minutes); packgear `--fill`.
- No hood: the wild white hair is the look, and the earlier hood pictures all came with neck capes.
- Traps: fit.py kept only the largest piece of the photo's mask; the white beard against the pale grey backdrop cut the head
  off it and the head-only fit fitted to nothing (head IoU 0.03 at the body fit): fit.py now keeps every piece at least 5% of
  the largest. Even then the white hair and the ears are not in the mask, and the head-only fit shrank gnwork's head 5%: both
  Gnomes use `HEADFIT=0`. The fuzzy robe and ragged hem made a confetti atlas (as the Halfling's): `UVSMOOTH=8` unwraps a
  smoothed copy; the first try fed the smoothed points to the face island too and squashed the face (it now keeps its own).
  The censer's pendulum: three.js's Euler XYZ takes -Y to (sin z, -cos z cos x, -cos z sin x); with the signs wrong it hung
  on the mirror of gravity and a test of its hang caught it. DC3D's fire staff carries a glow sprite, not a mesh: the layer-31
  hiding skipped it and it floated beside the art. A portrait framed from all points shrank a Gnome under a 1.3 m staff.

## The Dragonborn Lanternbearer and the Dragonborn work body (2026-12-21; bodies and gear since remade, see the last section; scalefix.py is gone)

Bodies at 1.89 m (DC3D's dragonborn dcH 0.9288 against a man's 0.86 at 1.75 m; `spec/lantern.json`, `spec/dbwork.json`).
- lantern (seed 9100, 1024x1536, gen.py): "Full body photograph of a medieval fantasy dragonborn holy knight, a tall
  powerfully built reptilian humanoid man, his whole head is a dragon-like reptile head with no human face: a short blunt
  scaled snout with nostrils at the tip, a lipless reptile mouth closed, a heavy ridged brow over amber reptile eyes with slit
  pupils, a row of small bony ridges down the back of the skull, two short swept-back horns behind the brow, the head and
  neck covered in small overlapping deep bronze and copper metallic scales, no hair, no beard. He wears polished steel plate
  armour: a steel breastplate and rounded steel pauldrons, steel vambraces and steel gauntlets, steel plate greaves and
  sabatons, mail sleeves at the upper arms and a mail skirt to the knees, over all a long cream undyed linen surcoat to the
  knees with a simple embroidered golden sun disc emblem on the chest, a brown leather belt with a small hooded brass lantern
  hanging at the left hip. No helmet, no cape, no weapons in hand. Standing in an A-pose: [the usual A-pose, background and
  photoreal lines]". Every picture gave tall upright bull horns whatever the prompt said. Two edits of hb9_lantern_9102
  ("short thick horns ... swept back flat", seed 9200; "curving tightly backward and down around the side of the head",
  seed 9400) still stood up. The edit that worked (seed 9300, edit.py on hb9_lantern_9102): "Image 1 shows a character. Show
  exactly the same dragonborn knight with the same reptile head, the same scales, the same eyes and snout, the same armour,
  linen surcoat, belt and lantern, in exactly the same A-pose, but with no big horns: instead a low crest of short bony
  spines runs over the top and back of his skull, two very small stubby horns just behind the brow ridge no taller than a
  thumb, and small pointed scaly frills at the back of the jaw. The outline of the head is compact and rounded. Plain light
  grey studio background, photoreal, realistic" (pick hb9_lanternf_9300).
- dbwork (seed 9500, edit.py on hb9_lanternf_9300): "Image 1 shows a character. Show the same dragonborn man with exactly
  the same reptile head, the same crest of short bony spines, the same amber eyes, the same snout and the same brown-bronze
  scales on his head, neck and hands, the same tall powerful build, in exactly the same A-pose with the arms out and the
  hands open, now dressed in work clothes: an undyed linen shirt with the sleeves rolled up to the elbows showing his scaled
  forearms, a laced sleeveless work vest of dark brown leather, a plain brown leather belt, fitted grey-brown wool trousers,
  and worn brown leather boots to mid-calf, no armour, no surcoat, no lantern, no weapons. [front view, background,
  photoreal]" (pick hb9_work_9502).
- TRELLIS `--remesh 768 --faces 400000`; `HEADZ=1.62 SILMASK=1 UVSMOOTH=8 run2.sh lantern b 30000 metal` (metal share
  0.52), `HEADZ=1.64 SILMASK=1 run2.sh dbwork b 30000`; no texfix (the photo face came out clean);
  `scalefix.py b lantern --rough 0.9 --pale 0.42`, `scalefix.py b dbwork --pale 0.42`; pack.py.
- lantern_mace (seed 9610, 768x1344): "a medieval flanged war mace seen from the side, a heavy rounded pear-shaped steel head
  made of seven thick steel flanges set round the haft like the segments of an orange, each flange a tall rounded blade with
  a curved outer edge, a short steel spike on top, a straight steel haft below the head, a grip wrapped in dark brown
  leather, a small round steel pommel, polished but battle-worn steel, standing upright with the head at the top, side
  view" + the usual object suffix (pick hb9_mace2_9615; the first prompt, "six raised straight steel flanges round a short
  steel core", seed 9600, gave flat stars that TRELLIS would make a paper cut-out of). gear.py `{"len":0.7, "sizeAxis":"Y",
  "origin":"grip", "gripf":0.15, "tris":5000, "res":1024, "cage":0.006, "solid":0.004, "remesh":0.0012, "metalSat":0.12,
  "gain":1.6, "sat":0.85}` (metal share 0.59); packgear with no options; worn at fit len 0.64.
- lantern_relic (seed 9700, 1024x1024): "a medieval hand lantern, a small hooded lantern of dark blackened iron and aged
  brass, a square body with four tall clear glass panes in a frame of thin iron bars, a pointed pierced conical hood on top
  with a round iron carrying ring at its peak, a short brass base, a warm candle flame glowing inside, hanging straight down
  from its ring, side view" + suffix (pick hb9_lamp_9703). gear.py `{"len":0.34, "sizeAxis":"Y", "origin":"top",
  "tris":6000, "res":1024, "cage":0.003, "solid":0.003, "remesh":0.0009, "metalSat":0.25, "gain":1.5, "sat":0.9}` (metal
  0.76: the iron counts, the brass not); `panefix.py` (21.5% of texels made amber glass); packgear `--fill`.
- lantern_helm (seed 9800): "a medieval open-faced knight's helmet for a creature with a large reptile head, ..." - all
  four came with a lizard's head inside the helmet: no helm.
- Traps: FLUX's dragonborn horns stand up whatever the words; ask for a crest of spines instead. The photo's mask lost the
  pale cream surcoat and linen to the backdrop flood and leaked into the floor shadow (fit IoU 0.62 / 0.75): `SILMASK=1`.
  The plate body's atlas came out confetti strips: `UVSMOOTH=8`. The head's sides and back baked a cold grey from the
  model's own colours and a glossy roughness (the sky's grey in the sheen), the spine tips the backdrop's grey:
  scalefix.py. The lantern's panes baked white and metal: panefix.py. A helmet prompt for a reptile head draws the head too.
  DC3D's Dragonborn has a tail outside the death ragdoll; it props a fallen body (DC3D's figure or ours) about 0.6 m up
  (WEAK_SPOTS, a source fix). work3d seated hats on DC3D's hidden head mesh, under the crest: it now uses the body's head.

## The second Half-Orc and Halfling, and the pipeline with three pictures (2026-12-21)

`reaver`, `orcwork`, `purse`, `hlwork`, `reaver_axe` remade; the blades' textures repainted. What changed in the way of making: a body is now
painted from a picture of its front, its back and its head in profile (FLUX edits of the same figure), each laid on the model exactly,
and the model is bent to the front picture first (TRELLIS keeps the picture's perspective: big boots, a squat head). Order of the tools:

1. Pictures (below), `matte.py` for each one's cut-out (BiRefNet in ComfyUI), TRELLIS on the front (`--remesh 768 --faces 400000`).
2. `run1.sh`, then `register.py <dir> <name> front.png back.png` (each `x.png` with its cut-out `xm.png` beside it): fits, bends the
   model to the front picture, writes the fields `_front.npz`, `_back.npz`; spec `tail` (a hanging hair tail pressed into its knot), `face`
   (landmarks of the front: eyes, nose, mouth, chin). `SIDEONLY=1 register.py ... side.png zc k tx ty [ymax]` adds the profile (spec
   `profile`: landmarks). Check `_regF/_regB/_regS.png`: the magenta outline is the model's, over the picture moved onto it.
3. `run2.sh` (stage2 takes the bent points and the field; `<name>_tusk.png`, a mask on the front picture: the tusks raised 6 mm), `run3.sh`.
4. `photobake.py <dir> <name> --bump 2 --tone 0.6`: the texture painted from the three pictures, the unseen filled from the nearest seen;
   the fine relief of hair, fur and weave into the normal map. Spec keys: `skin` (an orc's one hue on the arms, the forehead's shine),
   `fur` + `neck` + `headline` + `noskin` (a mantle round a neck: no skin on fur, no fur on skin), `linen`, `nape`, `collar`, `hair` (one hue).
   `texfix.py --photo --normals` (only the face's normals), `pack.py`.
5. Gear: `gearpaint.py` paints a flat piece from its picture and draws its metal map by height boxes.

`orc_hl/run.sh <workdir>` runs 2-4 for these four; `orc_hl/1_tusks.py`, `2_reaver.py`, `3_all.py` compose their pictures (the models and pictures
are kept in `~/Tools/comfy-gen/afk-orc-hl`, a ready workdir). Tone 0.6-0.7: the
pictures are lit for a studio, the game's lights add to that (the old skins read nearly white).

- reaver front (seed 11100, `edit.py` of hb6_reavera_6202, 1024x1536): "Show the same half-orc warrior man with the same face, the same black
  beard and the same clothes, with these changes: his skin is a clear even sage grey-green orc skin colour everywhere ... His mouth is
  closed. Only two tiny short blunt ivory lower tusk tips ... His black hair is shaved short at the sides and pulled back tight over the
  skull into one small tight round knot at the back of the crown, no loose tail. The mantle over his shoulders is dark charcoal wolf fur
  with long visible strands" + the A-pose words (pick art1_reaver_11101: no tusks at all, which is what TRELLIS wants). Hands made green
  and 1344x2016: "Change only the skin colour of his arms, hands and fingers ..." (seed 11200, pick 11203). The head sharper: its crop at
  1024 with "Keep this exact picture ... sharper and more detailed, natural skin pores ... one even matte sage grey-green. No tusks, no
  teeth." (seed 11500, pick art1_rheadn_11501).
- The tusks: FLUX only draws them hanging down (16 pictures, whatever the words). `1_tusks.py` cuts one ivory fang out of
  art1_rheadt_11600, turns it upside down, small, and sets a mirrored pair rising from the lower lip on 11501. TRELLIS gets the picture
  without tusks (no spikes); stage2 raises the painted ones.
- orcwork front (seed 12100, edit of the composed reaver, "now dressed in work clothes: an undyed oat-coloured linen shirt ... no straps, no
  weapons", pick 12101), the reaver's own face pasted on it (`3_all.py`: the same man).
- purse front (seed 12200, edit of hb7_purse_7102, pick 12201), a new head (seed 12400: "Only his hair is trimmed: thick chestnut-brown curly
  hair about two centimetres long ... ears small and free", pick art1_phead_12404), then `comp_p.py`: the head x0.82, the legs x1.2 - asked
  for longer legs, FLUX changed nothing. hlwork front (seed 12500, edit of that, pick 12500).
- Backs ("Image 1 shows a character from the front. Show exactly the same man in exactly the same clothes from directly behind, seen from the
  back: ... Same framing and size ... arms out in the same A-pose"): seeds 11300 (reaver 11300), 12700 (orcwork 12700), 12600 (purse
  12602), 12800 (hlwork 12801). Profiles ("Show exactly the same man in exact side profile, his head turned ninety degrees so he looks
  straight to the left edge of the picture ... seen from the side at eye level with a long lens"): seeds 14100 (orc 14103), 14200 (halfling
  14203).
- The Bloodreaver's own head mesh had thin shards at the brow and hairline: `headswap.py` gives him the work body's head (the same man), and the
  work shirt's collar comes along as the mantle's dark lining (without it there was a hole between neck and mantle).
- reaver_axe (seed 13000, `gen.py` 768x1344: "a heavy two-handed medieval greataxe seen exactly from the side, a long straight slender haft of
  dark weathered ash wood wrapped in dark brown leather strips at the grip and below the head, an iron butt cap, a big broad single bearded
  axe head of black forged iron with hammer marks and a long curved cutting edge ground bright, ..." pick 13002; edit seed 13100: "remove the
  spike on the top, and replace the square iron block on the left side with a slim curved iron back spike ...", pick art1_axee_13104).
  TRELLIS `--remesh 768 --faces 300000` (20 s), gear.py `{"len":1.4,"sizeAxis":"Y","origin":"grip","gripf":0.3,"tris":5000,"res":1024,
  "cage":0.006,"remesh":0.0014,"metalSat":0.12,"gain":1.45,"sat":0.85}`, `gearpaint.py g reaver_axe axe.png axe_m.png --flipx --metal
  '[[-0.5,-0.33],[0.5,1.1]]' --tone 0.75`.
- purse_dagger, purse_dirk: the old meshes, `gearpaint.py` from hb7_dagger_7300 / hb7_dirk_7403 `--sat 0.3 --metal '[[-0.06,-0.028],[0.05,0.4]]'
  --tone 1.35 --dark 0.85` / `'[[-0.06,-0.034],[0.08,0.4]]' --tone 1.1 --dark 0.85` (the blade wholly steel: metal share 0.31 -> 0.58).
- Traps: points drawn together into one (the pressed tail) made Blender's heat weights fail for the whole body - stage2 merges them now, and
  stage3's log says `unweighted` (must be 0). register.py's demons pull a nose off its bridge where the skin has one colour: landmarks. A
  re-run of stage1 un-bends the model: run register.py after it.

## The second Gnome and Dragonborn: a head of its own (2026-12-21)

`pyro`, `gnwork`, `lantern`, `dbwork` and all four of their gear pieces remade, by the three-picture way above with one thing more: the head
is a TRELLIS model of its own (`bust.py`). The work folder with the raw models and pictures: `~/Tools/comfy-gen/afk-gn-db` (`gn_db/run.sh <folder>`,
`gn_db/gear.sh <folder>`; as chains they have had a syntax check, each step was run by hand).

- Why: in a full figure the head is a seventh of the height, and TRELLIS never sees its back: strands came out as plaster, spines as warts. A
  three-quarter picture of the head and neck alone gives real strands, single scales and spines all round, with colours fit to use as they are.
  It comes out facing +Z (the Gnome) or +X (the Dragonborn: `yaw` 90).
- pyro front (seed 21000, `edit.py` of hb8_pyro_8103, 1344x2016): "Show the same small slight old gnome man with the same face, the same large
  pointed ears, the same short white beard and exactly the same clothes, with these changes: his white hair is thick, neatly combed straight
  back from the forehead over the skull in fine strands, lying close to the head and ending at the nape of the neck, no loose flying wisps ...
  The ragged burnt black hem of his long robe is torn into clear pointed tatters" + the A-pose words (pick art2_pyro_21003). gnwork front (seed
  21300, edit of that into work clothes, the 8201 words, pick 21302). Backs: seeds 21400 (pick 21402), 21500 (pick 21502), the words of the
  Half-Orc's. The head (seed 21600, "Keep this exact picture ... only sharper and more detailed" on gnwork's own crop, pick
  art2_gnhead_21601) is set on both fronts, and `gn_db/1_pictures.py` makes the figure slighter (body x0.92 wide, head x0.95, legs x1.07) and
  gives waistcoat and trousers one hue each (FLUX left green and pink clouds in the wool).
- The Gnome's head (seed 21100, edit of a front crop of 21003, 1024x1024): "Show exactly the same man in three-quarter view, his head and neck
  turned forty-five degrees to the left, at eye level with a long lens. The same deeply lined face, long straight nose, ... Bare neck, no clothes, cut off at
  the base of the neck like a museum bust" (pick art2_gnq_21100). Profile (seed 21200, the Halfling's words, pick 21202).
- lantern and dbwork fronts: the old pictures made sharp at 1344x2016 (seeds 22500, 22600: "Keep this exact picture ... only sharper and more
  detailed", picks 22500, 22600). Asked for a changed crest from the front FLUX drew tall horns again. Backs: seed 22300 (22300), then seed
  22700 on it ("the scales of the neck end at the round steel collar of the breastplate, nothing hangs over the armour", pick
  art2_lanternc_22702); seed 22400 (pick 22403).
- The Dragonborn's head (seed 22200, edit of a front crop of hb9_lanternf_9300): "Show exactly the same head and neck in three-quarter view, turned
  forty-five degrees to the left ... Along the middle line of the skull, from above the brow over the crown and down the back of the neck, runs one crest of
  short pointed bony spines, each about as long as a finger joint, leaning backwards, evenly spaced. A short row of small swept-back bony spines at the
  back of the jaw. The rest of the head and neck is smooth overlapping scales with no spikes. Mouth closed." (pick art2_dbq_22200). TRELLIS
  made three rows of the one crest.
- TRELLIS: bodies `--remesh 768 --faces 400000`, heads and gear `--remesh 1024 --faces 1200000` / `800000`. The Lanternbearer's first model had a
  torn skirt behind: `--seed 8` gave a whole one (try seeds before mending).
- Gear pictures: mace (seed 23500, edit of hb9_mace2_9615: "its head made of seven separate thick upright steel blades standing round a narrow
  steel core, like the fins of a dart, with deep dark gaps between the blades", pick art2_macee_23501; asked for flanges from words alone
  FLUX draws a flat star); lantern (seed 23100, "a medieval hand lantern hanging straight down from its handle, a tall arched carrying handle of round iron bar with
  a wooden grip bar at its top ...", pick art2_lamp_23100); censer (seed 23200, "... three straight chains of clear large oval dark iron links rising from three
  small rings on its rim to one iron ring at the top ...", pick art2_censer_23203); staff (seed 23400, edit of hb8_staff_8301: "the four
  curved claws of the cage and the ferrule at the foot are black forged iron ... The stone in the cage is a dark charred ember with a few thin cracks glowing
  dull orange", pick art2_staffe_23401). TRELLIS modelled the cracks but left the stone pale: gear.py `ember` colours it by the depth of the cracks.
- Traps: smart_project cut tatters and strands into thousands of uv crumbs: `UVCHART`; its first form laid an arm and the skirt beside it on the
  same texels (a black glove): a piece that lies over itself is cut. The face as one front-projected island broke under the long nose: with a
  head of its own `FACEZ=9` turns that island off. A bust's throat and the body's own skin under it: let them overlap (`near` small), or a
  ragged hole shows between them; body cloth is kept by `keepcol` / `dark`. `packgear --fill` pulled the ember's orange into the black shaft: not
  for the staff. A bust's neck inside the clothes hid the spine from Blender's heat weights (the vest's back rose with the arms and poked through the
  cape): stage3 weights the body without it. stage2's `head fill` took 10 GB on half a million points: skipped for a bust. The metal map took the linen skirt for steel
  (pale, little coloured): spec `metal`.

## The Half-Orc's head from the user's sheet (2026-12-22)
- Enlarged x3: `edit.py` "Keep this exact picture of the half-orc's head: ... only sharper and more detailed: natural skin pores, fine stubble, fine hair strands. Nothing
  added, nothing removed, nothing moved." (seed 31000, 1344x1536) alone made him redder and moved features 3-6 px (of 1344); `fuse.py` keeps the user's own pixels and adds only
  the copy's finest grain, moved back into place (mean difference at the sheet's size 1.4-2.0 of 255).
- For TRELLIS: "... Only the clothes are gone: a bare olive green neck, cut off at the base of the neck like a museum bust ..." (seed 31200, pick 31200), `pics.py` cuts it at the
  neck; the back view cut the same way. `--seed 42 --remesh 1024 --faces 1200000`. The tusks came out right this time (a head alone, tusks clear of the cheek): no spikes.
- Traps: TRELLIS's skin is a sheet of paper with a hollow inside (a signed distance from normals fails: unsigned distance and a flood from outside). Decimating the raw
  strands left the face 3000 faulty triangles: one closed skin first. A tuft lying on a collar bakes a dent into the collar's normal map. A decimated bust's points are told
  from the body's by their exact places, never by the nearest high point. Skin of one hue in the pictures, not in the game: the old spec `skin.ab` stays, headtex.py turns it olive.

## The Wood Elf Stalker from the user's sheets (2026-12-22)

The user's art: `~/Tools/comfy-gen/afk-user-stalker/{body,detail,gear}_sheet.jpg`, `afk-user-heads/woodelf_sheet.jpg`, `woodelf_back.png`. Everything made from it is in `~/Tools/comfy-gen/afk-stalker-new`
(`in/` crops, `o/` FLUX, `r/` retoned, `m/` TRELLIS, `h/` configs; the job scripts c*.sh, j*.sh, cloak.sh, g3.sh, work.sh, all_body.sh).
- Sharpened views (edit.py, 1344x2256): "Keep this exact picture: the same framing, size, outline, pose and every design detail in exactly the same place, only much sharper and more detailed, like a high resolution
  photograph. ..." front seed 31000 with the chest detail as image 2 (pick 31001), side 31100 (31102), back 31200 (31200).
- Shorn, for TRELLIS and for the clothes under the hair: "Keep this exact picture ... Change only the hair: all of the long hair and all braids are gone, her hair is now very short and close to the skull like a shaved
  buzz cut, no leaves. The neck, the collar, the shoulders and the chest are fully visible with nothing hanging over them ..." seeds 33000 (33002), 33100 (33102), 33200 (33202); elfwork 33300 on art round 3's front (33300),
  its side 34000 (34002).
- The head: `afk-hdet/elf_head_start/elfq.png` and `elfb.png` (three-quarter and back in a plain white top: skin, hair and cloth come apart by colour). TRELLIS seed 42, `--remesh 1024 --faces 1200000`.
- Bow: the sheet's own picture with the string painted out and its grip from the sheet's close-up (`bow_pic.py`; every FLUX edit put the string back). Arrow: the sheet's own picture with the shaft shortened (the model's cells go to head and
  feathers), drawn out again by gearfin's `stretch`; FLUX redrew the nock as a fork or claw. Quiver seed 32200 (32202), its side 32300 (32301). Cloak front 32500 (32501), back 32600 (32601).
- The lowered hood: asked to lower it FLUX leaves it standing or adds a second one. What worked: its picture from behind (seed 33500, pick 33501) with everything above the collar painted out, then "Only the rough cut edge at the
  very top is made clean ..." (33800). TRELLIS turned it round: the hood is at the model's back.
- Traps: one collapse of hair and face together spends every triangle on the strands and leaves holes for a face: pieces. `gearfin.py` keeps `*_raw` maps: never delete them without a new bake. A TRELLIS body with a shaved head
  grows a ponytail behind. Points two millimetres apart blur the tooling: the clothes are painted again texel by texel (`finish.py --views`).
- No new pictures. The strap's leather: the lower band of `st_quivs_32301.png` (box 358 1116 424 1158, slope 0.045). Traps: never start low.py before place.py has written its file, nor two rigs of one body at once: the maps and the unwrap of different
  builds get mixed.

## Art round 3: Wood Elf, Tiefling, Dwarf, Human (2026-12-22)

Made like the second Half-Orc (three pictures, the model bent to the front one), with the tools in `hdet/`; `hdet/run.sh <folder>` holds the order and every body's numbers (as a chain it has
had a syntax check only; each step was run by hand). Work folder: `~/Tools/comfy-gen/afk-hdet`. Picks are listed in `hdet/pictures.json` (names in `~/Tools/comfy-gen/out`).

- One person a race: the class body's head is sharpened (`edit.py`, 1024x1024, "Keep this exact picture ... only sharper and more detailed") and `compose.py` lays that one head on both bodies'
  front pictures (it finds scale and place itself) and gives a Tiefling's skin one hue. Seeds: heads 21100-21402, fronts with open hands 20100-20803, backs 22100-22801.
- `cut.py`: TRELLIS gave both Wood Elves a third braid down the back (it never sees it): cut off and closed. `hollow.py`: what no ray from outside reaches goes (inner layers came through the outer
  ones after the decimation as brown patches); it also keeps to a head put on with bust.py (`bust`). `headput.py`: one body's head on another by a slanted cut.
- `headview.py` renders the finished low model's head, or the whole body from either side; FLUX paints a clean photo over that render (seeds 26110-26803 heads, 27100-27802 bodies: "Turn this rough
  patchy 3D render into one clean photoreal photograph of the same head in the same exact profile, keeping every outline and position exactly ..."); `sidepic.py` / `bodyside.py` bring its light to the
  model's and lay it on. A profile made of the person alone had the ear 3 cm off. With a second picture of the person given as well FLUX ignored the outline: one picture only.
- photobake spec `kinds` [{is, lab [L0 L1 a0 a1 b0 b1], box, pic, not, free, fill}]: what the model's own colours say a texel is decides which picture colours it may take. `sidey`: where the profile begins.
- `UVSPLIT=1` (stage2): smart_project on a smoothed copy laid 2-5% of the faces over others (a hand's skin on the vest, dark notches in the hairline).
- Gear: quiver (seed 24104, TRELLIS 42) `{"len":0.62,"sizeAxis":"Y","origin":"centre","tris":8000,"res":1024,"cage":0.006,"metalSat":0.02,"gain":1.5,"solid":0.002,"remesh":0.0022}` (feathers are thin:
  without solid + remesh 18k loose triangles); grimoire (24301) `{"len":0.27,"sizeAxis":"Y","origin":"centre","rot":[["Y",-90]],"tris":5000,"res":1024,"cage":0.004,"metalSat":0.02,"gain":2.1,"sat":1.25}`.
  `gearfix.py wand|helm|normals`: see its header; nine pieces' broken normal maps mended.
- The Tiefling's head is the user's own (`~/Tools/comfy-gen/afk-user-heads`, four views). TRELLIS from the three-quarter view (face, ears, horns) and from the back (bun, hanging hair), both with the
  clothes edited to a plain white top (seeds 28500, 28700); `headpaint.py` fits, bends and paints the model from the four pictures by landmarks (`hdet/heads/tief.json`), `headgraft.py` puts the back
  hair behind the face, `headout.py` trims and places it, `bust.py` sets it on `hex` and `tfwork`, `headmarks.py` marks the horns (`free`) and the irises (`tex.eyes`). `BUSTSKIN` (stage2) keeps triangles for the face.
- Traps: 1.2 M faces of loose curls over a torso ran TRELLIS out of the 12 GB: blank out clothes and arms first. A landmark for a wrist too far up the arm puts the fingers out of hands3d's reach (they stretch into spikes).
- A head that TRELLIS made is two torn walls: decimated, its holes grow to a fingernail on the cheeks. `solid.py` first, always. Its numbers for the Tiefling: `hdet/heads/solid_tief.json`; the Dwarf's
  hair `{"r":0.028,"R":0.05,"deep":0.008}` (a wide ball: loose locks come out as thin snakes otherwise).
- TRELLIS's face reads old: flat-topped nose bridge, lids at two heights, hollow cheeks; and a picture's own shading is lit a second time by the game. `faceshape.py` + `headpaint.py` `light` + `headmarks.py` `calm`.
  Check a face in neutral white light, held level to the camera, beside the picture, before looking at it in the forest. Skin measured (Lab, front view): picture 47/24/19, game neutral 52/30/22, forest 49/26/22.
- Dwarf hair: dwb seed 29400 ("Show exactly this man from directly behind ..."), clothes blanked out before TRELLIS (seed 42, 1.2 M faces). base with open hands: fronts 28200, backs 28300, TRELLIS seed 7.
- The Human's head: front seeds 30100-30105 (pick 30100) from apose_base_12's head and the race icon, three-quarter 30200-30204 (pick 30200), back 30400-30403 (pick 30401); FLUX would not draw a true profile
  (30300-30304), so there is none. TRELLIS seed 42 from the three-quarter picture, turned 42 degrees. `heads.sh workdir human`.
- stage2 welds the bust and the body each on its own now: welded together, hair colour and hair weights ran onto the plate beside it.

## Headwear (2026-12-22): reaver_helm, purse_helm, pyro_helm, hex_helm

The earlier helms failed because the picture put a face in them. What works: "An empty ... standing on its own on a table ... the wide open front shows the empty dark lining inside, front
three-quarter view" and at the end "no person, no head, no mannequin, no face". Then an edit of the pick for the shape ("nothing closes under the chin", "completely open down to the ground"). S as
for the other gear + ", no head, no mannequin, no face". gen.py / edit.py 1024x1024. TRELLIS by `to3d_up.py --trellis --up 1024 --remesh 1024 --faces 800000`
(a shell of fur or cloth takes 20 minutes and more at the workflow's 1536, 1-3 at 1024). Parameters: `headwear/2_headwear.sh`.
- reaver_helm: seed 42002 ("An empty barbarian war cap ... a low rounded dome made of four dark blackened hammered iron plates riveted over dark brown leather, a thick band of charcoal grey wolf fur
  all round the rim, two short fur-lined leather ear flaps ..."), edit seed 43001 ("an open cap without any bottom: the lower front strap, the leather floor and the lower back rim are gone ...").
- purse_helm: seed 42101 ("An empty close-fitting leather coif cap ... sewn from narrow panels with visible stitching, covering the crown, the ears and the nape ..."), edit seed 43104 ("it is
  shorter and has no neck skirt and no collar ... its front is completely open from the forehead down to the bottom ...").
- pyro_helm: seed 43202 ("An empty wool hood ... a fire mage's close rounded hood of thick coarse dark ember red wool with soft folds, the wide open face opening edged with a broad scorched charcoal
  black border, singed, burnt and frayed ... no shoulder cape, no point, no mask, nothing closes under the chin ...").
- hex_helm: seed 44001 ("An empty warlock's circlet with a veil ... a narrow closed ring of blackened iron ... small carved pale bone points ... from the back half of the ring hangs a plain dark dusky
  violet wool veil ..."), edit seed 45005 ("one dark violet faceted crystal held in a small carved bone claw sits exactly in the middle of the front of the iron ring; there is no second ring at the bottom ...").
- Traps: gear.py's plain collapse crushed the hood (its loose threads ate the faces): `remesh`. A shell thinner than two voxels came out with 370 pinholes: `solid` 0.0065 with
  `remesh` 0.0024 (count them by the mesh's Euler number). TRELLIS closes a cap with a floor: `cut` it, or tuckHead takes it for the shell and the face is drawn in.
- The refit (2026-12-22): both meshes redrawn, not made again. War cap: everything under a line round the head (from the brow roll's underside to 3 cm lower behind) drawn up to it, which closes the rim by
  itself; the fur made lower and thinner, the dome pointed 1.6 cm, the knob flattened; its metal one iron (`iron`). Circlet: the band's thickness halved and its height x0.72, bone points x0.4-0.5, the
  second crystal and the iron loop pressed flat into the band and painted iron, the veil halved in length.

## Art round 3, repairs

- Repairs (2026-12-22): `hdet/hairseam.py` (after loosehair.py, no Blender: works on the rig and the colour texture): the open edge of a head's own hair laid down on the hair behind it, their tones brought together,
  a lock drawn in for the helm (`tight`), scraps of old hair and vest tips inside the hair trimmed or pressed down (`trim`, `press`), linen off the braids (`braid`). bust.py `skin` takes a fourth number, |x|: without it the
  throat rule ate the Shieldwarden's red cloth beside the collar. headout.py keeps the chin's underside: it was cut off, and the lit inside of the far side was the bright line across the Tiefling's throat.
  headmarks.py `neck`: a neck shaded as a round column. The warden is 39000 triangles, not 38000 or 40000: hands3d misread his left hand at 40000 (a mitt, fingers in spikes); try the count first when a baked hand is not 'five'.
- lantern_helm: seed 51001 ("An empty open steel helmet standing on its own on a table: a priest-knight's low rounded helm of dark polished battle-worn steel with a low raised crest ridge from front to back, a
  narrow brass band riveted round the brow, a small round golden sun disc with short rays fixed at the middle of the brow, a short neck guard of two overlapping steel lames flaring at the back, no visor, no
  nasal bar, no cheek plates, no face guard, the whole front wide open and empty, the dark leather lining inside visible, front three-quarter view" + the headwear suffix); TRELLIS as the others (54 s). The
  picture's pointed cheek plates and its lopsided neck guard are cut to one line round the head (`cut`, the last 7 mm drawn up to it by `move` as a rolled rim), the spike pressed to 0.3 of its height.
  `solid` 0.004: with 0.0015 a third of the normals came out broken after the cut.

## House furniture (2026-12-22, tools/afk-props)

- Suffix of every prompt: `S` in pieces.py. FLUX.2 klein, 3 pictures a piece at 1024 x 1024 (tall 896 x 1184, wide 1184 x 896), seeds 61000 + 100 x the piece's place + k.
- TRELLIS.2 by `to3d_up.py --trellis --seed 42 --up 1024 --remesh 1024 --faces 800000` (45-110 s a piece); the solid remesh gives gear.py a clean closed mesh, so no `solid` / `remesh`
  there and 99% of the normals are good. gear.py about a minute.
- packprop.py `tone` 0.5: the pictures' studio light brought down; at 1.0 grey stone came out near white in the game's lights.
- Decimation: a piece half boards, half leaves or strings (a floor loom with its warp, wicker, plants, hanging herbs) stalls at 17000-48000 triangles and eats the flat boards first. `propgear.py` (gear.py
  with `parts` [[where, triangles, voxel, thicken]]) decimates each part on its own; the herbs of `herb_shelf` 7 mm voxels, thickened 10 mm. Wicker: `remesh` 0.0045, `solid` 0.004. Better still: ask
  FLUX for closed shapes ("plump bundles, each one compact solid drop shape", "one flat taut piece of cloth, no loose threads").
- Loom: two floor looms failed on their threads (seeds 61902, 64851); the upright tapestry loom (64901) has none.
- Plants: `plants.py`. TRELLIS leaves are torn shells, closed up they look like cabbages. The bed is `herb_box` (empty, 65500) with photographs of single plants (cut out by matte.py) on three crossed cards each: 252
  triangles; file `{on: 'herb_box', cards}`, props3d.js loads the box itself. Flax does not work this way: its thin stems vanish at a distance (alpha test).
- An opening drawn black (the first kennel) comes back as a closed door: the picture must show the inside. TRELLIS adds what it cannot see: a second pipe behind the still (`cut`), a second lock on the chest.
- packprop.py `paint` for colours TRELLIS lost (coins, brass, hanging herbs), `metal` by place and colour, `squash` (the desk's candle was half a metre), `scale`. It lowers the colour map until the file is under 1000 KB.

## The realm's pieces (2026-12-22, tools/afk-realm)

Prompts and first seeds: `tools/afk-realm/1_pictures.py`. Picks: stall 61001, goods_cloth 61202, goods_food 61302, goods_wood 61601, goods_potions 61702, goods_ore 61801, scales 61901, orderboard 62001,
counter 62101, tent 62202, palisade 62300, maptable 62400, shield 62500, lectern 62601, strider 62802, goods_hides 63202, goods_bars 64100, goods_herbs 65000, destrier 63300 with the lantern under its chin
edited away (edit.py seed 64300: "Keep this exact picture of the horse ... Only take away the one lantern that hangs under the horse's chin ..."). TRELLIS `to3d_up.py --trellis --up 1024 --remesh 1024 --faces 800000 --seed 42`.
- Thin things (straw, leaves, wicker) make gear.py's collapse stop far short (80,000 triangles) or crush the rest: `solid` 0.002-0.003 with `remesh` 0.0034-0.0045. Wicker baskets of loose sprigs failed three
  times; a crate of thick bundles worked at once. "Bars" gave rods on a modern pallet, then a pyramid of huge blocks; "slim bricks the length of a hand, stacked like firewood" gave ingots.
- pack.py `mirror`: the shield came with a grip through its face on one side; its clean half is laid on the other.
- TRELLIS took 30 s to 10 min a piece: minutes when the card's 12 GB were full (a game window open beside it costs about 1 GB).

## The Shieldwarden's looks: gear (2026-12-22, tools/afk-heroes/looks)

- `looks/gear.sh pictures | models | bake | paint [names]` holds every pick, seed and parameter; prompts in `pics.sh` (FLUX edits of the armour's design picture) and `pics2.sh`. Work folder
  `~/Tools/comfy-gen/afk-warden-grand/gear` (p, m, g). Picks: w4_helmc 9123, w4_swordb 9213, w4_shield 9302 -> shieldc 9320; w3_helmc 9520, w3_swordb 9614, w3_shieldb 9711 -> shieldc 9720; w1_helmk 9912,
  w1_swordb 9962, w1_shield 9971; bands w4 9430, w3 9833. TRELLIS as the others, seed 42, 10-120 s a piece.
- FLUX draws a sword "with the point at the top" with its guard halfway up the blade; "hanging with its point straight down, the hilt at the top" is right every time.
- It will not make an emblem larger however it is asked: `bigger.py` cuts it out by its gold, enlarges it over the old one, and an edit "show exactly the same picture, only sharper" draws it clean. `mirror.py`: both halves alike.
- A steel face before a grey backdrop is a hole for TRELLIS (the Guardian's shield came as an empty frame): `tint.py` paints it blue for the model only, the true picture is laid on after.
- A three-quarter picture of a helm comes back facing +Z, even on both sides. What it cannot see it invents: a gold horn behind the Champion's helm, pressed flat by `move` and replaced by a clean ridged
  sheet (finish.py `patch`). The kettle hat came with a bowl under its brim: `cut`, then `solid` 0.004 (0.0012 left the brim speckled).
- `finish.py` (after gear.py, before packgear.py): the picture laid on by the two outlines row by row, what is steel, gold, cloth, leather told by colour, each kind given its neutral colour with the studio's light
  taken out, normals mended, `_mask`, `_glow`. `kinds: "model"` for a raised emblem (the picture's edge lies beside the model's). `liner`: a dark sheet inside a closed helm: no skin in the slits.
  `bulge`: a flat shield's normals opened out as a shallow bowl's; without it the whole face mirrors one dark spot of a fight scene. `strap`: the kettle hat's chin strap, measured on the Human head (`worn.js --head`).
- `cape.py`: a cape made whole in code (sheet, folds, hem) with the embroidery of a flat FLUX picture of its border.
- packgear.py packs `<name>_mask.png` and `_glow.png` when they are there and writes `tex.lum`.
- Looking: `sheet.js` (pieces beside their pictures, `--maps`, `--studio`), `worn.js` (the hero in a fight, `--fit` to try numbers).
## The Shieldwarden's other three shapes (looks/, 2026-12-22)

`warden1` (Recruit, tiers 1-3), `warden3` (Guardian, 7-9), `warden4` (Champion, 10-12), beside `warden` (4-6). `looks/pictures.sh` has every prompt, seed and pick; `bash looks/body.sh <workdir> <body> model head low paint sides`, FLUX over the
side renders (pictures.sh, last part), then `lay paint`. Work folder `~/Tools/comfy-gen/afk-warden-grand/body`. The head is the present warden's (`h/human4.npz`), never made again.
- Seeds of TRELLIS: warden4 7 (of 7, 42), warden3 42 (of 7, 42; from the picture with a plain breast), warden1 11 (of 3, 7, 11, 42).
- An emblem from TRELLIS is a lump. `plain.py` paints it out of the picture first, the model is made with a plain breast, `emblem.py` cuts it out of the picture again: its outline, metal and relief go into the maps at the texture's own
  sharpness. `backemblem.py` puts the front's emblem on the back's picture. `press.py` lays a round plate that came out as a half ball down.
- `matmap.py` says what each texel is made of (steel, gold, dyed cloth, skin, the rest) and writes mr, tex.mask and tex.glow from one answer; all its options are in its header. A picture's edge or shadow misleads by colour alone: `own` asks
  the TRELLIS model, `plates` says where the only steel is, `belt`, `box` and `dye` are for what is left.
- `collar.py` moves a high collar out to the new head's neck and takes the model's own beard away (the grey beard counted as steel and showed through the mouth).
- `hang.py`: cloth that hangs behind the knees lower than the plates over it is stuck to the shins by heat weights and tears in a stride.
- `shorttip.py`: hands3d.js follows a hand 0.28 m along the skin; the end of a longer finger stays with the palm and a closed fist shows it as a spike.
- The atlas (`UVRELAX` in stage2.py): no piece is larger in it than on the body; one sliver of four points once took the whole atlas.
- Left as they are: warden3's shoulder turrets are stubs, not towers (seeds 7 and 42 were tried).

## The Vowblade's other three shapes, and how to do the next class (looks/, 2026-12-23)

`vow1` (the Squire, tiers 1-3), `vow3` (the Oathkeeper, 7-9), `vow4` (the High Vow, 10-12), beside `vow` (4-6). Prompts, seeds and picks: `looks/pictures_vow.sh`. Work folder `~/Tools/comfy-gen/afk-looks2/vow/body` (p pictures,
r picks, m models, o renders, s FLUX's sides, b build, h the head). All numbers of a body stand in files of its own: `p_` (script), `off_`, `put_`, `emb_`, `mat_`, `finger_`, `tip_`, `hang_<body>.json` in looks/, joints in `spec/<body>.json`.
What was new against the Shieldwarden's: the head is not made again and not decimated again, it is the present body's own, point for point.
1. `keephead.py cut <present body>.js h/head.npz '{...}'` (`keep_vow.json`): head, beard, braids and hair out of the game file. Look at the picture beside it.
2. FLUX edits of the design (4-5 seeds): "Keep this picture as it is ... Change these things only": the man shorn and clean-shaven (else hair and beard are baked into the plate), open hands with five separate fingers, neutral satin
   steel, flat light. What FLUX will not do (make a spike shorter) `squash.py` does in the picture, one more edit cleans it.
3. TRELLIS from the cut-out (seed 42 did for all three). Then the back: `rawview.py model.glb out.png` renders the model from behind and FLUX makes a photograph of that render. An invented back has its plates elsewhere.
4. `spec/<body>.json` from the present body's; look at `b/<body>_jov.png`. `modelview.py b <body>` lists the few flat colours TRELLIS gave the materials: they go into `mat_<body>.json` `model`, which decides what is steel, cloth, skin.
5. `body.sh <workdir> <body> model head low paint`, look, `sides`, FLUX over the two sides, `lay paint`. Only model, head, low and FLUX need the graphics card. `mat` alone after a change in `mat_` or `put_`; `weigh mat` after one
   in `finger_`, `tip_` or `hang_`.
Traps:
- `register.py` runs while the picture's own head is still on the model; after `headoff.py` the pictures slid and the star came out skewed.
- `emblem.py`: a star that TRELLIS raised to a pyramid needs `deep` 0.06 and `lean` 0.3 (only 16 mm were moved before); an emblem with glare in the picture gets its outline by hand (`poly`), else it has holes.
- Hands: `handcheck.js b <body>` says how hands3d.js reads them. "Not followed" points are a spike on the closed fist: `tip_`. Only labels 0 and -1 is a mitt: `finger.py b <body> find R '[[tip], [knuckle]]'` seeks a turn of the index of a
  few mm that gives five fingers.
- Heat weights give what hangs beside a hand (a strip of a plate skirt, a tasset) to the hand; it flew with the fist. `strayarm.py` gives it back to the hips (what the surface joins to the hand within 0.17 m of the arm's line is the arm's; 0.13 took
  thumb tips); only below the wrist, or a bracer's flare tears. A strip grown together with a thumb: `stray_<body>.json` {"not": [box], "cut": 1}; take the box's edge from a picture of the hand, 3 cm too far takes the thumb. `weigh` always starts from `_rig_s3.json`.
- Mat boxes: plain ones come first, "after" the vote among neighbours, "last" after `model` (a patch the TRELLIS model itself has). They change the material and its colour; leather is dyed by `dye` (not over the greaves: it repaints steel too).
- Size: 42000 triangles of which the head is 18200; `quality` in `p_<body>.sh` (WebP colour, normal, metal) keeps a file near 2.6 MB.
- The kept head has no neck: `off_` leaves a stump, drawn in, under the hair. A cut beard ends square: `taper` in `put_`.

What the last look at the three bodies added:

- `roundtip.py` (`round_<body>.json`): a thumb or finger end that a cut left flat or pointed is taken off and a clean round end built. Too long an end stands off the shield strap: `info().heroGear.hands` gap under 0.008.
- `matmap.py` `hands2`: bare hands all skin, the pictures' dark red undersides brought up to the lit side (they looked like wedges beside the face), leather flecks off bare arms. A box to skin keeps the paint where it is skin already.
- `matmap.py` `poly` with kind `mail`: ring mail inside an outline keeps its own dark paint and is nearly no metal. As steel it takes the tier's plate and mirrors the sky: it came out white. `mail` its brightness.
- `matmap.py` `crisp`: quilting and folds that the evened light washed out, drawn stronger (vow1 2.8).
- `keephead.py` put `drop` (loose hair strands), `press` (a collar's back pushed in where it pokes through the hair). Bare neck between hair and pauldron reads as a hole from behind: a `cloth` box, stage `last`.
- `quilt.py` (`quilt_<body>.json`, run by `mat` after matmap.py): where the front, side and back pictures differ in tone, a stitched tunic, its belt (seams), ring mail, leathers and rivets are painted from one source all the way round, in colour and normal map; of the pictures only the broad folds stay. No step at the sides, the same diamonds in front and behind.

## The Vowblade's gear for looks 1, 3 and 4 (2026-12-23, looks/): what the next class's gear maker should know

- Start from `pics_vow.sh` (prompts by round) and `gear_vow.sh` (`mattes | models | bake | paint [names]`, every piece's numbers in one place); `heavy.sh "who" [comfy] -- cmd` holds the shared lock and runs ComfyUI only as long as the command.
  Queue a batch of steps in one hold: the steps are short (4 pictures 40 s, a model 20-60 s, a bake 20 s), the wait is not. A fresh worktree's `.sh` files have CRLF: turn rungear.sh and mattes.sh to LF first (git sees no change).
- Pictures. Weapons and shields: an edit of the armour's design picture. Open helms: text only (gen.py); an edit draws a face into the opening. Never "skull" (say dome). Say what is there, not what is missing ("no nose guard" gives one).
  "Rays" and "spikes" become needles: "a low king's crown with broad short triangular points". Bright steel on the grey backdrop goes through `tint.py` for the model. A weapon must be seen square from the side: with a slanted head it came four-sided and turned 45 degrees.
- Look at the raw glb from six sides before the bake: a shield came with its emblem on both faces, a helm looked along -X, a hammer's head was twice too long. `rot` and `move` in the bake put it right; a head or haft is drawn in by `move` (FLUX's hafts are 5.5 cm
  thick, 3.4 cm lies well in the fist).
- Plain, regular shapes are better stated than taken from the model: `v4_shield` draws the whole face anew in `move` (a dome with 16 flutes; which points are the front: over a height by the distance from the middle, measured on the raw model half way between front and back); `rays.py` sets clean cut stars and crown rays after the
  lump was pressed flat. Measure on the raw glb first: guesses (the mean of a little cell) took the straps behind for the back and left slots.
- finish.py tells kinds by colour; where that fails (a white star on pale blue planks, brass in brown light) say it by place, or by the texel's Lab colour (`L A B` in `rest`, `force`, `part`).
- Flat steel faces came out nearly black in the fight: `crown.py` leans their normals outward from a point (hammer heads), `bulge` in finish.py does it for shields.
- Weapons whose head runs along Z in the game: keep the picture's frame until packgear.py, `--rot=Y,-90` there.
- `worn_gear.js outprefix vow3 --fit='{...}' --tier=8 --shots=q,s,b,hq,hs,hb` shows the pieces worn before body3d.js has their numbers (it writes them into NEWFIT for that page only). Caps and open helms sit by `helm.seat` (the rim's inner half width, front and back in the
  art's own metres); `w` brought them down over the eyes. NEWFIT lies over the design's numbers: set what the new piece does not want to null (`shape`). `hem` 0.09 for the Dwarf's hair.
- A helm for a long-haired head: the neck guard short behind (its hem over the nape), cheek plates that end at the mouth and splay a little. Longer ones let the neck through, press the hair away from the nape and draw the braids out in flat strips.
  `rays.py` `move` redraws the points after the bake (no Blender, no lock). `hem` 0.03-0.09: try two or three. `seat` rim = the brow's lower edge; look from the front (`hf`): eyes and brows must be free.
- A piece modelled from a `tinted` (blue) picture: give finish.py `"red":[90,99]`, else its steel counts as dyed cloth. A speckled mask makes the file 0.5 MB larger (it is lossless).
- Fits found (NEWFIT, over the design's): vow1 helm seat at 0.078 room 0.006 rim [0.126, 0.127, -0.127, -0.06], gap 0.008, hem 0.09; vow3 seat at 0.078 room 0.01 rim [0.096, 0.12, -0.115, 0], gap 0.004, hem 0.03; vow4 seat at 0.076 room 0.013 rim [0.104, 0.118,
  -0.104, 0.009], gap 0.003, hem 0.05; all w 1, top 0, shrink 1, snout 1, small.shrink 1, shape null. Hammers: grip 0.06, 0.05, 0.05, shape null. Shields: the design's 0.66 m.

## The Stalker's looks 1, 3 and 4 (2026-12-23, looks/)

- Order: `pictures_stalker.sh` (every prompt and seed), `models_stalker.sh`, the bodies `body.sh <work>/body stalkerN` with `p_stalkerN.sh` (`elf=1`: her own head, long hair and hands kept, elfkeep.py; numbers in `off_`, `put_`,
  `cloth_stalkerN.json`), the gear `gear_stalker.sh <work> paint | strap | low | fin | apaint | abake | afin N` (numbers in `g_stalkerN.sh`, colour kinds in `cloaks_stalker.json`, `afin_stalker.json`).
- The cloak brings its own mantle: `sink` in put lays the body's shoulder plates down under it. `boot` parts a boot top from the skirt it was grown together with. headoff.py `cut` has a least |x| so a skirt beside the hands stays.
- cloakart.py `pack`: `hem` cuts a one-cloth cloak's front clean (g_stalker1.sh `HEM`), -9 only mends the corners whose normals stand off their face.
- stage3.py `skirt`: a sixth number, the width of the step from leg to cloth (a wide step kinked the tall boots).
- Fits (NEWFIT): stalker1 cloak long 0.82 (to the knee), stalker4 cloak open 2, long 1.04, axis -0.07 (behind the swinging leaf skirt).
- The fourth bow was made twice: smooth cream limbs with rounded tines read as a dog's bone. FLUX forks only one end of a bow: `twinbow.py` lays the good half mirrored below the grip and draws the limbs in, one more edit makes it one object; `move` in g_stalker4.sh
  thins what TRELLIS thickened. The wood tiers' dye repaints everything in mask R (tier 11 is ivory): brown wood that is to stay brown is `own`, only a ring by the grip takes the tier.
- Look: `blow.js` with `--head=1` (hood up), `--clip=walk | death`, `--far`. Hands: `handcheck.js <work>/body/b/k stalkerN` before the tests.
