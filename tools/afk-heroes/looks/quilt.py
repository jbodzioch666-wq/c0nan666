"""python quilt.py outdir name '{...}' : after matmap.py - a stitched tunic, its belt, ring mail and leathers painted from one source all the way round, where the front, side and back pictures differ in tone (first vow1, 2026-12-23).
Reads matmap's <name>_kind.png (0 none, 1 rest, 2 steel, 3 gold, 4 cloth, 5 skin, 6 mail). Lengths in metres, y up. {
 axis [half width, half depth] of the trunk (the angle round it becomes a length), cells how many diamonds round, tall one diamond's height, puff how high the filling stands, hem [distance of the seams over the hem, ...],
 cloth [r, g, b] its one colour (else the median), folds how much of the pictures' broad light stays (.4), own of their fine drawing (.12), relief of the model's own normals (.6),
 belt {y [from, to], x, colour, stitch: distance of the seams from its edges}, mail {pitch, colour, dark}, leather [{box [x0 y0 z0 x1 y1 z1], colour, own, folds}, ...], turn [[box, from, to], ...] kinds put right, rivets {r, at [[x, y, z], ...] (each goes to the leather nearest), rings [[side, how far from elbow to wrist, how many], ...]}, smooth [[box, metres], ...] a frayed edge between two stuffs drawn even }"""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
outd, name = sys.argv[1:3]; O = json.loads(sys.argv[3]); j = lambda s: os.path.join(outd, name + s); S = 2048
R = json.load(open(j('_rig.json'))); P = np.array(R['pos'], float); N = np.array(R['nrm'], float); UV = np.array(R['uv'], float); I = np.array(R['idx']).reshape(-1, 3)
if not os.path.exists(j('_nrm_q.png')): Image.open(j('_nrm.png')).save(j('_nrm_q.png'))
img = lambda s: np.asarray(Image.open(j(s)).convert('RGB')).astype(np.float32) / 255
C, NM, MR, MK = img('_col.png'), img('_nrm_q.png') * 2 - 1, img('_mr.png'), img('_mask.png'); KI = np.asarray(Image.open(j('_kind.png')))
pos = np.full((S, S, 3), np.nan); nrm = np.zeros((S, S, 3)); tid = np.zeros((S, S), int); xy = UV * [S, -S] + [0, S]
for t, q in enumerate(I):
    p = xy[q]; x0, y0 = np.maximum(np.floor(p.min(0) - 1).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0) + 1).astype(int), S - 1); xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    a = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; b = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; c = 1 - a - b; e = -.75 / max(abs(d), 1) ** .5; m = (a >= e) & (b >= e) & (c >= e); l_ = np.stack([a[m], b[m], c[m]], 1); y, x = (ys[m] - .5).astype(int), (xs[m] - .5).astype(int); pos[y, x] = l_ @ P[q]; nrm[y, x] = l_ @ N[q]; tid[y, x] = t
