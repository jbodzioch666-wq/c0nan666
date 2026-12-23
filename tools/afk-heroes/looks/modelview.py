"""python modelview.py outdir name : the colours a TRELLIS model is made of (after body.sh model), the commonest first: how many points, chroma r g b (linear, sum 1), brightness, heights: the numbers of matmap.py's `model`."""
import sys, os
import numpy as np
j = lambda s: os.path.join(sys.argv[1], sys.argv[2] + s); V = np.load(j('_V.npy')); C = np.load(j('_C.npz'))['C'][:len(V), :3].astype(float); m = V[:, 2] < 1.42; V, c = V[m], C[m]; s = c.sum(1); ch = c / np.maximum(s, 1e-3)[:, None]
q = np.round(ch[:, :2] / .03).astype(int); key = q[:, 0] * 10000 + q[:, 1] * 10 + np.digitize(s / 3, [.01, .03, .08, .2, .4]); _, i, k = np.unique(key, return_inverse=True, return_counts=True)
for a in np.argsort(-k)[:24]: w = i == a; print(k[a], ch[w].mean(0).round(3), 'lum', round(float(s[w].mean() / 3), 3), 'height', np.percentile(V[w][:, 2], [5, 50, 95]).round(2))
