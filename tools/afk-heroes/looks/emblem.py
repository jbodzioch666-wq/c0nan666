"""Depthcrawl AFK heroes: a crisp emblem. TRELLIS makes of a small raised emblem a crumpled patch. This cuts the emblem's own outline out of the picture, takes the
patch off the model (before stage2: a smooth plate under it, by the plate round it), and matmap.py then lays outline, metal and relief on from the picture.
python emblem.py outdir name '[["front", u0, v0, u1, v1, {"sat": 0.3, "hue": [28, 62], "raise": 0.003}], ["back", ...]]'   (boxes in the picture's pixels, a loose fit round the emblem; "poly": [[u, v] ...] its outline by hand where a glare eats into its gold; "deep": how far off the plate TRELLIS's lump stands, "lean" < 1: the plate leans to what lies behind)
Writes <name>_emb<i>.npz (soft outline and height, in the picture's pixels) and <name>_V.npy (the model's points; as they were: _V_emb.npy), <name>_emb.jpg to look at."""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
outd, name = sys.argv[1:3]; L = json.loads(sys.argv[3]); j = lambda s: os.path.join(outd, name + s)
if not os.path.exists(j('_V_emb.npy')): np.save(j('_V_emb.npy'), np.load(j('_V.npy')))
V = np.load(j('_V_emb.npy')).copy(); views = []   # Blender's frame: x, y (front is -), z up
for i, (tag, u0, v0, u1, v1, o) in enumerate(L):
    z = np.load(j('_' + tag + '.npz')); im = np.asarray(Image.open(str(z['ref'])).convert('RGB')).astype(np.float32) / 255; H, W = im.shape[:2]; k, tx, ty, q = [float(z[c]) for c in ('k', 'tx', 'ty', 'Q')]
    c = im[v0:v1, u0:u1]; mx, mn = c.max(2), c.min(2); d = np.maximum(mx - mn, 1e-6); r, g, b = c[..., 0], c[..., 1], c[..., 2]; hue = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, 5)) * 60; s = (mx - mn) / np.maximum(mx, 1e-3); h0, h1 = o.get('hue', [24, 64])
    m = (ndimage.gaussian_filter(s, 1.0) > o.get('sat', 0.26)) & (hue > h0) & (hue < h1) | ((s > o.get('pale', 0.1)) & (mx > 0.8) & (hue > h0 - 4) & (hue < h1 + 6)); m = ndimage.binary_closing(m, iterations=o.get('close', 3)); m = ndimage.binary_fill_holes(m) if o.get('fill') else m; m = ndimage.binary_opening(m, iterations=1)
    lb, n = ndimage.label(m); sz = ndimage.sum(m, lb, range(1, n + 1)); m = np.isin(lb, 1 + np.where(sz > max(sz) * 0.04)[0])
    for a_ in o.get('add', []): m[a_[1] - v0:a_[3] - v0, a_[0] - u0:a_[2] - u0] = 1   # (a glare)
    if 'add' in o: m = ndimage.gaussian_filter(m.astype(np.float32), 2) > 0.5
    if 'poly' in o: di_ = Image.new('L', (4 * (u1 - u0), 4 * (v1 - v0))); ImageDraw.Draw(di_).polygon([((x_ - u0) * 4, (y_ - v0) * 4) for x_, y_ in o['poly']], fill=255); m = np.asarray(di_.resize((u1 - u0, v1 - v0), Image.LANCZOS)) > 127
    if 'cut' in o: vv, uu = np.mgrid[v0:v1, u0:u1]; m &= ~((vv > o['cut'][0]) & (np.abs(uu - o['cut'][1]) > o['cut'][2]))   # (below that line only its tip: a border runs there)
    M = np.zeros((H, W), np.float32); M[v0:v1, u0:u1] = m; soft = ndimage.gaussian_filter(M, 1.0); lum = im.mean(2); fine = ndimage.gaussian_filter(lum, 1.2) - ndimage.gaussian_filter(lum, 7)
    inn = ndimage.distance_transform_edt(M > 0.5) / k; rise = o.get('raise', 0.003); hgt = rise * (0.45 * np.clip(inn / 0.0012, 0, 1) + 0.55 * np.clip(inn / 0.009, 0, 1) ** 0.7) + np.clip(fine, -0.12, 0.12) * M * o.get('fine', 0.008); hgt = ndimage.gaussian_filter(hgt, 1.0)
    np.savez_compressed(j('_emb%d.npz' % i), tag=tag, box=[u0, v0, u1, v1], low=o['cut'][0] if 'cut' in o else H, m=soft, h=hgt.astype(np.float32))
    # the plate under it
    sg = 1 if tag == 'front' else -1; u, v = V[:, 0] * sg * k + tx, ty - V[:, 2] * k; at = [(v + .5) / q - .5, (u + .5) / q - .5]; u, v = u + ndimage.map_coordinates(z['fx'], at, order=1, mode='nearest'), v + ndimage.map_coordinates(z['fy'], at, order=1, mode='nearest')
    mg = int(0.03 * k); near = (u > u0 - mg) & (u < u1 + mg) & (v > v0 - mg) & (v < v1 + mg) & ((V[:, 1] < 0) if sg > 0 else (V[:, 1] > 0)); ix = np.where(near)[0]
    # (only the outermost skin there)
    cu, cv = (u[ix] / 5).astype(int), (v[ix] / 5).astype(int); key = cu * 10000 + cv; o_ = np.argsort(key); dep = V[ix, 1] * sg; _, inv = np.unique(key, return_inverse=True); f = np.full(inv.max() + 1, 9.0); np.minimum.at(f, inv, dep); ix = ix[dep < f[inv] + 0.012]; deep_ = np.setdiff1d(np.where(near)[0], ix)
    di = ndimage.distance_transform_edt(M < 0.5)[np.clip(v[ix], 0, H - 1).astype(int), np.clip(u[ix], 0, W - 1).astype(int)] / k; x, zz, y = V[ix, 0], V[ix, 2], V[ix, 1]; cx, cz = x.mean(), zz.mean(); X, Z = (x - 0) / .08, (zz - cz) / .08
    B = np.stack([np.ones_like(X), X, np.abs(X), Z, X * X, Z * Z, X * Z, np.abs(X) * Z, X ** 3, np.abs(X) ** 3, Z ** 3, X * X * Z, X * Z * Z, np.abs(X) * Z * Z, Z ** 4], 1); use = (di > o.get('from', 0.004)) & (di < o.get('ring', 0.022)); w = np.ones(use.sum())
    for _ in range(8): co = np.linalg.lstsq(B[use] * w[:, None], y[use] * w, rcond=None)[0]; e = B[use] @ co - y[use]; w = 1 / np.maximum(np.abs(e), 0.0008) ** .5 * np.where(e * sg > 0.002, o.get('lean', 1), 1); e = np.abs(e)
    t = np.clip((0.009 - di) / 0.006, 0, 1); t = t * t * (3 - 2 * t) * (np.abs(B @ co - y) < o.get('deep', 0.016)); new = y + (B @ co - y) * t; print(tag, 'gold px', int(m.sum()), 'points laid flat', int((t > .5).sum()), 'moved mm: mean', round(float(np.abs(new - y)[t > .5].mean() * 1000), 2), 'most', round(float(np.abs(new - y).max() * 1000), 2), 'ring off mm', round(float(np.median(e) * 1000), 2)); V[ix, 1] = new
    dd_ = ndimage.distance_transform_edt(M < 0.5)[np.clip(v[deep_], 0, H - 1).astype(int), np.clip(u[deep_], 0, W - 1).astype(int)] / k; q_ = deep_[dd_ < 0.006]; X, Z = V[q_, 0] / .08, (V[q_, 2] - cz) / .08   # (what lay behind an emblem that stood off the plate: 6 mm under it now)
    B = np.stack([np.ones_like(X), X, np.abs(X), Z, X * X, Z * Z, X * Z, np.abs(X) * Z, X ** 3, np.abs(X) ** 3, Z ** 3, X * X * Z, X * Z * Z, np.abs(X) * Z * Z, Z ** 4], 1); V[q_, 1] = sg * np.maximum(sg * V[q_, 1], sg * (B @ co) + 0.006); print('behind it', len(q_))
    hh = np.clip(hgt[v0:v1, u0:u1] / rise, 0, 1.3) / 1.3; views.append(np.concatenate([c, c * m[..., None], np.repeat(hh[..., None], 3, 2)], 1))
np.save(j('_V.npy'), V); w = max(a.shape[1] for a in views); Image.fromarray((np.concatenate([np.pad(a, ((0, 0), (0, w - a.shape[1]), (0, 0))) for a in views]) * 255).clip(0, 255).astype(np.uint8)).resize((w * 2, 2 * sum(a.shape[0] for a in views))).save(j('_emb.jpg'), quality=92)
