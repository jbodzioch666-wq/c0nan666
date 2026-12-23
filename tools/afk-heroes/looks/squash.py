"""python squash.py in.png out.png pivot factor x0 x1 [x0 x1 ...] : between those columns everything over the height `pivot` (pixels) is drawn down to `factor` of its height over it, the backdrop following (a spike FLUX would not shorten however it was asked);
a FLUX edit "the same picture, only sharper" cleans the edges."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage
a = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32); pv, f = float(sys.argv[3]), float(sys.argv[4]); X = [int(v) for v in sys.argv[5:]]; b = a.copy(); H, W = a.shape[:2]; y = np.arange(H, dtype=float); t = np.clip((pv - y) / 40, 0, 1); src = np.where(y < pv, pv - ((pv - y) + (1 / f - 1) * (pv - y) * t * t * (3 - 2 * t)), y); src = np.maximum(src, 0)
for x0, x1 in zip(X[::2], X[1::2]):
    yy, xx = np.meshgrid(src, np.arange(x0, x1), indexing='ij'); b[:, x0:x1] = np.stack([ndimage.map_coordinates(a[..., c], [yy, xx], order=1, mode='nearest') for c in range(3)], -1)
Image.fromarray(b.astype(np.uint8)).save(sys.argv[2])
