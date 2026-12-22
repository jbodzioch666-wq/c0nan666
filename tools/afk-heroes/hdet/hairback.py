"""Depthcrawl AFK heroes: long hair with real locks behind a head whose face, beard and braids stay (art round 3, the Dwarf). After hollow.py, before `bust.py -- outdir body` (Blender), which joins it.
python hairback.py outdir body hair.npz json   hair.npz: headpaint.py's (height 1, the face to -y). json: s, d [x, y, z] (z: its foot), cut [[z, y] ...] (body heights: the new hair is what lies
behind the line, the body's own hair behind it, less `over`, goes), old [Lab a least, b least, L most] (what of the body is hair), x (within), low (nothing of the body's under this height goes), lift (the new hair kept this
far off what stays of the body behind the line). Writes <body>_bust.npz and _bust.png."""
import sys, os, json
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
H_ = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H_); from lab import lab, l2s
outd, body, hf, P = sys.argv[1], sys.argv[2], sys.argv[3], json.loads(sys.argv[4]); p = lambda s: os.path.join(outd, body + s); V = np.load(p('_V.npy')).astype(float); Z = np.load(p('_C.npz')); C, E = Z['C'][:len(V)], Z['E']; L = lab(l2s(np.clip(C, 0, 1).astype(float)))
h = np.load(hf); X = h['V'].astype(float) * P['s'] + np.array(P['d']); HC, F, own = h['C'], h['F'], h['own']; line = lambda z: np.interp(z, [q[0] for q in P['cut']], [q[1] for q in P['cut']])
a, b, m = P['old']; old = (L[:, 1] > a) & (L[:, 2] > b) & (L[:, 0] < m) & (L[:, 1] < 1.25 * L[:, 2]) & (np.abs(V[:, 0]) < P['x']); e = np.r_[E, E[:, ::-1]]; dg = np.maximum(np.bincount(e[:, 0], minlength=len(V)), 1); o = old.astype(float)
for _ in range(6): o = 0.5 * o + 0.5 * np.bincount(e[:, 0], weights=o[e[:, 1]], minlength=len(V)) / dg   # (lone specks and holes in what is hair evened out)
back = V[:, 1] > line(V[:, 2]) + P['over']; kill = (o > 0.5) & back & (V[:, 2] > P['low']); kill |= back & (V[:, 2] > P.get('all', 9))
rb = own[:, 0] / np.maximum(own[:, 2], 1e-4); sat = HC[:, 0] / np.maximum(HC[:, 2], 1e-4); ah = P.get('ahead', 0.0); keep = X[:, 1] > line(X[:, 2]) - ah; pale = keep & ((rb < P.get('rb', 1.6)) | ((sat < 2.0) & (HC.min(1) > 0.10))); hr_ = np.where(keep & ~pale)[0]; d, i = cKDTree(X[hr_]).query(X[pale], k=6); HC = HC.copy(); w = 1 / (d + 0.002); HC[pale] = (HC[hr_[i]] * w[..., None]).sum(1) / w.sum(1)[:, None]   # (white cloth or backdrop caught between the locks: the hair beside it)
sn = h['seen'] if 'seen' in h else np.ones(len(X)); hs_ = np.median(HC[keep & (sn > 0.9)], 0); lo_ = own.mean(1); lo_ = np.clip(lo_ / np.median(lo_[keep]), 0.5, 1.7) ** 0.6; lp_ = np.clip(HC.mean(1) / hs_.mean(), 0.4, 2.0) ** 0.45; sh_ = hs_ * (lo_ * lp_)[:, None]; g_ = np.clip((0.8 - sn) / 0.5, 0, 1)[:, None] * keep[:, None]; HC = HC * (1 - g_) + sh_ * g_   # (the sides the picture from behind does not see: one hair colour, the model's own light and dark; they came out in patches)
stay = ~kill & (V[:, 1] > line(V[:, 2]) - 0.02) & (V[:, 2] > P['low'] - 0.15); T = cKDTree(V[stay]); N = np.zeros_like(V); 
d, i = T.query(X[keep], k=1); B = V[stay][i]; near = (d < 0.05); push = np.zeros(keep.sum())
# the locks lie on what is behind them: per column (x, z) the body's own rearmost point, and the hair moved back past it, smoothly
G = 0.012; gx = np.round(V[stay][:, 0] / G).astype(int); gz = np.round(V[stay][:, 2] / G).astype(int); O = 60; M = np.full((2 * O, 200), -9.0); ok = (np.abs(gx) < O) & (gz >= 0) & (gz < 200); np.maximum.at(M, (gx[ok] + O, gz[ok]), V[stay][ok, 1]); from scipy import ndimage; M = ndimage.maximum_filter(M, 3)
K = X[keep]; hx = np.clip(np.round(K[:, 0] / G).astype(int) + O, 0, 2 * O - 1); hz = np.clip(np.round(K[:, 2] / G).astype(int), 0, 199); I_ = np.full((2 * O, 200), 9.0); np.minimum.at(I_, (hx, hz), K[:, 1]); need = np.where((M > -8) & (I_ < 8), np.clip(M + P['lift'] - I_, 0, 0.12), 0); need = ndimage.gaussian_filter(ndimage.maximum_filter(need, 5), 3); w = np.clip((P.get('free', 9) - K[:, 2]) / P.get('ramp', 0.05), 0, 1); w = w * w * (3 - 2 * w); X[keep, 1] += ndimage.map_coordinates(need, [K[:, 0] / G + O, K[:, 2] / G], order=1, mode='nearest') * w
u_ = np.clip((line(K[:, 2]) + 0.004 - K[:, 1]) / 0.02, 0, 1); sk_ = 0.009 * u_ * (3 - 2 * u_) * u_; X[keep, 2] -= sk_ * np.clip((K[:, 2] - 1.55) / 0.1, 0, 1); X[keep, 0] -= sk_ * np.sign(K[:, 0]) * np.clip(np.abs(K[:, 0]) / 0.05, 0, 1)   # (`ahead`: the new hair goes on this far under the body's own, sunk: no slit where they meet)
print('moved back most %.3f' % need.max())
I2 = np.full((2 * O, 200), 9.0); np.minimum.at(I2, (hx, hz), X[keep, 1]); I2 = ndimage.minimum_filter(I2, 3); vx = np.clip(np.round(V[:, 0] / G).astype(int) + O, 0, 2 * O - 1); vz = np.clip(np.round(V[:, 2] / G).astype(int), 0, 199)
kill &= V[:, 1] > np.where(I2[vx, vz] < 8, I2[vx, vz] - 0.004, 9)   # (only what would stand in or behind the new hair goes: his own stays inside it and at its sides, no gap at the nape)
F = F[keep[F].all(1)]; l = connected_components(coo_matrix((np.ones(2 * len(F)), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(len(X), len(X))), False)[1]; c = np.bincount(l[F[:, 0]], minlength=l.max() + 1); F = F[c[l[F[:, 0]]] > 400]; u = np.unique(F); r = np.full(len(X), -1); r[u] = np.arange(len(u)); F = r[F]; X, HC = X[u], HC[u]
print('body points cleared', int(kill.sum()), 'hair points', len(X)); np.savez(p('_bust.npz'), V=X.astype(np.float32), C=HC.astype(np.float32), F=F, kill=kill, body=V.astype(np.float32))
from PIL import Image
A = np.r_[V[~kill], X]; K_ = np.r_[np.clip(C[~kill], 0, 1), HC]; S = 640 / 0.75; out = []
for hh, dep in ((A[:, 0], A[:, 1]), (A[:, 1], A[:, 0]), (-A[:, 0], -A[:, 1]), (0.7 * -A[:, 0] + 0.7 * A[:, 1], -0.7 * A[:, 1] - 0.7 * A[:, 0])):
    im = np.full((640, 640, 3), 90, np.uint8); uu = (hh * S + 320).astype(int); v = (320 - (A[:, 2] - 1.43) * S).astype(int); ok = (uu > 0) & (uu < 638) & (v > 0) & (v < 638); q = np.argsort(-dep[ok]); cc = np.clip(K_, 0, 1) ** 0.45 * 255
    for du in (0, 1):
        for dv in (0, 1): im[v[ok][q] + dv, uu[ok][q] + du] = cc[ok][q]
    out.append(im)
Image.fromarray(np.concatenate(out, 1)).save(p('_bust.png'))
