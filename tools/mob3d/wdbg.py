"""Plot a rigged kit (out/<name>.json): its points by leading bone and in its own colours from the side, the top, the front and the
back, with the wing joints (rig.wings) and, if given, a mask file's points (out/<name>_wmask.npy) in white.

  python tools/mob3d/wdbg.py <name> [out.png] [--bones 28,29,30] [--zoom x0,x1,y0,y1,z0,z1]
"""
import sys, os, colorsys
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import kitio


def draw(K, fp, hi=None, zoom=None, extra=None, Wd=620, pal=None):
    P = K.P; b = kitio.lead(K); nb = len(K.bones)
    PAL = pal or [tuple(int(255 * x) for x in colorsys.hsv_to_rgb((i * .381966) % 1, .55 + .4 * ((i * 7) % 3) / 2, .95)) for i in range(nb)]
    for i in range(nb):
        if hi is not None and i not in hi: PAL[i] = (90, 90, 90)
    m = np.ones(len(P), bool)
    if zoom is not None: m = (P[:, 0] >= zoom[0]) & (P[:, 0] <= zoom[1]) & (P[:, 1] >= zoom[2]) & (P[:, 1] <= zoom[3]) & (P[:, 2] >= zoom[4]) & (P[:, 2] <= zoom[5])
    lo, hi_ = P[m].min(0), P[m].max(0); sc = (Wd - 40) / float(np.max(hi_ - lo))
    views = [(2, 1, 1, 0, 1, 'side from +x (z right, y up)'), (2, 0, 1, 1, 1, 'top (z right, x down)'), (0, 1, 1, 2, -1, 'front (x right)'), (0, 1, -1, 2, 1, 'back (x left)')]
    img = Image.new('RGB', (Wd * len(views), Wd * 2), (30, 30, 30)); dr = ImageDraw.Draw(img)
    for vi, (ua, va, us, da, ds, nm) in enumerate(views):
        order = np.nonzero(m)[0]; order = order[np.argsort(P[order, da] * ds)]
        def uv(p, ox, oy):
            u = (p[ua] - lo[ua]) * sc if us > 0 else (hi_[ua] - p[ua]) * sc
            v = (hi_[va] - p[va]) * sc if va == 1 else (p[va] - lo[va]) * sc
            return ox + 20 + u, oy + 20 + v
        for row in range(2):
            ox, oy = vi * Wd, row * Wd
            for i in order:
                u, v = uv(P[i], ox, oy); col = PAL[int(b[i])] if row == 0 else tuple(int(x) for x in K.C[i])
                dr.rectangle((u, v, u + 1, v + 1), fill=col)
            if extra is not None and row == 0:
                for i in np.nonzero(extra & m)[0]: u, v = uv(P[i], ox, oy); dr.point((u, v), fill=(255, 255, 255))
            for w in K.rig.get('wings', []):
                pts = [uv(np.array(p), ox, oy) for p in w]; dr.line(pts, fill=(255, 255, 255), width=2)
                for k, p in enumerate(pts): dr.ellipse((p[0] - 4, p[1] - 4, p[0] + 4, p[1] + 4), outline=(255, 255, 255), fill=[(255, 0, 0), (255, 200, 0), (0, 255, 0), (0, 200, 255), (255, 0, 255)][k % 5])
            dr.text((ox + 6, oy + 4), nm, fill=(255, 255, 255))
    img.save(fp); return fp


if __name__ == '__main__':
    a = sys.argv[1:]; name = a[0]; K = kitio.load(name)
    fp = a[1] if len(a) > 1 and not a[1].startswith('--') else os.path.join(kitio.HERE, 'out', name + '_wdbg.png')
    hi = [int(x) for x in a[a.index('--bones') + 1].split(',')] if '--bones' in a else None
    zoom = [float(x) for x in a[a.index('--zoom') + 1].split(',')] if '--zoom' in a else None
    mf = os.path.join(kitio.HERE, 'out', name + '_wmask.npy'); extra = np.load(mf) if os.path.exists(mf) and '--mask' in a else None
    print(draw(K, fp, hi, zoom, extra))
