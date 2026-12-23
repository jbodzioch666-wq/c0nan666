"""python backemblem.py front.png back.png out.png u0 v0 u1 v1 scale cu cv x0 y0 x1 y1 : the front picture's own gold emblem (box u0..v1) laid on the back picture, `scale` as big, its middle at cu, cv; what stood in x0..y1 there is painted over first (each row from its two ends)."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage
f, b = [np.asarray(Image.open(p).convert('RGB')).astype(np.float32) for p in sys.argv[1:3]]; u0, v0, u1, v1 = map(int, sys.argv[4:8]); s, cu, cv = map(float, sys.argv[8:11]); x0, y0, x1, y1 = map(int, sys.argv[11:15])
t = np.linspace(0, 1, x1 - x0)[None, :, None]; b[y0:y1, x0:x1] = b[y0:y1, x0 - 4:x0].mean(1, keepdims=True) * (1 - t) + b[y0:y1, x1:x1 + 4].mean(1, keepdims=True) * t
c = f[v0:v1, u0:u1]; mx, mn = c.max(2), c.min(2); m = ((mx - mn) / np.maximum(mx, 1) > 0.13) & (c[..., 0] > c[..., 2] + 14); m = ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=3)); lb, n = ndimage.label(m); m = lb == 1 + np.argmax(ndimage.sum(m, lb, range(1, n + 1)))
w, h = round((u1 - u0) * s), round((v1 - v0) * s); r = lambda a: np.asarray(Image.fromarray(a.astype(np.uint8)).resize((w, h), Image.LANCZOS)).astype(np.float32); a = r(ndimage.gaussian_filter(m * 255.0, 0.8))[..., None] / 255; X, Y = round(cu - w / 2), round(cv - h / 2); sh = np.zeros(b.shape[:2], np.float32); sh[Y:Y + h, X:X + w] = a[..., 0]; b *= 1 - 0.35 * (ndimage.gaussian_filter(np.roll(sh, 2, 0), 3) * (1 - sh))[..., None]
b[Y:Y + h, X:X + w] = b[Y:Y + h, X:X + w] * (1 - a) + r(c) * a; Image.fromarray(b.clip(0, 255).astype(np.uint8)).save(sys.argv[3])
