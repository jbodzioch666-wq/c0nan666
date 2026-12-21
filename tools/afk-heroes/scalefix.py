"""Depthcrawl AFK heroes: a scaled head's colour all round (2026-12-21, the Dragonborn). The photo reaches only the face's front: the
sides and back of the head and neck were baked from the image-to-3D model's own colours, a cold grey-olive against the warm bronze
scales in front. Every cold texel of the head and neck skin (above y0; not steel by the metal map; not a pale collar or the eyes'
darks) takes the front scales' own colour at its own brightness, so the scales' light and shade stay. After stage 3 (and texfix,
if run), before pack.py; re-runnable: it starts from <name>_col_prescale.png.
  python scalefix.py outdir name [--y0 M] [--cold 0.78] [--lmax 0.7] [--gain 1.0] [--rough 0.9] [--pale 0.42]"""
import os, json, argparse
import numpy as np
from PIL import Image
from scipy import ndimage

ap = argparse.ArgumentParser(); ap.add_argument('outd'); ap.add_argument('name')
ap.add_argument('--y0', type=float, default=None, help='the lowest height (m) looked at; default the neck joint less 4 cm')
ap.add_argument('--cold', type=float, default=0.78, help='blue over red at which a texel starts to count as cold (brown ~0.55, grey ~1)')
ap.add_argument('--lmax', type=float, default=0.7, help='texels brighter than this are left (a linen collar, highlights)')
ap.add_argument('--gain', type=float, default=1.0, help='the repainted texels\' brightness x this')
ap.add_argument('--rough', type=float, default=None, help='the head skin\'s least roughness in the metal map (G): shiny scales caught the sky as a grey sheen')
ap.add_argument('--pale', type=float, default=None, help='also pale grey texels on the head (the backdrop baked on spine tips) above the head joint less 3 cm: horn-coloured, brightness held to this')
ap.add_argument('--dry', action='store_true')
a = ap.parse_args()
src = os.path.join(a.outd, a.name + '_col_prescale.png')
if not os.path.exists(src): Image.open(os.path.join(a.outd, a.name + '_col.png')).save(src)
img = np.asarray(Image.open(src).convert('RGB')).astype(np.float64) / 255; H, W = img.shape[:2]
mrp = os.path.join(a.outd, a.name + '_mr.png')
metal = np.asarray(Image.open(mrp).convert('RGB').resize((W, H)))[..., 2] / 255.0 if os.path.exists(mrp) else np.zeros((H, W))
R = json.load(open(os.path.join(a.outd, a.name + '_rig.json')))
P = np.array(R['pos']); UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3); J = R['joints']
y0 = a.y0 if a.y0 is not None else J['neck'][1] - 0.04
pos = np.full((H, W, 3), np.nan)
for t in I[P[I][:, :, 1].min(1) > y0 - 0.02]:
    uv = UV[t] * [W, H]; uv[:, 1] = H - uv[:, 1]
    x0, yy0 = np.floor(uv.min(0)).astype(int); x1, yy1 = np.ceil(uv.max(0)).astype(int)
    x0, yy0 = max(x0, 0), max(yy0, 0); x1, yy1 = min(x1, W - 1), min(yy1, H - 1)
    if x1 < x0 or yy1 < yy0: continue
    xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(yy0, yy1 + 1) + 0.5)
    (ax, ay), (bx, by), (cx, cy) = uv
    d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    l0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; l1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; l2 = 1 - l0 - l1
    e = -0.6 / max(abs(d), 1.0) ** 0.5; m = (l0 >= e) & (l1 >= e) & (l2 >= e)
    if not m.any(): continue
    L = np.stack([l0[m], l1[m], l2[m]], 1); py, px = (ys[m] - 0.5).astype(int), (xs[m] - 0.5).astype(int)
    pos[py, px] = L @ P[t]
have = ~np.isnan(pos[..., 0]); have &= np.where(have, pos[..., 1], 0) > y0
Q = pos[have]; C = img[have]; Mt = metal[have]
LW = np.array([0.2126, 0.7152, 0.0722]); lum = C @ LW
# the reference: the face's front (the photo) - the frontmost quarter of the head over the neck, near the middle
hd = Q[:, 1] > J['neck'][1] + 0.04
zf = np.percentile(Q[hd, 2], 75) if hd.any() else 0.0
ref = hd & (Q[:, 2] > zf) & (np.abs(Q[:, 0]) < 0.05) & (lum > 0.08) & (lum < 0.6) & (C[:, 2] < 0.75 * C[:, 0])
if ref.sum() < 50: raise SystemExit('too few front texels for the scales\' colour: ' + str(int(ref.sum())))
ratio = np.median(C[ref] / np.maximum(lum[ref], 1e-3)[:, None], 0)
print('front scales: %d texels, colour / brightness %s' % (int(ref.sum()), np.round(ratio, 3)))
br = C[:, 2] / np.maximum(C[:, 0], 1e-3)
w = np.clip((br - a.cold) / 0.15, 0, 1) * (lum > 0.05) * (lum < a.lmax) * (Mt < 0.35)
nc = np.clip((lum * a.gain)[:, None] * ratio[None, :], 0, 1)
if a.pale is not None:   # (pale, colourless texels on the head: the backdrop's grey on the crest's spine tips)
    mx_, mn_ = C.max(1), C.min(1); sat_ = (mx_ - mn_) / np.maximum(mx_, 1e-4)
    pw = np.clip((lum - 0.36) / 0.08, 0, 1) * np.clip((0.22 - sat_) / 0.08, 0, 1) * (Q[:, 1] > J['head'][1] - 0.03) * (Mt < 0.35)
    nc = np.where((pw > 0)[:, None], np.clip(np.minimum(lum, a.pale)[:, None] * ratio[None, :] * np.array([1.0, 1.0, 1.08]), 0, 1), nc)
    w = np.maximum(w, pw); print('pale head texels', int((pw > 0.5).sum()))
Wm = np.zeros((H, W)); Wm[have] = w; Wm = np.maximum(Wm, ndimage.gaussian_filter(Wm, 1.5) * 1.3).clip(0, 1); Wm[~have] = 0; w = Wm[have]
out = img.copy(); out[have] = C * (1 - w[:, None]) + nc * w[:, None]
print('cold texels repainted', int((w > 0.5).sum()), 'of', len(Q))
if not a.dry: Image.fromarray(np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8)).save(os.path.join(a.outd, a.name + '_col.png'))
if a.rough is not None and os.path.exists(mrp):
    msrc = os.path.join(a.outd, a.name + '_mr_prescale.png')
    if not os.path.exists(msrc): Image.open(mrp).save(msrc)
    M = np.asarray(Image.open(msrc).convert('RGB')).astype(np.float64) / 255; mh, mw = M.shape[:2]
    sk = np.zeros((H, W), bool); sk[have] = Mt < 0.35
    sk = np.asarray(Image.fromarray(sk.astype(np.uint8) * 255).resize((mw, mh))) > 127
    M[..., 1] = np.where(sk, np.maximum(M[..., 1], a.rough), M[..., 1])
    print('skin texels roughened', int(sk.sum()))
    if not a.dry: Image.fromarray(np.clip(M * 255 + 0.5, 0, 255).astype(np.uint8)).save(mrp)
