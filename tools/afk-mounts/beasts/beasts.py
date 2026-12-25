"""The mounts that are models of their own (afk/src/mount3d_more.js): picture words and first seed (B), the picture taken (PICK), gear.py's numbers (GEAR, BAKE)."""
S = ', full body, isolated on a plain light grey background, soft even studio lighting, whole subject in frame with margin, standing on nothing, photoreal, realistic natural detail, sharp focus, no text, no human, no person, no rider, no cartoon, no shadow'
LEG = ' standing square and calm, all four legs well apart and clearly separate with light grey background visible between every leg, head raised looking straight ahead, mouth closed, '
B = {
 'pony': (81000, 'A stout shaggy mountain pit pony, short legged and thickset, long rough mid brown-grey winter coat, thick unkempt mane and forelock of the same brown-grey, a full tail hanging clear of the hind legs, hairy fetlocks, small dark hooves, bare, no bridle no saddle,' + LEG + 'side three-quarter view from the front'),
 'camel': (81100, 'The complete old skeleton of a dromedary camel, standing alive by itself: weathered ivory bones, solid thick leg bones, a full closed rib cage, the tall spines of the shoulder forming a hump, long curved neck of stout vertebrae, long camel skull, a short tail of bones; some joints bound with dull gold wire. On its back lies a worn desert riding saddle of dark red woven wool cloth with tassels and a carved wooden frame,' + LEG + 'museum photograph, side three-quarter view from the front'),
 'ram': (81210, 'A mechanical bighorn sheep on four legs, a quadruped animal machine the size of a pony: long horizontal barrel body of riveted aged brass and dark bronze plates, sheep head at the front with great curled ribbed brass horns and round amber glass eyes, four jointed slim metal sheep legs ending in brass hooves, in the middle of its side a large round shallow recessed disc opening ringed with rivets,' + LEG + 'aged patina in the seams, seen from the side, slightly from the front'),
 'heron': (81300, 'A gigantic grey heron like riding bird, thick strong neck held in a gentle S curve, black crest feather lying along the back of its head, long heavy pale orange dagger beak closed, slate grey folded wings lying tight on the body, pale grey breast with dark streaks, short tail, two long strong thick scaled legs standing side by side and well apart, wide three toed feet flat on the ground, bare, no saddle, standing still, side three-quarter view from the front'),
 'seahorse': (81400, 'A giant pale ivory white seahorse floating upright, bony ringed body with ridges and small blunt spines, thick arched neck, horse like head with a short tube snout and dark eyes, a low crest, a translucent looking small fan fin on the back, long thick prehensile tail curled forward into an open spiral at the bottom, bare, no saddle, underwater animal photographed against a studio backdrop, exact side view'),
 'ray': (81520, 'A manta ray swimming toward the lower left, aerial three-quarter view looking down on its broad flat back, very wide thin pointed wings both fully visible and gently arched, two forward curling head fins at the front of its wide head, dark slate blue grey skin with paler shoulder patches, a thin tail trailing far behind away from its head at the upper right, anatomically correct manta birostris, natural history illustration quality photo'),
 'cog': (81530, 'One single heavy antique brass cog wheel gear, thick, with sixteen square teeth, six curved spokes and a big round hub with a steel axle, seen exactly from the front, flat on, aged patina, product photograph'),
 'bag': (81610, 'One single big worn saddle bag of brown canvas and leather, bulging, flat on its back side, flap closed with two leather straps and iron buckles, a coil of rope and a small pickaxe tied to its front, front view, empty background, product photograph'),
 'roll': (81620, 'One thick rolled up blanket bundle of coarse grey-brown canvas tied with two leather straps, lying horizontally, seen from the side and slightly above, product photograph'),
 'lamp': (81710, 'A medieval miner lantern: small four sided blackened iron cage with four flat warm amber glowing horn panes, pointed pyramid iron roof with vent holes, square iron base, one iron ring on top, front three-quarter view, product photograph, no glass bulb'),
}
PICK = {'pony': 81002, 'camel': 81102, 'ram': 81211, 'heron': 81301, 'seahorse': 81401, 'ray': 81525, 'cog': 81530, 'bag': 81612, 'roll': 81621, 'lamp': 81712}
GEAR = {'sizeAxis': 'Y', 'origin': 'base', 'res': 2048, 'gain': 1.0, 'keep': 0.002, 'hi': 900000, 'smoothAngle': 180, 'merge': 0.0002, 'uvChart': 40}
BAKE = {'pony': {'len': 1.4, 'tris': 9500, 'remesh': 0.007, 'solid': 0.016, 'cage': 0.035}, 'camel': {'len': 2.2, 'tris': 11000, 'cage': 0.02}, 'ram': {'len': 1.5, 'tris': 8000, 'smoothAngle': 60, 'cage': 0.015}, 'heron': {'len': 2.3, 'tris': 6000, 'cage': 0.02},
 'seahorse': {'len': 1.8, 'tris': 6000, 'cage': 0.02}, 'ray': {'len': 2.6, 'sizeAxis': 'X', 'tris': 5000, 'cage': 0.02}, 'cog': {'len': 0.36, 'tris': 1300, 'smoothAngle': 40, 'uvChart': 0, 'res': 1024, 'remesh': 0.0035, 'cage': 0.008}, 'bag': {'len': 0.5, 'tris': 1500, 'res': 1024, 'remesh': 0.006, 'cage': 0.014},
 'roll': {'len': 0.3, 'tris': 700, 'res': 1024, 'cage': 0.012}, 'lamp': {'len': 0.3, 'tris': 1100, 'smoothAngle': 40, 'uvChart': 0, 'res': 1024, 'cage': 0.008}}
# packprop.py's numbers a beast (../../afk-props/packprop.py; q, nq: the pictures' quality; mr: the metal map's size)
BRASS = [['brass', 'lum > 0.10'], ['steel', '(lum > 0.10) & (sat < 0.2)']]
PACK = {
 'pony': {'turn': 90, 'foot': 0.004, 'tone': 1.0, 'q': 76},
 'camel': {'turn': 90, 'foot': 0.006, 'tone': 0.8, 'q': 78},
 'ram': {'foot': 0.004, 'tone': 1.0, 'metal': BRASS, 'q': 76},
 'heron': {'foot': 0.004, 'tone': 0.9, 'q': 76},
 'seahorse': {'foot': 0.0, 'tone': 0.8, 'q': 74},
 'ray': {'whole': 1, 'foot': 0.0, 'tone': 0.9, 'q': 74},
 'cog': {'foot': 0.0, 'tone': 1.0, 'metal': BRASS, 'col': 256, 'nrm': 256, 'mr': 128},
 'bag': {'foot': 0.0, 'tone': 0.8, 'col': 512, 'nrm': 256, 'mr': 64, 'q': 74},
 'roll': {'foot': 0.0, 'tone': 0.8, 'col': 256, 'nrm': 256, 'mr': 64},
 'lamp': {'foot': 0.0, 'tone': 1.0, 'col': 256, 'nrm': 256, 'mr': 128, 'metal': [['iron', 'lum < 0.3']]}}
JOIN = {'mt_land': ['pony', 'bag', 'roll', 'lamp'], 'mt_vault': ['camel', 'ram', 'cog'], 'mt_wing': ['heron', 'seahorse', 'ray']}
