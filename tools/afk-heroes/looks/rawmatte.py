"""python rawmatte.py picture.png raw180.png out.png : the cut-out of a picture FLUX painted over rawview.py's render, without matte.py's ComfyUI: what differs from the plain backdrop, inside the render's own outline a little widened, and all that lies well within that outline (30 px: FLUX shifts the figure by up to 15, a stripe of backdrop ran down one side of the clothes)."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
a, r = [np.asarray(Image.open(f).convert('RGB')).astype(float) / 255 for f in sys.argv[1:3]]; H, W = a.shape[:2]; m = np.abs(r - .8).max(2) > .02; m = nd.binary_fill_holes(nd.binary_closing(m, iterations=2)) & (nd.binary_dilation(m, iterations=3))
y, x = np.mgrid[0:H, 0:W] / float(H); F = np.stack([x, y, x * x, y * y, x * y, np.ones((H, W))], 2); far = ~nd.binary_dilation(m, iterations=40); bg = F @ np.linalg.lstsq(F[far][::7], a[far][::7], rcond=None)[0]; d = np.abs(a - bg).max(2); t = max(.05, np.percentile(d[far], 99) * 1.2)
o = (d > t) & nd.binary_dilation(m, iterations=14) | nd.binary_erosion(m, iterations=30); o = nd.binary_opening(nd.binary_closing(o, iterations=2), iterations=2); l, n = nd.label(o); s = nd.sum(o, l, range(1, n + 1)); o = np.isin(l, 1 + np.where(s > .01 * s.max())[0])
h, n = nd.label(~o); s = nd.sum(~o, h, range(1, n + 1)); dp = nd.mean(nd.binary_erosion(m, iterations=16), h, range(1, n + 1)); o |= np.isin(h, 1 + np.where((s < 200) | (s < 9000) & (dp > .5))[0]); Image.fromarray((o * 255).astype(np.uint8)).save(sys.argv[3]); print(sys.argv[3], round(float(o.mean()), 3), 'raw', round(float(m.mean()), 3))
