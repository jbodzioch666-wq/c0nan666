"""Depthcrawl AFK heroes: a flat gear piece (an axe, a blade) painted from its own picture (after gear.py, before packgear.py).
python gearpaint.py outdir name picture.png mask.png [--metal json] [--tone t] [--flipx]
The picture (seen square-on, its cut-out beside it: matte.py) is laid on both faces of the low mesh by the two outlines (row by row:
each height's left and right edge in the picture on the mesh's own), the narrow sides take the nearest painted texels. The metal map is
drawn from the picture: steel where it is little coloured AND inside one of the --metal boxes [[y0, y1] metres, ...] (default: all),
rough by its darkness (blackened iron duller than a ground edge). Keeps gear.py's maps as _col_g.png / _mr_g.png."""
import sys, os, json, argparse
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
ap = argparse.ArgumentParser(); ap.add_argument('outd'); ap.add_argument('name'); ap.add_argument('pic'); ap.add_argument('mask'); ap.add_argument('--metal', default=''); ap.add_argument('--tone', type=float, default=1.0); ap.add_argument('--flipx', action='store_true')
ap.add_argument('--sat', type=float, default=0.2); ap.add_argument('--dark', type=float, default=0.62, help='the metal value of the blackened iron (the ground edge: 1)')
a = ap.parse_args(); f = lambda s: os.path.join(a.outd, a.name + s)
R = json.load(open(f('_lo.json'))); P = np.array(R['pos']); N = np.array(R['nrm']); UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3)
for s in ('_col', '_mr'):
    if not os.path.exists(f(s + '_g.png')): Image.open(f(s + '.png')).save(f(s + '_g.png'))
base = np.asarray(Image.open(f('_col_g.png')).convert('RGB')).astype(np.float32) / 255; RES = base.shape[0]
im = np.asarray(Image.open(a.pic).convert('RGB')).astype(np.float32) / 255; M = np.asarray(Image.open(a.mask).convert('L').resize((im.shape[1], im.shape[0]))) > 127
lab, n = ndimage.label(M); M = lab == 1 + np.argmax(ndimage.sum(M, lab, range(1, n + 1)))
# colours just inside the outline spread out past it: no backdrop at the edges
idx = ndimage.distance_transform_edt(~ndimage.binary_erosion(M, iterations=2), return_distances=False, return_indices=True); im = im[idx[0], idx[1]]
rows = np.where(M.any(1))[0]; r0, r1 = rows.min(), rows.max() + 1; y0, y1 = P[:, 1].min(), P[:, 1].max(); X = -P[:, 0] if a.flipx else P[:, 0]
# each height's edges: the picture's and the mesh's (points along its triangles' edges)
E = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); t = np.linspace(0, 1, 60)[:, None]
px = (X[E[:, 0]] * (1 - t) + X[E[:, 1]] * t).ravel(); py = (P[E[:, 0], 1] * (1 - t) + P[E[:, 1], 1] * t).ravel(); K = 500; b = np.clip(((py - y0) / (y1 - y0) * K).astype(int), 0, K - 1)
L = np.full(K, 9.0); H = np.full(K, -9.0); np.minimum.at(L, b, px); np.maximum.at(H, b, px); pr = np.clip(((r1 - 1 - rows) / (r1 - r0) * K).astype(int), 0, K - 1)
PL = np.full(K, 1e9); PH = np.full(K, -1.0); first = M.argmax(1)[rows]; last = M.shape[1] - M[:, ::-1].argmax(1)[rows]; np.minimum.at(PL, pr, first); np.maximum.at(PH, pr, last)
fix = lambda v, bad: np.interp(np.arange(K), np.where(~bad)[0], v[~bad]); L = fix(L, L > 8); H = fix(H, H < -8); PL = fix(PL, PL > 1e8); PH = fix(PH, PH < 0)
pos = np.full((RES, RES, 3), np.nan, np.float32); nrm = np.zeros((RES, RES, 3), np.float32); xy = UV * [RES, -RES] + [0, RES]
for q in I:
    p = xy[q]; x0, yy0 = np.maximum(np.floor(p.min(0) - 1).astype(int), 0); x1, yy1 = np.minimum(np.ceil(p.max(0) + 1).astype(int), RES - 1); xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(yy0, yy1 + 1) + 0.5)
    (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    l0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; l1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; l2 = 1 - l0 - l1; e = -0.75 / max(abs(d), 1) ** 0.5; m = (l0 >= e) & (l1 >= e) & (l2 >= e)
    if not m.any(): continue
    B = np.clip(np.stack([l0[m], l1[m], l2[m]], 1), 0, 1); B /= B.sum(1, keepdims=True); r, c = (ys[m] - 0.5).astype(int), (xs[m] - 0.5).astype(int); pos[r, c] = B @ P[q]; nrm[r, c] = B @ N[q]
have = ~np.isnan(pos[..., 0]); Q = pos[have]; Nq = nrm[have] / np.maximum(np.linalg.norm(nrm[have], axis=1), 1e-9)[:, None]; qx = -Q[:, 0] if a.flipx else Q[:, 0]
g = np.clip((Q[:, 1] - y0) / (y1 - y0) * K - 0.5, 0, K - 1.001); at = lambda v: np.interp(g, np.arange(K), v)
u = np.clip((qx - at(L)) / np.maximum(at(H) - at(L), 1e-5), 0, 1); u = at(PL) + u * (at(PH) - at(PL)); v = r1 - 1 - (Q[:, 1] - y0) / (y1 - y0) * (r1 - r0 - 1)
c = np.stack([ndimage.map_coordinates(im[..., i], [v, u], order=1, mode='nearest') for i in range(3)], 1); w = np.clip((np.abs(Nq[:, 2]) - 0.2) / 0.3, 0, 1)
src = np.where(w > 0.9)[0]; dst = np.where(w < 1)[0]; dd, i = cKDTree(Q[src]).query(Q[dst], k=6); near = c[src[i]].mean(1); c[dst] = c[dst] * w[dst, None] + near * (1 - w[dst, None])
mx, mn = c.max(1), c.min(1); sat = (mx - mn) / np.maximum(mx, 1e-3); mt = np.clip((a.sat - sat) / 0.08, 0, 1)
if a.metal: mt = mt * np.any([(Q[:, 1] > p0) & (Q[:, 1] < p1) for p0, p1 in json.loads(a.metal)], 0); 
if a.metal: mt = np.maximum(mt, 0.0)
br = np.clip((mx - 0.25) / 0.35, 0, 1); val = mt * (a.dark + (1 - a.dark) * br); ro = np.where(mt > 0.5, 0.62 - 0.3 * br, 0.78)
lin = lambda x: np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4); srgb = lambda x: np.where(x <= 0.0031308, x * 12.92, 1.055 * np.clip(x, 1e-9, None) ** (1 / 2.4) - 0.055)
out = base.copy(); out[have] = np.clip(srgb(lin(c) * a.tone), 0, 1); mr = np.zeros_like(base); mr[..., 0] = 1; mr[..., 1] = 0.78; tmp = mr[have]; tmp[:, 1] = ro; tmp[:, 2] = val; mr[have] = tmp
ix = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True)
Image.fromarray((out[ix[0], ix[1]] * 255).astype(np.uint8)).save(f('_col.png')); Image.fromarray((mr[ix[0], ix[1]] * 255).astype(np.uint8)).save(f('_mr.png')); print('metal share', float((val > 0.5).mean()), 'painted', float((w > 0.5).mean()))
