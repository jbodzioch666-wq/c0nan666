"""The twelve animals of skinning: the words of their pictures, the picture that was taken, their length in metres and how they are packed (README.md)."""
HOW = (", lying dead on its side on the floor, limp and at rest, eyes closed, legs stretched out loosely toward the viewer, head resting flat on the ground at the right, "
       "realistic wildlife photograph, whole animal in frame from nose to tail with margin, seen from the side and a little above, natural believable anatomy, "
       "isolated on a plain light grey seamless studio background, soft even light, no blood, no wound, no other object, sharp detail")
SEED = 71000   # (picture k of beast i: SEED + 100 i + k)
B = {
 'skin1': "A dead mountain hare with a soft plain grey coat, long ears lying flat back along the neck on the ground, long hind legs, pale grey belly",
 'skin2': "A wild boar with a coarse dark charcoal brown bristle coat, a ridge of long bristles along the back, small tusks, long snout",
 'skin3': "A bull elk, wapiti, with a pale tan body, dark brown neck mane and legs, broad branching antlers",
 'skin4': "A dead big black bear with a thick glossy black-brown fur coat, heavy paws with claws, brown muzzle",
 'skin5': "A marsh drake, a wingless dragon with a long sinuous body, a long neck, a narrow horned head with a small frill, a long tapering tail with a finned tip, covered in overlapping leaf green scales, paler green belly plates, four slender strong clawed legs",
 'skin6': "A great wild mountain cat as large as a lion, heavy shouldered snow leopard build, muzzle of a puma, short slate blue fur, a few long pale white jagged lightning-shaped streaks along its flank, very long thick tail, no tabby stripes",
 'skin7': "A shaggy moor beast like a small musk ox crossed with a yak, very long almost black fur with a dark violet sheen, short downcurved dark horns, cloven hooves",
 'skin8': "A giant desert lizard, a heavy monitor lizard three metres long with a long thick tail, covered in plain shining golden scales without stripes, a row of low blunt spines along the back, clawed feet",
 'skin9': "A sleek hairless predator, a lean long-bodied panther-like hound with completely smooth glossy black skin with a violet sheen, no fur, narrow long skull without ears, long clawed feet, long whip tail",
 'skin10': "A plains stag with a slender horse-like body and long legs, deep midnight blue short fur sprinkled all over with tiny white star-like specks, dark swept-back slender antlers, dark tail",
 'skin11': "A slender long-necked highland beast like a chamois crossed with a lizard, soft small pale aqua turquoise scales all over, a low crest of pale feathery down along the neck, two thin backswept ivory horns, long thin legs with cloven hooves",
 'skin12': "A great wyrm, a huge very long serpentine dragon without wings, thick long snake-like body covered in heavy crimson red overlapping scales, pale belly plates, a horned wedge-shaped head, two short clawed forelegs, a dark ridge of spines along the back",
}
FLAT = (", dead, lying completely flat on its side on the floor, the upper flank facing up, both front legs and both hind legs stretched out straight toward the viewer, head and neck flat on the ground at the right, eyes closed, "
        "realistic wildlife museum photograph, whole animal in frame from nose to tail with wide margin, seen from the side and from above at forty degrees, natural believable anatomy, "
        "isolated on a plain light grey seamless studio background, soft even light, no blood, no wound, no other object, sharp detail")
OWN = {k: FLAT for k in ('skin1', 'skin2', 'skin4', 'skin5', 'skin6', 'skin7', 'skin8')}   # (words of its own in place of HOW)
OWN['skin12'] = HOW.replace('lying dead on its side on the floor', 'lying dead, its long body fallen over on its side in one wide S curve').replace('legs stretched out loosely toward the viewer, ', '')
OWN['skin1'] = (", dead, lying limp and flat on the floor, its belly and chin resting on the ground, rolled a little onto its hip, all four legs folded loosely out toward the viewer on the ground, both long ears lying back along its neck, eyes closed, "
        "realistic wildlife museum photograph, whole animal in frame with wide margin, in full side view from its flank, seen from a little above, head at the right, natural believable anatomy, "
        "isolated on a plain light grey seamless studio background, soft even light, no blood, no wound, no other object, sharp detail")
