"""Depthcrawl AFK heroes: one cheek's colours mirrored onto the other, and the face's normals smoothed further (after texfix.py).
python facefix.py outdir name --side 1 [--box x0,x1,dy0,dy1] [--feather 0.006] [--nrad 0.016] [--eye Y]
--side: which cheek is bad (1: the model's left, x > 0, the viewer's right; -1 the other). --box: the bad patch in metres, x from the
middle (|x|) and y from the eyes' height (default 0.012,0.075,-0.06,-0.006: under the eye, beside the nose). The patch takes the
colour of the mirrored point (-x, y, z) on the good side, scaled to the brightness round the patch (the light falls unevenly), with a
soft edge. The face's vertex normals (the head's front between the brow and the mouth) are smoothed over --nrad (creases in the
image-to-3D face caught the light as lines). Keeps <name>_col_prefix.png / <name>_rig_prefix.json and starts from them."""
import sys, os, json, argparse
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
ap = argparse.ArgumentParser(); ap.add_argument('outd'); ap.add_argument('name')
ap.add_argument('--side', type=float, default=1); ap.add_argument('--box', default='0.012,0.075,-0.06,-0.006')
ap.add_argument('--feather', type=float, default=0.006); ap.add_argument('--nrad', type=float, default=0.016); ap.add_argument('--eye', type=float, default=None)
a = ap.parse_args()
cp = os.path.join(a.outd, a.name + '_col_prefix.png'); rp = os.path.join(a.outd, a.name + '_rig_prefix.json')
if not os.path.exists(cp): Image.open(os.path.join(a.outd, a.name + '_col.png')).save(cp)
if not os.path.exists(rp): open(rp, 'w').write(open(os.path.join(a.outd, a.name + '_rig.json')).read())
R = json.load(open(rp)); img = np.asarray(Image.open(cp).convert('RGB')).astype(np.float64) / 255; H, W = img.shape[:2]
P = np.array(R['pos']); N = np.array(R['nrm']); UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3); J = R['joints']
headY, topY = J['head'][1], J['top'][1]; eyeY = a.eye if a.eye is not None else headY + 0.42 * (topY - headY)
# texel -> point on the head's front
pos = np.full((H, W, 3), np.nan); nrm = np.zeros((H, W, 3))
for t in I[(P[I][:, :, 1].min(1) > headY - 0.02) & (N[I][:, :, 2].mean(1) > 0.0)]:
    uv = UV[t] * [W, H]; uv[:, 1] = H - uv[:, 1]
    x0, y0 = np.floor(uv.min(0)).astype(int); x1, y1 = np.ceil(uv.max(0)).astype(int)
    x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, W - 1), min(y1, H - 1)
    if x1 < x0 or y1 < y0: continue
    xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
    (ax, ay), (bx, by), (cx, cy) = uv
    d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    l0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; l1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; l2 = 1 - l0 - l1
    e = -0.6 / max(abs(d), 1.0) ** 0.5; m = (l0 >= e) & (l1 >= e) & (l2 >= e)
    if not m.any(): continue
    L = np.stack([l0[m], l1[m], l2[m]], 1); yy, xx = (ys[m] - 0.5).astype(int), (xs[m] - 0.5).astype(int)
    pos[yy, xx] = L @ P[t]; nn = L @ N[t]; nrm[yy, xx] = nn / np.maximum(np.linalg.norm(nn, axis=1), 1e-9)[:, None]
have = ~np.isnan(pos[..., 0]) & (nrm[..., 2] > 0.25)
Q = pos[have]; Cq = img[have]
bx0, bx1, by0, by1 = [float(v) for v in a.box.split(',')]
xs_ = Q[:, 0] * a.side; dy = Q[:, 1] - eyeY
def inside(f):   # soft box weight, f the feather
    return (np.clip((xs_ - bx0) / f + 0.5, 0, 1) * np.clip((bx1 - xs_) / f + 0.5, 0, 1) * np.clip((dy - by0) / f + 0.5, 0, 1) * np.clip((by1 - dy) / f + 0.5, 0, 1))
w = inside(a.feather)
good = (xs_ < -0.004)
tr = cKDTree(Q[good]); Mq = Q.copy(); Mq[:, 0] = -Mq[:, 0]
dd, ii = tr.query(Mq, k=4); wk = 1 / (dd + 1e-4); src = (Cq[good][ii] * wk[..., None]).sum(1) / wk.sum(1)[:, None]
lum = lambda c: c @ np.array([0.2126, 0.7152, 0.0722])
# brightness: the ring round the patch on this side against the mirror's
ring = (inside(a.feather * 3) > 0.05) & (w < 0.05); mring = np.zeros(len(Q), bool)
if ring.any():
    k = np.clip(lum(Cq[ring]).mean() / max(lum(src[ring]).mean(), 1e-3), 0.8, 1.25)
else: k = 1.0
print('patch texels', int((w > 0.5).sum()), 'brightness match', round(float(k), 3))
out = img.copy(); out[have] = Cq * (1 - w[:, None]) + np.clip(src * k, 0, 1) * w[:, None]
Image.fromarray(np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8)).save(os.path.join(a.outd, a.name + '_col.png'))
# normals: the face from the brow to the mouth, smoothed over nrad
fv = (P[:, 1] > eyeY - 0.075) & (P[:, 1] < eyeY + 0.03) & (N[:, 2] > 0.2) & (np.abs(P[:, 0]) < 0.075)
tr2 = cKDTree(P); Nw = N.copy()
for vi in np.where(fv)[0]:
    nb = tr2.query_ball_point(P[vi], a.nrad); d = np.linalg.norm(P[nb] - P[vi], axis=1); ww = np.exp(-(d / (a.nrad * 0.6)) ** 2)
    v = (N[nb] * ww[:, None]).sum(0); Nw[vi] = v / max(np.linalg.norm(v), 1e-9)
# (faded out toward the face's edge)
k2 = np.clip((N[fv, 2] - 0.2) / 0.3, 0, 1)[:, None] * np.clip((0.075 - np.abs(P[fv, 0])) / 0.02, 0, 1)[:, None]
Nw[fv] = N[fv] * (1 - k2) + Nw[fv] * k2; Nw[fv] /= np.maximum(np.linalg.norm(Nw[fv], axis=1), 1e-9)[:, None]
R['nrm'] = Nw.round(5).tolist(); json.dump(R, open(os.path.join(a.outd, a.name + '_rig.json'), 'w'))
print('normals smoothed', int(fv.sum()))
