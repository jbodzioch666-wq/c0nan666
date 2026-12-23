"""python gnomehead.py pyro.js h/gnomehead.npz : the Gnome's finished head and bare neck out of the present Pyromancer's file, for keephead.py put (as keephead.py cut writes it). His hair and beard are white, so colour cannot tell them from
grey cloth: the bust is told by its place in the file (stage2 wrote the bust's triangles after the body's). It looks at the lowest point of the triangles that follow: from there on all lies over the collar."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
import keephead as k
R = k.load(sys.argv[1]); P, I = R['pos'], R['idx']; c = P[I].mean(1); low = (c[:, 1] < .8).astype(float); run = np.convolve(low, np.ones(400), 'valid'); st = int(np.where(run <= 6)[0][0]); K = (np.arange(len(I)) >= st) & (c[:, 1] > .8) & (np.abs(c[:, 0]) < .16)
at = k.weld(P); T = at[I]; n = at.max() + 1
C = R['tex']['col'] / 255.; h = C.shape[0]; q = R['uv'][I].mean(1); S = C[np.clip(((1 - q[:, 1]) * h).astype(int), 0, h - 1), np.clip((q[:, 0] * h).astype(int), 0, h - 1)]; red = (S[:, 0] > S[:, 1] * 2.1) & (S.max(1) < .5); dark = S.max(1) < .16
K &= ~((red | dark) & (c[:, 1] < .9))
e = np.r_[T[K][:, :2], T[K][:, 1:], T[K][:, [2, 0]]]; _, lb = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), False); sz = np.bincount(lb[T[:, 0]], K); K &= sz[lb[T[:, 0]]] > 60; print('from', st, 'triangles', int(K.sum()), sorted(sz[sz > 60]))
u = np.unique(I[K]); r_ = np.full(len(P), -1); r_[u] = np.arange(len(u)); H = {a: R[a][u] for a in ('pos', 'nrm', 'tan', 'uv', 'si', 'sw', 'free')}; H['idx'] = r_[I[K]]; H['tex'] = R['tex']; D = dict(R); D['idx'] = I[~K]
ar = lambda i: (lambda p, q: np.abs(p[:, 0] * q[:, 1] - p[:, 1] * q[:, 0]).sum() / 2)(R['uv'][i[:, 1]] - R['uv'][i[:, 0]], R['uv'][i[:, 2]] - R['uv'][i[:, 0]]); print('share', ar(I[K]).round(3), ar(I[~K]).round(3))
t = np.zeros((h, h), bool)   # (the old collar's red had run onto the nape: skin again)
from PIL import ImageDraw
im = Image.new('1', (h, h)); d = ImageDraw.Draw(im); low_ = K & (c[:, 1] < .915) & (c[:, 2] < .02); [d.polygon([(x * h, (1 - y) * h) for x, y in R['uv'][i]], fill=1) for i in I[low_]]; t = np.asarray(im)
A = R['tex']['col'].astype(float); r, g, b = A[..., 0], A[..., 1], A[..., 2]; bad = t & (b > g * .98) & (r > g * 1.12); ok = t & (r > g * 1.15) & (g > b * 1.05) & (r > 120); tone = np.median(A[ok], 0); lum = A.mean(-1); from_ = np.median(lum[bad]) if bad.any() else 1
from scipy import ndimage
w = ndimage.gaussian_filter((ndimage.binary_dilation(bad, iterations=3) & t).astype(float), 1.5)[..., None] * t[..., None]; R['tex']['col'] = np.clip(A * (1 - w) + w * tone * np.clip(lum / from_, .85, 1.12)[..., None], 0, 255).astype(np.uint8); H['tex'] = R['tex']; print('nape texels', int(bad.sum()), tone)
Image.fromarray(np.concatenate([np.concatenate([k.shade(X, y, .95, .34, 640) for y in (0, .8, 1.57, np.pi)], 1) for X in (H, D)])).save(os.path.splitext(sys.argv[2])[0] + '.jpg', quality=92)
np.savez_compressed(sys.argv[2], **{a: v for a, v in H.items() if a != 'tex'}, hosts=R['hosts'], joints=json.dumps(R['joints']), col=R['tex']['col'], tnrm=R['tex']['nrm'], tmr=R['tex'].get('mr', np.zeros((4, 4, 3), np.uint8)), bpos=P, bidx=I[~K])
