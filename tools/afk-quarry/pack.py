"""Depthcrawl AFK quarry: a baked animal (gear.py's <name>_lo.json, _col.png, _nrm.png) laid down and packed as afk/art/quarry/<name>.js.
python pack.py outdir name [--look]      (--look: also outdir/<name>_top.png, seen from above with the knife's and the hands' places)
1. It is laid as it would lie (beasts.py: head, roll, settle): turned onto the side of its hull its weight stands on, pressed a little into the ground (`sink`), its long way along x, head at +x, legs at +z.
2. Its place under the knife is looked for (the knife is at the same spot of the world for every hero): `at` {yaw, x, z}: where the hide is as high as the knife goes in, the left hand on it
   too, nothing of it in the kneeling hero, nothing high between him and the watcher.
3. Fur: `f`, a byte a point: how long the fur is there (thin parts, horns, hooves have none).
File: window.AFKArt.quarry_<name> = {box, p uint16 x3, n int8 x3, uv uint16 x2, f uint8, i, up, at, fur, tex {col, nrm, hide}}; hide: a piece of its flank, for the rolled skin."""
import sys, os, json, base64, io
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import ConvexHull, cKDTree
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H); from beasts import PACK
outd, name = sys.argv[1], sys.argv[2]; K = PACK[name]; M = 1 / 2.035
R = json.load(open(os.path.join(outd, name + '_lo.json'))); P = np.array(R['pos'], float); N = np.array(R['nrm'], float); UV = np.array(R['uv'], float); I = np.array(R['idx']).reshape(-1, 3)
def turn(a, b):   # the turn that brings direction a to b
    a = a / np.linalg.norm(a); v = np.cross(a, b); c = a @ b; X = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + X + X @ X / (1 + c)
vol = (P[I[:, 0]] * np.cross(P[I[:, 1]], P[I[:, 2]])).sum(1); com = (P[I].sum(1) * vol[:, None]).sum(0) / 4 / vol.sum()
def along():   # its long way along x, by the points' spread over the ground (HX: whether the way the model faces, its +z, came out toward +x: TRELLIS turns an animal to face there)
    global P, N, HX
    Q = P[:, [0, 2]] - P[:, [0, 2]].mean(0); w = np.linalg.eigh(Q.T @ Q)[1][:, 1]; w = w if w[0] > 0 else -w; HX = w[1]; t = np.arctan2(w[1], w[0]); c, s = np.cos(t), np.sin(t)
    for V in (P, N): x, z = V[:, 0].copy(), V[:, 2].copy(); V[:, 0] = c * x + s * z; V[:, 2] = -s * x + c * z
HX = 1.0
along()
if HX * K.get('head', 1) < 0: P[:, [0, 2]] *= -1; N[:, [0, 2]] *= -1
if K.get('roll'): t = np.radians(K['roll']); Rt = np.array([[1, 0, 0], [0, np.cos(t), np.sin(t)], [0, -np.sin(t), np.cos(t)]]).T; P = P @ Rt.T; N = N @ Rt.T
if K.get('settle', True):
    vol = (P[I[:, 0]] * np.cross(P[I[:, 1]], P[I[:, 2]])).sum(1); com = (P[I].sum(1) * vol[:, None]).sum(0) / 4 / vol.sum(); hull = ConvexHull(P); best = None
    for eq, s in zip(hull.equations, hull.simplices):
        n = eq[:3]
        if n[1] > -0.7: continue
        q = com - n * (n @ com + eq[3]); a, b, c = P[s]; v0, v1, v2 = b - a, c - a, q - a
        try: u, v = np.linalg.solve([[v0 @ v0, v0 @ v1], [v0 @ v1, v1 @ v1]], [v2 @ v0, v2 @ v1])
        except np.linalg.LinAlgError: continue
        o = max(0, -u, -v, u + v - 1)
        if best is None or o < best[0]: best = (o, n)
    print('   laid down: turned %.1f degrees' % np.degrees(np.arccos(-best[1][1]))); Rt = turn(best[1], np.array([0, -1.0, 0])); P = P @ Rt.T; N = N @ Rt.T
