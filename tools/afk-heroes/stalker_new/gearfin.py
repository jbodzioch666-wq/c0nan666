"""Depthcrawl AFK: a painted gear piece finished, between gear.py and packgear.py. python gearfin.py outdir name json
{metal [[y0, y1, least g/r, most g/r, least saturation, most saturation, least light, roughness, tint 0|1] ...] (a texel in one of these is metal), rough [[y0, y1, roughness] ...], bump (the
colours' fine relief into the normals), stretch [y0, y1, factor] (the part between drawn out along the height: the arrow's shortened shaft), sat, tone}. Keeps the first files as *_raw."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as N
outd, name, P = sys.argv[1], sys.argv[2], json.loads(sys.argv[3]); j = lambda s: os.path.join(outd, name + s)
for s in ('_lo.json', '_col.png', '_nrm.png', '_mr.png'):
    r = j(s.replace('.', '_raw.'))
    if not os.path.exists(j(s)): continue
    if not os.path.exists(r) or os.path.getmtime(j('_gear.log')) > os.path.getmtime(r): open(r, 'wb').write(open(j(s), 'rb').read())
R = json.load(open(j('_lo_raw.json'))); V = np.array(R['pos']); I = np.array(R['idx']).reshape(-1, 3); UV = np.array(R['uv']); C = np.asarray(Image.open(j('_col_raw.png')).convert('RGB')).astype(np.float32) / 255; M = np.asarray(Image.open(j('_nrm_raw.png')).convert('RGB')).astype(np.float32) / 127.5 - 1; S = C.shape[0]; own = np.full((S, S), -1); uvp = UV * [S, -S] + [0, S]
for t in range(len(I)):
    p = uvp[I[t]]; x0, y0 = np.floor(p.min(0)).astype(int); x1, y1 = np.ceil(p.max(0)).astype(int); xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1, S - 1) + 1), np.arange(max(y0, 0), min(y1, S - 1) + 1)); X, Y = xs + .5, ys + .5; (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    u = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d; v = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d; q = (u >= -.03) & (v >= -.03) & (u + v <= 1.03); own[ys[q], xs[q]] = t
have = own >= 0; dark = have & (C.max(2) < 0.02); ok = have & ~dark; ix = N.distance_transform_edt(~ok, return_distances=False, return_indices=True); C = C[ix[0], ix[1]]; Y = V[I].mean(1)[np.where(have, own, 0), 1][ix[0], ix[1]]; lin = C ** 2.2
if P.get('views'):   # ({pkl: paintglb.py's _views.pkl, s, o: piece metres / s + o = that model's own frame}: the pictures themselves, texel by texel)
    import pickle; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from paintglb import see, blend; VW = pickle.load(open(P['views']['pkl'], 'rb')); NR = np.array(R['nrm']); T_ = np.where(have)
    # (each texel's place and normal: its triangle's corners weighed by where it lies)
    t_ = own[have]; tr = uvp[I[t_]]; q_ = np.stack([T_[1] + .5, T_[0] + .5], 1); v0, v1, v2 = tr[:, 1] - tr[:, 0], tr[:, 2] - tr[:, 0], q_ - tr[:, 0]; dn = v0[:, 0] * v1[:, 1] - v1[:, 0] * v0[:, 1]; dn = np.where(np.abs(dn) < 1e-9, 1e-9, dn); b1 = np.clip((v2[:, 0] * v1[:, 1] - v1[:, 0] * v2[:, 1]) / dn, 0, 1); b2 = np.clip((v0[:, 0] * v2[:, 1] - v2[:, 0] * v0[:, 1]) / dn, 0, 1); b0 = np.clip(1 - b1 - b2, 0, 1); sb = b0 + b1 + b2; W3 = np.stack([b0, b1, b2], 1) / sb[:, None]; pp = np.einsum('nk,nkj->nj', W3, V[I[t_]]) / P['views']['s'] + np.array(P['views']['o']); nn = np.einsum('nk,nkj->nj', W3, NR[I[t_]]); nn /= np.maximum(np.linalg.norm(nn, axis=1), 1e-6)[:, None]
    KK, WW = zip(*[(lambda r: (r[0] * R_['gain'], r[1]))(see(R_, pp, nn)) for R_ in VW['views']]); pn, tot = blend(np.stack(WW, 1), np.stack(KK, 1), VW['sharp']); f_ = np.clip((tot - 0.08) / 0.42, 0, 1); f_ = (f_ * f_ * (3 - 2 * f_))[:, None]; lin[have] = lin[have] * (1 - f_) + pn * P['views'].get('gain', 1) * f_; lin = lin[ix[0], ix[1]]; C = np.clip(lin, 0, 1) ** (1 / 2.2); print('texels from the pictures', round(float((f_ > .5).mean()), 3))
if P.get('floor'): Lc = lin.mean(2); fl = P['floor'] * np.median(Lc[have]); lin = lin * np.clip((0.35 * Lc + 0.65 * fl) / np.maximum(Lc, 1e-4), 1, 60)[..., None] if fl > 0 else lin   # (a cloth's inside, black in the picture's shade, brought up to dim cloth)
if P.get('even'): le_ = have & (lin[..., 0] > lin[..., 1] * 1.4); L_ = np.log(lin.mean(2) + 1e-3); w_ = N.gaussian_filter(le_.astype(np.float32), 30) + 1e-4; lo_ = N.gaussian_filter(np.where(le_, L_, 0), 30) / w_; rf = np.median(L_[le_]); lin = np.where(le_[..., None], lin * np.exp(np.clip((rf - lo_) * P['even'], -0.7, 1.1))[..., None], lin)   # (the picture's broad shade on the leather)
if P.get('wool') is not None:   # (below this height all is one cloth: a brown or black patch inside it takes its hue and light)
    wl = have & (Y < P['wool']); c_ = lin[wl]; l_ = c_.mean(1); g_ = (c_[:, 1] > c_[:, 0] * 1.02) & (l_ > np.percentile(l_, 50)); hu = np.median(c_[g_] / l_[g_][:, None], 0); f_ = np.clip((c_[:, 0] / np.maximum(c_[:, 1], 1e-4) - 0.9) / 0.1, 0, 1)[:, None]; l2 = np.maximum(l_, 0.75 * np.median(l_[g_]))[:, None]; lin[wl] = (c_ / np.maximum(l_, 1e-4)[:, None] * (1 - f_) + hu * f_) * l2; lin = lin[ix[0], ix[1]]
if P.get('leather'): lea = (lin[..., 0] > lin[..., 1] * 1.55); lin = lin * (1 + (np.array(P['leather']) - 1) * N.gaussian_filter(lea.astype(np.float32), 1.5)[..., None])
L = lin.mean(2, keepdims=True); lin = np.clip(L + (lin - L) * P.get('sat', 1), 0, 1) * P.get('tone', 1); Image.fromarray((lin ** (1 / 2.2) * 255 + .5).astype(np.uint8)).save(j('_col.png'))
s = np.stack([N.gaussian_filter(C[..., i], 0.8) for i in range(3)], -1); mx, mn = s.max(2), s.min(2); sat = (mx - mn) / np.maximum(mx, 1e-3); gr = s[..., 1] / np.maximum(s[..., 0], 1e-3); mr = np.zeros((S, S, 3), np.float32); mr[..., 0] = 1; mr[..., 1] = 0.8
for y0, y1, r in P.get('rough', []): mr[..., 1] = np.where((Y >= y0) & (Y <= y1), r, mr[..., 1])
for y0, y1, g0, g1, s0, s1, l0, r, t in P.get('metal', []):
    m = ((Y >= y0) & (Y <= y1) & (gr >= g0) & (gr <= g1) & (sat >= s0) & (sat <= s1) & (mx > l0)).astype(np.float32); m = N.median_filter(m, 5); m = N.gaussian_filter(m, 0.7); mr[..., 2] = np.maximum(mr[..., 2], m); mr[..., 1] = mr[..., 1] * (1 - m) + r * m; mr[..., 0] = np.where(m > 0.5, t, mr[..., 0]); print('metal', round(float((m > 0.5)[have].mean()), 3))
if P.get('gold'):   # (brass painted as the picture has it, lit: under the game's light a full metal with nothing bright to mirror came out dark bronze)
    k = mr[..., 2:3] * (gr >= 0.7)[..., None]; lin = lin * (1 + (np.array(P['gold']) - 1) * k); Image.fromarray((np.clip(lin, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)).save(j('_col.png')); mr[..., 2] *= P.get('goldmetal', 0.5)
Image.fromarray((mr * 255).clip(0, 255).astype(np.uint8)).save(j('_mr.png'))
bad = M[..., 2] < 0.25; g = (have & ~bad).astype(np.float32); gk = N.gaussian_filter(g, 3); sm = np.stack([N.gaussian_filter(M[..., i] * g, 3) for i in range(3)], -1) / np.maximum(gk, 1e-3)[..., None]; M = np.where((bad & (gk > .02))[..., None], sm, M); b = P.get('bump', 0)
if b: l = N.gaussian_filter(C.mean(2), 0.7); hp = (l - N.gaussian_filter(l, 5)) / (N.gaussian_filter(l, 9) + .06); gy, gx = np.gradient(hp); M[..., 0] -= gx * b; M[..., 1] += gy * b
M /= np.maximum(np.linalg.norm(M, axis=2, keepdims=True), 1e-6); M = M[ix[0], ix[1]]; Image.fromarray(((M + 1) * 127.5).clip(0, 255).astype(np.uint8)).save(j('_nrm.png')); print('sideways normals', round(float((bad & have).mean()), 3))
if P.get('stretch'): y0, y1, f = P['stretch']; y = V[:, 1]; V[:, 1] = np.where(y < y0, y, np.where(y > y1, y + (y1 - y0) * (f - 1), y0 + (y - y0) * f)); R['pos'] = V.tolist()
json.dump(R, open(j('_lo.json'), 'w')); print('box', V.min(0).round(3), V.max(0).round(3))
