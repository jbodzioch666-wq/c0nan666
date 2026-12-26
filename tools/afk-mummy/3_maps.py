"""Depthcrawl AFK mummies: what the painted texture is made of. After photobake.py and texfix.py (5_paint.sh), before pack.py; python 3_maps.py outdir mummy|mummyking|mummypriest
Reads <name>_rig.json, _col.png (kept as _col_clean.png); writes _col.png (three thousand years of dirt: stains, earth from the feet up, dull skin) and _mr.png (R the embers deep in
the sockets, G roughness, B metal), both by colour and place."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage
outd, name = sys.argv[1:3]; j = lambda s: os.path.join(outd, name + s); RES = 2048
R = json.load(open(j('_rig.json'))); P = np.array(R['pos']); N = np.array(R['nrm']); UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3)
if not os.path.exists(j('_col_clean.png')) or os.path.getmtime(j('_col.png')) > os.path.getmtime(j('_col_clean.png')) + 5 and '--again' not in sys.argv: Image.open(j('_col.png')).save(j('_col_clean.png'))
c = np.asarray(Image.open(j('_col_clean.png')).convert('RGB').resize((RES, RES))).astype(np.float32) / 255
pos = np.full((RES, RES, 3), np.nan, np.float32); nrm = np.zeros((RES, RES, 3), np.float32); xy = UV * [RES, -RES] + [0, RES]
for t in I:
    p = xy[t]; x0, y0 = np.maximum(np.floor(p.min(0) - 1).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0) + 1).astype(int), RES - 1)
    if x1 < x0 or y1 < y0: continue
    xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5); (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    a = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; b = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; e = 1 - a - b; m = (a > -0.04) & (b > -0.04) & (e > -0.04)
    if m.any(): L = np.stack([a[m], b[m], e[m]], 1); yy, xx = (ys[m] - 0.5).astype(int), (xs[m] - 0.5).astype(int); pos[yy, xx] = L @ P[t]; nrm[yy, xx] = L @ N[t]
have = ~np.isnan(pos[..., 0]); ii = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True); pos = pos[ii[0], ii[1]]; nrm = nrm[ii[0], ii[1]]; X, Y, Z = pos[..., 0], pos[..., 1], pos[..., 2]
sm = lambda x, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((x - lo) / (hi - lo), 0, 1)); rng = np.random.default_rng(5)
def noise(s, seed):   # (smooth noise in space, cells of s metres, about -1..1)
    g = np.random.default_rng(seed).normal(size=(48, 48, 48)).astype(np.float32); q = np.stack([(X + 1) / s, (Y + 0.2) / s, (Z + 1) / s]).reshape(3, -1); return ndimage.map_coordinates(g, q, order=1, mode='wrap').reshape(RES, RES)
# The pictures' colours jump where one gives way to the next (the shoulders, the sides of the head): broad tone from the raw model's own colours, which know no pictures, detail from the pictures
from scipy.spatial import cKDTree
z = np.load(j('_C.npz')); vv = np.load(j('_V.npy')); vv = np.stack([vv[:, 0], vv[:, 2], -vv[:, 1]], 1); q = pos[have]; own = np.clip(z['C'], 0, 1)[cKDTree(vv).query(q, k=4, workers=-1)[1]].mean(1); cl = c[have] ** 2.2; G = 0.005; o0 = q.min(0) - 0.05; dim = np.ceil((q.max(0) + 0.05 - o0) / G).astype(int)
at = (q - o0) / G; f_ = np.ravel_multi_index(np.round(at).astype(int).T, dim); L3 = [np.stack([ndimage.gaussian_filter(np.bincount(f_, v, np.prod(dim)).reshape(dim).astype(np.float32), 2.2) for v in V_], -1) for V_ in [np.c_[cl, own, np.ones(len(q))].T]][0]
b_ = np.stack([ndimage.map_coordinates(L3[..., k], at.T, order=1) for k in range(7)], 1); b_ /= np.maximum(b_[:, 6:], 1e-6); mine, his = b_[:, :3], b_[:, 3:6]; f0 = nrm[have][:, 2] > 0.7; his = his * np.median((mine[f0] + .01) / (his[f0] + .01), 0); w = 0.85 * (1 - sm(q[:, 1], 1.49, 1.51) * sm(q[:, 2], 0.03, 0.06) * (np.abs(q[:, 0]) < 0.06))
lum = np.array([.3, .59, .11]); ra = 0.3 * np.clip((his + 0.004) / (mine + 0.004), 0.25, 4) + 0.7 * np.clip((his @ lum + 0.004) / (mine @ lum + 0.004), 0.25, 4)[:, None]; cl = cl * (1 + w[:, None] * (0.6 if name == 'mummypriest' else 1) * (ra - 1)); c[have] = np.clip(cl, 0, 1) ** (1 / 2.2); jj = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True); c = c[jj[0], jj[1]]; print('broad tone from the model', his.mean(0).round(3), mine.mean(0).round(3))
hi, lo = c.max(-1), c.min(-1); sat = (hi - lo) / np.maximum(hi, 1e-3); r, g, b = c[..., 0], c[..., 1], c[..., 2]; bl = lambda x, k: ndimage.gaussian_filter(x.astype(np.float32), k)
gold = np.zeros((RES, RES), np.float32); stone = gold.copy()
if name == 'mummyking':
    gd = (r > b * 1.75) & (g > b * 1.35) & (g > r * 0.62) & (r > 0.2) & (((Y > 1.17) & (Y < 1.5)) | (Y > 1.5) & (Y < 1.7) | (np.abs(X) > 0.24) & (Y > 0.8) & (Y < 1.06) | (Y > 0.86) & (Y < 1.04) & (np.abs(X) < 0.22)); gd |= (r > b * 1.3) & (r > 0.2) & (sat > 0.27) & (np.abs(Y - 1.668) < 0.022) & (Z > -0.02); gold = bl(ndimage.binary_opening(gd, iterations=1), 1.5); gold = sm(gold, 0.35, 0.65); stone = sm(bl((b > r * 1.25) & (Y > 1.3), 1.5), 0.3, 0.7)
if name == 'mummypriest':
    f = (Z > 0.06) & (Y > 1.02) & (Y < 1.4) & (np.abs(X) < 0.13); stone = sm(bl(f & (g > r * 1.1) & (g > 0.13), 1.5), 0.3, 0.7); gold = sm(bl(f & (r > b * 1.7) & (r > 0.3) & (g > r * 0.55), 1.5), 0.35, 0.65) * (1 - stone)
cloth = sm(bl((sat < 0.42) & (hi > 0.2), 2.5), 0.35, 0.65) * (1 - gold) * (1 - stone)   # (linen, bone and black cloth are grey; dried skin is brown)
if name == 'mummypriest': cloth = np.maximum(cloth, sm(bl((sat < 0.3) | (b > r * 1.1), 2.5), 0.35, 0.65) * (1 - gold) * (1 - stone))
face = sm(Y, 1.49, 1.51) * sm(Z, 0.03, 0.06) * (Y < 1.66); skin = (1 - cloth) * (1 - gold) * (1 - stone)
o = c.copy(); grey = o @ [0.3, 0.59, 0.11]
# dull, dry skin: less red, a little grey dust where it lies upward
o = o * (1 - skin[..., None]) + skin[..., None] * (grey[..., None] * np.array([1.16, 0.98, 0.82]) * 0.55 + o * 0.45) * 0.80
# the linen: old resin and earth in soft stains, dark where it lies low, never one even colour
if name != 'mummypriest':
    n1 = noise(0.055, 1) + 0.6 * noise(0.021, 2); n2 = noise(0.11, 3); st = sm(n1, 0.2, 1.6) * 0.46; k = cloth * (1 - face * 0.7); tint = 1 - k[..., None] * st[..., None] * np.array([0.42, 0.55, 0.68]); o *= tint; o *= 1 - (k * (0.05 + 0.10 * n2 * 0.6))[..., None] * np.array([0.9, 1.0, 1.1])
    if name == 'mummyking': o = np.where(face[..., None] > 0, o * (1 - face[..., None] * (1 - gold[..., None]) * np.array([0.22, 0.32, 0.45])), o)   # (bone, not plaster)
earth = (1 - sm(Y + 0.06 * noise(0.05, 4), 0.02, 0.62)) * 0.55; o = o * (1 - earth[..., None]) + earth[..., None] * (o * 0.35 + grey[..., None] * np.array([0.42, 0.34, 0.26]))
if gold.any(): t = sm(noise(0.03, 6) + 0.7 * noise(0.012, 7), 0.0, 1.6) * gold; o = o * (1 - t[..., None] * np.array([0.45, 0.5, 0.5])) * (1 - 0.12 * gold[..., None])   # (tarnish)
# the embers: the middle of each black socket, as deep as it goes
R_ = np.zeros((RES, RES), np.float32); eye = {}
for s in (-1, 1):
    m = have & (np.abs(X - s * 0.04) < 0.02) & (np.abs(Y - 1.622) < 0.02) & (Z > 0.0) & (hi < 0.13); q = pos[m]; ex, ey = (np.median(q[:, 0]), np.median(q[:, 1])) if len(q) > 40 else (s * 0.04, 1.622); eye[s] = (round(float(ex), 3), round(float(ey), 3), len(q))
    if name == 'mummyking': ex -= s * 0.004
    d = np.hypot(X - ex, Y - ey); w = np.clip(1 - d / (0.0155 if name == 'mummyking' else 0.0125), 0, 1) ** 1.1 * (Z > 0.0) * have; R_ = np.maximum(R_, w); o *= (1 - 0.75 * (np.clip(1 - d / 0.02, 0, 1) ** 0.6 * (Z > 0) * have))[..., None]
rough = 0.94 * cloth + 0.74 * skin + 0.34 * stone + gold * (0.36 + 0.3 * sm(noise(0.03, 6) + 0.7 * noise(0.012, 7), 0, 1.6)); rough = np.where(face > 0.5, np.minimum(rough, 0.8), rough); fine = grey - bl(grey, 6); rough = np.clip(rough - fine * 0.5, 0.22, 1)
Image.fromarray((np.clip(o, 0, 1) * 255).round().astype(np.uint8)).save(j('_col.png')); os.utime(j('_col.png'), (os.path.getmtime(j('_col_clean.png')),) * 2)
Image.fromarray((np.stack([R_, rough, gold * 0.95], -1) * 255).round().astype(np.uint8)).save(j('_mr.png')); print(name, 'eyes', eye, 'gold %.3f stone %.3f cloth %.2f' % (gold[have].mean(), stone[have].mean(), cloth[have].mean()))
