"""python shortray.py in.png out.png factor half_width '[[pivot x, y, tip x, y], ...]' : spikes drawn too long, shortened in the picture: what lies past the pivot (where the spike leaves its plate) within half_width pixels of its axis is
drawn in to `factor` of its length, as broad as before (squash.py does it for upright ones); a FLUX edit "the same picture, only sharper" cleans the edges."""
import sys, json
import numpy as np
from PIL import Image
from scipy import ndimage
a = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32); f, w = float(sys.argv[3]), float(sys.argv[4]); b = a.copy(); y, x = np.mgrid[:a.shape[0], :a.shape[1]].astype(float)
for px, py, tx, ty in json.loads(sys.argv[5]):
    d = np.array([tx - px, ty - py]); L = np.hypot(*d); d /= L; t = (x - px) * d[0] + (y - py) * d[1]; s = -(x - px) * d[1] + (y - py) * d[0]; m = (t > 0) & (t < L * 1.25) & (np.abs(s) < w); q = np.minimum(t[m] / f, L * 1.1 + t[m]); k = 1 / (1 + .5 * np.clip(t[m] / (f * L), 0, 1)) ; at = [py + q * d[1] + s[m] * d[0], px + q * d[0] - s[m] * d[1]]
    b[m] = np.stack([ndimage.map_coordinates(a[..., c], at, order=1, mode='nearest') for c in range(3)], -1)
Image.fromarray(b.astype(np.uint8)).save(sys.argv[2])
