"""Depthcrawl AFK house props: garden beds planted with leaf cards.
python plants.py workdir name  (a bed of BEDS: herb_bed): workdir/plants/<plant>_<seed>.png and its cut-out _m.png (../afk-heroes/matte.py) -> afk/art/props/<name>.js
TRELLIS makes leaves into thousands of torn shells (33000 triangles that will not go down; closed up they look like cabbages), so the bed is an empty box of its own
(herb_box) and each plant is its photograph on three upright cards crossed at 60 degrees, both ways round, with the normals up and outward so the light falls on the plant as on
one round bush. The file: {on: 'herb_box' (the piece it stands in), box (all of it), cards {box, p, n, uv, i, tex {col: WebP with alpha}}}.
The pictures (FLUX.2 klein, 768 x 768, seeds 66000 + 10 x plant + k): "A dense bushy lavender plant ..., one single plant growing straight up, the whole plant in frame from
its base at the bottom edge to its tips, seen exactly from the side at its own height, no pot, no soil, isolated on a plain flat white background, soft even light without shadows"."""
import sys, os, io, json, base64, re
import numpy as np
from PIL import Image
from scipy import ndimage
H = os.path.dirname(os.path.abspath(__file__)); W, name = sys.argv[1:3]; ART = os.path.join(H, '..', '..', 'afk', 'art', 'props')
# plant: (picture, height in metres, tone)
KINDS = {'lavender': ('lavender_66001', 0.44, 0.38), 'lavender2': ('lavender_66002', 0.4, 0.38), 'rosemary': ('rosemary_66012', 0.46, 0.42), 'sage': ('sage_66020', 0.38, 0.27), 'thyme': ('thyme_66031', 0.3, 0.27)}
# rows from the front (z) of plants from left to right
BEDS = {'herb_bed': [(0.24, ['thyme', 'lavender', 'thyme', 'sage', 'lavender2', 'thyme', 'lavender']), (0.0, ['sage', 'sage', 'lavender2', 'lavender', 'sage', 'lavender', 'sage']), (-0.24, ['rosemary', 'rosemary', 'rosemary', 'lavender', 'rosemary', 'rosemary', 'rosemary'])]}[name]
use = sorted({p for _, r in BEDS for p in r}); n = len(use); cols = 2 if n <= 4 else 3; rows = -(-n // cols); C = 512
A = np.zeros((rows * C, cols * C, 4), np.float32); cell = {}
s2l = lambda a: np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4); l2s = lambda a: np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - 0.055)
for k, p in enumerate(use):
    f, h, tone = KINDS[p]; im = np.asarray(Image.open(os.path.join(W, 'plants', f + '.png')).convert('RGB')).astype(np.float32) / 255; a = np.asarray(Image.open(os.path.join(W, 'plants', f + '_m.png')).convert('L').resize(im.shape[1::-1])).astype(np.float32) / 255
    a = np.minimum(a, np.clip((0.93 - im.min(2)) / 0.1, 0, 1) + (a > 0.98) * (im.max(2) - im.min(2) > 0.06))   # (the white between the stems)
    ys, xs = np.where(a > 0.5); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1; im, a = im[y0:y1, x0:x1], a[y0:y1, x0:x1]
    solid = ndimage.binary_erosion(a > 0.85, iterations=1); im = im[tuple(ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True))]   # (no pale fringe: colours from inside the leaf)
    im = l2s(s2l(im) * tone); s = (C - 16) / max(im.shape[:2]); w_, h_ = max(1, int(im.shape[1] * s)), max(1, int(im.shape[0] * s)); q = np.dstack([im, a]); q = np.dstack([np.asarray(Image.fromarray(q[..., c]).resize((w_, h_), Image.LANCZOS)) for c in range(4)])
    cx, cy = k % cols * C, k // cols * C; ox, oy = cx + (C - w_) // 2, cy + C - 8 - h_
    pad = np.zeros((C, C, 4), np.float32); pad[oy - cy:oy - cy + h_, ox - cx:ox - cx + w_] = q; m = np.zeros((C, C), bool); m[oy - cy:oy - cy + h_, ox - cx:ox - cx + w_] = True
    pad[..., :3] = pad[..., :3][tuple(ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True))]; A[cy:cy + C, cx:cx + C] = pad
    cell[p] = (ox / (cols * C), (ox + w_) / (cols * C), 1 - oy / (rows * C), 1 - (oy + h_) / (rows * C), h * w_ / h_, h)
