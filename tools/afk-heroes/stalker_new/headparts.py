"""The painted elf head (elfhead.py's npz) sorted by what each point is - by the model's own colours: 0 cloth, 1 skin, 2 hair, 3 leaf, 4 acorn, 5 the green ties - its colours put right where a
picture lay beside the point (a leaf painted hair, an ear painted hair: the kind's own share of the light instead), and the plain top, the shoulders and arms cut away.
python headparts.py in.npz out.npz [neck z] [check.jpg]   out: V C F kind"""
import sys
import numpy as np
from scipy.spatial import cKDTree
from scipy import ndimage as N
z = np.load(sys.argv[1]); V, C, F, own = [z[k].astype(np.float64 if k != 'F' else np.int64) for k in ('V', 'C', 'F', 'own')];
def lashes(V, boxes, g=0.004):   # (TRELLIS modelled the lashes as thick shelves over the eyes: what stands out before the lids' own smooth surface goes back to it - the picture has the lashes)
    m = (np.abs(V[:, 0]) < 0.175) & (V[:, 1] < -0.13) & (V[:, 2] > 0.555) & (V[:, 2] < 0.78); i, k = np.round((V[m, 0] + 0.2) / g).astype(int), np.round((V[m, 2] - 0.55) / g).astype(int); H = np.full((102, 70), np.nan); hh = np.full(H.shape, 9.0); np.minimum.at(hh, (i, k), V[m, 1]); ok = hh < 8; f = np.where(ok, hh, 0)
    for s_ in (2.2, 2.2):   # (the second time without what stood out)
        w = N.gaussian_filter(ok.astype(float), s_); S = N.gaussian_filter(f * ok, s_) / np.maximum(w, 1e-4); ok = ok & (hh > S - 0.004)
        f = np.where(ok, hh, 0)
    w = N.gaussian_filter(ok.astype(float), 1.8); S = N.gaussian_filter(f * ok, 1.8) / np.maximum(w, 1e-4); lim = N.map_coordinates(S, [(V[:, 0] + 0.2) / g, (V[:, 2] - 0.55) / g], order=1, mode='nearest'); o = V[:, 1] + 0
    for x0, x1, z0, z1 in boxes: q = np.clip(np.minimum.reduce([np.abs(V[:, 0]) - x0, x1 - np.abs(V[:, 0]), V[:, 2] - z0, z1 - V[:, 2]]) / 0.008, 0, 1) * (V[:, 1] < -0.13); t = np.maximum(V[:, 1], lim - 0.0012); V[:, 1] = V[:, 1] * (1 - q) + t * q
    print('lashes laid back', int((np.abs(V[:, 1] - o) > 0.002).sum())); return V
if len(sys.argv) > 5: V = lashes(V, [[float(q) for q in b.split(',')] for b in sys.argv[5:]])
NZ = float(sys.argv[3]) if len(sys.argv) > 3 else 0.36; s = lambda c: np.clip(c, 0, 1) ** (1 / 2.2); o = s(own); mx, mn = o.max(1), o.min(1); sat = (mx - mn) / np.maximum(mx, 1e-3); r, g, b = o.T
k = np.full(len(V), 2); k[(mx > 0.62) & (sat < 0.62)] = 1; k[(mx > 0.42) & (sat < 0.5) & (r > g * 1.12)] = 1; k[(g > r * 0.86) & (b < g * 0.72) & (mx > 0.16) & (V[:, 1] > -0.24)] = 3; k[(mn > 0.6) & (sat < 0.16)] = 0; k[(r > 0.55) & (g < r * 0.75) & (b < r * 0.45) & (V[:, 2] > 0.62) & (V[:, 1] > -0.2)] = 4
# (each point with most of its neighbours, on the mesh)
E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); 
for _ in range(6):
    vt = np.zeros((len(V), 6), np.float32); np.add.at(vt, E[:, 0], np.eye(6, dtype=np.float32)[k[E[:, 1]]]); np.add.at(vt, E[:, 1], np.eye(6, dtype=np.float32)[k[E[:, 0]]]); vt[np.arange(len(V)), k] += 2; k = vt.argmax(1)
