"""Depthcrawl AFK house props: a baked piece (gear.py's <name>_lo.json, _col.png, _nrm.png) finished and packed as afk/art/props/<name>.js.
python packprop.py outdir name [--sizes]
What it does (numbers per piece in params.json, 'pack'):
  turn      degrees round +Y after the bake
  foot      m: every point lower than this over the lowest is pressed flat to the ground; the origin is the middle of the foot
  back      m: a wall piece's points nearer than this to its back are pressed flat to z = 0 (the wall); origin in the middle of the back edge
  scale     [x, y, z] a last stretch
  squash    [rule, y0, f]: what stands over y0 there made f as high (a candle too tall)
  tone, sat colour gain (linear, 0.5 unless given: the pictures' studio light brought down for the game's) and saturation; hue [[r, g, b], share]: every texel drawn that far to this tint
  paint     [[rule, [r, g, b] linear, share, gain], ...]: those texels drawn toward a colour at their own brightness x gain
  metal     [[kind, rule], ...]: rule an expression over x y z (metres, final frame), lum, sat, hue (0..360), r g b (sRGB 0..1); kind iron |
            steel | brass | copper | gold | glass (glass is only smooth). The last rule that is true counts. Edges softened.
  relief    how strongly the colour's own fine detail (grain, joints, stitches) is added to the normal map; broken normals (on their side) are flat
File: window.AFKArt.prop_<name> = {box, p uint16 x3, n int8 x3, uv uint16 x2, i, tex {col, nrm, mr}, wall, room} (see props3d.js)."""
import sys, os, json, base64, io, re
import numpy as np
from PIL import Image
from scipy import ndimage
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H); from pieces import P as PIECES
outd, name = sys.argv[1], sys.argv[2]; size, foot, room, _ = PIECES[name]
K = json.load(open(os.path.join(H, 'params.json'))).get(name, {}).get('pack', {}); wall = foot == 'wall'
R = json.load(open(os.path.join(outd, name + '_lo.json'))); P = np.array(R['pos']); N = np.array(R['nrm']); UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3)
t = np.radians(K.get('turn', 0)); c, s = np.cos(t), np.sin(t)
for M in (P, N): x, z = M[:, 0].copy(), M[:, 2].copy(); M[:, 0] = c * x + s * z; M[:, 2] = c * z - s * x
sc = np.array(K.get('scale', [1, 1, 1]), float); P *= sc; N /= sc; N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
y0 = P[:, 1].min(); f = K.get('foot', 0.012); low = P[:, 1] < y0 + f; P[low, 1] = y0 + f; P[:, 1] -= y0 + f
if wall: z0 = P[:, 2].min(); b = K.get('back', 0.02); P[:, 2] = np.maximum(P[:, 2], z0 + b) - (z0 + b)
base = P if wall else P[P[:, 1] < 0.08 * P[:, 1].max() + 0.01]
P[:, 0] -= (base[:, 0].min() + base[:, 0].max()) / 2
if not wall: P[:, 2] -= (base[:, 2].min() + base[:, 2].max()) / 2
# triangles pressed to nothing go; normals of what is flat now
A = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); I = I[np.linalg.norm(A, axis=1) > 1e-9]
if K.get('squash'): rule, y0, f = K['squash']; q = np.broadcast_to(eval(rule, {'np': np, 'x': P[:, 0], 'y': P[:, 1], 'z': P[:, 2]}), len(P)) & (P[:, 1] > y0); P[q, 1] = y0 + f * (P[q, 1] - y0)
lo, hi = P.min(0), P.max(0); print(name, 'size', (hi - lo).round(3), 'wanted', size, 'tris', len(I))
s2l = lambda a: np.where(a <= 0.04045, a / 12.92, ((np.maximum(a, 0) + 0.055) / 1.055) ** 2.4); l2s = lambda a: np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - 0.055)
C = np.asarray(Image.open(os.path.join(outd, name + '_col.png')).convert('RGB')).astype(np.float32) / 255; RES = C.shape[0]
pos = np.full((RES, RES, 3), np.nan, np.float32); xy = UV * [RES, -RES] + [0, RES]
for q in I:
    p = xy[q]; x0, yy0 = np.maximum(np.floor(p.min(0) - 1).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0) + 1).astype(int), RES - 1); xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(yy0, y1 + 1) + 0.5)
    (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    l0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; l1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; l2 = 1 - l0 - l1; e = -0.75 / max(abs(d), 1) ** 0.5; m = (l0 >= e) & (l1 >= e) & (l2 >= e)
    pos[(ys[m] - 0.5).astype(int), (xs[m] - 0.5).astype(int)] = np.stack([l0[m], l1[m], l2[m]], 1) @ P[q]
have = ~np.isnan(pos[..., 0]); near = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True); spread = lambda a: a[tuple(near)]
hole = have & (C.max(2) < 0.004)   # (rays that met nothing)
if hole.any(): ok = have & ~hole; i2 = ndimage.distance_transform_edt(~ok, return_distances=False, return_indices=True); C = C[tuple(i2)]; print('missed texels filled', float(hole.sum() / have.sum()))
L = s2l(C) * K.get('tone', 0.5); g = L @ np.array([0.2126, 0.7152, 0.0722]); L = g[..., None] + (L - g[..., None]) * K.get('sat', 1.0)
if K.get('hue'): h, w = np.array(K['hue'][0]), K['hue'][1]; L = L * (1 - w) + g[..., None] * h / (h @ np.array([0.2126, 0.7152, 0.0722])) * w
C = np.clip(l2s(np.clip(L, 0, 1)), 0, 1)
def feats(C):
    E = {'np': np, 'x': np.nan_to_num(pos[..., 0]), 'y': np.nan_to_num(pos[..., 1]), 'z': np.nan_to_num(pos[..., 2])}
    B = np.stack([ndimage.gaussian_filter(spread(C)[..., k], 1.5) for k in range(3)], -1); mx, mn = B.max(2), B.min(2); dl = np.maximum(mx - mn, 1e-4); r, gr, b = B[..., 0], B[..., 1], B[..., 2]
    hue = np.where(mx == r, ((gr - b) / dl) % 6, np.where(mx == gr, (b - r) / dl + 2, (r - gr) / dl + 4)) * 60
    E.update(r=r, g=gr, b=b, lum=B @ np.array([0.2126, 0.7152, 0.0722]), sat=dl / np.maximum(mx, 1e-3), hue=hue)
    return E
