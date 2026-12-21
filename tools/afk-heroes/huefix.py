"""Depthcrawl AFK heroes: stray cold patches on the head (a tabard's or the backdrop's blue projected onto a beard or a cheek)
painted over with the warm colours round them (after texfix.py; re-runnable: starts from <name>_col_prehue.png).
python huefix.py outdir name [--y0 1.45] [--xmax 0.14] [--rad 0.02]
A texel above y0 (metres) within xmax of the middle is cold when its blue is over its red (eye whites and pupils, bright or dark,
are left: luminance 0.12..0.8 only; the eyes' band is skipped); it takes the mean of the nearest warm texels within rad, at its own
brightness (the shading kept), with a soft edge."""
import sys, os, json, argparse
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
ap = argparse.ArgumentParser(); ap.add_argument('outd'); ap.add_argument('name')
ap.add_argument('--y0', type=float, default=1.45); ap.add_argument('--xmax', type=float, default=0.14); ap.add_argument('--rad', type=float, default=0.02)
ap.add_argument('--eye', type=float, default=None)
a = ap.parse_args()
src = os.path.join(a.outd, a.name + '_col_prehue.png')
if not os.path.exists(src): Image.open(os.path.join(a.outd, a.name + '_col.png')).save(src)
img = np.asarray(Image.open(src).convert('RGB')).astype(np.float64) / 255; H, W = img.shape[:2]
R = json.load(open(os.path.join(a.outd, a.name + '_rig.json')))
P = np.array(R['pos']); UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3); J = R['joints']
eyeY = a.eye if a.eye is not None else J['head'][1] + 0.42 * (J['top'][1] - J['head'][1])
pos = np.full((H, W, 3), np.nan)
for t in I[P[I][:, :, 1].max(1) > a.y0 - 0.02]:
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
    pos[yy, xx] = L @ P[t]
have = ~np.isnan(pos[..., 0]); have &= np.where(have, pos[..., 1], 0) > a.y0; have &= np.abs(np.where(have, pos[..., 0], 9)) < a.xmax
Q = pos[have]; C = img[have]
lum = C @ np.array([0.2126, 0.7152, 0.0722])
cold = np.clip((C[:, 2] - C[:, 0] * 0.95) / 0.06, 0, 1) * (lum > 0.12) * (lum < 0.8) * (np.abs(Q[:, 1] - eyeY) > 0.016)
warm = cold < 0.05
tr = cKDTree(Q[warm]); dd, ii = tr.query(Q, k=16, distance_upper_bound=a.rad)
ok = np.isfinite(dd); wk = np.where(ok, 1 / (dd + 2e-3), 0); ii = np.where(ok, ii, 0)
nc = (C[warm][ii] * wk[..., None]).sum(1) / np.maximum(wk.sum(1), 1e-9)[:, None]
nl = nc @ np.array([0.2126, 0.7152, 0.0722]); nc = np.clip(nc * (lum / np.maximum(nl, 1e-3))[:, None] ** 0.6, 0, 1)
w = cold * (wk.sum(1) > 0)
# a soft edge: the weight spread a little over the texture
Wm = np.zeros((H, W)); Wm[have] = w; Wm = np.maximum(Wm, ndimage.gaussian_filter(Wm, 1.5) * 1.5).clip(0, 1); w = Wm[have]
out = img.copy(); out[have] = C * (1 - w[:, None]) + nc * w[:, None]
Image.fromarray(np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8)).save(os.path.join(a.outd, a.name + '_col.png'))
print('cold texels repainted', int((w > 0.5).sum()), 'of', len(Q))
