"""The painted pictures of rings, amulets and the five tools (2026-12-24), so that every tier has its own.

  python paint.py <workdir> draw [--n 4] [--seed 5000] [--way gen|edit] [keys]    FLUX.2 klein, ComfyUI must run (heavy.sh "icons" comfy -- ...)
  python paint.py <workdir> cands <out.png> [keys]                                a sheet of what was drawn, numbered
  python paint.py <workdir> pack                                                  the picks below -> afk/icons/<key>.webp
  python paint.py <workdir> sheet <outdir>                                        all 7 kinds x 12 tiers: big, 64, 44 and 32 px

<workdir>/ref/<key>.png: full-size pictures of the same kind (a picture of afk/icons made large will do), <workdir>/p: what was drawn. How to add one: README.md.
"""
import glob, os, subprocess, sys
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ICONS = os.path.join(HERE, '..', '..', 'afk', 'icons')
TOOLS = os.path.join(os.path.expanduser('~'), 'Tools', 'comfy-gen')
KINDS = ['ring', 'amulet', 'pick', 'axe', 'sickle', 'harpoon', 'knife']

# the family's words: the same for every painted icon of the game since the first
STYLE = (', game inventory icon, a single object centered and filling most of the frame, three-quarter view, photorealistic highly detailed 3D render, '
         'high-end modern dark fantasy RPG item icon, subtle warm golden rim light from behind, soft studio key light, plain solid very dark brown-black background, '
         'no text, no letters, no border, no frame, isolated object')
KEEP = (' Keep the camera angle, the diagonal pose, the size in the frame, the soft studio light with a thin warm rim light and the plain very dark brown-black background of image 1. '
        'Photorealistic, only one object, no text.')

# the metals as the bars show them, the woods as the planks do
M = {3: 'dark blue-black blued steel with a cold blue sheen', 1: 'polished orange-brown copper metal',
     7: 'deep antique duskgold: aged bronze-gold metal with a strong dusky violet-rose purple sheen',
     9: 'black voidiron: near-black metal with a deep vivid purple-violet sheen on its edges',
     10: 'dark midnight-blue starmetal flecked with tiny glittering silver star specks',
     11: 'pale translucent iridescent teal-cyan aetherite crystal metal, like clear sea-green glass',
     12: 'deep emerald-green worldheart metal with branching glowing veins of molten gold'}

