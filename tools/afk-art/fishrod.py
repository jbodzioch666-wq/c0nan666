# The fishing rod (Depthcrawl AFK): the image-to-3D butt (cord grip, wooden winder reel; process.py output JSON) with the
# long cane shaft added here (TRELLIS loses anything as thin as a rod's top: a tapered cane with node rings, thread wraps,
# guide rings on the reel's side and a tip ring), packed the afk/art way.
#   python fishrod.py butt.json out_dir [length_m]
# The butt's crank knob past its top is cut, the reel turned to +Z (the line's side: work3d bends the rod toward +Z).
import json, sys, os, base64, math
import numpy as np

src, out = sys.argv[1], sys.argv[2]
L = float(sys.argv[3]) if len(sys.argv) > 3 else 2.2
d = json.load(open(src))
B = np.array(d['box'])
P = B[:3] + np.frombuffer(base64.b64decode(d['p']), np.uint16).reshape(-1, 3) / 65535.0 * (B[3:] - B[:3])
N = np.frombuffer(base64.b64decode(d['n']), np.int8).reshape(-1, 3).astype(float) / 127
C = np.frombuffer(base64.b64decode(d['c']), np.uint8).reshape(-1, 3).astype(float)
I = np.frombuffer(base64.b64decode(d['i']), np.uint32 if d.get('i32') else np.uint16).reshape(-1, 3).astype(np.int64)

# the reel to +Z (a half turn about Y keeps the handedness)
P = P * [-1, 1, -1]; N = N * [-1, 1, -1]
TOP = 0.302
keep = (P[I][:, :, 1] < TOP).all(1)
I = I[keep]
y0 = P[:, 1].min()
tipY = y0 + L

parts = []   # (P, N, C, I)


def tube(rings, seg=10, col=None):
    """rings: [(y, r, rgb, cx, cz)] along the rod -> a closed-ended tube (normals from the taper)."""
    ps, ns, cs, ix = [], [], [], []
    for k, (y, r, rgb, cx, cz) in enumerate(rings):
        dr = (rings[min(k + 1, len(rings) - 1)][1] - rings[max(k - 1, 0)][1])
        dy = (rings[min(k + 1, len(rings) - 1)][0] - rings[max(k - 1, 0)][0]) or 1e-6
        ny = -dr / dy
        for s in range(seg):
            a = 2 * math.pi * s / seg
            ps.append([cx + r * math.cos(a), y, cz + r * math.sin(a)])
            n = np.array([math.cos(a), ny, math.sin(a)]); ns.append(n / np.linalg.norm(n)); cs.append(rgb)
    for k in range(len(rings) - 1):
        for s in range(seg):
            a, b = k * seg + s, k * seg + (s + 1) % seg
            c_, d_ = a + seg, b + seg
            ix += [[a, c_, b], [b, c_, d_]]
    # end caps
    for k, sgn in ((0, -1), (len(rings) - 1, 1)):
        y, r, rgb, cx, cz = rings[k]
        ci = len(ps); ps.append([cx, y, cz]); ns.append(np.array([0, sgn, 0.0])); cs.append(rgb)
        for s in range(seg):
            a, b = k * seg + s, k * seg + (s + 1) % seg
            ix.append([ci, b, a] if sgn > 0 else [ci, a, b])
    return np.array(ps, float), np.array(ns, float), np.array(cs, float), np.array(ix, np.int64)


def ring(y, R, r, rgb, seg=8, tseg=5, off=0.0):
    """a guide ring on the +Z side of the shaft: a torus in the X-Z plane, its hole along the rod (Y)."""
    ps, ns, cs, ix = [], [], [], []
    cz = off + R
    for i in range(seg):
        u = 2 * math.pi * i / seg
        cu, su = math.cos(u), math.sin(u)
        for j in range(tseg):
            v = 2 * math.pi * j / tseg
            x = (R + r * math.cos(v)) * cu; z = cz + (R + r * math.cos(v)) * su; yy = y + r * math.sin(v)
            ps.append([x, yy, z]); n = np.array([math.cos(v) * cu, math.sin(v), math.cos(v) * su]); ns.append(n); cs.append(rgb)
    for i in range(seg):
        for j in range(tseg):
            a = i * tseg + j; b = ((i + 1) % seg) * tseg + j; c_ = i * tseg + (j + 1) % tseg; d_ = ((i + 1) % seg) * tseg + (j + 1) % tseg
            ix += [[a, b, c_], [b, d_, c_]]
    return np.array(ps, float), np.array(ns, float), np.array(cs, float), np.array(ix, np.int64)


