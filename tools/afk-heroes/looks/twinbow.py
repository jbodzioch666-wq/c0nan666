"""A bow's picture with both limbs alike and slender: the upper half laid mirrored below the grip, every row drawn in about the limb's middle line.
  python twinbow.py in.png out.png [grip row, else the picture's middle] [width at the outer half, 0.6] [at the tines, 0.8] [tines begin: share of the half length, 0.86]"""
import sys, numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter1d, label
a = sys.argv[1:]; I = np.asarray(Image.open(a[0]).convert('RGB')).astype(float); H, W = I.shape[:2]; q, t, e = [float(x) if len(a) > k else d for k, x, d in ((3, (a + [0] * 9)[3], .6), (4, (a + [0] * 9)[4], .8), (5, (a + [0] * 9)[5], .86))]
bg = np.median(np.r_[I[:, :40].reshape(-1, 3), I[:, -40:].reshape(-1, 3)], 0); d = np.abs(I - np.median(I[:, :60], 1)[:, None]).max(2); m = d > 26; lb, n = label(m); m = lb == 1 + np.argmax([(lb == k + 1).sum() for k in range(n)])
rows = np.nonzero(m.any(1))[0]; top = rows[0]; g = int(a[2]) if len(a) > 2 and int(a[2]) else (rows[0] + rows[-1]) // 2
y = np.arange(top, g + 1); c = np.array([np.nonzero(m[r])[0][[0, -1]].mean() if m[r].any() else np.nan for r in y]); c = np.interp(y, y[~np.isnan(c)], c[~np.isnan(c)]); c = gaussian_filter1d(c, 6)
u = (g - y) / (g - top); f = np.interp(u, [0, .14, .5, e - .08, e, 1], [1, 1, q + .12, q, t, t]); out = np.tile(np.median(I[:, :60], (0, 1)), (H, W, 1)).astype(float); X = np.arange(W); L = g - top
mm = np.asarray(m, float)
for k, r in enumerate(y):
    src = c[k] + (X - c[k]) / f[k]; row = np.stack([map_coordinates(I[r, :, j], [src], order=1, mode='nearest') for j in range(3)], 1); al = np.clip(map_coordinates(gaussian_filter1d(np.maximum(mm[r], 0), .8), [src], order=1) * 1.6 - .2, 0, 1)[:, None]
    for rr in (r - g + H // 2, H // 2 + g - r):
        if 0 <= rr < H: out[rr] = row * al + out[rr] * (1 - al)
Image.fromarray(out.clip(0, 255).astype(np.uint8)).save(a[1]); w = [int(m[r].sum() * f[k]) for k, r in enumerate(y)]; print('half', L, 'widths from the tip', w[::max(1, L // 12)])
