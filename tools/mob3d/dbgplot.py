"""Plot a rig's points by their leading bone (out/<name>_dbg.npz from frig.py): side, top and front, and the same in the hide's colours.

  python tools/mob3d/dbgplot.py <name> [out.png]
"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
name = sys.argv[1]; fp = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, 'out', name + '_dbg.png')
D = np.load(os.path.join(HERE, 'out', name + '_dbg.npz')); S, b, c = D['S'], D['b'], D['c']
PAL = [(150, 150, 150), (230, 60, 60), (240, 200, 40), (60, 120, 240), (40, 200, 220), (60, 200, 60), (200, 80, 220), (240, 140, 40), (120, 60, 30)]
W = 420; img = Image.new('RGB', (W * 3, W * 2), (30, 30, 30)); dr = ImageDraw.Draw(img)
lo, hi = S.min(0), S.max(0); sc = (W - 40) / float(np.max(hi - lo))
views = [(2, 1, -1, 'side (z right, y up)'), (2, 0, 1, 'top (z right, x down)'), (0, 1, -1, 'front (x right, y up)')]
for vi, (ua, va, vs, nm) in enumerate(views):
    depth = S[:, 0] if ua != 0 and va != 0 else S[:, 1] if va != 1 else S[:, 2]
    order = np.argsort(depth if vi != 1 else S[:, 1])
    for row in range(2):
        ox, oy = vi * W, row * W
        for i in order:
            u = ox + 20 + (S[i, ua] - lo[ua]) * sc; v = oy + (W - 20 - (S[i, va] - lo[va]) * sc if vs < 0 else 20 + (S[i, va] - lo[va]) * sc)
            col = PAL[int(b[i]) % len(PAL)] if row == 0 else tuple(int(x * 255) for x in c[i][:3])
            dr.point((u, v), fill=col); dr.point((u + 1, v), fill=col)
        dr.text((ox + 6, oy + 4), nm, fill=(255, 255, 255))
img.save(fp); print(fp)
