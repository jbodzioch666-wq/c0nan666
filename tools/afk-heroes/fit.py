"""Depthcrawl AFK heroes: the reference photo fitted to the model's front silhouette (orthographic from -Y).
python fit.py outdir name ref.png  ->  <name>_fit.json {k, tx, ty, head {k, tx, ty, z0}}: photo px = (x k + tx, ty - z k); <name>_fitov.png to check."""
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
# (the largest piece and any other big one: a white beard against the pale backdrop cut the Gnome's head off the body, and the
# head fit then fitted to nothing)
lab, n = ndimage.label(mask); sz = ndimage.sum(mask, lab, range(1, n + 1)); mask = np.isin(lab, 1 + np.where(sz >= 0.05 * sz.max())[0])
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
# the head on its own: the image-to-3D head often sits a little lower or smaller than the photo's (the hair flattened), and a face
# projected with the body's fit lands its eyes above the model's sockets. Fitted on the silhouette above the chin (the model's top
# 0.26 m, HEADFIT env to change; 0 turns it off), the scale kept within 10% of the body's; stage2 blends to it over the neck.
HFZ = float(os.environ.get('HEADFIT', '0.26')); head = None
if HFZ > 0:
    zc = V[:, 2].max() - HFZ; Vh = V[V[:, 2] > zc]
    def hsil(k, tx, ty):
        u = np.round(Vh[:, 0] * k + tx).astype(int); v = np.round(ty - Vh[:, 2] * k).astype(int)
        ok = (u >= 0) & (u < W) & (v >= 0) & (v < H)
        m = np.zeros((H, W), bool); m[v[ok], u[ok]] = True
        return ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=3))
    def hiou(p):
        if abs(p[0] / k - 1) > 0.1: return -1
        m = hsil(*p); row = int(round(p[2] - zc * p[0])); mk = mask.copy(); mk[max(0, row):] = False; m[max(0, row):] = False
        return (m & mk).sum() / max(1, (m | mk).sum())
    hb = (k, tx, ty); hi_ = hiou(hb); h0 = hi_; step = [k * 0.02, 4.0, 4.0]
    for it in range(80):
        imp = False
        for j in range(3):
            for sg in (-1, 1):
                q = list(hb); q[j] += sg * step[j]; v = hiou(q)
                if v > hi_: hi_, hb, imp = v, tuple(q), True
        if not imp:
            step = [x * 0.5 for x in step]
            if step[1] < 0.3: break
    print('head iou %.4f (body fit %.4f)' % (hi_, h0), 'k %.2f tx %.1f ty %.1f' % hb)
    head = {'k': hb[0], 'tx': hb[1], 'ty': hb[2], 'z0': float(zc), 'iou': hi_}
json.dump({'head': head, 'k': k, 'tx': tx, 'ty': ty, 'W': W, 'H': H, 'iou': bi, 'bg': bgc.tolist(), 'ref': os.path.abspath(ref).replace(os.sep, '/')}, open(os.path.join(outd, name + '_fit.json'), 'w'))
m = sil(k, tx, ty); edge = m ^ ndimage.binary_erosion(m, iterations=2)
ov = (im * 255).astype(np.uint8).copy(); ov[edge] = [255, 0, 255]
if head: mh = hsil(head['k'], head['tx'], head['ty']); ov[mh ^ ndimage.binary_erosion(mh, iterations=2)] = [0, 160, 255]; ov[mask ^ ndimage.binary_erosion(mask, iterations=1)] = [0, 255, 0]
Image.fromarray(ov).save(os.path.join(outd, name + '_fitov.png'))
# the fitted model's own silhouette, eroded a little (stage2 adds it to the photo's mask with SILMASK=1: a pale garment against the
# pale backdrop - the Dragonborn's cream skirt - fell out of the flood-filled mask and was baked from the model's own colours)
Image.fromarray((ndimage.binary_erosion(m, iterations=4) * 255).astype(np.uint8)).save(os.path.join(outd, name + '_silmask.png'))
