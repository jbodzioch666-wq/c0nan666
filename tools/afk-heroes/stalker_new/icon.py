"""Depthcrawl AFK: the Wood Elf's race icon out of the user's head sheet (its three-quarter view): python icon.py picture.png matte.png out.webp
The same dark warm ground, darker shoulders and amber rim light as the other people_*.webp; the face itself is the picture's, untouched but for its light."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, distance_transform_edt as D
P, M, O = sys.argv[1:4]; X, Y, S = [float(v) for v in sys.argv[4:7]] if len(sys.argv) > 6 else (-95, 170, 1534); N = 768
box = (int(X), int(Y), int(X + S), int(Y + S)); a = np.asarray(Image.open(P).convert('RGB').crop(box).resize((N, N), Image.LANCZOS)).astype(np.float32) / 255; m = np.asarray(Image.open(M).convert('L').crop(box).resize((N, N), Image.LANCZOS)).astype(np.float32) / 255
yy, xx = np.mgrid[0:N, 0:N] / N; w = Image.open(P).width; m = np.clip((m - 0.25) / 0.6, 0, 1); px = X + xx * S; m = m * np.clip((np.minimum(px, w - px) - 2) / (0.09 * w), 0, 1) ** 0.8   # (the picture is narrower than the crop: its shoulders go into the dark)
bg = np.array([15, 11, 8]) / 255 + np.exp(-(((xx - 0.5) / 0.42) ** 2 + ((yy - 0.5) / 0.45) ** 2))[..., None] * np.array([26, 16, 7]) / 255
g = a ** 2.2; L = g.mean(2, keepdims=True); g = L + (g - L) * 1.35; g = g * (np.clip(L / 0.42, 0.02, 1.4) ** 0.2); k = 0.68 * (1 - 0.62 * np.clip((yy - 0.62) / 0.38, 0, 1)) * (0.72 + 0.28 * np.exp(-(((xx - 0.56) / 0.3) ** 2 + ((yy - 0.42) / 0.34) ** 2))); g = g * k[..., None]; g = g * np.clip(0.55 + 1.6 * L ** 0.5, 0, 1.12)
# the amber light from behind: a thin band inside the outline, stronger on hair strands, both sides, less at the foot
d = np.minimum(D(np.pad(m > 0.5, 40, mode='edge'))[40:-40, 40:-40], 999); r = np.exp(-d / 3.0) * 1.5 + np.exp(-d / 14.0) * 0.12; r = r * np.clip(1.15 - yy * 0.75, 0.2, 1) * (0.45 + 2.2 * L[..., 0] ** 0.5); g = g + r[..., None] * np.array([1.0, 0.58, 0.2]) * 0.62
hal = G((m > 0.5).astype(np.float32), 16)[..., None] * np.array([1.0, 0.55, 0.2]) * 0.012
c = g * m[..., None] + (bg ** 2.2 + hal) * (1 - m[..., None]); c = np.clip(c, 0, 1) ** (1 / 2.2)
im = Image.fromarray((c * 255 + 0.5).astype(np.uint8)).resize((256, 256), Image.LANCZOS); im.save(O, 'WEBP', quality=88, method=6); im.resize((512, 512), Image.LANCZOS).save(O.replace('.webp', '_big.png')) if 'scratchpad' in O else None