E = feats(C)
for rule, col, share, gain in K.get('paint', []):
    q = np.broadcast_to(eval(rule, dict(E)), have.shape) & have; w = ndimage.gaussian_filter(q.astype(np.float32), 1.2)[..., None] * share; L = s2l(C); g = L @ np.array([0.2126, 0.7152, 0.0722]); h = np.array(col); C = np.clip(l2s(np.clip(L * (1 - w) + g[..., None] * gain * h / (h @ np.array([0.2126, 0.7152, 0.0722])) * w, 0, 1)), 0, 1); E = feats(C); print('   painted %.3f' % (q.sum() / have.sum()))
KIND = {'iron': (1, 0.5, 0.6), 'steel': (1, 0.36, 1.0), 'brass': (0, 0.36, 1.0), 'copper': (0, 0.36, 0.85), 'gold': (0, 0.32, 1.0), 'glass': (0, 0.14, 0.0), 'none': (1, 0.86, 0.0)}
MR = np.zeros((RES, RES, 3), np.float32); MR[..., 0] = 1; MR[..., 1] = np.clip(0.9 - 0.12 * (E['lum'] - 0.3), 0.78, 0.94)
for kind, rule in K.get('metal', []):
    q = np.broadcast_to(eval(rule, dict(E)), have.shape) & have; q = ndimage.binary_opening(q, iterations=1); w = np.clip(ndimage.gaussian_filter(q.astype(np.float32), 1.2), 0, 1)[..., None]
    MR = MR * (1 - w) + np.array(KIND[kind], np.float32) * w; print('  ', kind, '%.3f' % (q.sum() / have.sum()))
