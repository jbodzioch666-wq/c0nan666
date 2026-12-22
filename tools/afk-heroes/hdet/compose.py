"""Depthcrawl AFK heroes: the Wood Elf's, Tiefling's, Dwarf's and Human's pictures put together (art round 3; hdet/README in gear_prompts.md).
python compose.py workdir front|back [body ...]   (in workdir: o/ the older front pictures, r/ the results; the FLUX pictures from ~/Tools/comfy-gen/out)
front: r/<body>_f.png, 2688x4032: the body's picture with its race's one sharpened head laid on it (the head found by the best scale and
shift of its fine detail, only the face's ellipse blended, its light brought to the picture's), a Tiefling's skin brought to one hue.
back: r/<body>_b.png: the picture from behind at that size, the Tiefling's skin the same hue."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import lab, rgb, s2l, l2s
W = sys.argv[1]; O = os.path.join(os.path.expanduser('~'), 'Tools', 'comfy-gen', 'out', ''); w = lambda f: os.path.join(W, f)
P = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pictures.json')))
rd = lambda f, s=None: np.asarray((lambda im: im.resize(s, Image.LANCZOS) if s else im)(Image.open(f if os.path.exists(f) else O + f + '.png').convert('RGB'))).astype(np.float32) / 255
sv = lambda F, f: Image.fromarray((np.clip(F, 0, 1) * 255 + 0.5).astype(np.uint8)).save(w(f))
hp = lambda a: (lambda g: ndimage.gaussian_filter(g, 3) - ndimage.gaussian_filter(g, 30))(a.mean(2))
def place(c, H, scales):   # the head picture H (s x s) on the crop c: the scale and shift whose fine detail agrees best
    s = c.shape[0]; A = hp(c); A = A * (np.hypot(*(np.mgrid[0:s, 0:s] - s / 2)) < s * 0.42); best = None
    for k in scales:
        n = int(round(s * k)); h = np.asarray(Image.fromarray((H * 255).astype(np.uint8)).resize((n, n), Image.LANCZOS)).astype(np.float32) / 255; q = np.zeros((s, s, 3), np.float32); o = (s - n) // 2
        a0, b0 = max(o, 0), max(-o, 0); m = min(s, n); q[a0:a0 + m, a0:a0 + m] = h[b0:b0 + m, b0:b0 + m]; B = hp(q); yy, xx = np.mgrid[0:s, 0:s]; B = B * (np.hypot(yy - s / 2, xx - s / 2) < s * 0.40)
        X = np.fft.ifft2(np.fft.fft2(A) * np.conj(np.fft.fft2(B))).real / np.sqrt((B ** 2).sum()); dy, dx = np.unravel_index(X.argmax(), X.shape); v = X.max()
        dy, dx = [int(d - s if d > s // 2 else d) for d in (dy, dx)]
        if best is None or v > best[0]: best = (v, k, dy, dx, q)
    v, k, dy, dx, q = best; print('  scale %.3f shift %d %d of %d' % (k, dx, dy, s)); return ndimage.shift(q, (dy, dx, 0), order=0, mode='nearest'), k, dy, dx
def hue(F, m, tgt, gain=1.0, flat=1.0, L0=45.0):   # these pixels given one hue (Lab a, b at L 60), their lightness kept or brought down
    L = lab(F); l = L0 + (L[..., 0] * gain - L0) * flat; m = m[..., None]; ab = np.array(tgt) * np.clip(l[..., None] / 60, 0.3, 1.15); N = np.concatenate([l[..., None], ab], -1); return rgb(L * (1 - m) + N * m).astype(np.float32)
soft = lambda b, s=2: np.clip(ndimage.gaussian_filter(b.astype(np.float32), s), 0, 1)
def tskin(F, sk):   # the Tiefling's skin: red over a threshold, not the violet wool (its b is under 0) nor the brown leather (boxes)
    L = lab(F); h, wd = L.shape[:2]; m = np.zeros((h, wd), bool)
    for x0, y0, x1, y1, amin, bmin, lmin, r in sk['boxes']:
        q = L[y0:y1, x0:x1]; m[y0:y1, x0:x1] |= (q[..., 1] > amin) & (q[..., 2] > bmin) & (q[..., 0] > lmin) & (q[..., 1] > r * q[..., 2])
    m = ndimage.binary_closing(ndimage.binary_opening(m, iterations=2), iterations=6); m = ndimage.binary_fill_holes(m); return hue(F, soft(m, 2.5), sk['ab'], sk.get('gain', 1), sk.get('flat', 1))
what = sys.argv[2]
for n in sys.argv[3:] or P:
    p = P[n]; print(n)
    if what == 'front':
        F = rd(w(p['front']) if '/' in p['front'] else p['front'], (2688, 4032))
        for hd in ([p['head']] if 'head' in p else []):
            x0, y0, s = [int(round(v * 2.625)) for v in hd['box']]; H = rd(hd['pic'], (s, s)); c = F[y0:y0 + s, x0:x0 + s]
            if 'at' in hd: H, k, dy, dx = (lambda q: (np.roll(q, hd['at'][1:], (0, 1)), 0, 0, 0))(H)
            else: H, k, dy, dx = place(c, H, np.arange(*hd.get('scales', [0.97, 1.031, 0.01])))
            yy, xx = np.mgrid[0:s, 0:s] / s
            if hd.get('all'): w_ = np.clip(np.minimum.reduce([xx, 1 - xx, yy + 0.05, 1 - yy]) / 0.12, 0, 1); G = 1.0   # (the head's own picture: the whole square)
            else:
                cx, cy, rx, ry = hd['oval']; r = np.hypot((xx - cx) / rx, (yy - cy) / ry); w_ = np.clip((1 - r) / hd.get('soft', 0.14), 0, 1); q = (r > 0.72) & (r < 0.98); a, b = np.log(s2l(c)[q] + 0.02), np.log(s2l(H)[q] + 0.02); G = np.exp(np.median(a, 0) - np.median(b, 0)); print('  gain', G.round(2))
            w_ = (w_ * w_ * (3 - 2 * w_))[..., None]; H2 = l2s(np.clip(s2l(H) * G, 0, 1)); F[y0:y0 + s, x0:x0 + s] = c * (1 - w_) + H2 * w_
        if 'skin' in p: F = tskin(F, p['skin'])
        sv(F, 'r/%s_f.png' % n); Image.open(w('r/%s_f.png' % n)).resize((1344, 2016), Image.LANCZOS).save(w('m/%s.png' % n))
    else:
        F = rd(p['back'], (2688, 4032)); F = tskin(F, p['skinb']) if 'skinb' in p else F; sv(F, 'r/%s_b.png' % n)
