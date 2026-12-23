"""Depthcrawl AFK heroes: stiff pieces on the shoulders stay on the shoulder when the arm goes up (heat weights gave them to the arm: they swung down behind it).
python plates.py outdir name 'json'   (hex.sh `weigh`, after body.sh's; works on b/<name>_rig.json)
json: y (from this height), x [from, to] (m from the middle: the arm's share grows from `share`[0] to `share`[1] over it), expr: which points, l a b the TRELLIS model's own colour in Lab, x y z the place, ax = |x|"""
import sys, os, json, numpy as np
from scipy.spatial import cKDTree
o, n = sys.argv[1:3]; f = f'{o}/{n}_rig.json'; O = json.loads(sys.argv[3]); R = json.load(open(f)); P = np.array(R['pos'], float).reshape(-1, 3); I = np.array(R['idx']).reshape(-1, 3); H = R['hosts']; N = len(P); shp = np.array(R['sw']).shape
si = np.array(R['si']).reshape(N, -1); sw = np.array(R['sw'], float).reshape(N, -1); W = np.zeros((N, len(H))); np.add.at(W, (np.arange(N)[:, None], si), sw); W /= W.sum(1, keepdims=True)
V = np.load(f'{o}/{n}_V.npy'); V = np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1); C = np.clip(np.load(f'{o}/{n}_C.npz')['C'][:len(V), :3], 0, 1); c = C[cKDTree(V).query(P, k=5)[1]].mean(1)
X = c @ np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]]).T / [.9505, 1, 1.089]; g = np.where(X > .008856, np.cbrt(X), 7.787 * X + 16 / 116); l, a, b = 116 * g[:, 1] - 16, 500 * (g[:, 0] - g[:, 1]), 200 * (g[:, 1] - g[:, 2]); x, y, z = P.T; ax = np.abs(x)
m = (y > O['y']) & eval(O['expr'])
key = np.unique(np.round(P * 2e4).astype(int), axis=0, return_inverse=True)[1].ravel(); K = key.max() + 1; J = key[I]; E = np.r_[J[:, :2], J[:, 1:], J[:, [2, 0]]]; E = np.r_[E, E[:, ::-1]]; deg = np.maximum(np.bincount(E[:, 0], minlength=K), 1); w = np.bincount(key, weights=m, minlength=K) / np.bincount(key, minlength=K)
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
def comps(k): e = E[k[E[:, 0]] & k[E[:, 1]]]; return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (K, K)), directed=False)[1]
ring = lambda v: np.bincount(E[:, 0], weights=v[E[:, 1]], minlength=K) / deg
u = (w * .5 + ring(w) * .5) > .5
for k, big in ((True, O.get('least', 80)), (False, O.get('least', 80))):   # (specks among the plates, holes in them)
    c_ = comps(u == k); sz = np.bincount(c_, minlength=K); u = np.where((u == k) & (sz[c_] < big), not k, u)
w = u.astype(float)
for _ in range(O.get('wide', 1)): w = np.maximum(w, (ring(w) > .2).astype(float))
for _ in range(O.get('soft', 6)): w = np.maximum((w + ring(w)) / 2, u * 1.)   # (the plate whole, the cloth round it led over)
w = w[key]
t = np.clip((ax - O['x'][0]) / (O['x'][1] - O['x'][0]), 0, 1); s = O['share'][0] + (O['share'][1] - O['share'][0]) * t * t * (3 - 2 * t)
arm = [i for i, h in enumerate(H) if h[:2] in ('sh', 'el', 'ha')]; D = np.zeros_like(W); D[:, H.index('torsoIn')] = 1 - s; sg = np.where(x < 0, H.index('sh-1'), H.index('sh1')); D[np.arange(N), sg] = s
if P[:, 0][np.argmax(W[:, H.index('hand1')])] < 0: D[np.arange(N), sg] = 0; D[np.arange(N), np.where(x < 0, H.index('sh1'), H.index('sh-1'))] = s
W = W * (1 - w[:, None]) + D * w[:, None]; q = np.argsort(-W, 1)[:, :sw.shape[1]]; v = np.take_along_axis(W, q, 1); v /= v.sum(1, keepdims=True); R['si'] = q.reshape(shp).tolist(); R['sw'] = v.round(5).reshape(shp).tolist(); json.dump(R, open(f, 'w')); print(n, 'plates', int((w > .5).sum()), 'points, |x|', ax[w > .5].min().round(3), ax[w > .5].max().round(3), 'y', y[w > .5].min().round(3))