# key: (the picture it is edited from, the design)
P = {
    'ring7': ('ring6', f'a single finger ring: a braided band of {M[7]}, with engraved shoulders, set with a large oval faceted deep violet-blue sapphire between two tiny violet side stones'),
    'ring9': ('ring10', f'a single finger ring: an angular sculpted band of {M[9]}, long curved thorn-like claws gripping a large pointed marquise-cut glossy black onyx with purple reflections'),
    'ring11': ('ring4', f'a single finger ring: a band of {M[11]} carved like flowing waves with thin pale gold filigree, an open crown of crystal petals holding one large round iridescent pale teal pearl'),
    'ring12': ('ring8', f'a single magnificent finger ring: a band of {M[12]}, shaped like twining roots that climb up and clasp a large glowing deep red heart-shaped faceted gem, a halo of tiny gold beads around the gem'),
    'amulet7': ('amulet6', f'a pendant amulet necklace: an engraved crescent-winged setting of {M[7]} holding a large oval faceted deep violet-blue sapphire, one small violet drop stone below, on a fine bronze-gold chain'),
    'amulet9': ('amulet10', f'a pendant amulet necklace: a tall pointed setting of {M[9]} with long thorn-like spikes around a large pointed marquise-cut glossy black onyx with purple reflections, on a fine black chain'),
    'amulet11': ('amulet4', f'a pendant amulet necklace: an open lotus-shaped setting of {M[11]} with pale gold filigree, holding one large round iridescent pale teal pearl, a small pearl drop below, on a fine pale gold chain'),
    'amulet12': ('amulet8', f'a pendant amulet necklace: a magnificent round setting of {M[12]}, shaped like twining roots and leaves around a large glowing deep red heart-shaped faceted gem, three small gold drops below, on a gold chain'),
    'pick7': ('pick4', f'a miner pickaxe: a long curved T-shaped double-pointed head of {M[7]} with an engraved band, a bronze collar, and a straight grey-blue wooden handle with a bronze butt cap'),
    'pick9': ('pick4', f'a miner pickaxe: a wide angular double-pointed curved head of {M[9]} with ridged faceted spikes, a dark purple collar, and a straight dark handle wrapped in black leather'),
    'pick10': ('pick4', f'a miner pickaxe: a long curved T-shaped double-pointed head of {M[10]}, a polished gold collar, and a straight very dark wooden handle with a gold butt cap'),
    'pick11': ('pick4', f'a miner pickaxe: a long curved double-pointed head of {M[11]}, held in an ornate pale gold socket with filigree, and a straight pale teal-grey wooden handle with gold rings'),
    'pick12': ('pick4', f'a miner pickaxe: a grand long curved double-pointed head of {M[12]}, an ornate gold socket with a small red gem, and a straight deep red-brown root wood handle with gold inlay and a gold butt cap'),
    'axe7': ('axe8', f'a woodcutter felling axe: a broad curved bearded axe head of {M[7]} with an engraved band, a bronze collar, and a long straight grey-blue wooden handle with a bronze butt cap'),
    'axe9': ('axe10', f'a woodcutter felling axe: an angular faceted axe head of {M[9]} with a spiked back and a sharp bright purple edge, and a long straight handle wrapped in black leather'),
    'axe11': ('axe4', f'a woodcutter felling axe: a sweeping curved axe head of {M[11]} held in an ornate pale gold socket with filigree, and a long straight pale teal-grey wooden handle with gold rings'),
    'axe12': ('axe6', f'a woodcutter felling axe: a grand broad crescent axe head of {M[12]}, an ornate gold socket with a small red gem, and a long straight deep red-brown root wood handle with gold inlay'),
    'sickle1': ('sickle2', f'a simple harvesting sickle: a thin round crescent-shaped hook blade of {M[1]} and a short plain wooden handle'),
    'sickle3': ('sickle2', f'a harvesting sickle: a thin round crescent-shaped hook blade of {M[3]} with a bright ground edge, a steel ferrule and a short dark wooden handle'),
    'sickle7': ('sickle6', f'a harvesting sickle: a round crescent-shaped hook blade of {M[7]} with an engraved spine, a bronze ferrule and a short grey-blue wooden handle with a bronze butt cap'),
    'sickle9': ('sickle10', f'a harvesting sickle: an angular crescent-shaped hook blade of {M[9]} with small thorns along its spine, and a short handle wrapped in black leather with a dark metal pommel'),
    'sickle11': ('sickle4', f'a harvesting sickle: a slender round crescent-shaped hook blade of {M[11]} held in a pale gold filigree socket, and a short pale teal-grey wooden handle with gold rings'),
    'sickle12': ('sickle8', f'a harvesting sickle: a grand round crescent-shaped hook blade of {M[12]}, an ornate gold socket with a small red gem, and a short deep red-brown root wood handle with gold inlay'),
    'knife7': ('knife6', f'a skinning knife with a curved upswept blade of {M[7]}, an engraved spine, a bronze guard and a dark plum leather handle with a bronze pommel, the point up at the upper right'),
    'knife9': ('knife10', f'a skinning knife with an angular curved upswept blade of {M[9]}, a black thorn-shaped guard and a handle of black leather wrapped in purple cord, the point up at the upper right'),
    'knife11': ('knife6', f'a skinning knife with a slender curved upswept blade of {M[11]}, a pale gold filigree guard and a white bone handle with gold rings, the point up at the upper right'),
    'knife12': ('knife6', f'a skinning knife with a grand curved upswept blade of {M[12]}, an ornate gold guard with a small red gem and a deep red-brown root wood handle with gold inlay and a gold pommel, the point up at the upper right'),
    'harpoon2': ('harpoon1', 'a fishing rod of grey-brown ash wood with bold dark grain, a brown leather-wrapped grip, a plain grey iron winder reel, a thin line hanging from the tip with one small red and white float'),
    'harpoon3': ('harpoon1', 'a fishing rod of bright orange-red yew wood, a black leather grip, a blue-black blued steel winder reel and blue steel guide rings, a thin line hanging from the tip with one small red and white float'),
    'harpoon7': ('harpoon6', 'a fishing rod of slate blue-grey stormoak wood, a dark plum leather grip, an engraved antique bronze-gold reel with a violet sheen, bronze guide rings, a thin line hanging from the tip with one small violet float'),
    'harpoon9': ('harpoon6', 'a fishing rod of light lavender-purple wood, a black leather grip, an angular black metal reel with a vivid purple sheen, black guide rings, a thin line hanging from the tip with one small purple float'),
    'harpoon11': ('harpoon6', 'a fishing rod of pale teal mint-green wood, a white leather grip with gold rings, an ornate reel of translucent teal crystal and pale gold filigree, gold guide rings, a thin line hanging from the tip with one small pearl float'),
    'harpoon12': ('harpoon6', 'a fishing rod of deep red-brown root wood with inlaid glowing veins of gold, an ornate large reel of emerald-green metal and gold with a red gem in its middle, gold guide rings, a thin line hanging from the tip with one small red float'),
}
# what was taken: key -> file of <workdir>/p (without .png)
PICKS = {
    'ring7': 'ring7_e_5003', 'ring9': 'ring9_e_5103', 'ring11': 'ring11_e_5201', 'ring12': 'ring12_g_5300', 'amulet7': 'amulet7_g_5400',
    'amulet9': 'amulet9_g_5500', 'amulet11': 'amulet11_g_5603', 'amulet12': 'amulet12_g_5701', 'pick7': 'pick7_g_5802', 'pick9': 'pick9_e_5902',
    'pick10': 'pick10_e_6003', 'pick11': 'pick11_e_6102', 'pick12': 'pick12_e_6203', 'axe7': 'axe7_e_6302', 'axe9': 'axe9_e_6402',
    'axe11': 'axe11_e_6501', 'axe12': 'axe12_e_6603', 'sickle1': 'sickle1_e_6703', 'sickle3': 'sickle3_e_6800', 'sickle7': 'sickle7_e_6900',
    'sickle9': 'sickle9_e_7001', 'sickle11': 'sickle11_e_7100', 'sickle12': 'sickle12_e_7201', 'knife7': 'knife7_e_7300', 'knife9': 'knife9_e_7400',
    'knife11': 'knife11_e_7501', 'knife12': 'knife12_e_7603', 'harpoon2': 'harpoon2_e_7701', 'harpoon3': 'harpoon3_e_7802', 'harpoon7': 'harpoon7_e_7900',
    'harpoon9': 'harpoon9_e_8001', 'harpoon11': 'harpoon11_e_8102', 'harpoon12': 'harpoon12_e_8200',
}


