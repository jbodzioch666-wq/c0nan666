"""Depthcrawl AFK gear: lit glass, a flame behind it, a set stone: warm amber, brightest in the middle, that body3d's `glow` lights (fit.<piece>.glow). After finish.py, before packgear.py; finish.py run again starts over.
python flame.py outdir name '[{"where": expr, "at": [x, y, z], "r": [rx, ry, rz], "lo": [r, g, b], "hi": [r, g, b], "deep": 0.3}, ...]'
where: an expression of x y z nx ny nz (metres) and L A B (the model's own colour, Lab): the texels. at, r: the bright middle and how far it reaches along each axis (a large number: not at all); lo, hi: sRGB 0-255 at the edge and in the middle;
deep: how much of the model's own light and dark stays. These texels leave the masks (no tier's metal or dye over them) and are smooth, not metal; they alone go into <name>_glow.png (`glow` its strength): what burns at the last tier."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hdet'))
from keephead import raster
from lab import lab
o, n, W = sys.argv[1], sys.argv[2], json.loads(sys.argv[3]); p = lambda s: os.path.join(o, n + s); R = json.load(open(p('_lo.json'))); X, N, U, F = np.array(R['pos']), np.array(R['nrm']), np.array(R['uv']), np.array(R['idx']).reshape(-1, 3)
im = {k: np.asarray(Image.open(p(k + '.png')).convert('RGB')).astype(np.float32) / 255 for k in ('_col', '_mr', '_mask')}; S = im['_col'].shape[0]; G = np.asarray(Image.open(p('_col_g.png')).convert('RGB').resize((S, S))).astype(np.float64) / 255
_, T, B = raster(U, F, S, 0, 1, S, np.zeros(len(X))); have = T >= 0; f = F[T[have]]; b = B[have][..., None]; Q = (X[f] * b).sum(1); M = (N[f] * b).sum(1); L = lab(G[have].reshape(1, -1, 3)).reshape(-1, 3); near = tuple(nd.distance_transform_edt(~have, return_distances=False, return_indices=True))
V = dict(np=np, x=Q[:, 0], y=Q[:, 1], z=Q[:, 2], nx=M[:, 0], ny=M[:, 1], nz=M[:, 2], L=L[:, 0], A=L[:, 1], B=L[:, 2])
GL = np.zeros((S, S), np.float32)
for w in W:
    m = np.zeros((S, S), np.float32); m[have] = eval(w['where'], dict(V)); m = nd.median_filter(m, 5); m = nd.gaussian_filter(m[near], .8); d = np.zeros((S, S)); d[have] = np.linalg.norm((Q - w['at']) / w['r'], axis=1); t = np.exp(-d[near] ** 2)[..., None]; g = G.mean(2); g = g / np.maximum(nd.gaussian_filter(g, 12), .02)
    c = (np.array(w['lo']) * (1 - t) + np.array(w['hi']) * t) / 255 * (1 + (np.clip(g, .5, 1.6)[..., None] - 1) * w.get('deep', .3)); a = m[..., None]; im['_col'] = im['_col'] * (1 - a) + np.clip(c, 0, 1) * a; im['_mask'] *= 1 - a; im['_mr'] = im['_mr'] * (1 - a) + np.array([1, .22, 0]) * a; GL = np.maximum(GL, m * w.get('glow', 1)); print(n, 'lit texels', int((m > .5).sum()))
for k, v in im.items(): Image.fromarray((np.clip(v, 0, 1) * 255).astype(np.uint8)).save(p(k + '.png'))
Image.fromarray((np.clip(GL, 0, 1) * 255).astype(np.uint8)).save(p('_glow.png'))