have = ~np.isnan(pos[..., 0]); Q = pos[have]; n = len(Q); Nq = nrm[have]; Nq /= np.maximum(np.linalg.norm(Nq, axis=1), 1e-9)[:, None]; tq = tid[have]; K = KI[have].astype(int) - 1; col = C[have]; nm = NM[have]; mr = MR[have]; mk = MK[have]
e1, e2 = P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]; d1, d2 = UV[I[:, 1]] - UV[I[:, 0]], UV[I[:, 2]] - UV[I[:, 0]]; dt = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; dt = np.where(np.abs(dt) < 1e-12, 1e-12, dt)
unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=1), 1e-9)[:, None]; TT = unit((e1 * d2[:, 1:] - e2 * d1[:, 1:]) / dt[:, None])[tq]; BB = unit((e2 * d1[:, :1] - e1 * d2[:, :1]) / dt[:, None])[tq]
lin = lambda c: np.where(c <= .04045, c / 12.92, ((np.clip(c, 0, None) + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - .055); Lw = np.array([.2126, .7152, .0722])
inbox = lambda q: np.all((Q >= q[:3]) & (Q <= q[3:6]), 1)
def mean_near(m, v, r, k=32):   # the mean of v round each texel of m, over about r metres, from a thinned-out set
    w = np.where(m)[0]; key = np.floor(Q[w] / (r / 3)).astype(int); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); ct = np.bincount(inv); ce = np.stack([np.bincount(inv, weights=Q[w, i]) / ct for i in range(3)], 1); mv = np.bincount(inv, weights=v[w]) / ct
    dd, ix = cKDTree(ce).query(Q[w], k=min(k, len(ce)), workers=-1); g = np.exp(-(dd / r * 1.6) ** 2) * np.minimum(ct[ix], 60); return (mv[ix] * g).sum(1) / g.sum(1)
def noise(q, f, seed=0):   # smooth noise, about -1 .. 1
    r = np.random.default_rng(seed); return sum(np.sin(q @ (r.normal(size=3) * f * 6.28) + r.uniform(0, 6.28)) for _ in range(7)) / 2.6
for bx, a_, b_ in O.get('turn', []): K[inbox(bx) & (K == a_)] = b_
for bx, r in O.get('smooth', []):
    m = np.where(inbox(bx))[0]; dd, ix = cKDTree(Q[m]).query(Q[m], k=160, distance_upper_bound=r, workers=-1); ok = np.isfinite(dd); kk = K[m][np.where(ok, ix, 0)]; W = np.stack([((kk == q) & ok).sum(1) for q in range(6)], 1); new = W.argmax(1); new = np.where(W.sum(1) > 6, new, K[m]); print('edge smoothed', int((new != K[m]).sum())); K[m] = new
cl, ml = K == 3, K == 5
# where on the cloth: a length round the trunk (an ellipse's arc, turned to its share of the way round) and the height
aw, ad = O['axis']; th = np.linspace(-np.pi, np.pi, 4001); arc = np.r_[0, np.cumsum(np.hypot(np.diff(aw * np.sin(th)), np.diff(ad * np.cos(th))))]; per = arc[-1]
yb = np.linspace(.4, 1.6, 41); bod = (cl | ml) & (np.abs(Q[:, 0]) < .4); cz = np.array([np.mean([np.percentile(Q[w, 2], 2), np.percentile(Q[w, 2], 98)]) if (w := bod & (np.abs(Q[:, 1] - y) < .03)).sum() > 200 else np.nan for y in yb]); ok = ~np.isnan(cz); cz = ndimage.gaussian_filter1d(np.interp(yb, yb[ok], cz[ok]), 2)
wd = np.array([np.percentile(np.abs(Q[w, 0]), 97) if (w := bod & (np.abs(Q[:, 1] - y) < .03)).sum() > 200 else np.nan for y in yb]); wd = ndimage.gaussian_filter1d(np.interp(yb, yb[ok], wd[ok]), 2)
ang = lambda q: np.arctan2(q[:, 0] / aw, (q[:, 2] - np.interp(q[:, 1], yb, cz)) / ad); share = lambda q: np.interp(ang(q), th, arc) / per; grow = lambda q: np.interp(q[:, 1], yb, wd) / aw   # (0..1 round from the back's middle; how much wider the cloth is here)
cells, tall, puff = O['cells'], O['tall'], O['puff']
bins = 180; tb = np.clip((share(Q) * bins).astype(int), 0, bins - 1); hem = np.array([np.percentile(Q[w, 1], 1) if (w := cl & (tb == i) & (Q[:, 1] < .7)).sum() > 20 else np.nan for i in range(bins)]); o_ = ~np.isnan(hem); hem = ndimage.gaussian_filter1d(np.interp(np.arange(bins), np.where(o_)[0], hem[o_]), 2, mode='wrap')
def quilt(q):   # height of the filling, distance to the nearest seam, length along it
    wob = np.stack([noise(q, 5, 1), noise(q, 5, 2)], 1) * .0035; g = grow(q); u = share(q) * cells + wob[:, 0] * cells / per; v = (q[:, 1] + wob[:, 1]) / tall; gr = np.hypot(cells / (per * g), 1 / tall); a, b = u + v, u - v
    da, db = np.abs(a - np.round(a)) / gr, np.abs(b - np.round(b)) / gr; up = q[:, 1] - np.interp(share(q) * bins - .5, np.arange(bins), hem); hs = O.get('hem', []); dh = np.min([np.abs(up - h) for h in hs], 0) if hs else np.full(len(q), 9.); low = up < max(hs, default=-9); da, db = np.where(low, 9., da), np.where(low, 9., db)
    d = np.minimum(np.minimum(da, db), dh); al = np.where(dh <= np.minimum(da, db), share(q) * per * g, np.where(da < db, b, a) / gr); soft = -.004 * np.log(np.exp(-da / .004) + np.exp(-db / .004) + np.exp(-dh / .004) + 1e-30)
    return puff * (1 - np.exp(-np.clip(soft, 0, .06) / .013)) + .00055 * np.sin(al * 6.283 / .0135 + noise(q, 9, 3) * 2) * np.exp(-d / .007) * (1 - np.exp(-d / .0015)), d, al
def slope(m, f, eps=.0008): h0 = f(Q[m]); return np.stack([(f(Q[m] + TT[m] * eps) - f(Q[m] - TT[m] * eps)) / (2 * eps), (f(Q[m] + BB[m] * eps) - f(Q[m] - BB[m] * eps)) / (2 * eps)], 1)
A = lin(col); lu = np.log(A @ Lw + .005)
def setn(m, s, own):
    q = nm[m].copy(); q[:, :2] = q[:, :2] * own - s; q[:, 2] = np.sqrt(np.clip(1 - np.minimum((q[:, :2] ** 2).sum(1), .8), .05, 1)); nm[m] = unit(q)
# the cloth: one tone; of the pictures only their broad folds, held low
_, d, al = quilt(Q[cl]); c0 = lin(np.array(O['cloth'])) if 'cloth' in O else np.median(A[cl], 0); f3, f12 = mean_near(cl, lu, .03), mean_near(cl, lu, .13); br = np.clip((f3 - f12) * O.get('folds', .4), -.16, .12) + np.clip((lu[cl] - f3) * O.get('own', .12), -.1, .08)
gro = np.exp(-(d / .0021) ** 2); dash = (np.mod(al, .0085) < .0058) * np.exp(-(d / .0013) ** 2); shade = 1 - .16 * np.exp(-d / .006) - .38 * gro + .42 * dash; blt = O.get('belt'); wear = 1 + .035 * noise(Q[cl], 14, 5) + .03 * noise(Q[cl], 60, 6)
A[cl] = c0 * (np.exp(br) * shade * wear)[:, None]; setn(cl, slope(cl, lambda q: quilt(q)[0]), O.get('relief', .6)); mr[cl] = [1, .88, 0]; print('cloth', int(cl.sum()), srgb(c0).round(2), 'round', round(per, 2), 'grow', wd.min().round(2), wd.max().round(2))
def leather(m, c, own, folds=0):
    b_ = mean_near(m, lu, .02); hi = np.clip(lu[m] - b_, -.6, .9); f = np.exp(np.clip(hi * own, -.35, .3) + (np.clip((b_ - mean_near(m, lu, .12)) * folds, -.35, .3) if folds else 0)) * (1 + .07 * noise(Q[m], 25, 7) + .04 * noise(Q[m], 90, 8)); A[m] = lin(np.array(c)) * f[:, None]; mr[m] = [1, .66, 0]
for q in O.get('leather', []): m = inbox(q['box']) & (K == 0); leather(m, q['colour'], q.get('own', .5), q.get('folds', 0)); print('leather', int(m.sum()))
if blt:
    m = (np.abs(Q[:, 0]) < blt['x']) & (Q[:, 1] > blt['y'][0]) & (Q[:, 1] < blt['y'][1]) & (K == 0); lo_ = np.full(bins, np.nan); up_ = lo_.copy()
    for i in range(bins):
        w = m & (tb == i)
        if w.sum() > 30: lo_[i], up_[i] = np.percentile(Q[w, 1], [3, 97])
    o_ = ~np.isnan(lo_); fl = lambda a: ndimage.gaussian_filter1d(ndimage.median_filter(np.interp(np.arange(bins), np.where(o_)[0], a[o_]), 9, mode='wrap'), 2, mode='wrap'); lo_, up_ = fl(lo_), fl(up_); at = share(Q[m]) * bins - .5; ed = np.minimum(Q[m, 1] - np.interp(at, np.arange(bins), lo_), np.interp(at, np.arange(bins), up_) - Q[m, 1]); al = share(Q[m]) * per
    leather(m, blt['colour'], blt.get('own', .45)); ds = np.abs(ed - blt['stitch']); g = np.exp(-(ds / .0016) ** 2); on = np.mod(al, .011) < .0075; A[m] *= (1 - .3 * np.exp(-(ds / .003) ** 2) - .35 * np.exp(-np.clip(ed, 0, 1) / .003))[:, None]; A[m] = A[m] * (1 - (g * on)[:, None] * .7) + lin(np.array([.55, .43, .3])) * (g * on)[:, None] * .7
    nm[m, :2] *= .7; nm[m] = unit(nm[m]); print('belt', int(m.sum()), 'high', float(np.median(up_ - lo_).round(3)))
if O.get('mail') and ml.any():   # rings in rows, every second row half a ring aside and hung through the one above
    M = O['mail']; pt = M['pitch']
    def rings(q):
        u, v = share(q) * per * grow(q) / pt, q[:, 1] / (pt * .62); best = np.zeros(len(q))
        for r in (np.floor(v), np.floor(v) + 1):
            o = (r % 2) * .5; du = (u - o - np.round(u - o)) * pt; dv = (v - r) * pt * .62; rr = np.hypot(du, dv) / (pt * .5); lean = .5 + .5 * np.where(r % 2 > 0, du, -du) / (pt * .5); best = np.maximum(best, np.exp(-((rr - .8) / .2) ** 2) * (.75 + .25 * lean))
        return best
    h = rings(Q[ml]); A[ml] = lin(np.array(M['dark'])) * (1 - h)[:, None] + lin(np.array(M['colour'])) * h[:, None]; A[ml] *= (1 + .15 * noise(Q[ml], 20, 9))[:, None]; setn(ml, slope(ml, lambda q: rings(q) * pt * .14, .0006), .3); mr[ml] = np.stack([np.ones(len(h)), .62 - .12 * h, M.get('metal', .35) * h], 1); print('mail', int(ml.sum()))
rv = O.get('rivets')
if rv:   # iron heads, a dark line where they sit in the leather
    lw = np.where(K == 0)[0]; at = [Q[lw[np.argmin(((Q[lw] - p) ** 2).sum(1))]] for p in rv.get('at', [])]
    for sd, t, k in rv.get('rings', []):
        e_, w_ = np.array(R['joints']['el' + sd]), np.array(R['joints']['wr' + sd]); ax_ = (w_ - e_) / np.linalg.norm(w_ - e_); s_ = (Q[lw] - e_) @ ax_ / np.linalg.norm(w_ - e_); r_ = Q[lw] - e_ - np.outer((Q[lw] - e_) @ ax_, ax_); u_ = np.cross(ax_, [0, 0, 1.]); u_ /= np.linalg.norm(u_); v_ = np.cross(ax_, u_); an = np.arctan2(r_ @ v_, r_ @ u_); on = (np.abs(s_ - t) < .02) & (np.linalg.norm(r_, axis=1) < .11)
        for i in range(k): dd = np.abs(np.angle(np.exp(1j * (an - i * 6.283 / k)))) + np.abs(s_ - t) * 6 + np.where(on, 0, 9); at.append(Q[lw[dd.argmin()]]) if dd.min() < .2 else None
    at = np.array(at); r = rv.get('r', .0055); T_ = cKDTree(at); dq = T_.query(Q)[0]; m = (dq < r * 1.5) & (K == 0); dome = lambda q: .45 * r * np.sqrt(np.clip(1 - (T_.query(q)[0] / r) ** 2, 0, 1)); g = np.clip((r - dq[m]) / .0012, 0, 1)[:, None]; A[m] = A[m] * .45 * (1 - g) + g * lin(np.array(rv.get('colour', [.52, .5, .47]))); setn(m, slope(m, dome, .0006), .4); mr[m] = [1, .66, 0] * (1 - g) + g * [1, .42, .45]; print('rivets', len(at))
mk[:, 2] = np.where(cl, 1, np.where(K >= 0, 0, mk[:, 2])); ed_ = (K == 1) | (K == 2); mk[~ed_ & ~cl] = 0
near = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True)
def save(v, s, f=lambda a: a): o = np.zeros((S, S, 3)); o[have] = f(v); Image.fromarray((np.clip(o[tuple(near)], 0, 1) * 255 + .5).astype(np.uint8)).save(j(s))
save(A, '_col.png', srgb); save(nm, '_nrm.png', lambda a: a * .5 + .5); save(mr, '_mr.png'); save(mk, '_mask.png'); print('done')