box = json.loads(re.search(r'"box":(\[[^\]]*\])', open(os.path.join(ART, 'herb_box.js')).read()).group(1)); soil = float(sys.argv[3]) if len(sys.argv) > 3 else box[4] - 0.05
rg = np.random.default_rng(7); P, N, U, I = [], [], [], []
for z, row in BEDS:
    L = box[3] - box[0] - 0.34
    for j, p in enumerate(row):
        u0, u1, v1, v0, w, h = cell[p]; x = -L / 2 + L * j / (len(row) - 1) + rg.uniform(-0.03, 0.03); zz = z * (box[5] - box[2]) / 0.9 + rg.uniform(-0.02, 0.02); sc = rg.uniform(0.85, 1.12); w, h = w * sc, h * sc; a0 = rg.uniform(0, np.pi)
        for t in range(3):
            a = a0 + t * np.pi / 3; d = np.array([np.cos(a), 0, np.sin(a)]); lean = np.array([-d[2], 0, d[0]]) * rg.uniform(-0.05, 0.05); c = np.array([x, soil - 0.015, zz]); f = rg.random() < 0.5
            q = [c - d * w / 2, c + d * w / 2, c + d * w / 2 + [0, h, 0] + lean, c - d * w / 2 + [0, h, 0] + lean]; uv = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            if f: uv = [(u1, v0), (u0, v0), (u0, v1), (u1, v1)]
            for side in (0, 1):
                b = len(P); P += [list(v) for v in q]; U += uv
                for v in q: o = v - np.array([x, soil + h * 0.35, zz]); o = o / np.linalg.norm(o) * 0.7 + [0, 0.75, 0.15]; N.append(o / np.linalg.norm(o))
                I += [b, b + 1, b + 2, b, b + 2, b + 3] if side else [b, b + 2, b + 1, b, b + 3, b + 2]
P, N, U, I = np.array(P), np.array(N), np.array(U), np.array(I); lo, hi = P.min(0), P.max(0); b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
bio = io.BytesIO(); Image.fromarray((np.clip(A, 0, 1) * 255 + 0.5).astype(np.uint8)).save(bio, 'WEBP', quality=86, alpha_quality=90, method=6)
o = {'on': 'herb_box', 'room': 'garden', 'box': [round(float(v), 4) for v in list(np.minimum(lo, box[:3])) + list(np.maximum(hi, box[3:]))],
     'cards': {'box': [round(float(v), 4) for v in list(lo) + list(hi)], 'p': b64(np.round((P - lo) / (hi - lo) * 65535).astype(np.uint16)), 'n': b64(np.round(N * 127).astype(np.int8)), 'uv': b64(np.round(U * 65535).astype(np.uint16)), 'i': b64(I.astype(np.uint16)),
               'tex': {'col': 'data:image/webp;base64,' + base64.b64encode(bio.getvalue()).decode()}}}
f = os.path.join(ART, name + '.js')
with open(f, 'w', newline='\n') as g:
    g.write('/* Depthcrawl AFK house prop: %s (garden): herb_box planted with leaf cards from FLUX pictures (tools/afk-props/plants.py); metres. */\n' % name); g.write("(window.AFKArt = window.AFKArt || {})['prop_%s'] = %s;\n" % (name, json.dumps(o, separators=(',', ':'))))
print(f, len(I) // 3, 'triangles', os.path.getsize(f) // 1024, 'KB', o['box'])
