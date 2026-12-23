"""Flat faces shaded as slightly domed ones: python crown.py outdir name '[[expr, [cx, cy, cz], k], ...]'  (after finish.py, before packgear.py; run finish.py again before running it twice)
A hammer's or a shield's flat face mirrors one spot of a fight scene and is black or white as a whole; its normals leaned outward from the point c by k radians a metre catch
the sky somewhere on every face. expr: which points (x y z, nx ny nz, r = distance from the up axis)."""
import sys, os, json
import numpy as np
o, n, L = sys.argv[1], sys.argv[2], json.loads(sys.argv[3]); f = os.path.join(o, n + '_lo.json'); R = json.load(open(f)); X, N = np.array(R['pos']), np.array(R['nrm']); N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
for ex, c, k in L:
    w = np.broadcast_to(np.asarray(eval(ex, {'np': np, 'x': X[:, 0], 'y': X[:, 1], 'z': X[:, 2], 'nx': N[:, 0], 'ny': N[:, 1], 'nz': N[:, 2], 'r': np.hypot(X[:, 0], X[:, 2])}), float), len(X))[:, None]
    d = X - np.array(c); d = d - (d * N).sum(1)[:, None] * N; l = np.linalg.norm(d, axis=1)[:, None]; N = N + w * d / np.maximum(l, 1e-6) * np.tan(np.minimum(l * k, 0.6)); N /= np.linalg.norm(N, axis=1)[:, None]
R['nrm'] = N.tolist(); json.dump(R, open(f, 'w')); print(n, 'crowned')
