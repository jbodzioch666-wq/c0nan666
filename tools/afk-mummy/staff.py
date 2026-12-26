"""Depthcrawl AFK mummies: the staff of the royal mummy and the priest. python staff.py outdir: gear.py's staff_lo.json and maps -> staff.npz, staff_mr.png (R the stone's glow, G roughness, B metal).
The picture's shaft was a post: drawn thinner, the horns kept nearly whole."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage
o = sys.argv[1]; j = lambda s: os.path.join(o, 'staff' + s); R = json.load(open(j('_lo.json'))); P = np.array(R['pos'], float); N = np.array(R['nrm'], float); UV = np.array(R['uv']); I = np.array(R['idx'])
top = P[:, 1].max(); y = P[:, 1]; body = y < top - 0.42; ax = [np.median(P[body, k]) for k in (0, 2)]; w = np.percentile(np.abs(P[body, 0] - ax[0]), 96); print('shaft was', round(w * 2, 3), 'top', round(top, 3), 'foot', round(y.min(), 3))
ha = np.array([(q > top - 0.40) and (np.abs(P[(y > q - 0.01) & (y < q + 0.01), 0] - ax[0]).max() > 1.6 * w) for q in np.linspace(y.min(), top, 160)]); y0 = np.linspace(y.min(), top, 160)[np.argmax(ha)]; print('horns from', round(y0, 3))
s = np.interp(y, [y0 - 0.06, y0 + 0.05], [0.0145 / w, 0.62]); P[:, 0] = (P[:, 0] - ax[0]) * s; P[:, 2] = (P[:, 2] - ax[1]) * np.where(y > y0, np.maximum(s, 0.5), s); N[:, 1] *= s; N /= np.linalg.norm(N, axis=1, keepdims=True)
c = np.asarray(Image.open(j('_col.png')).convert('RGB')).astype(np.float32) / 255; bg = ndimage.binary_dilation((c.max(-1) > .5) & ((c.max(-1) - c.min(-1)) < .13 * c.max(-1)), iterations=2) | (c.max(-1) < .004); q_ = ndimage.distance_transform_edt(bg, return_distances=False, return_indices=True); c = c[q_[0], q_[1]]   # (the picture's backdrop, and nothing)
r, g, b = c[..., 0], c[..., 1], c[..., 2]; H, W_ = r.shape
yy = np.full((H, W_), np.nan); xx = yy.copy(); xy = UV * [W_, -H] + [0, H]
for t in I.reshape(-1, 3):
    p = xy[t]; x0, y0_ = np.maximum(np.floor(p.min(0) - 1).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0) + 1).astype(int), W_ - 1); yy[y0_:y1 + 1, x0:x1 + 1] = P[t, 1].mean(); xx[y0_:y1 + 1, x0:x1 + 1] = np.abs(P[t, 0]).mean()
bl = lambda m, k: ndimage.gaussian_filter(m.astype(np.float32), k); head = np.nan_to_num(yy, nan=-9) > y0 + 0.02; stone = np.clip(bl(head & (np.nan_to_num(xx, nan=9) < 0.032) & (r > g * 1.35) & (r > 0.2), 2) * 2 - 0.5, 0, 1); gold = np.clip(bl((r > b * 1.55) & (g > r * 0.62) & (r > 0.25), 1.5) * 2 - 0.5, 0, 1) * (1 - stone)
c *= (1 - 0.28 * gold[..., None]); Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(j('_colf.png'))
Image.fromarray((np.stack([stone * 0.75, 0.85 - 0.42 * gold - 0.5 * stone, gold * 0.95], -1) * 255).astype(np.uint8)).save(j('_mr.png')); print('gold', gold.mean(), 'stone', stone.mean(), len(P), len(I) // 3); np.savez(j('.npz'), P=P, N=N, UV=UV, I=I)
