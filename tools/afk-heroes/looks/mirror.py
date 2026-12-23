"""A square-on picture made even: python mirror.py in.png out.png [l|r]: one half (l, the default) laid on the other about the piece's own middle (its cut-out in_m.png by matte.py, else the picture's)."""
import sys, os
import numpy as np
from PIL import Image
A = np.asarray(Image.open(sys.argv[1]).convert('RGB')); h, w = A.shape[:2]; m = sys.argv[1][:-4] + '_m.png'; c = w / 2
if os.path.exists(m): M = np.asarray(Image.open(m).convert('L')) > 127; r = np.where(M.any(1))[0]; c = np.median([(np.where(M[i])[0][0] + np.where(M[i])[0][-1] + 1) / 2 for i in r])
B = A.copy(); x = np.arange(w); q = np.round(2 * c - 1 - x).astype(int); far = x + 0.5 > c if (sys.argv[3:] or ['l'])[0] == 'l' else x + 0.5 < c; ok = far & (q >= 0) & (q < w); B[:, ok] = A[:, q[ok]]; Image.fromarray(B).save(sys.argv[2]); print('middle', c, 'of', w)
