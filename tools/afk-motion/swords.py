"""A clip that holds a sword, as stick figures from the side (the foe to the right), the front and above, with the blade (red, its edge side yellow)
and the shield's forearm (blue), the tip's path, and the fist's and tip's speed. To choose blows and find their impact before writing a recipe for blows.py.
  python -P swords.py file.glb Clip out.png [frames=12] [--from=s --to=s]"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw
from glbanim import Glb, qrot, qconj, qmul
from sticks import BONES

def blade(g):
    """the blade's way and its edge's way in the right hand bone's frame, from the knuckles of the bind pose: out of the fist past the thumb, the edge past the knuckles"""
    r = g.rest(); p = {k: r['pos'][k][0] for k in ('hand_r', 'index_01_r', 'middle_01_r', 'pinky_01_r', 'ring_01_r')}; q = qconj(r['rot']['hand_r'][0])
    y = p['index_01_r'] - p['pinky_01_r']; y /= np.linalg.norm(y); e = (p['middle_01_r'] + p['ring_01_r']) / 2 - p['hand_r']; e -= y * e.dot(y); e /= np.linalg.norm(e)
    c = ((p['middle_01_r'] + p['ring_01_r']) / 2 - p['hand_r'])
    return qrot(q, y), qrot(q, e), qrot(q, c)

def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')]; op = {x[2:].split('=')[0]: float(x.split('=')[1]) for x in sys.argv[1:] if x.startswith('--')}
    g = Glb(a[0]); fr = g.sample(a[1], 60); nf = int(a[3]) if len(a) > 3 else 12; t = fr['t']; P = fr['pos']; R = fr['rot']['hand_r']
    y, e, c = blade(g); one = np.ones((len(t), 1)); Y = qrot(R, one * y); E = qrot(R, one * e); fist = P['hand_r'] + qrot(R, one * c) * 0.8; tip = fist + Y * 0.95
    i0 = int(op.get('from', 0) * 60); i1 = min(len(t) - 1, int(op.get('to', t[-1]) * 60)); pick = [int(round(i0 + (i1 - i0) * i / (nf - 1))) for i in range(nf)]
    W = 250; im = Image.new('RGB', (W * nf, W * 3 + 130), (24, 24, 28)); d = ImageDraw.Draw(im); views = [(2, 1, 1), (0, 1, 1), (2, 0, 1)]
    for ci, f in enumerate(pick):
        for r, (ax, ay, sg) in enumerate(views):
            ox, oy = ci * W + W // 2, r * W + (W - 25 if ay == 1 else W // 2); Q = lambda v: (ox + sg * v[ax] * 95, oy - v[ay] * 95 * (1 if ay == 1 else -1))
            d.line([(ci * W, oy), (ci * W + W, oy)], fill=(50, 50, 55)); d.line([Q(tip[k]) for k in range(i0, f + 1)] or [(0, 0)] * 2, fill=(110, 110, 60), width=1)
            for u, v in BONES:
                rt, lf = u.endswith('_r') or v.endswith('_r'), u.endswith('_l') or v.endswith('_l')
                d.line([Q(P[u][f]), Q(P[v][f])], fill=(230, 150, 130) if rt else (90, 160, 240) if lf else (220, 220, 220), width=3)
            d.line([Q(fist[f] - Y[f] * 0.12), Q(tip[f])], fill=(255, 60, 60), width=4)
            for k in (0.4, 0.6, 0.8): d.line([Q(fist[f] + Y[f] * k), Q(fist[f] + Y[f] * k + E[f] * 0.12)], fill=(250, 230, 90), width=2)
        d.text((ci * W + 4, 3), '%.2f' % t[f], fill=(255, 255, 255))
    v = np.linalg.norm(np.gradient(tip, t, axis=0), axis=1); vf = np.linalg.norm(np.gradient(fist, t, axis=0), axis=1); X = lambda i: (i - i0) / max(1, i1 - i0) * (W * nf - 1); B = W * 3 + 125
    d.line([(X(i), B - v[i] * 6) for i in range(i0, i1 + 1)], fill=(255, 90, 90)); d.line([(X(i), B - vf[i] * 12) for i in range(i0, i1 + 1)], fill=(120, 200, 120))
    k = i0 + int(np.argmax(v[i0:i1 + 1])); d.text((X(k), B - 118), 'tip %.0f m/s at %.2f' % (v[k], t[k]), fill=(255, 200, 200)); im.save(a[2]); print(a[2], '%.2f s' % t[-1], 'tip fastest', round(float(t[k]), 3))

if __name__ == '__main__': main()
