"""Depthcrawl AFK heroes: FLUX's paintings of headview.py's side views of the whole body laid on the model (art round 3; before photobake.py).
python bodyside.py outdir name L|R render.png painted.png "k tx ty" top_z   -> <name>_body<L|R>.npz (register.py's form) and _regbL / R.png to check
Its broad light brought to the render's (as sidepic.py), its small drifts taken out by register.py's own demons; used under top_z (the neck)."""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage
H_ = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H_); from lab import s2l, l2s
src = open(os.path.join(H_, '..', 'register.py')).read(); g = {'np': np, 'ndimage': ndimage}; exec(src[src.index('def demons'):src.index('SP = os.path.join')], g)
outd, name, sd, r, p = sys.argv[1:6]; k, tx, ty = [float(x) for x in sys.argv[6].split()]; top = float(sys.argv[7]); rd = lambda f: np.asarray(Image.open(f).convert('RGB').resize((1024, 1536), Image.LANCZOS)).astype(np.float64) / 255
A, B = rd(r), rd(p); M = np.asarray(Image.open(os.path.splitext(r)[0] + 'm.png').convert('L')) > 127; m = ndimage.binary_erosion(M, iterations=4).astype(float); w = ndimage.gaussian_filter(m, 40); bl = lambda X: np.stack([ndimage.gaussian_filter(X[..., i] * m, 40) for i in range(3)], -1) / np.maximum(w, 1e-3)[..., None]
G = np.clip((bl(s2l(A)) + 0.012) / (bl(s2l(B)) + 0.012), 0.5, 2.3); i = ndimage.distance_transform_edt(~M, return_distances=False, return_indices=True); G = G[i[0], i[1]]; C = l2s(np.clip(s2l(B) * G, 0, 1))
bg = np.median(B[:40].reshape(-1, 3), 0); fig = ndimage.binary_fill_holes(ndimage.binary_opening(np.abs(B - bg).max(2) > 0.09, iterations=2)) & ndimage.binary_dilation(M, iterations=14)
q = 2; a = lambda X: X[::q, ::q]; dx, dy = g['demons'](a(A), a(C), a(M), a(fig), 0.5, None, ((8, 60, 6), (4, 60, 7), (2, 40, 8))); f = os.path.join(outd, name + '_body%s_pic.png' % sd); Image.fromarray((C * 255 + 0.5).astype(np.uint8)).save(f)
np.savez_compressed(os.path.join(outd, name + '_body%s.npz' % sd), k=k, tx=tx, ty=ty, W=1024, H=1536, Q=float(q), fx=(dx * q).astype(np.float32), fy=(dy * q).astype(np.float32), mask=a(M), full=a(M), ref=os.path.abspath(f), top=top)
yy, xx = np.mgrid[0:768, 0:512].astype(float); W = np.stack([ndimage.map_coordinates(a(C)[..., c], [yy + dy, xx + dx], order=1) for c in range(3)], -1); e = a(M) ^ ndimage.binary_erosion(a(M)); W[e] = [1, 0, 1]
Image.fromarray((np.clip(np.concatenate([a(A), W, a(C)], 1), 0, 1) * 255).astype(np.uint8)).save(os.path.join(outd, name + '_regb%s.png' % sd)); print(name, sd, 'shift max %.0f mean %.1f px' % (np.hypot(dx, dy)[a(M)].max() * q, np.hypot(dx, dy)[a(M)].mean() * q))