def split(k):
    b = k.rstrip('0123456789')
    return b, int(k[len(b):])


def main():
    a = sys.argv[1:]
    def opt(n, d):
        if n in a:
            i = a.index(n); v = a[i + 1]; del a[i:i + 2]; return v
        return d
    n, seed, way = opt('--n', '4'), int(opt('--seed', '5000')), opt('--way', '')
    work, do, rest = a[0], a[1], a[2:]
    out = os.path.join(work, 'p')
    if do == 'draw':
        for i, k in enumerate(P):
            if rest and k not in rest:
                continue
            ref, text = P[k]
            s = str(seed + 100 * i)
            if way != 'edit':
                subprocess.run([sys.executable, os.path.join(TOOLS, 'gen.py'), text + STYLE, '--n', n, '--w', '768', '--h', '768', '--seed', s, '--name', k + '_g', '--out', out], check=True)
            if way != 'gen':
                subprocess.run([sys.executable, os.path.join(TOOLS, 'edit.py'), 'Replace the object in image 1 with ' + text + '.' + KEEP, os.path.join(work, 'ref', ref + '.png'),
                                '--n', n, '--w', '768', '--h', '768', '--seed', s, '--name', k + '_e', '--out', out], check=True)
    elif do == 'cands':
        keys = [k for k in P if not rest[1:] or k in rest[1:]]
        rows = [(k, sorted(glob.glob(os.path.join(out, k + '_*.png')))) for k in keys]
        S = 190
        W = Image.new('RGB', (S * max(len(r[1]) for r in rows), (S + 12) * len(rows)))
        d = ImageDraw.Draw(W)
        for y, (k, fs) in enumerate(rows):
            for x, f in enumerate(fs):
                W.paste(Image.open(f).convert('RGB').resize((S, S), Image.LANCZOS), (x * S, y * (S + 12)))
                d.text((x * S + 3, y * (S + 12) + S), os.path.basename(f)[:-4], fill='white')
        W.save(rest[0])
    elif do == 'pack':
        total = 0
        for k, f in PICKS.items():
            im = Image.open(os.path.join(out, f + '.png')).convert('RGB')
            w = im.width
            m = 0 if k.startswith('harpoon') else int(w * 0.05)     # as the others of the kind were cut
            p = os.path.join(ICONS, k + '.webp')
            im.crop((m, m, w - m, w - m)).resize((128, 128), Image.LANCZOS).save(p, 'WEBP', quality=82, method=6)
            total += os.path.getsize(p)
        print(len(PICKS), 'pictures', total, 'bytes')
    elif do == 'sheet':
        for S in (128, 64, 44, 32):
            W = Image.new('RGB', (12 * (S + 4), len(KINDS) * (S + 4)), (58, 50, 42))
            for y, k in enumerate(KINDS):
                for t in range(12):
                    p = os.path.join(ICONS, '%s%d.webp' % (k, t + 1))
                    if os.path.exists(p):
                        W.paste(Image.open(p).convert('RGB').resize((S, S), Image.LANCZOS), (t * (S + 4) + 2, y * (S + 4) + 2))
            W.save(os.path.join(rest[0], 'tiers-%d.png' % S))


if __name__ == '__main__':
    main()
