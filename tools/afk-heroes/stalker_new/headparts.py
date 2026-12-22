"""The painted elf head (elfhead.py's npz) sorted by what each point is - by the model's own colours: 0 cloth, 1 skin, 2 hair, 3 leaf, 4 acorn, 5 the green ties - its colours put right where a
picture lay beside the point (a leaf painted hair, an ear painted hair: the kind's own share of the light instead), and the plain top, the shoulders and arms cut away.
python headparts.py in.npz out.npz [neck z] [check.jpg]   out: V C F kind"""
import sys
import numpy as np
from scipy.spatial import cKDTree
from scipy import ndimage as N
z = np.load(sys.argv[1]); V, C, F, own = [z[k].astype(np.float64 if k != 'F' else np.int64) for k in ('V', 'C', 'F', 'own')];
def facemask(V, C, F, own, seen, eye, front, g=0.001):
    """The front of the face made anew as one fine sheet: its height the model's foremost surface, its colours the front picture itself at every point. TRELLIS modelled the lashes as thick torn
    shelves: in a box about each eye what stands out before the lids' and eyeball's own smooth surface is taken away first (the picture has the lashes)."""
    ax, az, zc = 0.139, 0.178, 0.644; P = 14; x0, z0 = -ax, zc - az; Hx, Hz = int(2 * ax / g) + 2 * P + 2, int(2 * az / g) + 2 * P + 2; T = V[F]; tn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); m = (np.abs(T[..., 0]) < ax + .012).all(1) & (T[..., 2] > z0 - .012).all(1) & (T[..., 2] < zc + az + .012).all(1) & (T[..., 1] < -0.1).all(1) & (tn[:, 1] < 0); T, CT = T[m], C[F[m]]; ar = np.linalg.norm(tn[m], axis=1); rg = np.random.default_rng(0); q_ = rg.choice(len(T), 6000000, p=ar / ar.sum()); w3 = rg.dirichlet([1, 1, 1], len(q_)); S3 = np.einsum('nk,nkj->nj', w3, T[q_]); i, k = np.round((S3[:, 0] - x0) / g).astype(int) + P, np.round((S3[:, 2] - z0) / g).astype(int) + P; H = np.full((Hx, Hz), 9.0); np.minimum.at(H, (i, k), S3[:, 1]); ok = H < 8; n_ = np.zeros((Hx, Hz)); hs = np.zeros((Hx, Hz)); cc = np.zeros((Hx, Hz, 3)); nf = S3[:, 1] < H[i, k] + 0.002; np.add.at(n_, (i[nf], k[nf]), 1); np.add.at(hs, (i[nf], k[nf]), S3[nf, 1]); np.add.at(cc, (i[nf], k[nf]), CT[q_[nf], 0]); H = np.where(ok, hs / np.maximum(n_, 1), 9); cc /= np.maximum(n_, 1)[..., None]; f = np.where(ok, H, 0)
    G = lambda q, s_: N.gaussian_filter(f * q, s_) / np.maximum(N.gaussian_filter(q.astype(float), s_), 1e-5); a, b = np.mgrid[0:Hx, 0:Hz]; X, Zz = (a - P) * g + x0, (b - P) * g + z0; q = ok.copy()
    for s_, t_ in ((9, .003), (8, .0015), (7, .001)): q = ok & (H > G(q, s_) - t_)
    e0, e1, h0, h1 = eye; bw = np.clip(np.minimum.reduce([np.abs(X) - e0, e1 - np.abs(X), Zz - h0, h1 - Zz]) / 0.012, 0, 1); bw = bw * bw * (3 - 2 * bw); Y = G(ok, 1.6) * (1 - bw) + G(q, 4.5) * bw; r = (np.abs(X / ax) ** 2.4 + np.abs((Zz - zc) / az) ** 2.4) ** (1 / 2.4); nose = np.sqrt((X / 0.052) ** 2 + ((Zz - 0.588) / 0.024) ** 2); r = np.maximum(r, 1 + (1 - nose) * 0.4); ins = r <= 1; e = np.clip((1 - r) / 0.05, 0, 1); cs = np.stack([N.gaussian_filter(cc[..., c] * ok, 0.7) / np.maximum(N.gaussian_filter(ok.astype(float), 0.7), 1e-5) for c in range(3)], -1); n0 = len(V); idx = np.full((Hx, Hz), -1); idx[ins] = np.arange(ins.sum()) + n0; pts = np.stack([X[ins], Y[ins], Zz[ins]], 1)
    R = front; u, v = pts[:, 0] * R['k'] + R['tx'], R['ty'] - pts[:, 2] * R['k']; d_ = [N.map_coordinates(R[c], [v, u], order=1, mode='nearest') for c in ('dx', 'dy')]; pc = np.stack([N.map_coordinates(R['im'][..., c], [(v + d_[1] + .5) * R['q'] - .5, (u + d_[0] + .5) * R['q'] - .5], order=1, mode='nearest') for c in range(3)], 1); gy, gx = np.gradient(Y, g)[1], np.gradient(Y, g)[0]; sq = np.clip((1 / np.sqrt(1 + gx ** 2 + gy ** 2) - 0.25) / 0.2, 0, 1)[ins]; ef = (e[ins] * sq)[:, None]; col = cs[ins] * (1 - ef) + pc * ef
    q0, q1, q2, q3 = idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]; g4 = (q0 >= 0) & (q1 >= 0) & (q2 >= 0) & (q3 >= 0); tr = np.r_[np.stack([q0[g4], q1[g4], q2[g4]], 1), np.stack([q0[g4], q2[g4], q3[g4]], 1)]; i2, k2 = np.clip(np.round((V[:, 0] - x0) / g).astype(int) + P, 0, Hx - 1), np.clip(np.round((V[:, 2] - z0) / g).astype(int) + P, 0, Hz - 1); inn = (np.abs(V[:, 0]) < ax) & (np.abs(V[:, 2] - zc) < az) & (r[i2, k2] < 0.93) & (V[:, 1] < -0.1); kill = inn & (V[:, 1] < Y[i2, k2] + 0.035); F = F[~kill[F].any(1)]; na = len(pts); skin = np.median(own[(np.abs(V[:, 0]) < 0.08) & (V[:, 1] < -0.2) & (V[:, 2] > 0.6) & (V[:, 2] < 0.63)], 0); print('face', na, 'cut', int(kill.sum())); return np.r_[V, pts], np.r_[C, col], np.r_[F, tr], np.r_[own, np.tile(skin, (na, 1))], np.r_[seen, np.ones(na)]
