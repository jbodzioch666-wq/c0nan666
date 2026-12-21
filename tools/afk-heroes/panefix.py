"""Depthcrawl AFK hero gear: a lantern's glass panes (2026-12-21). TRELLIS bakes clear glass as the backdrop behind it: flat white
texels that the metal test also took for steel. They become warm lit glass (amber, a little darker toward the island edges) with no
metal and a low roughness, so body3d's `glow` lights them. Run after gear.py, before packgear.py; keeps <name>_col_orig.png and
<name>_mr_orig.png and can be run again.
  python panefix.py outdir name [--lmin 0.78] [--smax 0.12] [--col 1.0,0.78,0.42]"""
import os, argparse
import numpy as np
from PIL import Image
from scipy import ndimage

ap = argparse.ArgumentParser(); ap.add_argument('outd'); ap.add_argument('name')
ap.add_argument('--lmin', type=float, default=0.78, help='the least brightness of a pane texel (0..1)')
ap.add_argument('--smax', type=float, default=0.12, help='the most saturation of a pane texel')
ap.add_argument('--col', default='1.0,0.78,0.42', help='the lit glass colour (sRGB 0..1)')
ap.add_argument('--dry', action='store_true')
a = ap.parse_args()
pc, pm = os.path.join(a.outd, a.name + '_col.png'), os.path.join(a.outd, a.name + '_mr.png')
oc, om = pc.replace('_col.png', '_col_orig.png'), pm.replace('_mr.png', '_mr_orig.png')
if not os.path.exists(oc): Image.open(pc).save(oc)
if not os.path.exists(om): Image.open(pm).save(om)
C = np.asarray(Image.open(oc).convert('RGB')).astype(np.float32) / 255
M = np.asarray(Image.open(om).convert('RGB')).astype(np.float32) / 255
mx, mn = C.max(2), C.min(2); sat = (mx - mn) / np.maximum(mx, 1e-4)
pane = (mn > a.lmin) & (sat < a.smax)
pane = ndimage.binary_opening(pane, iterations=1)
# (brighter in a pane's middle: the flame behind the glass; the distance in texels to the pane's edge, eased)
dist = ndimage.distance_transform_edt(pane); k = np.clip(dist / 6.0, 0, 1)
col = np.array([float(x) for x in a.col.split(',')], np.float32)
glass = col[None, None, :] * (0.72 + 0.28 * k)[..., None]
C2 = np.where(pane[..., None], glass, C)
M2 = M.copy(); M2[pane, 2] = 0.0; M2[pane, 1] = 0.25   # (no metal, glossy)
print('pane texels', int(pane.sum()), 'of', pane.size, '(%.1f%%)' % (100.0 * pane.mean()))
if not a.dry:
    Image.fromarray((np.clip(C2, 0, 1) * 255 + 0.5).astype(np.uint8)).save(pc)
    Image.fromarray((np.clip(M2, 0, 1) * 255 + 0.5).astype(np.uint8)).save(pm)