along(); t = np.radians(K.get('along', 0)); c, s = np.cos(t), np.sin(t)
for V in (P, N): x, z = V[:, 0].copy(), V[:, 2].copy(); V[:, 0] = c * x + s * z; V[:, 2] = -s * x + c * z
P *= K['len'] / np.ptp(P[:, 0]); P[:, [0, 2]] -= (P[:, [0, 2]].min(0) + P[:, [0, 2]].max(0)) / 2; P[:, 1] -= P[:, 1].min()
if K.get('ears'):   # (ears that stand are laid back along the neck: what lies above the line through the two points at their foot, turned back about it)
    xa, ya, xb, yb, dg = K['ears']; h_ = ((P[:, 1] - ya) * (xb - xa) - (P[:, 0] - xa) * (yb - ya)) / np.hypot(xb - xa, yb - ya); u = np.clip(h_ / K.get('earsoft', 0.03), 0, 1) * ((P[:, 0] > xa - 0.12) & (P[:, 1] > min(ya, yb))); u = u * u * (3 - 2 * u); t = np.radians(dg) * u; c, s = np.cos(t), np.sin(t); mx_, my_ = (xa + xb) / 2, (ya + yb) / 2
    for V, ox, oy in ((P, mx_, my_), (N, 0, 0)): x, y = V[:, 0] - ox, V[:, 1] - oy; V[:, 0] = ox + c * x - s * y; V[:, 1] = oy + s * x + c * y
if '--look' in sys.argv:   # (from its side, 5 cm a line)
    im = np.full((600, 1100, 3), 235, np.uint8); k = 1000 / K['len']; ox = P[:, 0].min(); o = np.argsort(P[:, 2]); g_ = np.arange(0, 1.2, 0.05) * k
    for v in g_: im[:, min(1099, int(50 + v))] = im[max(0, int(560 - v)), :] = 200
    for i in o: a, b = int(50 + (P[i, 0] - ox) * k), int(560 - P[i, 1] * k); b = max(b, 3); im[b - 2:b + 2, a - 2:a + 2] = np.clip(120 + 100 * N[i, 1], 0, 255)
    Image.fromarray(im).save(os.path.join(outd, name + '_side.png')); print('   side: x from %.3f' % ox)
sk = K.get('sink', 0.02) * K['len'] / 2; low = P[:, 1] < sk * 2; P[low, 1] = sk + (P[low, 1] - sk) * 0.5 + 0 * P[low, 1]; P[:, 1] -= sk   # (what lies on the ground gives way)
N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
# how thick it is at each point: the way through it against the normal, middle of a few
q_ = np.concatenate([P, P[I].mean(1)]); qn = np.concatenate([N, N[I].mean(1)]); th = np.zeros(len(P))
for a_ in range(0, len(P), 500):   # (the nearest skin straight through it that faces the other way)
    v = q_[None] - P[a_:a_ + 500, None]; dn = -(v * N[a_:a_ + 500, None]).sum(2); d = np.linalg.norm(v, axis=2); ok_ = (dn > 0.9 * d) & (d > 1e-4) & ((qn[None] * N[a_:a_ + 500, None]).sum(2) < 0); th[a_:a_ + 500] = np.where(ok_, d, 9.0).min(1)
