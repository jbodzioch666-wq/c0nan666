"""python napefix.py head.npz '{...}' : the nape of a head cut by keephead.py that no picture ever saw (dark or greenish blotches; a hood lay on it) given the skin's own colour, once (the first colours stay beside it as `col0`).
json: y [from, to, fade] (full skin under `from`, the head's own colours over `to`), z (only behind this), from [x0, y0, z0, x1, y1, z1] (|x|: where the good skin is read), shade (its brightness against that skin), keep (share of the texel's own light and dark)."""
import sys, json
import numpy as np
from PIL import Image
from scipy import ndimage
from keephead import raster, shade
f, O = sys.argv[1], json.loads(sys.argv[2]); H = dict(np.load(f)); H.setdefault('col0', H['col']); C = H['col0'].astype(np.float32) / 255; S = C.shape[0]; P, I, UV = H['pos'], H['idx'], H['uv']
_, T, B = raster(UV, I, S, 0, 1, S, np.zeros(len(P))); M = T >= 0; Q = np.zeros((S, S, 3)); Q[M] = (P[I[T[M]]] * B[M][..., None]).sum(1); x, y, z = Q[..., 0], Q[..., 1], Q[..., 2]
b = O['from']; s = M & (np.abs(x) > b[0]) & (np.abs(x) < b[3]) & (y > b[1]) & (y < b[4]) & (z > b[2]) & (z < b[5]); skin = np.median(C[s], 0) * O.get('shade', .9); y0, y1 = O['y'][:2]; zf = O.get('z', .02)
w = np.clip((y1 - y) / (y1 - y0), 0, 1) * np.clip((zf - z) / .025, 0, 1) * M; rng = np.random.default_rng(3); fine = ndimage.gaussian_filter(rng.standard_normal((S, S)), 1.2); fine = 1 + fine / fine.std() * .035; L = C.mean(-1); lo = ndimage.gaussian_filter(L * M, 3) / np.maximum(ndimage.gaussian_filter(M.astype(float), 3), 1e-3); own = np.clip(L / np.maximum(lo, .02), .7, 1.3)
new = skin * (fine * own ** O.get('keep', .5))[..., None]; C = C * (1 - w[..., None]) + new * w[..., None]; near = ndimage.distance_transform_edt(~M, return_distances=False, return_indices=True); d = ndimage.distance_transform_edt(~M); r = (d > 0) & (d < 6); C[r] = C[near[0][r], near[1][r]]
H['col'] = np.clip(C * 255 + .5, 0, 255).astype(np.uint8); np.savez_compressed(f, **H); print('nape texels', int((w > .02).sum()), 'skin', (skin * 255).round())
R = {'pos': P, 'idx': I, 'uv': UV, 'nrm': H['nrm'], 'tex': {'col': H['col']}}; Image.fromarray(np.concatenate([shade(R, a, 1.56, .36, 500) for a in (np.pi, 2.3, 1.57, -1.57, 0)], 1)).save(f[:-4] + '_nape.jpg', quality=92)
