"""Depthcrawl AFK heroes: one closed skin round a TRELLIS head (art round 3). TRELLIS's heads are torn sheets, two walls thick: decimated to a game body's few
triangles their holes grew to a fingernail's size on the cheeks. This fills the model (a ball of `r` that rolls round it from outside can't get in), takes the
surface of what is filled and lays it back on the model's own outer points, so its shape stays.
python solid.py in.npz out.npz json     in.npz: V, C, F (headgraft.py's or headpaint.py's; lengths in its own units); the colours come from the nearest points. json: h (a cell, 0.0017), r (the
ball, 0.0045), and for the wide gaps (a face with another model's hair set behind it) a big ball first: R (0.06), what lies `deep` (0.014) deeper than it gets is inside, but only in `core` [[|x|, y0, y1,
z0, z1] ...] (it would also fill the hollow under a chin and the gap between two horns); plug [z, |x|, y]: a bust is open under the neck: the hull of all within |x| and behind y at that height; column [z, lean, widen]: the neck
goes on under the plug down to z as a solid, to stand inside a collar; slices [z0, z1]: see below; floor [z, |x|, z further out]: the
model's own chest and shoulders under this are left out.
(numpy, scipy; about 6 GB of memory)"""
import sys, json
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
z = np.load(sys.argv[1]); P = json.loads(sys.argv[3]) if len(sys.argv) > 3 else {}; CF = P; h = P.get('h', 0.0017); r = P.get('r', 0.0045); R2 = P.get('R', 0.06); V, C, F = z['V'].astype(np.float64), z['own' if 'own' in z.files else 'C'], z['F']
F0 = F; fl_ = P.get('floor', [-9, 9, -9]); dk_ = (C.max(1) < 0.3) & (C[:, 0] < 1.9 * C[:, 2]); F = F[((V[:, 2] > np.where(np.abs(V[:, 0]) > fl_[1], fl_[2], fl_[0])) | dk_)[F].all(1)]   # (floor: the model's own chest under this height goes; not dark hair)
A, B, D = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; n = np.cross(B - A, D - A); ar = np.linalg.norm(n, axis=1) / 2; ok = ar > 1e-14; A, B, D, n, ar = A[ok], B[ok], D[ok], n[ok] / (2 * ar[ok, None]), ar[ok]
k = np.maximum(1, np.ceil(ar / (h * h * 0.12)).astype(int)); t = np.repeat(np.arange(len(k)), k); g = np.random.default_rng(0); a, b = g.random(len(t)), g.random(len(t)); s = a + b > 1; a[s], b[s] = 1 - a[s], 1 - b[s]; S = A[t] + (B - A)[t] * a[:, None] + (D - A)[t] * b[:, None]; S = np.r_[S, A]; Sn = np.r_[n[t], n]; print('samples', len(S))
pad = int(max(r, R2) / h) + 4; lo_ = S.min(0); lo_[2] = min(lo_[2], P['column'][0] if 'column' in P else 9); o = lo_ - pad * h; sh = np.ceil((S.max(0) - o) / h).astype(int) + pad; X = np.zeros(sh, bool); q = ((S - o) / h).astype(int); X[tuple(q.T)] = True; print('grid', sh)
if 'plug' in P:
    from scipy.spatial import ConvexHull, Delaunay
    pz, px, py = P['plug']; q = S[(np.abs(S[:, 2] - pz) < 3 * h) & (np.abs(S[:, 0]) < px) & (S[:, 1] > py)][:, :2]; q = q[ConvexHull(q).vertices]; gx, gy = np.meshgrid(np.arange(sh[0]), np.arange(sh[1]), indexing='ij'); pl = Delaunay(q).find_simplex(np.stack([(gx + 0.5) * h + o[0], (gy + 0.5) * h + o[1]], -1).reshape(-1, 2)).reshape(sh[0], sh[1]) >= 0; iz = int((pz - o[2]) / h); X[:, :, iz - 2:iz + 2] |= pl[..., None]
    if 'column' in P:   # ([z, lean, widen]: the neck goes on under the plug down to z, solid, its front going back and its sides out by so much a unit: it stands inside a collar with no gap)
        z1, ln, wd = P['column']; cx, cy = [(q[:, i_].min() + q[:, i_].max()) / 2 for i_ in (0, 1)]; gx_, gy_ = (gx + 0.5) * h + o[0], (gy + 0.5) * h + o[1]; rx, ry = [np.ptp(q[:, i_]) / 2 for i_ in (0, 1)]
        for k_ in range(int((z1 - o[2]) / h), iz): t_ = (iz - k_) * h; f_ = 1 + wd * t_; X[:, :, k_] |= ((gx_ - cx) / rx / f_) ** 2 + ((gy_ - cy - ln * t_ / 2) / (ry - ln * t_ / 2)) ** 2 < 1
    print('plug', int(pl.sum()))
if 'slices' in P:   # ([z0, z1]: between these heights whatever the outline of a slice goes round is inside; not for a head with horns or loose locks)
    for k_ in range(int((P['slices'][0] - o[2]) / h), int((P['slices'][1] - o[2]) / h)): X[:, :, k_] = ndimage.binary_fill_holes(ndimage.binary_closing(X[:, :, k_], iterations=2)) | X[:, :, k_]
