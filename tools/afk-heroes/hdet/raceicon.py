"""Depthcrawl AFK: a race icon (afk/icons/people_<id>.webp, 256 x 256) from a three-quarter picture on a pale backdrop and its cut-out: the other icons' near-black
backdrop with a warm glow, a warm light round the outline, the picture's cut sides lost in the dark.
python raceicon.py picture.png mask.png out.webp x y size   (the square crop, picture pixels; it may reach past the picture)"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage
P = Image.open(sys.argv[1]).convert('RGB'); M = Image.open(sys.argv[2]).convert('L').resize(P.size, Image.LANCZOS); x, y, s = [int(v) for v in sys.argv[4:7]]; N = 768
def crop(im, fill): c = Image.new(im.mode, (s, s), fill); c.paste(im, (-x, -y)); return np.asarray(c.resize((N, N), Image.LANCZOS)).astype(np.float32) / 255
a, m = crop(P, (0, 0, 0)), crop(M, 0); m = np.clip((ndimage.gaussian_filter(m, 1.2) - 0.55) / 0.4, 0, 1); lin = lambda c: c ** 2.2; yy, xx = np.mgrid[0:N, 0:N] / N
i = ndimage.distance_transform_edt(m < 0.98, return_distances=False, return_indices=True); a = np.where((m < 0.98)[..., None], a[i[0], i[1]], a)   # (no pale fringe)
l, r = max(0, -x) / s, min(1, (P.width - x) / s); side = np.clip((xx - l) / 0.13, 0, 1) * np.clip((r - xx) / 0.13, 0, 1); side = side * side * (3 - 2 * side); low = 1 - np.clip((yy - 0.55) / 0.2, 0, 1) * (1 - side); foot = 1 - 0.75 * np.clip((yy - 0.8) / 0.25, 0, 1)
bg = np.array([0.0012, 0.0010, 0.0008]) + np.array([0.007, 0.0038, 0.0012]) * np.exp(-((xx - 0.5) ** 2 / 0.09 + (yy - 0.45) ** 2 / 0.11))[..., None]
d = ndimage.distance_transform_edt(m > 0.5) / N; rim = np.exp(-d / 0.008) * (m > 0.5); gy, gx = np.gradient(ndimage.gaussian_filter(m, 6)); rim = ndimage.gaussian_filter(rim * np.clip(0.35 + np.abs(gx) / (np.abs(gx) + np.abs(gy) + 1e-6), 0, 1), 1.0)
c = lin(a); L = c.mean(2, keepdims=True); c = c * 0.78 * (0.72 + 0.5 * np.clip(L / 0.3, 0, 1)) + np.array([0.75, 0.42, 0.16]) * (rim * 0.85)[..., None]; k = (m * low * foot)[..., None]; out = bg * (1 - m[..., None]) + (c * k + bg * (1 - k)) * m[..., None]
Image.fromarray((np.clip(out, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).resize((256, 256), Image.LANCZOS).save(sys.argv[3], 'WEBP', quality=92, method=6)
