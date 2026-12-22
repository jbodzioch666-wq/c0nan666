"""Depthcrawl AFK heroes: the finished low model's head drawn from its left side, flat and even, for FLUX to paint over (art round 3).
python headview.py outdir name out.png z0 [size=0.36] [yc]   -> out.png (1024 x 1024) and out's cut-out (xm.png); prints `zc k tx ty` for register.py.
python headview.py outdir name out.png body L|R   -> the whole figure from its left, or from its right mirrored (1024 x 1536; the face always looks left): bodyside.py lays
the painted pictures on the clothes' sides.
A profile painted over the model's own outline needs no guessing at where its ear and strands lie: a picture made of the person alone had the
ear 3 cm further back than TRELLIS's."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage
outd, name, out = sys.argv[1:4]; BODY = sys.argv[4] == 'body'; sg = -1 if BODY and sys.argv[5] == 'R' else 1; z0 = -0.04 if BODY else float(sys.argv[4]); size = 1.86 if BODY else float(sys.argv[5]) if len(sys.argv) > 5 else 0.36
j = lambda s: os.path.join(outd, name + s); R = json.load(open(j('_rig.json'))); P = np.array(R['pos']); N = np.array(R['nrm']); UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3); C = np.asarray(Image.open(j('_col.png')).convert('RGB')).astype(np.float32) / 255
S = 1024; HH = 1536 if BODY else S; k = HH / size; hd = (P[:, 1] > z0 + 0.06) & (np.abs(P[:, 0]) < (9 if BODY else 0.14)); y = -P[:, 2]; yc = float(sys.argv[6]) if len(sys.argv) > 6 and not BODY else (y[hd].min() + y[hd].max()) / 2; tx = S / 2 - yc * k; ty = HH + z0 * k; U = np.stack([y * k + tx, ty - P[:, 1] * k], 1)
zb = np.full((HH, S), -9.0); B = np.zeros((HH, S, 3), np.float32); T = np.full((HH, S), -1); X = P[:, 0] * sg
for t in range(len(I)):
    p = U[I[t]]; x0, y0 = np.maximum(np.floor(p.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int), [S - 1, HH - 1])
    if x1 < x0 or y1 < y0: continue
    xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5); (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    a = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; b = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; c = 1 - a - b; m = (a >= -1e-6) & (b >= -1e-6) & (c >= -1e-6); z = a * X[I[t][0]] + b * X[I[t][1]] + c * X[I[t][2]]; r, q = (ys[m] - 0.5).astype(int), (xs[m] - 0.5).astype(int); w = z[m] > zb[r, q]; r, q = r[w], q[w]; zb[r, q] = z[m][w]; B[r, q] = np.stack([a[m][w], b[m][w], c[m][w]], 1); T[r, q] = t
M = T >= 0; f = I[T[M]]; b = B[M]; n = (N[f] * b[..., None]).sum(1); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]; uv = (UV[f] * b[..., None]).sum(1); h = C.shape[0]
c = np.stack([ndimage.map_coordinates(C[..., i], [(1 - uv[:, 1]) * h - 0.5, uv[:, 0] * h - 0.5], order=1, mode='nearest') for i in range(3)], 1); sh = 0.72 + 0.38 * np.clip(n @ np.array([0.75 * sg, 0.55, 0.35]), 0, 1)
im = np.full((HH, S, 3), 0.80, np.float32); im[M] = np.clip(c ** (1 / 1.18) * sh[:, None] * 1.12, 0, 1); Image.fromarray((im * 255).astype(np.uint8)).save(out); Image.fromarray((ndimage.binary_closing(M, iterations=2) * 255).astype(np.uint8)).save(os.path.splitext(out)[0] + 'm.png'); print('%.4f %.2f %.2f %.2f' % (z0, k, tx, ty))