OWN['skin2'] = (", dead, lying limp and flat on the floor, its belly, chest and long snout resting on the ground, rolled a little onto its hip, all four short legs folded in and lying flat on the ground beside it, eyes closed, "
        "realistic wildlife museum photograph, whole animal in frame with wide margin, in full side view from its flank, seen from a little above, head at the right, natural believable anatomy, "
        "isolated on a plain light grey seamless studio background, soft even light, no blood, no wound, no other object, sharp detail")
PICK = {'skin1': 71020, 'skin2': 71120, 'skin3': 71202, 'skin4': 71313, 'skin5': 71411, 'skin6': 71513, 'skin7': 71611, 'skin8': 71712, 'skin9': 71802, 'skin10': 71900, 'skin11': 72002, 'skin12': 72102}

# the bake (gear.py): its longest side 1; pack.py gives it its size
GEAR = {'len': 1.0, 'origin': 'base', 'tris': 7000, 'res': 1536, 'uvAngle': 84, 'gain': 1.0, 'keep': 0.004, 'hi': 700000, 'smoothAngle': 180, 'cage': 0.014, 'merge': 0.0002, 'remesh': 0.0045}
BAKE = {}

# pack.py: len: metres from end to end as it lies; yaw: how it is turned (degrees from its head toward +x, + turns the head from the watcher), and how far the search may turn it;
# head: -1 when it comes out with its head at the wrong end; roll: degrees about its long way (-90: a model that stands is laid on its side, legs to the watcher);
# see: how much it must not hide him from the camera; ears [x, y, x, y, degrees]: standing ears laid back, by the line at their foot (m, `g/<name>_side.png`); settle: False: not turned onto the side its weight stands on
# fur: [longest, m; thickness (m) where it begins, and where it is full]; bare: where there is none (x y z of the finished file, th the thickness, lum sat hue of the picture)
# up: m of stone or root it lies on; tone, sat, hue [[r, g, b], share]: the picture's colours toward the hide's
PACK = {
    'skin1': {'len': 0.8, 'ears': [0.212, 0.284, 0.275, 0.3, 48], 'tone': 0.42, 'yaw': 14, 'fur': [0.012, 0.012, 0.05], 'up': 0.1},
    'skin2': {'len': 1.75, 'yaw': 14, 'fur': [0.034, 0.06, 0.2]},
    'skin3': {'len': 2.5, 'yaw': 14, 'tone': 0.42, 'paint': [['(lum > 0.25) & (sat < 0.6)', [0.42, 0.23, 0.09], 0.75, 0.9]], 'soft': 4, 'fur': [0.022, 0.09, 0.28]},
    'skin4': {'len': 2.1, 'yaw': 14, 'fur': [0.05, 0.09, 0.26]},
    'skin5': {'len': 2.9, 'sink': 0.04, 'yaw': 14},
    'skin6': {'len': 2.5, 'head': -1, 'yaw': 14, 'fur': [0.03, 0.06, 0.2]},
    'skin7': {'len': 2.3, 'paint': [['(sat > 0.2)', [0.05, 0.03, 0.075], 0.75, 0.85]], 'yaw': 14, 'fur': [0.085, 0.07, 0.24]},
    'skin8': {'len': 2.8, 'tone': 0.75, 'paint': [['(sat > 0.12)', [0.6, 0.31, 0.04], 0.75, 1.0]], 'yaw': 14},
    'skin9': {'len': 2.1, 'yaw': 14},
    'skin10': {'len': 2.4, 'yaw': 14, 'fur': [0.018, 0.07, 0.24]},
    'skin11': {'len': 2.1, 'yaw': 14},
    'skin12': {'len': 5.0, 'see': 3, 'yaw': 20, 'span': 110, 'relief': 1.0},
}
