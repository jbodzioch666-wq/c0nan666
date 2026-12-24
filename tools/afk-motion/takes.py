"""What is in a BVH take: stick figures at even times (turned to face ahead) over the fists' height, reach and speed.
  python -P takes.py out.png file.bvh [--fps=60] [--from=s] [--to=s] [--n=14]
Row 1 from the front (its right hand red), row 2 from its right side, below: right fist (red) and left fist (blue): height over the ground,
way ahead of the hips and speed against take seconds. Read the strokes' times for a recipe off it."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw
from bvhanim import Bvh
from glbanim import qrot
from sticks import BONES

def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')]; o = dict(x[2:].split('=') for x in sys.argv[1:] if x.startswith('--'))
    g = Bvh(a[1], float(o.get('fps', 60))); fr = g.sample('', 60); t = fr['t']; P = fr['pos']; N = int(o.get('n', 14))
    t0, t1 = float(o.get('from', 0)), min(float(o.get('to', 1e9)), t[-1]); W = 110; H = 215; GW = W * N
    im = Image.new('RGB', (GW, H * 2 + 330), (24, 24, 28)); d = ImageDraw.Draw(im)
    lat = P['thigh_l'] - P['thigh_r']; yaw = np.unwrap(np.arctan2(-lat[:, 2], lat[:, 0])); sel = (t >= t0) & (t <= t1); y0 = np.median(yaw[sel])
    c, s = np.cos(-y0), np.sin(-y0); R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]); o0 = np.median(P['pelvis'][sel], 0) * np.array([1, 0, 1])
    Q = {k: (v - o0) @ R.T for k, v in P.items()}; lo = min(np.percentile(Q['ball_l'][:, 1], 2), np.percentile(Q['ball_r'][:, 1], 2))
    for k in range(N):
        f = int(np.argmin(np.abs(t - (t0 + (t1 - t0) * k / (N - 1)))))
        for r, ax, sg in ((0, 0, 1), (1, 2, 1)):
            X = lambda n: (k * W + W / 2 + sg * Q[n][f][ax] * 95, (r + 1) * H - 14 - (Q[n][f][1] - lo) * 95)
            d.line([(k * W, (r + 1) * H - 14), (k * W + W, (r + 1) * H - 14)], fill=(60, 60, 60))
            for p, q in BONES:
                if p not in Q or q not in Q: continue
                col = (230, 90, 90) if q.endswith('_r') else (90, 160, 240) if q.endswith('_l') else (220, 220, 220); d.line([X(p), X(q)], fill=col, width=3)
        d.text((k * W + 4, H * 2 - 12), '%.2f' % t[f], fill=(230, 220, 150))
    v = {s: np.linalg.norm(np.gradient(Q['hand_' + s], 1 / 60, axis=0), axis=1) for s in 'lr'}
    for r, (lab, fn, mn, mx) in enumerate((('height m', lambda s: Q['hand_' + s][:, 1] - lo, 0, 2.0), ('ahead m', lambda s: Q['hand_' + s][:, 2] - Q['pelvis'][:, 2], -0.4, 1.0), ('speed m/s', lambda s: v[s], 0, 5))):
        y1 = H * 2 + 105 * (r + 1); d.text((3, y1 - 100), lab, fill=(200, 200, 200)); d.line([(0, y1), (GW, y1)], fill=(80, 80, 80))
        for s, col in (('r', (230, 90, 90)), ('l', (90, 160, 240))):
            y = fn(s)[sel]; x = (t[sel] - t0) / (t1 - t0) * GW; d.line([(float(p), float(y1 - (min(max(q, mn), mx) - mn) / (mx - mn) * 98)) for p, q in zip(x, y)], fill=col, width=2)
    step = max(0.5, round((t1 - t0) / 28 * 2) / 2)
    for q in np.arange(np.ceil(t0 / step) * step, t1, step): x = (q - t0) / (t1 - t0) * GW; d.line([(x, H * 2), (x, H * 2 + 316)], fill=(50, 50, 56)); d.text((x + 2, H * 2 + 317), '%g' % q, fill=(160, 160, 160))
    d.text((3, 2), os.path.basename(a[1]) + ' %.1f s, hips yaw range %.0f deg, hips travel %.2f m' % (t[-1], np.degrees(np.ptp(yaw[sel])), np.linalg.norm(np.ptp(P['pelvis'][sel][:, [0, 2]], axis=0))), fill=(255, 255, 255))
    im.save(a[0])

if __name__ == '__main__': main()
