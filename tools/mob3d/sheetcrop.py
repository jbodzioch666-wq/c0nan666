"""One view of a user's turnaround sheet (grey ground, guide lines, labels) as a clean picture for image-to-3D (RS-978).

  python sheetcrop.py <sheet.jpg> <x0,y0,x1,y1> <out.png> [--size 1024] [--w W --h H] [--tol 16] [--open 5] [--pad 0.08] [--flip] [--mask m.png]

The view's box is cut out; the ground is the sheet's own grey (the median of the box's border), and a pixel belongs to the figure when
it stands out from that grey by more than `tol` (colour distance) - or is reached from the figure without crossing the ground. The
guide lines (one or two pixels high, a little darker than the ground) are taken off by an opening with a `open` px tall upright bar,
then the mask is closed and its holes filled, pieces smaller than 0.2% of the biggest dropped, and its rim softened by a pixel. The
figure is laid on plain white (the FLUX pictures' ground), centred with `pad` of the frame free round it, at `size` (or w x h).
"""
import sys, argparse
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

ap = argparse.ArgumentParser()
ap.add_argument('sheet'); ap.add_argument('box'); ap.add_argument('out')
ap.add_argument('--size', type=int, default=1024); ap.add_argument('--w', type=int); ap.add_argument('--h', type=int)
ap.add_argument('--tol', type=float, default=16); ap.add_argument('--open', type=int, default=5)
ap.add_argument('--pad', type=float, default=0.08); ap.add_argument('--flip', action='store_true')
ap.add_argument('--mask'); ap.add_argument('--keep', type=int, default=0, help='keep only the N biggest pieces (0: by size)')
ap.add_argument('--cut', default='', help='rows to blank, y0:y1[,y0:y1] in box coordinates (a label left in the box)')
a = ap.parse_args()

im = Image.open(a.sheet).convert('RGB')
x0, y0, x1, y1 = [int(v) for v in a.box.split(',')]
A = np.asarray(im.crop((x0, y0, x1, y1))).astype(np.float32)
H, W = A.shape[:2]
# the ground: a smooth fit over the box's border (the sheet is lit a little unevenly)
bd = np.concatenate([A[:3].reshape(-1, 3), A[-3:].reshape(-1, 3), A[:, :3].reshape(-1, 3), A[:, -3:].reshape(-1, 3)])
g = np.median(bd, 0)
d = np.sqrt(((A - g) ** 2).sum(-1))
sat = A.max(-1) - A.min(-1)
m = (d > a.tol) | (sat > 14)
for s in a.cut.split(','):
    if s: r0, r1 = [int(v) for v in s.split(':')]; m[r0:r1] = False
# guide lines: thin horizontal runs; an upright opening removes them, then grow back what the figure lost (inside the raw mask)
if a.open > 1:
    mo = nd.binary_opening(m, structure=np.ones((a.open, 1), bool))
    for _ in range(3): mo = nd.binary_dilation(mo) & m
    m = mo
m = nd.binary_closing(m, structure=np.ones((5, 5), bool), iterations=1)
m = nd.binary_fill_holes(m)
lab, n = nd.label(m)
if n:
    sz = nd.sum(m, lab, range(1, n + 1))
    if a.keep: keep = 1 + np.argsort(-sz)[:a.keep]
    else: keep = 1 + np.nonzero(sz >= 0.002 * sz.max())[0]
    m = np.isin(lab, keep)
ys, xs = np.nonzero(m)
bx0, bx1, by0, by1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
alpha = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
fig = Image.fromarray(A.astype(np.uint8)).crop((bx0, by0, bx1, by1)); al = alpha.crop((bx0, by0, bx1, by1))
if a.flip: fig = fig.transpose(Image.FLIP_LEFT_RIGHT); al = al.transpose(Image.FLIP_LEFT_RIGHT)
OW, OH = (a.w or a.size), (a.h or a.size)
k = min(OW * (1 - 2 * a.pad) / fig.width, OH * (1 - 2 * a.pad) / fig.height)
fw, fh = max(1, round(fig.width * k)), max(1, round(fig.height * k))
fig = fig.resize((fw, fh), Image.LANCZOS); al = al.resize((fw, fh), Image.LANCZOS)
out = Image.new('RGB', (OW, OH), (255, 255, 255))
out.paste(fig, ((OW - fw) // 2, (OH - fh) // 2), al)
out.save(a.out)
if a.mask:
    Image.fromarray((m * 255).astype(np.uint8)).save(a.mask)
print(a.out, 'figure %dx%d px of the sheet -> %dx%d, ground %s' % (bx1 - bx0, by1 - by0, fw, fh, g.round().tolist()))