# (first the big ball)
ok = np.zeros(sh, bool); ax_ = [(np.arange(k_) + 0.5) * h + o[i_] for i_, k_ in enumerate(sh)]
for xm, y0, y1, z0, z1 in P.get('core', [[9, -9, 9, -9, 9]]): ok |= (np.abs(ax_[0]) < xm)[:, None, None] & ((ax_[1] > y0) & (ax_[1] < y1))[None, :, None] & ((ax_[2] > z0) & (ax_[2] < z1))[None, None]
dX = ndimage.distance_transform_edt(~X).astype(np.float32) * h; lb, _ = ndimage.label(np.pad(dX > R2, 1, constant_values=True)); out = (lb == lb[0, 0, 0])[1:-1, 1:-1, 1:-1]; del lb; core = np.pad(ndimage.distance_transform_edt(~out).astype(np.float32) * h > R2 + P.get('deep', 0.014), 0); X |= core & ok; print('core', int(core.sum())); del dX, core, out
far = ndimage.distance_transform_edt(~X).astype(np.float32) * h > r; lb, _ = ndimage.label(np.pad(far, 1, constant_values=True)); out = (lb == lb[0, 0, 0])[1:-1, 1:-1, 1:-1]; del lb, far
solid = ndimage.distance_transform_edt(~out).astype(np.float32) * h > r - 0.25 * h; del out; lb, m = ndimage.label(solid); c = np.bincount(lb.ravel()); c[0] = 0; solid = lb == c.argmax(); del lb; print('filled', int(solid.sum()))
G = ndimage.gaussian_filter(solid.astype(np.float32), 0.7) - 0.5; I = G > 0
# surface nets: a point in every cell the surface goes through, a quad round every edge it crosses
c8 = np.zeros(np.array(I.shape) - 1, np.uint8)
for i in range(8): dx, dy, dz = i & 1, i >> 1 & 1, i >> 2 & 1; c8 += I[dx:I.shape[0] - 1 + dx, dy:I.shape[1] - 1 + dy, dz:I.shape[2] - 1 + dz]
cells = np.argwhere((c8 > 0) & (c8 < 8)); ID = np.full(c8.shape, -1, np.int32); ID[tuple(cells.T)] = np.arange(len(cells)); P = np.zeros((len(cells), 3)); W = np.zeros(len(cells))
cor = [np.array([i & 1, i >> 1 & 1, i >> 2 & 1]) for i in range(8)]; val = [G[tuple((cells + q_).T)] for q_ in cor]
for i in range(8):
    for ax in range(3):
        if cor[i][ax]: continue
        j = i | 1 << ax; x = (val[i] > 0) != (val[j] > 0); f = val[i][x] / (val[i][x] - val[j][x]); p = np.tile(cor[i].astype(float), (len(f), 1)); p[:, ax] += f; P[x] += p; W[x] += 1
P = (cells + P / W[:, None] + 0.5) * h + o; Q = []
for ax in range(3):
    s0 = [slice(None)] * 3; s1 = [slice(None)] * 3; s0[ax] = slice(0, -1); s1[ax] = slice(1, None); e = np.argwhere(I[tuple(s0)] != I[tuple(s1)]); e = e[(e > 0).all(1)]; u, v = np.eye(3, dtype=int)[(ax + 1) % 3], np.eye(3, dtype=int)[(ax + 2) % 3]
    qd = np.stack([ID[tuple((e - u - v).T)], ID[tuple((e - v).T)], ID[tuple(e.T)], ID[tuple((e - u).T)]], 1); fw = I[tuple(e.T)]; qd[~fw] = qd[~fw][:, ::-1]; Q.append(qd)
Q = np.concatenate(Q); Q = Q[(Q >= 0).all(1)]; u = np.unique(Q); re = np.full(len(P), -1); re[u] = np.arange(len(u)); P, Q = P[u], re[Q]; T = np.r_[Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]; e = np.unique(np.sort(np.r_[Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]], 1), axis=0); e = np.r_[e, e[:, ::-1]]; dg = np.bincount(e[:, 0], minlength=len(P))
def avg(x): return np.stack([np.bincount(e[:, 0], weights=x[e[:, 1], i], minlength=len(P)) for i in range(x.shape[1])], 1) / dg[:, None]
def nrm(): N = np.zeros_like(P); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); [np.add.at(N, T[:, i], f) for i in range(3)]; return N / np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]
tr = cKDTree(S)
for it in range(3):   # (onto the model's own points along the normal - the outermost near, the bridges left where they are - and evened)
    N = nrm(); d, i = tr.query(P, k=6, workers=-1); dl = ((S[i] - P[:, None]) * N[:, None]).sum(2); w = np.exp(-(d / h) ** 2); m = (w * dl).sum(1) / np.maximum(w.sum(1), 1e-9); m = np.clip(m, -1.5 * h, 1.5 * h) * np.clip(2 - d[:, 0] / h, 0, 1); m = 0.5 * m + 0.5 * avg(m[:, None])[:, 0]; P += N * m[:, None]; P += 0.35 * (avg(P) - P)
CT = cKDTree(V); d, i = CT.query(P + nrm() * h * 0.5, k=4, workers=-1); w = 1 / (d + h * 0.2) ** 2; col = (C[i] * w[..., None]).sum(1) / w.sum(1)[:, None]
if 'column' in CF: n0 = (np.abs(V[:, 2] - CF['plug'][0] - 0.02) < 0.02) & (np.abs(V[:, 0]) < CF['plug'][1]) & (C[:, 0] > 2 * C[:, 2]) & (V[:, 1] < 0.02); w = np.clip((CF['plug'][0] + 0.006 - P[:, 2]) / 0.012, 0, 1)[:, None]; col = col * (1 - w) + np.median(C[n0], 0) * w
ed = np.sort(np.r_[T[:, :2], T[:, 1:], T[:, [2, 0]]], 1); _, ct = np.unique(ed, axis=0, return_counts=True); print('points', len(P), 'triangles', len(T), 'open edges', int((ct == 1).sum())); np.savez(sys.argv[2], V=P.astype(np.float32), C=col.astype(np.float32), F=T)
