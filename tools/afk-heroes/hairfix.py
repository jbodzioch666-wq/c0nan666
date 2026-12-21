"""Depthcrawl AFK heroes: the hair behind and on top of the head (where the photo did not reach: TRELLIS's own colours, a grey-green
from the hood's wool and a pale crown from the backdrop) given the hue of the hair in the photo's front, at its own light and shade.
After texfix (and huefix / bgfix), before pack.py.
python hairfix.py outdir name --ytop Y --yback Y [--xback 0.055] [--face 0.075] [--ref Y0,Y1] [--lmax 1.35] [--dry]
A texel is hair when its point is above ytop (the front hairline, m) and not the face (facing forward within `face` of the middle
below the hairline), or above yback (the nape) facing back within xback of the middle (between the ears). The hair's colour is the
median of the photo's front hair (texels between ref Y0..Y1 facing forward, the front's top band); a hair texel takes that colour
scaled by its own brightness over the hair's (held to lmax of it: the pale crown comes down), blended in over 1.5 cm at the edges (in 3D).
Works on <name>_col.png in place (the first kept as <name>_col_hair.png; re-runnable: it always starts from that)."""
import os, json, argparse
import numpy as np
from PIL import Image
ap = argparse.ArgumentParser(); ap.add_argument('outd'); ap.add_argument('name')
ap.add_argument('--ytop', type=float, required=True); ap.add_argument('--yback', type=float, required=True)
ap.add_argument('--xback', type=float, default=0.055); ap.add_argument('--face', type=float, default=0.075)
ap.add_argument('--ref', default=None, help='Y0,Y1: the band of the front hair sampled for the colour (default ytop..ytop+0.04)')
ap.add_argument('--lmax', type=float, default=1.35); ap.add_argument('--dry', action='store_true')
a = ap.parse_args()
src = os.path.join(a.outd, a.name + '_col_hair.png')
if not os.path.exists(src):
    if a.dry: src = os.path.join(a.outd, a.name + '_col.png')   # (a dry run keeps nothing: a later fix before the real run still counts)
    else: Image.open(os.path.join(a.outd, a.name + '_col.png')).save(src)
img = np.asarray(Image.open(src).convert('RGB')).astype(np.float64) / 255; H, W = img.shape[:2]
R = json.load(open(os.path.join(a.outd, a.name + '_rig.json')))
P = np.array(R['pos']); N = np.array(R['nrm']); UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3)
# texel -> (3D point, normal) for the triangles of the head (the game's frame: y up, z the front)
pos = np.full((H, W, 3), np.nan); nrm = np.zeros((H, W, 3))
for t in I[P[I][:, :, 1].max(1) > a.yback - 0.03]:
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
    L = np.stack([l0[m], l1[m], l2[m]], 1); yy, xx = (ys[m] - 0.5).astype(int), (xs[m] - 0.5).astype(int)
    pos[yy, xx] = L @ P[t]; nn = L @ N[t]; nrm[yy, xx] = nn / np.maximum(np.linalg.norm(nn, axis=1), 1e-9)[:, None]
have = ~np.isnan(pos[..., 0])
X, Y, Z = pos[..., 0], pos[..., 1], pos[..., 2]; NZ = nrm[..., 2]
with np.errstate(invalid='ignore'):
    face = (NZ > 0.25) & (np.abs(X) < a.face) & (Y < a.ytop + 0.01)
    hair = have & (((Y > a.ytop) & ~face) | ((Y > a.yback) & (NZ < -0.35) & (np.abs(X) < a.xback)))
    r0, r1 = [float(v) for v in a.ref.split(',')] if a.ref else (a.ytop, a.ytop + 0.04)
    ref = have & (Y > r0) & (Y < r1) & (NZ > 0.3) & (np.abs(X) < 0.06)
lum = lambda c: c @ np.array([0.2126, 0.7152, 0.0722])
hc = np.median(img[ref], 0); hl = max(lum(hc), 1e-3)
print('hair texels', int(hair.sum()), 'reference', int(ref.sum()), 'colour', np.round(hc * 255).astype(int).tolist())
if a.dry: raise SystemExit
k = np.clip(lum(img) / hl, 0.35, a.lmax)
new = np.clip(hc[None, None, :] * k[..., None], 0, 1)
# a soft edge: the mask blurred about 1.5 cm in texels (the texture's scale from the head's own uv spread)
# (in 3D, not in the texture: the uv islands can be a few texels wide, and a blur there washed the fix out)
with np.errstate(invalid='ignore'):
    w1 = np.clip((Y - a.ytop) / 0.015, 0, 1) * (~face)
    w2 = np.clip((Y - a.yback) / 0.015, 0, 1) * np.clip((-0.35 - NZ) / 0.15 + 1, 0, 1) * np.clip((a.xback - np.abs(X)) / 0.01, 0, 1)
wgt = np.where(hair, np.maximum(w1, w2), 0.0)
out = img * (1 - wgt[..., None]) + new * wgt[..., None]
Image.fromarray(np.round(out * 255).astype(np.uint8)).save(os.path.join(a.outd, a.name + '_col.png'))
print('wrote', os.path.join(a.outd, a.name + '_col.png'))
