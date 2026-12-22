"""Depthcrawl AFK heroes: a profile FLUX painted over headview.py's render made ready for register.py (art round 3).
python sidepic.py render.png painted.png out_s.png [low high]: its broad light and colour brought to the render's (the front and back pictures' tone, blurred
wide so none of the render's patches come through; the gain kept within low..high), its cut-out the render's own outline."""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import s2l, l2s
r, p, o = sys.argv[1:4]; lo, hi = [float(x) for x in sys.argv[4:6]] if len(sys.argv) > 5 else (0.75, 1.4)
A, B = [s2l(np.asarray(Image.open(f).convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(np.float64) / 255) for f in (r, p)]; M = np.asarray(Image.open(os.path.splitext(r)[0] + 'm.png').convert('L')) > 127
m = ndimage.binary_erosion(M, iterations=6).astype(float); g = ndimage.gaussian_filter(m, 45); bl = lambda X: np.stack([ndimage.gaussian_filter(X[..., i] * m, 45) for i in range(3)], -1) / np.maximum(g, 1e-3)[..., None]
G = np.clip((bl(A) + 0.01) / (bl(B) + 0.01), lo, hi); i = ndimage.distance_transform_edt(~M, return_distances=False, return_indices=True); G = G[i[0], i[1]]
Image.fromarray((np.clip(l2s(B * G), 0, 1) * 255 + 0.5).astype(np.uint8)).save(o); Image.fromarray((M * 255).astype(np.uint8)).save(os.path.splitext(o)[0] + 'm.png'); print(o, 'gain', G[M].mean(0).round(2))
