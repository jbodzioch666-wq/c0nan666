"""python plain.py in.png out.png x0 y0 x1 y1 : a box of a smooth plate filled from its left and right edges (an emblem taken off the breast before TRELLIS, which makes it a block standing off the plate; emblem.py puts it back, out of the picture)."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage
a = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32); x0, y0, x1, y1 = map(int, sys.argv[3:7]); t = np.linspace(0, 1, x1 - x0)[None, :, None]
L = ndimage.gaussian_filter1d(a[:, x0 - 6:x0].mean(1), 2, axis=0); R = ndimage.gaussian_filter1d(a[:, x1:x1 + 6].mean(1), 2, axis=0); b = a.copy(); b[y0:y1, x0:x1] = L[y0:y1, None] * (1 - t) + R[y0:y1, None] * t; Image.fromarray(b.astype(np.uint8)).save(sys.argv[2])