SEEN = z['seen']
if len(sys.argv) > 5:
    import pickle; from PIL import Image as I_; FR = pickle.load(open(sys.argv[1].replace('.npz', '_views.pkl'), 'rb'))['f']; FR['im'] = (np.asarray(I_.open(FR['pic']).convert('RGB')).astype(float) / 255) ** 2.2
    bl = np.array([0.023, 0, 0.583]); d_ = np.hypot(V[:, 0] - bl[0], V[:, 2] - bl[2]); q_ = np.where((d_ < 0.004) & (V[:, 1] < -0.2))[0]; bl[1] = V[q_, 1].min() + 0.006; d_ = np.linalg.norm(V - bl, axis=1); q_ = d_ < 0.0085; V[q_] = bl + [0, 0.007, 0] + (V[q_] - bl) * 0.08; print('the bead under the nostril', int(q_.sum()))   # (TRELLIS's own invention)
    V, C, F, own, SEEN = facemask(V, C, F, own, SEEN, [float(q) for q in sys.argv[5].split(',')], FR)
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
    m = k == q; gd = np.where(m & fit & (SEEN > 0.6))[0]; bd = np.where(m & ~fit)[0]; print('kind', q, int(m.sum()), 'wrong', len(bd))
    if len(gd) < 50 or not len(bd): continue
    gd = gd[:: max(1, len(gd) // 100000)]; d, i = cKDTree(V[gd]).query(V[bd], k=16); w = 1 / (d + 0.006) ** 2; w /= w.sum(1, keepdims=True); a = (C[gd][i] * w[..., None]).sum(1); e = (own[gd][i].mean(2) * w).sum(1); out[bd] = a * np.clip((own[bd].mean(1) + 0.01) / (e + 0.01), 0.6, 1.5)[:, None]
# (hair of the pictures is brown everywhere: a grey or green-cloth texel under the long hair at the back too)
keep = (k != 0) & ~((k == 1) & (V[:, 2] < NZ) & ~((np.hypot(V[:, 0], V[:, 1] + 0.02) < 0.142) & (V[:, 2] > NZ - 0.12))) & ~((k == 1) & (np.abs(V[:, 0]) > 0.13) & (V[:, 2] < 0.5))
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
