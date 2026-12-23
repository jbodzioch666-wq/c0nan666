"""An emblem on a shield's picture made larger: python bigger.py in.png out.png x0 y0 x1 y1 (its box, shares) scale cx cy (where its middle goes, shares) [b lo hi]
Cut out by its gold (Lab), enlarged, laid over the old one with a soft shadow; FLUX then draws the picture sharp again (gear.sh)."""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hdet'))
from lab import lab
im = Image.open(sys.argv[1]).convert('RGB'); W, H = im.size; x0, y0, x1, y1, k, cx, cy = map(float, sys.argv[3:10]); A = np.asarray(im).astype(np.float64) / 255; box = [int(x0 * W), int(y0 * H), int(x1 * W), int(y1 * H)]
L = lab(A); g = nd.gaussian_filter(L[..., 2], 1) > 9; g = nd.binary_closing(g, iterations=3); m = np.zeros((H, W), bool); m[box[1]:box[3], box[0]:box[2]] = g[box[1]:box[3], box[0]:box[2]]; l, n = nd.label(m); m = l == 1 + np.argmax(nd.sum(m, l, range(1, n + 1))); m = nd.binary_fill_holes(m) if len(sys.argv) > 10 else m
if '--clear' in sys.argv:   # (the old emblem painted out first: columns filled from over and under it)
    d = nd.binary_dilation(m, iterations=9)
    for x in range(W):
        r = np.where(d[:, x])[0]
        if len(r): t = np.linspace(0, 1, r[-1] - r[0] + 1)[:, None]; A[r[0]:r[-1] + 1, x] = A[max(r[0] - 6, 0), x] * (1 - t) + A[min(r[-1] + 6, H - 1), x] * t
a = nd.gaussian_filter(m.astype(float), 0.8)[..., None]; r = np.where(m); by, bx = (r[0].min() + r[0].max()) / 2, (r[1].min() + r[1].max()) / 2; P = np.asarray(im).astype(np.float64) / 255; yy, xx = np.mgrid[0:H, 0:W]; sy, sx = (yy - cy * H) / k + by, (xx - cx * W) / k + bx
a2 = nd.map_coordinates(a[..., 0], [sy, sx], order=1)[..., None]; c2 = np.stack([nd.map_coordinates(P[..., i], [sy, sx], order=3, mode='nearest') for i in range(3)], -1); sh = nd.shift(nd.gaussian_filter(a2[..., 0], 7), (5, 3))[..., None] * 0.6; A = A * (1 - sh); A = A * (1 - a2) + c2 * a2; Image.fromarray((np.clip(A, 0, 1) * 255).astype(np.uint8)).save(sys.argv[2])