# worn metal: brighter texels are smoother
fine = lambda s_: ndimage.gaussian_filter(spread(C).mean(2), s_); d_ = fine(1) - fine(6); MR[..., 1] = np.clip(MR[..., 1] - d_ * 0.8, 0.1, 1); MR = spread(MR)
n0 = np.asarray(Image.open(os.path.join(outd, name + '_nrm.png')).convert('RGB').resize((RES, RES), Image.BILINEAR)).astype(np.float32) / 127.5 - 1
n0 = spread(n0); ok = ndimage.gaussian_filter((n0[..., 2] > 0.55).astype(np.float32), 1.0) ; n0 = np.where((n0[..., 2] > 0.55)[..., None], n0, 0)
k = K.get('relief', 3.0); hgt = fine(0.8) - fine(7); gy, gx = np.gradient(hgt); NM = np.stack([n0[..., 0] - gx * k, n0[..., 1] + gy * k, np.maximum(n0[..., 2], 0.6)], -1); NM /= np.linalg.norm(NM, axis=2, keepdims=True); print('   normals kept %.2f' % float((ok > 0.5)[have].mean()))
def img(a, n_, q_):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)); im = im.resize((n_, n_), Image.LANCZOS) if im.width != n_ else im
    bio = io.BytesIO(); im.save(bio, 'WEBP', quality=q_, method=6); return 'data:image/webp;base64,' + base64.b64encode(bio.getvalue()).decode()
nr, mr_, mesh = img((NM + 1) / 2, min(1024, K.get("nrm", 1024)), 84), img(MR, min(512, K.get("nrm", 1024)), 86), len(I) * 8 + len(P) * 17
for cs, q_ in ((K.get('col', RES), 84), (K.get('col', RES), 78), (min(1536, RES), 80), (min(1536, RES), 72), (1024, 80), (1024, 70)):   # (a file under 1000 KB)
    if q_ == 70: nr = img((NM + 1) / 2, 1024, 70)
    T = {'col': img(spread(C), cs, q_), 'nrm': nr, 'mr': mr_}
    if sum(len(v) for v in T.values()) + mesh < 1000 * 1024: break
print('   colour', cs, 'quality', q_)
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode(); u = np.unique(I); re_ = np.zeros(len(P), np.int64); re_[u] = np.arange(len(u)); I = re_[I]; P, N, UV = P[u], N[u], UV[u]; i32 = len(P) > 65535
o = {'box': [round(float(v), 4) for v in list(lo) + list(hi)], 'p': b64(np.round((P - lo) / np.maximum(hi - lo, 1e-6) * 65535).astype(np.uint16)), 'n': b64(np.round(N * 127).astype(np.int8)),
     'uv': b64(np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16)), 'i': b64(I.ravel().astype(np.uint32 if i32 else np.uint16)), 'tex': T, 'room': room}
if i32: o['i32'] = True
if wall: o['wall'] = True
A = os.path.join(H, '..', '..', 'afk'); os.makedirs(os.path.join(A, 'art', 'props'), exist_ok=True); out = os.path.join(A, 'art', 'props', name + '.js')
with open(out, 'w', newline='\n') as f_:
    f_.write('/* Depthcrawl AFK house prop: %s (%s). FLUX picture -> TRELLIS.2 image-to-3D -> tools/afk-props; metres, +Z the front, origin %s. */\n' % (name, room, 'the middle of the back edge' if wall else 'the middle of the foot'))
    f_.write("(window.AFKArt = window.AFKArt || {})['prop_%s'] = %s;\n" % (name, json.dumps(o, separators=(',', ':'))))
print('  ', os.path.getsize(out) // 1024, 'KB', len(P), 'points')
# the size table in props3d.js, from the files there are
js = os.path.join(A, 'src', 'props3d.js'); src = open(js, newline='').read(); rows = []
for n_ in PIECES:
    fp = os.path.join(A, 'art', 'props', n_ + '.js')
    if not os.path.exists(fp): continue
    bx = json.loads(re.search(r'"box":(\[[^\]]*\])', open(fp).read()).group(1)); rows.append("    %s: [%.2f, %.2f, %.2f, %d, '%s']" % (n_, bx[3] - bx[0], bx[4] - bx[1], bx[5] - bx[2], PIECES[n_][1] == 'wall', PIECES[n_][2]))
src = re.sub(r'(    // <sizes>\n).*?(    // </sizes>)', lambda m: m.group(1) + ',\n'.join(rows) + '\n' + m.group(2), src, flags=re.S); open(js, 'w', newline='').write(src)
