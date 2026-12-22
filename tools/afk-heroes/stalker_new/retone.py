"""python retone.py sharpened.png sheet_crop.png out.png [sigma of the figure's height, 0.012] [gloss 0..1] [bbox] [on=other.png]
A FLUX-sharpened picture given the user's own colours back: its broad colour and light (blurred by sigma) are the sheet's, only its fine detail stays.
gloss: highlights brighter than their surroundings brought down by this share. Pictures of different framing (`bbox`) are laid together by their figures' boxes.
on: the same correction laid on another picture of the same framing (the one without her hair)."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as N
F, S, O = sys.argv[1:4]; sg = float(sys.argv[4]) if len(sys.argv) > 4 else 0.012; gl = float(sys.argv[5]) if len(sys.argv) > 5 else 0; rd = lambda f: np.asarray(Image.open(f).convert('RGB')).astype(np.float32) / 255
def mask(a):   # (the backdrop: a smooth surface fitted to the picture's border)
    h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w]; y = y / h - .5; x = x / w - .5; b = np.zeros((h, w), bool); q = max(4, w // 40); b[:q] = b[:, :q] = b[:, -q:] = True; B = lambda y, x: np.stack([np.ones_like(x), x, y, x * x, y * y, x * y], -1); c = np.linalg.lstsq(B(y[b], x[b])[::7], a[b][::7], rcond=None)[0]
    m = np.abs(a - B(y, x) @ c).max(2) > 0.085; m = N.binary_opening(m, iterations=2); l, n = N.label(m); s = N.sum(m, l, range(1, n + 1)); return N.binary_fill_holes(np.isin(l, 1 + np.where(s > 0.05 * s.max())[0]))
import os
def cut(p, a): m = os.path.splitext(p)[0] + 'm.png'; return np.asarray(Image.open(m).convert('L').resize((a.shape[1], a.shape[0]))) > 127 if os.path.exists(m) else mask(a)   # (matte.py's cut-out where there is one)
f, s = rd(F), rd(S); mf = cut(F, f); h, w = f.shape[:2]; y, x = np.mgrid[0:h, 0:w].astype(np.float32)
if 'bbox' in sys.argv:
    ms = cut(S, s); bb = lambda m: (np.where(m.any(0))[0][[0, -1]], np.where(m.any(1))[0][[0, -1]]); (fx, fy), (sx, sy) = bb(mf), bb(ms); u = (x - fx[0]) / (fx[1] - fx[0]) * (sx[1] - sx[0]) + sx[0]; v = (y - fy[0]) / (fy[1] - fy[0]) * (sy[1] - sy[0]) + sy[0]; print('boxes', fx, fy, sx, sy)
else: u, v = x * s.shape[1] / w, y * s.shape[0] / h; ms = N.zoom(mf.astype(np.uint8), (s.shape[0] / h, s.shape[1] / w), order=0) > 0
r = np.stack([N.map_coordinates(s[..., i], [v, u], order=1, mode='nearest') for i in range(3)], -1); mr = N.map_coordinates(ms.astype(np.float32), [v, u], order=1) > 0.5; m = (N.binary_erosion(mf & mr, iterations=2)).astype(np.float32); g = sg * np.ptp(np.where(mf.any(1))[0]); L = lambda c: c ** 2.2; bl = lambda c: np.stack([N.gaussian_filter(c[..., i] * m, g) for i in range(3)], -1) / np.maximum(N.gaussian_filter(m, g), 1e-3)[..., None]
G = np.clip((bl(L(r)) + 0.004) / (bl(L(f)) + 0.004), 0.3, 3); ix = N.distance_transform_edt(m < 0.5, return_distances=False, return_indices=True); G = G[ix[0], ix[1]]
for q in sys.argv:
    if q.startswith('on='): f = np.asarray(Image.open(q[3:]).convert('RGB').resize((w, h), Image.LANCZOS)).astype(np.float32) / 255; mf = cut(q[3:], f)
c = L(f) * G
if gl: Lm = c.mean(2); b = bl(np.repeat(Lm[..., None], 3, 2))[..., 0]; t = np.maximum(Lm / np.maximum(b, 1e-3) - 1.25, 0); c = c / (1 + gl * t)[..., None]
o = np.where(N.binary_dilation(mf, iterations=3)[..., None], c.clip(0, 1) ** (1 / 2.2), f); Image.fromarray((o * 255 + .5).astype(np.uint8)).save(O); print(O, 'gain', G[mf].mean(0).round(2))
