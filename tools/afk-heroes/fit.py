"""Depthcrawl AFK heroes: the reference photo fitted to the model's front silhouette (orthographic from -Y).
python fit.py outdir name ref.png  ->  <name>_fit.json {k, tx, ty}: photo px = (x k + tx, ty - z k); <name>_fitov.png to check."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage
outd, name, ref = sys.argv[1:4]
V = np.load(os.path.join(outd, name + '_V.npy'))
im = np.asarray(Image.open(ref).convert('RGB')).astype(np.float32) / 255
H, W = im.shape[:2]
bgc = np.median(np.concatenate([im[:20].reshape(-1, 3), im[:, :20].reshape(-1, 3), im[:, -20:].reshape(-1, 3)]), 0)
mask = np.abs(im - bgc).max(2) > 0.10
mask = ndimage.binary_opening(mask, iterations=2)
lab, n = ndimage.label(mask); sz = ndimage.sum(mask, lab, range(1, n + 1)); mask = lab == (1 + int(np.argmax(sz)))
mask = ndimage.binary_fill_holes(mask)
rows = np.where(mask.any(1))[0]; cols = np.where(mask.any(0))[0]
def sil(k, tx, ty):
    u = np.round(V[:, 0] * k + tx).astype(int); v = np.round(ty - V[:, 2] * k).astype(int)
    ok = (u >= 0) & (u < W) & (v >= 0) & (v < H)
    m = np.zeros((H, W), bool); m[v[ok], u[ok]] = True
    return ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=3))
def iou(p):
    m = sil(*p); return (m & mask).sum() / max(1, (m | mask).sum())
k0 = (rows.max() - rows.min()) / (V[:, 2].max() - V[:, 2].min())
best = (k0, (cols.min() + cols.max()) / 2 - (V[:, 0].min() + V[:, 0].max()) / 2 * k0, rows.max() + V[:, 2].min() * k0)
bi = iou(best); step = [k0 * 0.03, 8.0, 8.0]
for it in range(60):
    imp = False
    for j in range(3):
        for sg in (-1, 1):
            q = list(best); q[j] += sg * step[j]; v = iou(q)
            if v > bi: bi, best, imp = v, tuple(q), True
    if not imp:
        step = [x * 0.5 for x in step]
        if step[1] < 0.4: break
print('iou %.4f' % bi, 'k %.2f tx %.1f ty %.1f' % best)
k, tx, ty = best
json.dump({'k': k, 'tx': tx, 'ty': ty, 'W': W, 'H': H, 'iou': bi, 'bg': bgc.tolist(), 'ref': os.path.abspath(ref).replace(os.sep, '/')}, open(os.path.join(outd, name + '_fit.json'), 'w'))
m = sil(k, tx, ty); edge = m ^ ndimage.binary_erosion(m, iterations=2)
ov = (im * 255).astype(np.uint8).copy(); ov[edge] = [255, 0, 255]; ov[mask ^ ndimage.binary_erosion(mask, iterations=1)] = [0, 255, 0]
Image.fromarray(ov).save(os.path.join(outd, name + '_fitov.png'))
