"""Depthcrawl AFK hero gear: a lantern's glass panes (2026-12-21). TRELLIS bakes clear glass as the backdrop behind it: flat white
texels that the metal test also took for steel. They become warm lit glass (amber, a little darker toward the island edges) with no
metal and a low roughness, so body3d's `glow` lights them. Run after gear.py, before packgear.py; keeps <name>_col_orig.png and
<name>_mr_orig.png and can be run again.
  python panefix.py outdir name [--lmin 0.78] [--smax 0.12] [--col 1.0,0.84,0.5] [--edge 0.72,0.36,0.1] [--soft 30]"""
import os, argparse
import numpy as np
from PIL import Image
from scipy import ndimage

ap = argparse.ArgumentParser(); ap.add_argument('outd'); ap.add_argument('name')
ap.add_argument('--lmin', type=float, default=0.78, help='the least brightness of a pane texel (0..1)')
ap.add_argument('--smax', type=float, default=0.12, help='the most saturation of a pane texel')
ap.add_argument('--col', default='1.0,0.84,0.5', help='the lit glass colour in a pane\'s middle, before the flame (sRGB 0..1)')
ap.add_argument('--edge', default='0.72,0.36,0.1', help='and by its frame')
ap.add_argument('--soft', type=float, default=30, help='texels from the frame to the middle colour')
ap.add_argument('--dim', type=float, default=1.0, help='other bright texels (a wooden grip) brought down by this, so the glow leaves them dark')
ap.add_argument('--grow', type=int, default=0, help='texels a pane reaches out over its pale rim')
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
if a.grow: pane |= ndimage.binary_dilation(pane, iterations=a.grow) & (mx > 0.42) & (sat < 0.3)
# (brighter in a pane's middle: the flame behind the glass; the distance in texels to the pane's edge, eased)
dist = ndimage.distance_transform_edt(pane); k = np.clip(dist / a.soft, 0, 1); k = k * k * (3 - 2 * k)
col, edge = [np.array([float(x) for x in c.split(',')], np.float32) for c in (a.col, a.edge)]
glass = edge + (col - edge) * k[..., None]
C2 = np.where(pane[..., None], glass, np.where(((mx > 0.5) & ~pane)[..., None], C * a.dim, C))
M2 = M.copy(); M2[pane, 2] = 0.0; M2[pane, 1] = 0.25   # (no metal, glossy)
print('pane texels', int(pane.sum()), 'of', pane.size, '(%.1f%%)' % (100.0 * pane.mean()))
if not a.dry:
    Image.fromarray((np.clip(C2, 0, 1) * 255 + 0.5).astype(np.uint8)).save(pc)
    Image.fromarray((np.clip(M2, 0, 1) * 255 + 0.5).astype(np.uint8)).save(pm)
