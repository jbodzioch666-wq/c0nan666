"""A raw model drawn straight from the front, for FLUX to paint over (what it paints then lies where the model has it): python view.py <workdir> <piece> -> <workdir>/trophies2/v/<file>.png
Then edit.py with that picture, and "paint": "<picture>" in picks.json: 5_fine.py lays it on what faces the front. 1024 points across, the piece's middle in the middle, its longest side 920."""
import sys, os
sys.argv, me = [sys.argv[0], sys.argv[1], '--only', '-'], sys.argv
import json, importlib.util, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); src = open(os.path.join(HERE, '5_fine.py')).read().split("os.makedirs(os.path.join(W, 'low')")[0]; __file__ = os.path.join(HERE, '5_fine.py'); exec(src)
q = json.load(open(os.path.join(HERE, 'picks.json')))['fine'][me[2]]; P, T, C = glb(os.path.join(W, 'm', q['file'] + '_trellis.glb')); P = P @ rot(q).T; C = C.clip(0, 1) ** (1 / 2.2)
r = np.random.default_rng(4); I = np.zeros((1024, 1024, 3)); D = np.full((1024, 1024), -9.); fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); vn = np.zeros_like(P); [np.add.at(vn, T[:, i], fn) for i in range(3)]; vn /= np.linalg.norm(vn, axis=1)[:, None] + 1e-12
for k in range(24):
    w = r.dirichlet([1, 1, 1], len(T)); p, n, c = (np.einsum('ijk,ij->ik', a[T], w) for a in (P, vn, C)); x, y = pixel(p, P); x, y = x.astype(int), y.astype(int); o = np.argsort(p[:, 2]); o = o[p[o, 2] > D[y[o], x[o]]]; I[y[o], x[o]] = c[o] * (.62 + .5 * np.clip(n[o] @ np.array([-.3, .5, .81]), 0, 1))[:, None]; D[y[o], x[o]] = p[o, 2]
from scipy.ndimage import maximum_filter, distance_transform_edt
back = D < maximum_filter(D, 3) - .02 * np.ptp(P[:, 2]); ix = distance_transform_edt(back & (D > -8), return_distances=False, return_indices=True); I = np.where((back & (D > -8))[..., None], I[ix[0], ix[1]], I); hole = (D < -8) & (maximum_filter(D, 3) > -8) & (np.minimum(maximum_filter(D, (1, 5), origin=(0, 2)), maximum_filter(D, (1, 5), origin=(0, -2))) > -8)   # (what shines through between the points)
ix = distance_transform_edt(hole, return_distances=False, return_indices=True); I = I[ix[0], ix[1]]; I[(D < -8) & ~hole] = .86; os.makedirs(os.path.join(W, 'v'), exist_ok=True); Image.fromarray((I.clip(0, 1) * 255).astype(np.uint8)).save(os.path.join(W, 'v', q['file'] + '.png'))