th[th > 5] = 0; tree = cKDTree(P); nb = tree.query(P, 24)[1]; th = np.median(th[nb], 1); th = th[nb].mean(1)
# the colours
s2l = lambda a: np.where(a <= 0.04045, a / 12.92, ((np.maximum(a, 0) + 0.055) / 1.055) ** 2.4); l2s = lambda a: np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - 0.055); LW = np.array([0.2126, 0.7152, 0.0722])
C = np.asarray(Image.open(os.path.join(outd, name + '_col.png')).convert('RGB')).astype(np.float32) / 255; RES = C.shape[0]
pos = np.full((RES, RES, 3), np.nan, np.float32); xy = UV * [RES, -RES] + [0, RES]
for q in I:
    p = xy[q]; x0, yy0 = np.maximum(np.floor(p.min(0) - 1).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0) + 1).astype(int), RES - 1); xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(yy0, y1 + 1) + 0.5)
    (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    l0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; l1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; l2 = 1 - l0 - l1; e = -0.75 / max(abs(d), 1) ** 0.5; m = (l0 >= e) & (l1 >= e) & (l2 >= e)
    pos[(ys[m] - 0.5).astype(int), (xs[m] - 0.5).astype(int)] = np.stack([l0[m], l1[m], l2[m]], 1) @ P[q]
have = ~np.isnan(pos[..., 0]); hole = have & (C.max(2) < 0.004); ok = have & ~hole; i2 = ndimage.distance_transform_edt(~ok, return_distances=False, return_indices=True); C = C[tuple(i2)]
if hole.any(): print('   missed texels filled %.3f' % (hole.sum() / have.sum()))
L = s2l(C) * K.get('tone', 0.7); g = L @ LW; L = g[..., None] + (L - g[..., None]) * K.get('sat', 1.0)
def feats(L):
    B = np.stack([ndimage.gaussian_filter(np.clip(l2s(L[..., k]), 0, 1), 1.2) for k in range(3)], -1); mx, mn = B.max(2), B.min(2); dl = np.maximum(mx - mn, 1e-4); r, gr, b = B[..., 0], B[..., 1], B[..., 2]
    hue = np.where(mx == r, ((gr - b) / dl) % 6, np.where(mx == gr, (b - r) / dl + 2, (r - gr) / dl + 4)) * 60
    return {'np': np, 'x': np.nan_to_num(pos[..., 0]), 'y': np.nan_to_num(pos[..., 1]), 'z': np.nan_to_num(pos[..., 2]), 'lum': B @ LW, 'sat': dl / np.maximum(mx, 1e-3), 'hue': hue}
for rule, col, share, gain in K.get('paint', []):   # (where the rule is true, that far to a colour (linear) at its own brightness x gain)
    q = np.broadcast_to(eval(rule, feats(L)), have.shape); w = ndimage.gaussian_filter(q.astype(np.float32), K.get('soft', 2.0))[..., None] * share; g = L @ LW; h = np.array(col); L = L * (1 - w) + g[..., None] * gain * h / (h @ LW) * w; print('   painted %.3f' % (q & have).mean())
C = np.clip(l2s(np.clip(L, 0, 1)), 0, 1)
# the fur's length
f = np.zeros(len(P))
if K.get('fur'):
    fl, t0, t1 = K['fur']; u = np.clip((th - t0) / (t1 - t0), 0, 1); f = 0.25 * np.clip(th / t0 - 0.4, 0, 1) + 0.75 * u * u * (3 - 2 * u); f *= np.clip(P[:, 1] / 0.03, 0.15, 1)
    if K.get('bare'):
        px = np.clip((xy - 0.5).round().astype(int), 0, RES - 1); E = {k: (v[px[:, 1], px[:, 0]] if isinstance(v, np.ndarray) else v) for k, v in feats(L).items()}; E.update(x=P[:, 0], y=P[:, 1], z=P[:, 2], th=th, nx=N[:, 0], ny=N[:, 1], nz=N[:, 2]); q = np.broadcast_to(eval(K['bare'], E), len(P)); f[q] = 0; f = np.minimum(f, f[nb].mean(1) * 1.2)
    f = np.clip(f, 0, 1); print('   fur on %.2f of it, thickness %.3f..%.3f' % ((f > 0.3).mean(), np.percentile(th, 5), np.percentile(th, 95)))
# ---- where it lies: world units, the knife at (0.82, -0.05), the hero's way ahead (0.9133, 0.4073)
up = K.get('up', 0.0); S = np.concatenate([P, P[I].mean(1)]) * M; S[:, 1] += up * M; a0 = np.pi / 2 - 0.42; fw = np.array([np.sin(a0), np.cos(a0)]); sd = np.array([np.cos(a0), -np.sin(a0)]); C0 = 0.03
def look(yaw, x, z):
    c, s = np.cos(yaw), np.sin(yaw); X = c * S[:, 0] + s * S[:, 2] + x; Z = -s * S[:, 0] + c * S[:, 2] + z; dx, dz = X - 0.82, Z + 0.05; u = dx * sd[0] + dz * sd[1]; w = dx * fw[0] + dz * fw[1]
    k = (np.abs(u) < 1.2) & (np.abs(w) < 1.2); T = np.zeros((81, 81)); np.maximum.at(T, ((u[k] / C0).round().astype(int) + 40, (w[k] / C0).round().astype(int) + 40), S[k, 1]); return ndimage.maximum_filter(T, 3), T
def cost(T):
    at = lambda u, w: T[int(round(u / C0)) + 40, int(round(w / C0)) + 40]; kn, lh = at(0, 0.03), np.mean([at(0.09, -0.04), at(0.09, 0.0)]); j = 0
    j += 30 * abs(kn - 0.15) if kn > 0.15 else 12 * (0.15 - kn); j += 14 * max(0, 0.15 - lh) + 22 * max(0, lh - 0.21)
    B = T[32:50, 14:33]; j += 60 * max(0, B.max() - 0.05) + 4 * (B > 0.05).mean() * 10; L_ = T[30:52, 33:38]; j += 25 * max(0, L_.max() - 0.17)   # (his knees; the edge toward him)
    j += 6 * (0.2 - np.minimum(T[34:50, 41:50], 0.2).mean()) / 0.2   # (the trunk ahead of the knife, not a leg)
    q = [at(-0.913 * t + 0.407 * k, -0.38 + 0.407 * t + 0.913 * k) for t in (0.3, 0.45, 0.6, 0.8, 1.0) for k in (-0.22, -0.1, 0, 0.1, 0.2)]; j += 14 * max(0, max(q) - 0.2)   # (nothing high between him and the watcher)
    if K.get('see'):   # (a great one: nothing of it over the way from the watcher to his chest and hands, wherever the camera's drift has it)
        for x0, z0 in ((0.5, -0.2), (0.68, -0.12)):
            for th in np.radians([-8, 4, 14, 24]):
                for t in np.arange(0.12, 1.15, 0.08): dx, dz = x0 + t * np.sin(th) - 0.82, z0 + t * np.cos(th) + 0.05; j += K['see'] * max(0, at(dx * sd[0] + dz * sd[1], dx * fw[0] + dz * fw[1]) - 0.17 - 0.19 * t)
    return j
best = None; y0 = np.radians(K.get('yaw', 14)); span = np.radians(K.get('span', 24))
if K.get('at'): yw, X0, Z0 = K['at']; best = (0, np.radians(yw), X0, Z0)
else:
    r = np.random.default_rng(4); half = K['len'] * M / 2
    for it in range(5000):
        if it < 3200 or best is None: q = (y0 + r.uniform(-span, span), 0.82 + r.uniform(-0.2, 1.0) * half * 1.05, -0.05 + r.uniform(-0.6, 0.6) * min(1.3, half + 0.2))
        else: q = (best[1] + r.normal() * 0.05, best[2] + r.normal() * 0.03, best[3] + r.normal() * 0.03)
        j = cost(look(*q)[0]) + 1.5 * abs(q[0] - y0) / span
        if best is None or j < best[0]: best = (j,) + q
# (then the least push over the ground that brings the skin itself to the blade's point as it lands: measured in the game, the same within 1.5 cm for all eight heroes)
TIP = np.array([0.815, 0.152, -0.051]); r = np.random.default_rng(5); A_ = P[I] * M; A_[..., 1] += up * M; ar = np.linalg.norm(np.cross(A_[:, 1] - A_[:, 0], A_[:, 2] - A_[:, 0]), axis=1); q = r.choice(len(I), 300000, p=ar / ar.sum()); a = r.random((300000, 2)); a = np.where(a.sum(1, keepdims=True) > 1, 1 - a, a)
Q = A_[q, 0] + a[:, :1] * (A_[q, 1] - A_[q, 0]) + a[:, 1:] * (A_[q, 2] - A_[q, 0]); c, s = np.cos(best[1]), np.sin(best[1]); Q = np.stack([c * Q[:, 0] + s * Q[:, 2] + best[2], Q[:, 1], -s * Q[:, 0] + c * Q[:, 2] + best[3]], 1)
g = np.stack(np.meshgrid(np.arange(-0.12, 0.1201, 0.005), np.arange(-0.12, 0.1201, 0.005)), -1).reshape(-1, 2); d = cKDTree(Q).query(TIP - np.stack([g[:, 0], 0 * g[:, 0], g[:, 1]], 1))[0]; k = np.argmin(np.hypot(g[:, 0], g[:, 1]) + 50 * np.maximum(0, d - 0.005)); best = (best[0], best[1], best[2] + g[k, 0], best[3] + g[k, 1]); print('   pushed %.3f %.3f, the skin %.3f from the blade' % (g[k, 0], g[k, 1], d[k]))
T = look(*best[1:])[0]; print('   lies at yaw %.0f x %.2f z %.2f, cost %.2f; hide under the knife %.3f, under the left hand %.3f' % (np.degrees(best[1]), best[2], best[3], best[0], T[40, 41], T[43, 39]))
if '--look' in sys.argv:
    im = np.zeros((500, 700, 3), np.uint8) + 30; c, s = np.cos(best[1]), np.sin(best[1]); X = c * S[:, 0] + s * S[:, 2] + best[2]; Z = -s * S[:, 0] + c * S[:, 2] + best[3]; o = np.argsort(S[:, 1]); a = ((X + 0.6) * 200).astype(int); b = ((Z + 1.25) * 200).astype(int); k = (a > 1) & (a < 698) & (b > 1) & (b < 498); o = o[k[o]]
    for da in (0, 1): im[b[o] + da, a[o]] = np.stack([60 + 380 * S[o, 1]] * 3, 1).clip(0, 255)
    for (u, w, col) in ((0, 0, (255, 60, 60)), (0.09, -0.05, (60, 255, 60)), (0, -0.38, (80, 120, 255))): q = np.array([0.82, -0.05]) + sd * u + fw * w; i, j = int((q[0] + 0.6) * 200), int((q[1] + 1.25) * 200); im[j - 3:j + 4, i - 3:i + 4] = col
    Image.fromarray(im).save(os.path.join(outd, name + '_top.png'))
# a piece of the flank, for the rolled skin: straight down on it, ahead of the knife
c, s = np.cos(best[1]), np.sin(best[1]); q = np.array([0.82, -0.05]) + fw * K.get('patch', [0.16])[0] - [best[2], best[3]]; q = np.array([c * q[0] - s * q[1], s * q[0] + c * q[1]]) / M; z_ = K.get('patch', [0, 0.16])[-1] * K['len'] / 2
pt, cl = pos[have], C[have]; k = (np.abs(pt[:, 0] - q[0]) < z_ * 1.2) & (np.abs(pt[:, 2] - q[1]) < z_ * 1.2); pt, cl = pt[k], cl[k]; hid = None
if len(pt) > 500:
    kt = cKDTree(pt[:, [0, 2]] / z_); gx, gy = np.meshgrid(np.linspace(-1, 1, 256), np.linspace(-1, 1, 256)); d, j = kt.query(np.stack([gx.ravel() + q[0] / z_, gy.ravel() + q[1] / z_], 1), 6); hi_ = pt[j][..., 1]; hi_[~np.isfinite(d)] = -1; b_ = j[np.arange(len(j)), hi_.argmax(1)]; hid = cl[b_].reshape(256, 256, 3)
n0 = np.asarray(Image.open(os.path.join(outd, name + '_nrm.png')).convert('RGB')).astype(np.float32) / 127.5 - 1; nr_ = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True); n0 = n0[tuple(nr_)]; n0 = np.where((n0[..., 2] > 0.4)[..., None], n0, [0, 0, 1.0])
hg = C.mean(2); hg = ndimage.gaussian_filter(hg, 0.8) - ndimage.gaussian_filter(hg, 6); gy, gx = np.gradient(hg); k = K.get('relief', 2.0); NM = np.stack([n0[..., 0] - gx * k, n0[..., 1] + gy * k, np.maximum(n0[..., 2], 0.5)], -1); NM /= np.linalg.norm(NM, axis=2, keepdims=True)
def img(a, n_, q_): im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)); im = im.resize((n_, n_), Image.LANCZOS) if im.width != n_ else im; bio = io.BytesIO(); im.save(bio, 'WEBP', quality=q_, method=6); return 'data:image/webp;base64,' + base64.b64encode(bio.getvalue()).decode()
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode(); lo, hi = P.min(0), P.max(0); r3 = lambda v: [round(float(x), 4) for x in v]
o = {'box': r3(list(lo) + list(hi)), 'p': b64(np.round((P - lo) / (hi - lo) * 65535).astype(np.uint16)), 'n': b64(np.round(N * 127).astype(np.int8)), 'uv': b64(np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16)), 'i': b64(I.ravel().astype(np.uint16)), 'up': up, 'at': r3([best[1], best[2], best[3]])}
assert len(P) < 65536
if K.get('fur'): o['f'] = b64(np.round(f * 255).astype(np.uint8)); o['fur'] = K['fur'][0]
rest = sum(len(v) for v in o.values() if isinstance(v, str)); hd = img(hid, 256, 80) if hid is not None else None
for cs, q_, ns, nq in ((1280, 84, 768, 80), (1280, 76, 768, 74), (1024, 82, 768, 72), (1024, 74, 640, 70), (1024, 66, 512, 68), (896, 64, 512, 60)):
    T_ = {'col': img(C, cs, q_), 'nrm': img((NM + 1) / 2, ns, nq)}
    if hd: T_['hide'] = hd
    if rest + sum(len(v) for v in T_.values()) < 440 * 1024: break
o['tex'] = T_; A_ = os.path.join(H, '..', '..', 'afk', 'art', 'quarry'); os.makedirs(A_, exist_ok=True); out = os.path.join(A_, name + '.js')
with open(out, 'w', newline='\n') as f_:
    f_.write('/* Depthcrawl AFK quarry: %s. FLUX picture -> TRELLIS.2 image-to-3D -> tools/afk-quarry; metres, its head toward +x, its legs toward +z, lying on y 0. */\n' % name); f_.write("(window.AFKArt = window.AFKArt || {})['quarry_%s'] = %s;\n" % (name, json.dumps(o, separators=(',', ':'))))
print('  ', name, os.path.getsize(out) // 1024, 'KB,', len(P), 'points,', len(I), 'triangles, size', (hi - lo).round(2), 'm, colour', cs, q_, 'normals', ns)