c = s(C); cx, cn = c.max(1), c.min(1); cr, cg, cb = c.T; csat = (cx - cn) / np.maximum(cx, 1e-3); face = (V[:, 1] < -0.16) & (np.abs(V[:, 0]) < 0.12) & (V[:, 2] > 0.42) & (V[:, 2] < 0.84)
fit = np.ones(len(V), bool); fit[k == 3] = (cg > cr * 1.0)[k == 3]; fit[k == 2] = ((cr > cg * 1.08) & (cx < 0.62) & (cg > cb * 1.2))[k == 2] | ((cg > cr) & (cg > cb + 0.17))[k == 2]; fit[k == 1] = ((cx > 0.42) & (cr > cg * 1.02) & (csat < 0.6))[k == 1] | face[k == 1]; fit[k == 4] = (cr > cg * 1.15)[k == 4]; fit |= face
out = C.copy()
for q in (1, 2, 3, 4):
    m = k == q; gd = np.where(m & fit & (z['seen'] > 0.6))[0]; bd = np.where(m & ~fit)[0]; print('kind', q, int(m.sum()), 'wrong', len(bd))
    if len(gd) < 50 or not len(bd): continue
    gd = gd[:: max(1, len(gd) // 100000)]; d, i = cKDTree(V[gd]).query(V[bd], k=16); w = 1 / (d + 0.006) ** 2; w /= w.sum(1, keepdims=True); a = (C[gd][i] * w[..., None]).sum(1); e = (own[gd][i].mean(2) * w).sum(1); out[bd] = a * np.clip((own[bd].mean(1) + 0.01) / (e + 0.01), 0.6, 1.5)[:, None]
# (hair of the pictures is brown everywhere: a grey or green-cloth texel under the long hair at the back too)
keep = (k != 0) & ~((k == 1) & (V[:, 2] < NZ) & ~((np.abs(V[:, 0]) < 0.11) & (V[:, 1] < 0.02) & (V[:, 2] > NZ - 0.12))) & ~((k == 1) & (np.abs(V[:, 0]) > 0.13) & (V[:, 2] < 0.5))
f = F[keep[F].all(1)]
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
_, lb = connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), shape=(len(V),) * 2), False); sz = np.bincount(lb[f[:, 0]], minlength=lb.max() + 1); big = np.argsort(-sz)[:12]; print('pieces', sz[big].tolist()); f = f[sz[lb[f[:, 0]]] > 300]
u, inv = np.unique(f, return_inverse=True); np.savez(sys.argv[2], V=V[u].astype(np.float32), C=out[u].astype(np.float32), F=inv.reshape(-1, 3), kind=k[u].astype(np.int8)); print('left', len(u), len(f), 'box', V[u].min(0).round(3), V[u].max(0).round(3))
if len(sys.argv) > 4:
    from PIL import Image
    P, K, D = V[u], out[u], k[u]; T = P[inv.reshape(-1, 3)]; rows = []; pal = np.array([[1, 1, 1], [1, .75, .6], [.45, .28, .15], [.2, .8, .2], [1, .5, 0], [0, .4, 0]]); rg = np.random.default_rng(0); r2 = rg.random((3, len(T), 2)); q = r2.sum(2) > 1; r2[q] = 1 - r2[q]; X = (T[None, :, 0] * (1 - r2.sum(2))[..., None] + T[None, :, 1] * r2[..., :1] + T[None, :, 2] * r2[..., 1:]).reshape(-1, 3); ci = np.tile(inv.reshape(-1, 3)[:, 0], 3); nn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); nn /= np.maximum(np.linalg.norm(nn, axis=1), 1e-12)[:, None]; nn = np.tile(nn, (3, 1))
    for col in (s(K)[ci], pal[D][ci]):
        o_ = []
        for a in (0, 45, 90, 180, 270):
            t = np.radians(a); hx = X[:, 0] * np.cos(t) - X[:, 1] * np.sin(t); dy = X[:, 0] * np.sin(t) + X[:, 1] * np.cos(t); n2 = nn[:, 0] * np.sin(t) + nn[:, 1] * np.cos(t); im = np.full((780, 396, 3), .2); i = np.argsort(-dy); uu = np.clip((hx[i] * 600 + 198).astype(int), 0, 395); vv = np.clip((770 - X[i, 2] * 740).astype(int), 0, 779); im[vv, uu] = col[i] * (0.62 + 0.38 * np.clip(-n2[i], 0, 1))[:, None]; o_.append(im)
        rows.append(np.concatenate(o_, 1))
    Image.fromarray((np.concatenate(rows, 0).clip(0, 1) * 255).astype(np.uint8)).save(sys.argv[4], quality=92)
