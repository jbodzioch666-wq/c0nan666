"""Depthcrawl AFK heroes: a rigged model (stage3's <name>_rig.json and stage2's maps) packed for the game as afk/art/heroes/<name>.js.
python pack.py outdir name "description" [--col 2048] [--nrm 1024] [--mr 1024]
Sets (window.AFKArt = window.AFKArt || {})['hero_<name>'] = {
  box [x0 y0 z0 x1 y1 z1] (metres, the game's frame: +Y up, faces +Z, the model's right hand on -X; bound in its A-pose),
  p (uint16 x3, in box), n (int8 x3), t (int8 x4 tangent + sign), uv (uint16 x2, v up), si (uint8 x4 joint indices into hosts),
  sw (uint8 x4 weights, sum 255), i (uint16 or uint32 if i32), hosts [DC3D joint names], joints {name: [x y z] metres},
  tex {col, nrm, mr?} WebP data URIs (embedded: a page on file:// can't give WebGL a picture from a file) }."""
import sys, os, json, base64, io, argparse
import numpy as np
from PIL import Image
ap = argparse.ArgumentParser()
ap.add_argument('outd'); ap.add_argument('name'); ap.add_argument('desc')
ap.add_argument('--col', type=int, default=2048); ap.add_argument('--nrm', type=int, default=1024); ap.add_argument('--mr', type=int, default=1024); ap.add_argument('--q', default='86,90,90', help='WebP quality of colour, normal, metal map')
ap.add_argument('--height', type=float, default=None, help='the body\'s height (m); default the spec\'s `height`, else 1.75 (written as h when not 1.75)')
ap.add_argument('--art', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'afk', 'art', 'heroes'))
a = ap.parse_args()
R = json.load(open(os.path.join(a.outd, a.name + '_rig.json')))
P = np.array(R['pos']); lo, hi = P.min(0), P.max(0)
q = np.round((P - lo) / (hi - lo) * 65535).astype(np.uint16)
n = np.round(np.array(R['nrm']) * 127).astype(np.int8)
t = np.round(np.array(R['tan']) * 127).astype(np.int8)
uv = np.round(np.clip(np.array(R['uv']), 0, 1) * 65535).astype(np.uint16)
si = np.array(R['si'], np.uint8)
sw = np.array(R['sw']); w8 = np.floor(sw * 255).astype(np.int32)
rem = 255 - w8.sum(1); w8[np.arange(len(w8)), np.argmax(sw, 1)] += rem
ix = np.array(R['idx'])
# (crumbs a cut left floating - pieces of fewer than 12 triangles - are left out)
_, pi_ = np.unique(P.round(5), axis=0, return_inverse=True); tj = pi_.ravel()[ix.reshape(-1, 3)]; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
_, lb = connected_components(coo_matrix((np.ones(2 * len(tj)), (np.r_[tj[:, 0], tj[:, 1]], np.r_[tj[:, 1], tj[:, 2]])), shape=(pi_.max() + 1,) * 2), False); ok = np.bincount(lb[tj[:, 0]])[lb[tj[:, 0]]] >= 12
if not ok.all(): print('crumbs', int((~ok).sum())); ix = ix.reshape(-1, 3)[ok].ravel()
i32 = ix.max() > 65535
b = lambda arr: base64.b64encode(np.ascontiguousarray(arr).tobytes()).decode()
def tex(path, size, q_):
    im = Image.open(path).convert('RGB')
    if im.width != size: im = im.resize((size, size), Image.LANCZOS)
    bio = io.BytesIO(); im.save(bio, 'WEBP', quality=q_, method=6)
    return 'data:image/webp;base64,' + base64.b64encode(bio.getvalue()).decode()
QU = [int(v) for v in a.q.split(',')]
T = {'col': tex(os.path.join(a.outd, a.name + '_col.png'), a.col, QU[0]), 'nrm': tex(os.path.join(a.outd, a.name + '_nrm.png'), a.nrm, QU[1])}
mrp = os.path.join(a.outd, a.name + '_mr.png')
if os.path.exists(mrp): T['mr'] = tex(mrp, a.mr, QU[2])
o = {'box': [round(float(x), 5) for x in list(lo) + list(hi)], 'p': b(q), 'n': b(n), 't': b(t), 'uv': b(uv), 'si': b(si), 'sw': b(w8.astype(np.uint8)),
     'i': b(ix.astype(np.uint32 if i32 else np.uint16)), 'hosts': R['hosts'], 'joints': {k: [round(x, 5) for x in v] for k, v in R['joints'].items()}, 'tex': T}
if i32: o['i32'] = True
if any(R.get('free', [])): o['free'] = b(np.array(R['free'], np.uint8))   # (hdet/headmarks.py: 1 a point a helm or hat leaves alone, tall horns; hdet/loosehair.py: 2 tucked but not measured, long hair)
eyp = os.path.join(a.outd, a.name + '_eyes.png')
if os.path.exists(eyp): T['eyes'] = tex(eyp, 1024, 85)   # (the irises on black: a faint glow)
if R.get('hair'): o['hair'] = b(np.array(R['hair'], np.uint8))   # (long hair and braids over the clothes: how far out each point lies; body3d.js lays it over a cloak)
HT = a.height
if HT is None:
    sp = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spec', a.name + '.json')
    HT = json.load(open(sp)).get('height', 1.75) if os.path.exists(sp) else 1.75
if abs(HT - 1.75) > 1e-6: o['h'] = HT   # (body3d fits the body to the rig's height by it: the gear keeps its design body's size)
os.makedirs(a.art, exist_ok=True)
out = os.path.join(a.art, a.name + '.js')
with open(out, 'w', newline='\n') as f:
    f.write('/* Depthcrawl AFK hero body: %s. FLUX picture (A-pose) -> TRELLIS.2 image-to-3D -> tools/afk-heroes (the photo projected onto the front, '
            'decimated, baked, skinned to the DC3D joints); metres, bound in its A-pose. */\n' % a.desc)
    f.write("(window.AFKArt = window.AFKArt || {})['hero_%s'] = %s;\n" % (a.name, json.dumps(o, separators=(',', ':'))))
print(out, len(P), 'points', len(ix) // 3, 'triangles', os.path.getsize(out), 'bytes', {k: len(v) for k, v in T.items()})