# colours (sRGB 0..255): the butt's wood is around (120, 70, 40)
WOOD = np.array([132, 84, 46.0])
CANE = np.array([168, 128, 74.0]); NODE = np.array([110, 74, 40.0]); WRAP = np.array([70, 34, 26.0]); METAL = np.array([150, 150, 150.0])
# the fore-grip's end: wood narrowing from the butt's top to the ferrule
fore = [(0.27, 0.031, WOOD), (TOP, 0.030, WOOD), (0.325, 0.022, WOOD * 0.92), (0.338, 0.0165, WOOD * 0.9)]
parts.append(tube([(y, r, c, 0, 0) for y, r, c in fore], 12))
# the ferrule (metal: work3d tints it in the tier's metal)
parts.append(tube([(0.334, 0.0175, METAL, 0, 0), (0.338, 0.019, METAL, 0, 0), (0.356, 0.019, METAL, 0, 0), (0.36, 0.0165, METAL, 0, 0)], 12))
# the shaft: cane tapering 15 mm to 3 mm, node rings every 0.24 m, thread wraps at the guides
ys = list(np.linspace(0.36, tipY - 0.004, 36))
nodes = [0.36 + 0.24 * k for k in range(1, 9)]
guides = [0.36 + (tipY - 0.36) * f for f in (0.12, 0.3, 0.48, 0.64, 0.79, 0.91)]
extra = []
for g in nodes: extra += [g - 0.006, g, g + 0.006]
for g in guides: extra += [g - 0.014, g - 0.012, g + 0.012, g + 0.014]
ys = sorted(set([round(v, 5) for v in ys + extra if 0.36 <= v <= tipY - 0.004]))
rad = lambda y: 0.0078 - (0.0078 - 0.0016) * ((y - 0.36) / (tipY - 0.36)) ** 0.85
rings = []
for y in ys:
    r = rad(y); c = CANE.copy()
    # a little grain: lighter and darker streaks along the length
    c = c * (0.94 + 0.06 * math.sin(y * 37.0))
    if any(abs(y - g) <= 0.0061 for g in nodes): r *= 1.18; c = NODE
    if any(abs(y - g) <= 0.0121 for g in guides): r *= 1.25; c = WRAP
    rings.append((y, r, c, 0, 0))
parts.append(tube(rings, 7))
# the guide rings (metal) on the +Z side and the tip ring
for k, g in enumerate(guides):
    R = 0.0075 - 0.0035 * k / len(guides)
    parts.append(ring(g, R, 0.0012, METAL, off=rad(g) * 1.2))
parts.append(ring(tipY - 0.006, 0.0032, 0.0011, METAL, off=0.0))

# merge
allP, allN, allC, allI = [P], [N], [C], [I]
base = len(P)
for ps, ns, cs, ix in parts:
    allP.append(ps); allN.append(ns); allC.append(cs); allI.append(ix + base); base += len(ps)
P_ = np.vstack(allP); N_ = np.vstack(allN); C_ = np.vstack(allC); I_ = np.vstack(allI)
# drop vertices no triangle uses (the knob)
used = np.zeros(len(P_), bool); used[I_.ravel()] = True
remap = -np.ones(len(P_), np.int64); remap[used] = np.arange(used.sum())
P_, N_, C_, I_ = P_[used], N_[used], C_[used], remap[I_]
mn, mx = P_.min(0), P_.max(0); span = np.maximum(mx - mn, 1e-6)
q = np.round((P_ - mn) / span * 65535).astype(np.uint16)
nq = np.clip(np.round(N_ / np.maximum(np.linalg.norm(N_, axis=1), 1e-9)[:, None] * 127), -127, 127).astype(np.int8)
cq = np.clip(np.round(C_), 0, 255).astype(np.uint8)
i32 = len(P_) > 65535
o = {'box': [round(float(x), 5) for x in list(mn) + list(mx)], 'p': base64.b64encode(q.tobytes()).decode(), 'n': base64.b64encode(nq.tobytes()).decode(),
     'c': base64.b64encode(cq.tobytes()).decode(), 'i': base64.b64encode(I_.astype(np.uint32 if i32 else np.uint16).tobytes()).decode()}
if i32: o['i32'] = True
o['grip'] = [0, 0, 0]; o['len'] = L
os.makedirs(out, exist_ok=True)
fn = os.path.join(out, 'fishrod.js')
with open(fn, 'w', newline='\n') as f:
    f.write('/* Depthcrawl AFK art: a fishing rod (cord grip, wooden winder reel, cane shaft). FLUX picture -> TRELLIS.2 image-to-3D -> '
            'oriented, decimated in Blender (the butt); the long cane shaft, its wraps and guide rings added by tools/afk-art/fishrod.py; '
            'units metres, grip at the origin, tip +Y, the reel and guides +Z; vertex colours sRGB. */\n')
    f.write("(window.AFKArt = window.AFKArt || {})['fishrod'] = %s;\n" % json.dumps(o, separators=(',', ':')))
print('fishrod', len(I_), 'tris', len(P_), 'verts', os.path.getsize(fn), 'bytes', 'box', o['box'])
