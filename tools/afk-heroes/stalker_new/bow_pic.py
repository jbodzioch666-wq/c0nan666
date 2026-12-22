"""Depthcrawl AFK, the Stalker's bow and arrow out of the user's gear sheet: python bow_pic.py workdir  (in/bow1.png, in/bow_grip.png, in/arrow.png: crops of the sheet)
The bow without its string (TRELLIS made a rod of it), its grip and brass plates from the sheet's own close-up; the arrow with its shaft shortened
(a model has a fixed number of cells along its longest side: gear.py's `shape` draws the shaft out again). r/bow.png, r/arrow.png (square, for TRELLIS), r/bow_full.png (for the paint)."""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as N
from scipy.optimize import minimize
os.chdir(sys.argv[1]); rd = lambda f: np.asarray(Image.open(f).convert('RGB')).astype(np.float32); K = 2
a = rd('in/bow1.png'); bg = np.median(a[:30].reshape(-1, 3), 0); y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]]
lim = np.interp(np.minimum(y, 1988 - y), [180, 240], [349, 326]); s = (x > lim) & (np.minimum(y, 1988 - y) > 180); a[N.binary_dilation(s, iterations=1)] = bg
g = rd('in/bow_grip.png'); gm = np.abs(g - bg).max(2) > 18; am = np.abs(a - bg).max(2) > 18; gs = N.gaussian_filter(g, (3, 3, 0))[::6, ::6]; gmm = gm[::6, ::6].astype(float); gy, gx = np.mgrid[0:gs.shape[0], 0:gs.shape[1]] * 6.0
sel = (gy > 60) & (gy < 1390); A = N.gaussian_filter(a, (2, 2, 0)); AM = N.gaussian_filter(am.astype(float), 2)
def cost(q, full=False):
    k, tx, ty = q; at = [gy * k + ty, gx * k + tx]; c = np.stack([N.map_coordinates(A[..., i], at, order=1, mode='nearest') for i in range(3)], -1); m = N.map_coordinates(AM, at, order=1); return (np.abs(c - gs).mean(2)[sel].mean() / 60 + np.abs(m - gmm)[sel].mean())
best = min((minimize(cost, [k, tx, ty], method='Nelder-Mead', options={'xatol': 1e-3, 'fatol': 1e-5}) for k in (0.42, 0.47, 0.52) for tx in (20, 40) for ty in (600, 660, 720)), key=lambda r: r.fun); k, tx, ty = best.x; print('grip at', best.x.round(3), 'cost', round(best.fun, 4))
F = np.asarray(Image.fromarray(a.clip(0, 255).astype(np.uint8)).resize((a.shape[1] * K, a.shape[0] * K), Image.LANCZOS)).astype(np.float32); Y, X = np.mgrid[0:F.shape[0], 0:F.shape[1]].astype(np.float32); v, u = ((Y + .5) / K - .5 - ty) / k, ((X + .5) / K - .5 - tx) / k
G = np.stack([N.map_coordinates(g[..., i], [v, u], order=1, mode='nearest') for i in range(3)], -1); w = np.clip((v - 60) / 90, 0, 1) * np.clip((1390 - v) / 90, 0, 1) * (u > 0) * (u < g.shape[1] - 1); F = F * (1 - w[..., None]) + G * w[..., None]
def square(F, f, pad=1.06):
    n = int(max(F.shape[:2]) * pad); o = np.ones((n, n, 3), np.float32) * bg; t, l = (n - F.shape[0]) // 2, (n - F.shape[1]) // 2; o[t:t + F.shape[0], l:l + F.shape[1]] = F; Image.fromarray(o.clip(0, 255).astype(np.uint8)).resize((1536, 1536), Image.LANCZOS).save(f)
Image.fromarray(F.clip(0, 255).astype(np.uint8)).save('r/bow_full.png'); square(F, 'r/bow.png')
b = rd('in/arrow.png'); y0, y1 = 420, 1060   # (the plain shaft)
c = np.concatenate([b[:y0], b[y0:y0 + 90], b[y1:]], 0); Image.fromarray(b.astype(np.uint8)).save('r/arrow_full.png'); square(c, 'r/arrow.png'); print('arrow', b.shape, '->', c.shape)
