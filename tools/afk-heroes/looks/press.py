"""python press.py outdir name '[["front", x, z, rx, rz, dome, ring], ...]' : before bust.py - a round plate TRELLIS blew up into a half ball laid down again: its outer skin put on the surface fitted to the ring round it (`ring` m wide),
`dome` m high in the middle and 3 mm at the rim."""
import sys, os, json
import numpy as np
outd, name = sys.argv[1:3]; j = lambda s: os.path.join(outd, name + s); V = np.load(j('_V.npy')).astype(np.float64)
for side, x, z, rx, rz, dome, ring in json.loads(sys.argv[3]):
    sg = -1 if side == 'front' else 1; X, Z = (V[:, 0] - x) / rx, (V[:, 2] - z) / rz; r = np.hypot(X, Z); n = r < 1 + ring / min(rx, rz) + .3; idx = np.where(n & (sg * V[:, 1] > 0.1))[0]
    g = 0.004; key = (np.round(V[idx, 0] / g).astype(int) + 500) * 2000 + np.round(V[idx, 2] / g).astype(int); u, inv = np.unique(key, return_inverse=True); f = np.full(len(u), -9.); np.maximum.at(f, inv, sg * V[idx, 1]); out = idx[sg * V[idx, 1] > f[inv] - 0.012]
    q = out[(r[out] > 1.06) & (r[out] < 1 + ring / min(rx, rz))]; B = lambda i: np.stack([np.ones(len(i)), X[i], Z[i], X[i] ** 2, Z[i] ** 2, X[i] * Z[i]], 1); w = np.ones(len(q))
    for _ in range(12): co = np.linalg.lstsq(B(q) * w[:, None], V[q, 1] * w, rcond=None)[0]; e = np.abs(B(q) @ co - V[q, 1]); w = 1 / np.maximum(e, .002) ** .5
    i = out[r[out] < 1.06]; t = np.clip(r[i], 0, 1); h = 0.003 + (dome - 0.003) * (1 - t * t); new = B(i) @ co + sg * h; k = np.clip((1.06 - r[i]) / .06, 0, 1); d = new - V[i, 1]
    inn = np.where((r < 1.0) & (sg * V[:, 1] > sg * 0) & ~np.isin(np.arange(len(V)), out))[0]; lim = B(inn) @ co - sg * 0.006; bad = sg * V[inn, 1] > sg * lim; V[inn[bad], 1] = lim[bad]
    V[i, 1] += d * k; print(side, x, z, 'points', len(i), 'moved mm', round(float(np.abs(d * k).mean()) * 1000, 1), 'most', round(float(np.abs(d * k).max()) * 1000, 1), 'under it', int(bad.sum()))
np.save(j('_V.npy'), V.astype(np.float32)); c = dict(np.load(j('_C.npz'))); c['V'] = V.astype(c['V'].dtype); np.savez(j('_C.npz'), **c)
