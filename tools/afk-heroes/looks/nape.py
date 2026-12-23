"""Depthcrawl AFK heroes: the nape and the stump of the neck of a kept head, which lay under a high collar on the present body, made fit to be seen over an open one: its steps smoothed out, its smeared skin
painted anew from the clean skin at the neck's sides. python nape.py head.npz out.npz '{"y": [full under, none over], "z": back of this, "dark": what is darker (0..1 of the skin's brightness) is hair and stays,
"rounds": n, "keep": [[x, x, y, y, under z] ...] (a braid's bead that is left alone), "tone": [r, g, b] linear}'   Picture: out.jpg (before, after)."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import keephead as K
H = dict(np.load(sys.argv[1])); O = json.loads(sys.argv[3]); y0, y1 = O['y']; zb = O['z']; P = H['pos'].copy(); I = H['idx']; UV = H['uv']; S = H['col'].shape[0]; lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
C = lin(H['col'] / 255.); tone = np.array(O['tone']); lum = lambda c: c @ [.2126, .7152, .0722]; wy = lambda y: np.clip((y1 - y) / (y1 - y0), 0, 1); wz = lambda z: np.clip((zb - z) / .03, 0, 1)
px = np.clip(((1 - UV[:, 1]) * S).astype(int), 0, S - 1), np.clip((UV[:, 0] * S).astype(int), 0, S - 1); hairp = lum(ndimage.uniform_filter(C, (7, 7, 0)))[px] < O.get('dark', .5) * lum(tone)
at = K.weld(P); n = at.max() + 1; T = at[I]; Q = np.zeros((n, 3)); Q[at] = P; hr = np.zeros(n, bool); np.logical_or.at(hr, at, hairp); lone = np.zeros(n, bool)
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
E = np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]; A = coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(n, n)); A = ((A + A.T) > 0).astype(float).tocsr(); lb = connected_components(A, False)[1]; big = np.bincount(lb).argmax(); print('pieces', np.bincount(lb)[np.bincount(lb) > 50])
w = (wy(Q[:, 1]) * wz(Q[:, 2]) * (lb == big) * ~hr)
for x0, x1, a0, a1, z in O.get('keep', []): w[(Q[:, 0] > x0) & (Q[:, 0] < x1) & (Q[:, 1] > a0) & (Q[:, 1] < a1) & (Q[:, 2] < z)] = 0
ue, c_ = np.unique(np.sort(E, 1), axis=0, return_counts=True); w[ue[c_ == 1].ravel()] = 0; w = w[:, None]; d = np.asarray(A.sum(1)); N0 = None
def vn(X): f = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); m = np.zeros((n, 3)); [np.add.at(m, T[:, c], f) for c in range(3)]; return m / np.maximum(np.linalg.norm(m, axis=1), 1e-12)[:, None]
q = Q.copy()
for _ in range(O.get('rounds', 60)): q += .6 * w * (A @ q / d - q)
print('moved most mm', round(float(np.linalg.norm(q - Q, axis=1).max() * 1000), 1)); nn = H['nrm'] * (1 - w[at]) + vn(q)[at] * w[at]; H['pos'] = q[at]; H['nrm'] = nn / np.linalg.norm(nn, axis=1)[:, None]
R0 = {'pos': P, 'idx': I, 'uv': UV, 'nrm': H['nrm'], 'tex': {'col': H['col']}}; a = [K.shade(R0, y, 1.5, .4, 600) for y in (np.pi, np.pi * .75, np.pi * 1.25, 0)]
_, t, B = K.raster(UV, I, S, 0, 1, S, np.zeros(len(P))); M = t >= 0; X = np.zeros((S, S, 3)); X[M] = (P[I[t[M]]] * B[M][..., None]).sum(1); W = np.zeros((S, S)); W[M] = wy(X[M][:, 1]) * wz(X[M][:, 2]) * (lb[at[I[t[M], 0]]] == big)
hair = ndimage.gaussian_filter((ndimage.gaussian_filter(lum(C), 2) < O.get('dark', .5) * lum(tone)).astype(np.float32), 2); W *= 1 - np.clip(hair * 2 - .3, 0, 1) * (X[..., 1] > O.get('hairy', y0)); W = W * W * (3 - 2 * W)
r = np.random.default_rng(5); g = lambda s: (lambda v: v / v.std())(ndimage.gaussian_filter(r.standard_normal((96,) * 3).astype(np.float32), s, mode='wrap')); G = [(g(1.2), 900), (g(1.2), 260), (g(1.5), 60)]; f = np.zeros((S, S)); [f.__setitem__(M, f[M] + k * ndimage.map_coordinates(v, (X[M] * s).T % 96, order=1, mode='grid-wrap')) for (v, s), k in zip(G, (.05, .05, .06))]
new = tone * np.exp(f)[..., None]; C = C * (1 - W[..., None]) + new * W[..., None]; di, ix = ndimage.distance_transform_edt(~M, return_indices=True); ring = (di > 0) & (di < 6); C[ring] = C[ix[0], ix[1]][ring]; H['col'] = (np.clip(srgb(C), 0, 1) * 255 + .5).astype(np.uint8)
s = H['tnrm'].shape[0]; w_ = np.asarray(Image.fromarray(W.astype(np.float32)).resize((s, s), Image.BILINEAR))[..., None]; H['tnrm'] = (H['tnrm'] * (1 - w_) + np.array([128., 128., 255.]) * w_ + .5).astype(np.uint8)
np.savez_compressed(sys.argv[2], **H); R0.update(pos=H['pos'], tex={'col': H['col']}); Image.fromarray(np.concatenate([np.concatenate(a, 1), np.concatenate([K.shade(R0, y, 1.5, .4, 600) for y in (np.pi, np.pi * .75, np.pi * 1.25, 0)], 1)])).save(os.path.splitext(sys.argv[2])[0] + '.jpg', quality=92)
