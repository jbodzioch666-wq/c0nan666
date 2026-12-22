"""A headwear piece's baked maps put right (after gear.py, before packgear.py): python 3_maps.py outdir name json
json: tone (all), metal [[lo, hi] brightness, the most colour (max-min over max)] or null (cloth and leather only), only [y0, y1] the heights where metal may be,
hue [[r, g, b] linear, share] (cloth drawn to one hue, its light and dark kept), where (an expression of x y z where metal may be), metalMax (brighter is not metal), even [metres, share] (cloth's clouds evened out), brass [least colour, least brightness] (metal of its own colour), iron [brightness, contrast, hammer mark's metres] (the metal one hammered iron), paint [[an expression, [r, g, b]] ...] (painted over), scorch [an expression of x y z: metres over the hem, width] (burnt up from it), gem [r, g, b] (a crystal's colour), specks (metres: dark dots filled from round them), fur [[brightness lo, hi], strength], draw [x', z', y'] (expressions: the points moved), relief (the colour's own fine light and dark into the normal map).
The normal bake leaves many texels on their side where a thin shell's inside lies close behind it: those take the relief round them."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as nd
o, n, P = sys.argv[1], sys.argv[2], json.loads(sys.argv[3]); p = lambda s: os.path.join(o, n + s)
for k in ('_col', '_nrm', '_mr'):   # (re-runnable: gear.py's own kept)
    q = p(k + '_g.png')
    if not os.path.exists(q) or os.path.getmtime(p('_gear.log')) > os.path.getmtime(q): Image.open(p(k + '.png')).convert('RGB').save(q)
if P.get('draw'):   # ([x', z', maybe y'] expressions of x y z: the low points moved, a stiff veil drawn in to the nape; gear.py's own kept)
    q = p('_lo_g.json')
    if not os.path.exists(q) or os.path.getmtime(p('_gear.log')) > os.path.getmtime(q): open(q, 'w').write(open(p('_lo.json')).read())
    R = json.load(open(q)); X = np.array(R['pos'])
    def moved(X): v = {'np': np, 'x': X[:, 0], 'y': X[:, 1], 'z': X[:, 2]}; return np.stack([eval(P['draw'][0], v), eval(P['draw'][2], v) if len(P['draw']) > 2 else X[:, 1], eval(P['draw'][1], v)], 1)
    J = np.stack([(moved(X + e) - moved(X - e)) / 2e-4 for e in np.eye(3) * 1e-4], 2); N_ = np.einsum('nij,nj->ni', np.linalg.inv(J).transpose(0, 2, 1), np.array(R['nrm'])); N_ /= np.linalg.norm(N_, axis=1, keepdims=True)   # (the normals turned with it)
    R['pos'], R['nrm'] = moved(X).round(6).tolist(), N_.round(5).tolist(); json.dump(R, open(p('_lo.json'), 'w'))
R = json.load(open(p('_lo.json'))); C = np.asarray(Image.open(p('_col_g.png'))).astype(np.float32) / 255; S = C.shape[0]; X = np.array(R['pos']); U = np.array(R['uv']) * [S, -S] + [0, S]; F = np.array(R['idx']).reshape(-1, 3)
pos = np.full((S, S, 3), np.nan, np.float32)
for t in F:
    q = U[t]; x0, y0 = np.maximum(np.floor(q.min(0) - 1).astype(int), 0); x1, y1 = np.minimum(np.ceil(q.max(0) + 1).astype(int), S - 1); xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5); (ax, ay), (bx, by), (cx, cy) = q; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    a = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; b = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; c = 1 - a - b; e = -0.75 / max(abs(d), 1) ** 0.5; m = (a >= e) & (b >= e) & (c >= e)
    pos[(ys[m] - 0.5).astype(int), (xs[m] - 0.5).astype(int)] = np.stack([a[m], b[m], c[m]], 1) @ X[t]
have = ~np.isnan(pos[..., 0]); idx = tuple(nd.distance_transform_edt(~have, return_distances=False, return_indices=True)); lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - 0.055)
L = lin(C); y = np.where(have, np.nan_to_num(pos[..., 1]), 0); mx, mn = C.max(2), C.min(2); sat = nd.gaussian_filter((mx - mn) / np.maximum(mx, 1e-3), 1.5); lum = nd.gaussian_filter(mx, 1.5); st = lambda x, lo, hi: np.clip((x - lo) / (hi - lo), 0, 1)
M = np.zeros((S, S), np.float32)
if P.get('metal'): (a, b), sm = P['metal']; M = st(lum, a, b) * (1 - st(sat, sm, sm + 0.08)); y0, y1 = P.get('only', [-9, 9]); M = nd.median_filter(M * st(y, y0 - 0.004, y0) * (1 - st(y, y1, y1 + 0.004)), 5)
if P.get('specks'):   # (small dark dots where a bake ray slipped between the shell's two sides: the colour of the surface round them)
    from scipy.spatial import cKDTree
    q = pos[have]; c_ = L[have]; T_ = cKDTree(q); d_, i_ = T_.query(q, k=40, distance_upper_bound=P['specks']); i_ = np.where(np.isfinite(d_), i_, np.arange(len(q))[:, None]); l_ = c_.mean(1); hi_ = np.percentile(l_[i_], 60, axis=1); bad = l_ < 0.45 * hi_; w_ = (l_[i_] > 0.6 * hi_[:, None]) + 1e-6; c2 = c_.copy(); c2[bad] = (c_[i_[bad]] * w_[bad][..., None]).sum(1) / w_[bad].sum(1)[:, None]; L[have] = c2; print('specks', int(bad.sum()))
if P.get('where'): q0 = np.nan_to_num(pos); M = M * eval(P['where'], {'np': np, 'x': q0[..., 0], 'y': q0[..., 1], 'z': q0[..., 2]})   # (an expression of x y z: where metal may be)
BR = np.zeros((S, S), np.float32)
if P.get('brass'):   # ([the least colour, the least brightness]: warm metal of its own colour, no tier tint (R 0))
    BR = nd.gaussian_filter((st(sat, P['brass'][0], P['brass'][0] + 0.08) * st(lum, P['brass'][1], P['brass'][1] + 0.05) * (C[..., 0] > C[..., 2] * 1.3) > 0.5).astype(np.float32), 0.8); M = M * (1 - BR)
for ex, c_ in P.get('paint', []):   # ([[an expression of x y z az (degrees round the up axis from the front), [r, g, b] linear] ...]: painted over before anything else, its grain kept - as metal where metal may be)
    q0 = np.nan_to_num(pos); k = (eval(ex, {'np': np, 'x': q0[..., 0], 'y': q0[..., 1], 'z': q0[..., 2], 'az': np.degrees(np.arctan2(q0[..., 0], q0[..., 2]))}) & have); gr = np.random.default_rng(2).random((S, S)); gr = nd.gaussian_filter(gr, 2); gr = 1 + (gr - gr.mean()) / gr.std() * 0.12; L[k] = np.array(c_) * gr[k][:, None]; M[k] = 1; lum[k] = 0.2; sat[k] = 0; C = np.where(k[..., None], srgb(L), C); mx, mn = C.max(2), C.min(2)
if P.get('metalMax'): M = M * (1 - st(lum, P['metalMax'], P['metalMax'] + 0.06))   # (pale bone is not steel)
if P.get('gem'):   # ([r, g, b] linear: what the model left bright pink or violet - a crystal - this deep, its facets kept)
    k = (nd.gaussian_filter((np.minimum(C[..., 0], C[..., 2]) > 1.45 * C[..., 1]).astype(np.float32) * (mx > P.get('gemMin', 0.35)), 1) > 0.5)[..., None]; L = np.where(k, np.array(P['gem']) * (0.25 + 1.6 * L.mean(2, keepdims=True)), L); M = M * ~k[..., 0]
FUR = np.zeros((S, S), np.float32); FH = np.zeros((S, S), np.float32)
if P.get('fur'):   # ([[brightness lo, hi], strength]: strands drawn into the fur, light and dark and as relief: noise in space, long down the fur's fall)
    (a, b), k = P['fur']; FUR = nd.gaussian_filter(st(lum, a, b) * (1 - st(sat, 0.22, 0.32)) * (1 - M), 2); q = np.nan_to_num(pos[have]); g = np.random.default_rng(5); an = np.zeros(len(q))
    for f_, w_ in ((420, 1.0), (900, 0.7), (170, 0.6)):
        G = g.random((64, 64, 64)); u = np.stack([q[:, 0] * f_ + q[:, 1] * f_ * 0.12 * np.sin(q[:, 0] * 90), q[:, 1] * f_ / 7, q[:, 2] * f_ + q[:, 1] * f_ * 0.12 * np.cos(q[:, 2] * 80)], 0); an += w_ * (nd.map_coordinates(G, u, order=1, mode='grid-wrap') - 0.5)
    an /= an.std(); FH[have] = an; L = L * np.exp(FH * FUR * k)[..., None]
if P.get('hue'): h = np.array(P['hue'][0], float); h /= h.mean(); k = (P['hue'][1] * (1 - M) * (1 - st(lum, P.get('metalMax', 9), P.get('metalMax', 9) + 0.06)))[..., None]; L = L * (1 - k) + L.mean(2, keepdims=True) * h * k
if P.get('even'):   # ([metres, share]: the cloth's dark and light clouds evened out, its weave kept)
    from scipy.spatial import cKDTree
    q = pos[have]; cl = (M[have] < 0.3) & (lum[have] < P.get('metalMax', 9)); qs = q[cl]; ls = L[have][cl].mean(1); sub = np.random.default_rng(1).choice(len(qs), min(len(qs), 30000), False); t_ = cKDTree(qs[sub]); g0 = np.exp(np.median(np.log(ls + 1e-4))); d_, i_ = t_.query(qs, k=80, distance_upper_bound=P['even'][0]); ok_ = np.isfinite(d_); lg = np.r_[np.log(ls[sub] + 1e-4), 0]; lo_ = np.where(ok_, lg[i_], 0).sum(1) / np.maximum(ok_.sum(1), 1); T_ = L[have]; T_[cl] *= np.exp((np.log(g0) - lo_) * P['even'][1])[:, None]; L[have] = T_
HM = np.zeros((S, S), np.float32)
if P.get('iron'):   # ([its middle brightness (linear), how much of its light and dark is kept, the hammer marks' size in metres]: the metal one hammered iron)
    from scipy.spatial import cKDTree
    t_, k_, h_ = P['iron']; lm = L.mean(2); md = np.median(lm[have & (M > 0.5)]); g_ = np.array([1.0, 0.985, 0.96]); Li = (t_ * (np.maximum(lm, 1e-4) / md) ** k_)[..., None] * g_; q = pos[have]; rg = np.random.default_rng(7); c_ = q[rg.choice(len(q), 60000)]; keep_ = []; tr = cKDTree(c_); dead = np.zeros(len(c_), bool)
    for i_ in range(len(c_)):
        if not dead[i_]: keep_.append(i_); dead[tr.query_ball_point(c_[i_], h_ * 0.75)] = True
    d_ = cKDTree(c_[keep_]).query(q)[0] / h_; HM[have] = np.clip(d_, 0, 1) ** 2; Li *= (0.86 + 0.32 * HM)[..., None]; L = L * (1 - M[..., None]) + Li * M[..., None] / P.get('metalTone', P.get('tone', 1))
BO = st(lum, P.get('metalMax', 9), P.get('metalMax', 9) + 0.06)[..., None] if P.get('pale') else 0   # (`pale`: the bone's own tone)
L = L * (1 - BO) * (P.get('tone', 1) * (1 - M) + P.get('metalTone', P.get('tone', 1)) * M)[..., None] + L * BO * P.get('pale', 1)
if P.get('scorch'):   # ([an expression of x y z: metres over the hem, width]: burnt black up from a hem cut anew, ragged)
    q0 = np.nan_to_num(pos); d_ = eval(P['scorch'][0], {'np': np, 'x': q0[..., 0], 'y': q0[..., 1], 'z': q0[..., 2]}); G = np.random.default_rng(3).random((32, 32, 32)); n_ = nd.map_coordinates(G, [q0[..., 0] * 160, q0[..., 1] * 90, q0[..., 2] * 160], order=1, mode='grid-wrap'); b_ = (1 - st(d_, P['scorch'][1] * (0.35 + 0.9 * n_), P['scorch'][1] * (0.75 + 0.9 * n_)))[..., None]; L = L * (1 - b_) + np.array([0.012, 0.011, 0.012]) * (0.6 + 0.8 * n_[..., None]) * b_
A = np.clip(srgb(L), 0, 1)[idx]; Image.fromarray((A * 255 + 0.5).astype(np.uint8)).save(p('_col.png'))
mr = np.zeros((S, S, 3), np.float32); mr[..., 0] = 1; mr[..., 1] = 0.9 * (1 - M) + P.get('rough', 0.45) * M; mr[..., 2] = np.maximum(M, 0.95 * BR); mr[..., 0] = 1 - BR; mr[..., 1] = mr[..., 1] * (1 - BR) + 0.38 * BR; Image.fromarray((mr[idx] * 255).astype(np.uint8)).save(p('_mr.png'))
N = np.asarray(Image.open(p('_nrm_g.png'))).astype(np.float32) / 127.5 - 1; ok = have & (N[..., 2] > 0.55); ok = nd.binary_opening(ok, iterations=1); w = ok.astype(np.float32); g = nd.gaussian_filter(w, 3); B = np.stack([nd.gaussian_filter(N[..., i] * w, 3) / np.maximum(g, 1e-3) for i in (0, 1)], -1) * st(g, 0.02, 0.15)[..., None]; N2 = np.where(ok[..., None], N[..., :2], B)
h = A.mean(2) + FH * FUR * 0.03 + HM * M * 0.12; h = nd.gaussian_filter(h, 0.8); h = h - nd.gaussian_filter(h, 6); gy, gx = np.gradient(h); r = P.get('relief', 3); V = np.stack([N2[..., 0] - gx * r, N2[..., 1] + gy * r, np.maximum(np.sqrt(np.clip(1 - (N2 ** 2).sum(2), 0, 1)), 0.3)], -1); V /= np.linalg.norm(V, axis=2, keepdims=True); Image.fromarray(((V[idx] + 1) * 127.5).astype(np.uint8)).save(p('_nrm.png'))
print(n, 'metal %.2f' % M[have].mean(), 'normals kept %.2f' % ok[have].mean(), 'mean colour', (A[have].mean(0) * 255).round())
