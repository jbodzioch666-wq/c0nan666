"""Depthcrawl AFK heroes: the photo's backdrop baked onto the body (between the legs, under the arms, where stage2's projection
reached past the figure's edge) filled from the colours round it. After texfix (or stage 3), before pack.py.
python bgfix.py outdir name [--zmax 0.95] [--tol 0.09] [--dry]
Texels of the body below zmax (m; the legs and the coat's skirt) whose colour is near the backdrop's (<name>_fit.json bg: a pale
cool grey) are filled with a 3D blur of the other texels round them. Works on <name>_col.png in place (the first kept as
<name>_col_bg.png; re-runnable: it always starts from that)."""
import sys, os, json, argparse
import numpy as np
from PIL import Image
from scipy import ndimage
ap = argparse.ArgumentParser(); ap.add_argument('outd'); ap.add_argument('name')
ap.add_argument('--zmax', type=float, default=0.95); ap.add_argument('--tol', type=float, default=0.09)
ap.add_argument('--dry', action='store_true')
a = ap.parse_args()
R = json.load(open(os.path.join(a.outd, a.name + '_rig.json')))
bg = np.array(json.load(open(os.path.join(a.outd, a.name + '_fit.json')))['bg'])
src = os.path.join(a.outd, a.name + '_col_bg.png')
if not os.path.exists(src): Image.open(os.path.join(a.outd, a.name + '_col.png')).save(src)
img = np.asarray(Image.open(src).convert('RGB')).astype(np.float64) / 255.0
H, W = img.shape[:2]
P = np.array(R['pos']); UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3)
pos = np.full((H, W, 3), np.nan)
tri = I[P[I][:, :, 1].min(1) < a.zmax]
for t in tri:
    uv = UV[t] * [W, H]; uv[:, 1] = H - uv[:, 1]
    x0, y0 = np.floor(uv.min(0)).astype(int); x1, y1 = np.ceil(uv.max(0)).astype(int)
    x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, W - 1), min(y1, H - 1)
    if x1 < x0 or y1 < y0: continue
    xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
    (ax, ay), (bx, by), (cx, cy) = uv
    d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    l0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; l1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; l2 = 1 - l0 - l1
    e = -0.6 / max(abs(d), 1.0) ** 0.5
    m = (l0 >= e) & (l1 >= e) & (l2 >= e)
    if not m.any(): continue
    L = np.stack([l0[m], l1[m], l2[m]], 1)
    pos[(ys[m] - 0.5).astype(int), (xs[m] - 0.5).astype(int)] = L @ P[t]
have = ~np.isnan(pos[..., 0])
Q = pos[have]; C = img[have]
dist = np.abs(C - bg).max(1)
# (a little brighter or darker than the backdrop itself: its light falls off toward the floor and the bake's shade)
k = C / np.maximum(C.mean(1, keepdims=True), 1e-3); kb = bg / bg.mean()
hue = np.abs(k - kb).max(1)
L = C.mean(1)
bad = (Q[:, 1] < a.zmax) & (hue < 0.06) & (L > bg.mean() - 0.22) & (L < bg.mean() + 0.15) & (dist < a.tol + 0.12)
w = np.clip((0.06 - hue) / 0.03, 0, 1) * bad
def gblur(vals, wts, cell, sig):
    lo = Q.min(0) - 3 * cell; ijk = np.floor((Q - lo) / cell).astype(int); sh = ijk.max(0) + 4
    S = np.zeros(tuple(sh) + (vals.shape[1],)); Wg = np.zeros(tuple(sh))
    np.add.at(S, (ijk[:, 0], ijk[:, 1], ijk[:, 2]), vals * wts[:, None]); np.add.at(Wg, (ijk[:, 0], ijk[:, 1], ijk[:, 2]), wts)
    for c in range(vals.shape[1]): S[..., c] = ndimage.gaussian_filter(S[..., c], sig)
    Wg = ndimage.gaussian_filter(Wg, sig)
    return S[ijk[:, 0], ijk[:, 1], ijk[:, 2]] / np.maximum(Wg[ijk[:, 0], ijk[:, 1], ijk[:, 2]], 1e-9)[:, None]
fill = gblur(C, (~bad).astype(float), 0.006, 4.0)
C2 = C * (1 - w[:, None]) + fill * w[:, None]
print('texels with a point', int(have.sum()), 'backdrop texels filled', int((w > 0.5).sum()))
out = img.copy(); out[have] = C2
if not a.dry: Image.fromarray(np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8)).save(os.path.join(a.outd, a.name + '_col.png'))
dm = np.zeros((H, W)); dm[have] = w; Image.fromarray((dm * 255).astype(np.uint8)).resize((1024, 1024)).save(os.path.join(a.outd, a.name + '_bgmask.png'))
