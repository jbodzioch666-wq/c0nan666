"""The twenty four plants of herbalism: what FLUX is asked for, the ground it is drawn on (its colour is keyed out), what is picked.
Kinds: st  four whole stalks side by side, apart; low  leaves at the foot (or a spray of a vine); and the few that are more than stalks: cap, gill (a mushroom from above, from below), top, skin (flat pictures)."""
ST = ' Exactly four separate whole %s standing upright side by side in a row with wide empty gaps between them, none touching, none crossing, each complete from its cut lower end near the bottom edge to its tip near the top edge, seen straight from the side, the whole of every one in the frame, on a perfectly plain %s background, even soft light, no shadow, sharp realistic botanical photograph, no text, no pot, no soil.'
LOW = ' Three separate ones side by side with wide empty gaps, none touching, seen straight from the side, all in the frame, on a perfectly plain %s background, even soft light, no shadow, sharp realistic botanical photograph, no text, no soil.'
FLAT = ' Flat orthographic scan filling the whole frame edge to edge, even soft overcast light, no cast shadows, sharp natural photograph, realistic, no text.'
W = 'pure white'; K = 'pure black'
PLANTS = {
 'herb1': dict(bg=W, st='Fresh garden mint stalks, square green stems with many pairs of broad bright green strongly toothed deeply veined leaves, bushy at the top.', n='mint stalks'),
 'herb2': dict(bg=W, st='Dug up medicinal roots, long gnarled forked tapering dark brown taproots with many crooked side roots, dry earthy skin.', n='roots', low='A low rosette plant with long narrow grey green bitter dandelion like jagged leaves rising from a dark brown root crown.', skin='Dark brown dry wrinkled root skin with fine lengthwise ridges, the grain running vertically.'),
 'herb3': dict(bg=K, st='Tall marsh herb stalks with slender green stems, each ending in a dense upright spike of many small round pale cream green blossom clusters, small narrow leaves below.', n='flowering stalks'),
 'herb4': dict(bg=K, st='Flowers each with a single large pale blue white tulip like bloom of pointed silky petals, moonlight white with faint blue, a green stem and a few long silvery green leaves.', n='flowers'),
 'herb5': dict(bg=K, st='Plants with long pointed wavy flame shaped glossy leaves, deep blood red at the base and bright scarlet orange at the curling tips, a bunch of such leaves rising up a slim green stem.', n='stalks'),
 'herb6': dict(bg=K, st='Bellflowers with several star shaped vivid blue violet pointed bell blossoms clustered at the top of a dark slate coloured slim stem, few narrow dark green leaves.', n='flower stalks'),
 'herb7': dict(bg=K, st='Tall purple mushrooms, a rounded violet cap and a long thick pale lilac stem.', n='mushrooms', cap='One single round mushroom cap seen exactly straight from above, a full circle filling the frame, velvety violet purple, darker in the middle, fine radial streaks, paler thin rim, plain black background.', gill='One single round mushroom cap seen exactly straight from below without its stem, a full circle filling the frame, fine pale cream lilac radial gills, thin violet rim, plain black background.', skin='The stem of a pale lilac grey mushroom, fine silky lengthwise fibres, the grain running vertically.'),
 'herb8': dict(bg=K, st='Golden thistles with two or three round fluffy golden yellow spiny flower heads on slim branching green stems with narrow prickly leaves.', n='thistle stalks'),
 'herb9': dict(bg=W, st='Lilies each with one large open very dark violet almost black bloom of broad pointed velvet petals, a green stem with several long pointed grey green leaves.', n='lilies'),
 'herb10': dict(bg=W, st='Tufts of dense dark green star moss, fine needle like shoots, dotted with tiny white four pointed star flowers.', n='upright moss tufts', top='A thick cushion of dark green star moss, fine pointed needle shoots, sprinkled with many tiny white four petalled star flowers, seen from above.'),
 'herb11': dict(bg=K, st='Flowers with a loose cluster of eight wide open pale aqua mint coloured bell blossoms at the top of a slim green stem, small green leaves.', n='flower stalks'),
 'herb12': dict(bg=W, st='Climbing vine shoots, twisting smooth green stems with large heart shaped deep crimson red leaves with dark veins and curling green tendrils.', n='vine shoots', low='A single heart shaped deep crimson red vine leaf with clear veins on a short green stalk, seen flat from the front.', skin='Smooth fresh green vine stem, fine lengthwise lines, the grain running vertically.'),
 'fibre1': dict(bg=W, st='Ripe golden stalks, thin straw coloured stems each ending in one long dense golden bristly seed ear like ripe grain.', n='stalks'),
 'fibre2': dict(bg=W, st='Stinging nettle stalks, thick straight green stems with many pairs of drooping pointed toothed dark green leaves.', n='nettle stalks'),
 'fibre3': dict(bg=K, st='Cotton plant stems, thin brown woody stems each ending in two or three big round fluffy pure white cotton bolls held by dry brown husks.', n='cotton stems'),
 'fibre4': dict(bg=K, st='Milkweed like stalks, green stems each bearing a cluster of large oval silver grey silky furry pods wrapped in fine shining silver hairs.', n='stalks'),
 'fibre5': dict(bg=K, st='Pale silvery blue grass stalks each ending in one long plump soft silver blue furry ear with long fine white hairs.', n='grass stalks'),
 'fibre6': dict(bg=W, st='Tall straight reeds of a dusty slate blue, a smooth thick matte blue grey cane with a few knots, some long narrow blue grey blades growing up along it and a small narrow dark blue seed head on top.', n='reeds'),
 'fibre7': dict(bg=W, st='Cotton plant stems, thin brown woody stems each ending in three round fluffy violet purple cotton bolls held by dark brown husks.', n='violet cotton stems'),
 'fibre8': dict(bg=K, st='Wild silk grass, a slim straw golden stem that carries a long soft drooping plume of fine glossy golden silk hairs like a corn tassel, with three small round golden seed pods below the plume.', n='grass stalks'),
 'fibre9': dict(bg=W, st='Wild black feather grass, a slim charcoal black stem that carries a long soft drooping plume of fine glossy black silk hairs with a deep violet sheen like a horse tail.', n='grass stalks'),
 'fibre10': dict(bg=W, st='Lavender like stalks, slim navy blue stems with long narrow dark indigo flower spikes dotted with tiny pale silver white points.', n='indigo stalks'),
 'fibre11': dict(bg=K, st='Tall plants, slim pale teal stems each ending in a big soft plume of fine pale turquoise woolly silk threads.', n='turquoise stalks'),
 'fibre12': dict(bg=K, st='Tall plants, slim dark red stems each ending in a big soft drooping plume of shining deep crimson red silk threads.', n='crimson stalks'),
}
SEED = dict(st=6400, low=7400, cap=8400, gill=8700, top=8900, skin=9100)
PICK = {
    "herb1": {"st": 6401, "leaf": (0.72, 0.8, 0.72)}, "herb3": {"leaf": (0.78, 0.86, 0.68)}, "herb12": {"skinbox": (0.46, 0, 0.54, 1)},
    "herb7": {"capk": (1.5, 1.36, 1.42), "capsat": 0.42, "sat": 0.6, "leaf": (0.62, 0.58, 0.62), "skint": (150, 136, 158), "skinbox": (0.43, 0.1, 0.55, 0.9)},
    "fibre1": {"leaf": (0.84, 0.72, 0.5)}, "fibre2": {"leaf": (0.62, 0.76, 0.58)}, "fibre4": {"leaf": (0.86, 0.86, 0.88)}, "fibre5": {"leaf": (0.8, 0.87, 0.96)},
    "fibre6": {"st": 6571, "leaf": (0.88, 0.92, 1)}, "fibre8": {"st": 6591, "leaf": (1, 0.86, 0.6)}, "fibre9": {"st": 6601}, "fibre10": {"leaf": (0.68, 0.7, 0.82)}, "fibre11": {"leaf": (0.8, 0.95, 0.95)},
}
