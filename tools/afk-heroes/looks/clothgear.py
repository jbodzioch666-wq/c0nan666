"""Depthcrawl AFK heroes: a cloth class's gear piece (hood, staff, censer) finished: after gear.py, before packgear.py and mask.py --pic.
python clothgear.py outdir name json          (re-runnable: gear.py's own maps are kept as _col_g.png, _nrm_g.png)
json (expressions speak of x y z, metres from the piece's origin, nx ny nz the normal, az degrees round the up axis from the front, r = hypot(x, z), and L A B, the texel's Lab colour averaged over `smooth` metres):
 paint [{pic, mask, on: front | back | both, only: expr}]   a picture seen square-on laid on by the two outlines (finish.py's)
 kinds [[expr, kind], ...]   the later wins; main (R) unless told: main | trim (G) | second (B) | own | metal (the last two keep their colour in every finish)
 vote n   texels voting (3 mm);  tint [[expr, [r, g, b] sRGB 0-255, share, light kept], ...] recoloured;  gain [[expr, times], ...]
 fur [[expr, strength], ...]  strands drawn into fur (`strand` how long, 7);  rough {kind: r}, shine [[expr, metalness, roughness], ...];  glow [[expr, strength], ...] -> _glow.png;  rim m   an open cap's lowest edge: slivers that stand out of it within m of its lower line are drawn in to the radius just over it (_lo.json written again from _lo_g.json);  relief k  the colours' own fine light and dark in the normal map
Writes _col, _nrm, _mr, _mask (and _glow)."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
H_ = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(H_, '..', 'hdet')); src = open(os.path.join(H_, 'finish.py'), encoding='utf8').read(); src = src[src.index('from lab import lab'):]; g = {'sys': sys, 'os': os, 'json': json, 'np': np, 'Image': Image, 'nd': nd}
exec(src[:src.index('# ---- the kinds')], g); o, n, P, p, Q, N, have, idx, S, V, lab = [g[k] for k in ('o', 'n', 'P', 'p', 'Q', 'N', 'have', 'idx', 'S', 'V', 'lab')]; col = np.clip(g['col'], 0, 1); lin, srgb = g['lin'], g['srgb']
if P.get('rim'):
    R_ = json.load(open(p('_lo_g.json'))); X_ = np.array(R_['pos']); r_ = np.hypot(X_[:, 0], X_[:, 2]); a_ = (np.degrees(np.arctan2(X_[:, 0], X_[:, 2])) // 10).astype(int); q_ = r_.copy()
    for b_ in np.unique(a_): m = a_ == b_; y_ = X_[m, 1].min(); c_ = m & (X_[:, 1] > y_ + P['rim']) & (X_[:, 1] < y_ + .024); e_ = m & (X_[:, 1] <= y_ + P['rim']); q_[e_] = np.minimum(q_[e_], np.percentile(r_[c_], 97) if c_.sum() > 5 else 9)
    X_[:, [0, 2]] *= (q_ / np.maximum(r_, 1e-6))[:, None]; print(n, 'rim points drawn in', int((q_ < r_ - 1e-4).sum())); R_['pos'] = X_.round(5).tolist(); json.dump(R_, open(p('_lo.json'), 'w'))
T = cKDTree(Q); LB = lab(col.reshape(1, -1, 3).astype(np.float64)).reshape(-1, 3); _, i = T.query(Q, k=16, distance_upper_bound=P.get('smooth', .002), workers=-1); ok = i < len(Q); i = np.where(ok, i, 0); LM = (LB[i] * ok[..., None]).sum(1) / ok.sum(1)[:, None]
V.update(L=LM[:, 0], A=LM[:, 1], B=LM[:, 2], r=np.hypot(Q[:, 0], Q[:, 2])); ev = lambda s: np.broadcast_to(np.asarray(eval(s, dict(V))), len(Q))
KN = ['main', 'trim', 'second', 'own', 'metal']; K = np.zeros(len(Q), int)
for ex, kd in P.get('kinds', []): K = np.where(ev(ex).astype(bool), KN.index(kd), K)
if P.get('vote', 24): _, i = T.query(Q, k=P.get('vote', 24), distance_upper_bound=P.get('near', .003), workers=-1); ok = i < len(Q); i = np.where(ok, i, 0); K = np.stack([((K[i] == q) & ok).sum(1) for q in range(5)], 1).argmax(1)
for ex, k_ in P.get('gain', []): col = np.where(ev(ex).astype(bool)[:, None], srgb(np.clip(lin(col) * k_, 0, 1)), col)
for ex, c, sh, kp in P.get('tint', []):
    m = ev(ex).astype(bool)
    if m.any(): l_ = lin(col[m]) @ [.2126, .7152, .0722]; t_ = lin(np.array(c) / 255.) * (np.maximum(l_, 1e-4) / np.median(l_))[:, None] ** kp; col[m] = srgb(np.clip(lin(col[m]) * (1 - sh) + t_ * sh, 0, 1))
if P.get('fur'):   # (strands drawn into the fur: noise in space, long down its fall: headwear/3_maps.py's)
    g_ = np.random.default_rng(5); an = np.zeros(len(Q))
    for f_, w_ in ((420, 1.), (900, .7), (170, .6)): G_ = g_.random((64, 64, 64)); u = np.stack([Q[:, 0] * f_ + Q[:, 1] * f_ * .12 * np.sin(Q[:, 0] * 90), Q[:, 1] * f_ / P.get('strand', 7), Q[:, 2] * f_ + Q[:, 1] * f_ * .12 * np.cos(Q[:, 2] * 80)], 0); an += w_ * (nd.map_coordinates(G_, u, order=1, mode='grid-wrap') - .5)
    an /= an.std(); w = np.zeros(len(Q))
    for ex, k_ in P['fur']: w = np.where(ev(ex).astype(bool), k_, w)
    col = srgb(np.clip(lin(col) * np.exp(an * w)[:, None], 0, 1))
def pic(v): A = np.zeros((S, S) + v.shape[1:], np.float32); A[have] = v; return A[idx]
sm = np.stack([nd.gaussian_filter(pic((K == q).astype(np.float32)), .8) for q in range(5)], -1); Image.fromarray((pic(col.astype(np.float32)) * 255 + .5).astype(np.uint8)).save(p('_col.png'))
ro = {'main': .88, 'trim': .42, 'second': .88, 'own': .75, 'metal': .36, **P.get('rough', {})}; R_ = np.array([ro[k] for k in KN])[K]; M = np.isin(K, (1, 4)).astype(float)
for ex, m_, r_ in P.get('shine', []): q = ev(ex).astype(bool); M[q] = m_; R_[q] = r_
own = pic((K == 4).astype(np.float32)); Image.fromarray((np.clip(np.stack([1 - np.clip(own, 0, 1), pic(R_.astype(np.float32)), pic(M.astype(np.float32))], -1), 0, 1) * 255).astype(np.uint8)).save(p('_mr.png')); Image.fromarray((np.clip(sm[..., :3], 0, 1) * 255).astype(np.uint8)).save(p('_mask.png'))
nm = np.asarray(Image.open(p('_nrm_g.png'))).astype(np.float32) / 127.5 - 1; bad = (nm[..., 2] < .35) | ~have; w = nd.gaussian_filter((~bad).astype(np.float32), 3); sf = np.stack([nd.gaussian_filter(nm[..., c] * ~bad, 3) for c in range(3)], -1) / np.maximum(w, 1e-3)[..., None]; nm = np.where((bad & (w > .02))[..., None], sf, np.where(bad[..., None], [0, 0, 1], nm)); print(n, 'normals mended', round(float((bad & have).sum() / have.sum()), 3))
if P.get('relief'): l_ = pic((lin(col) @ np.array([.2126, .7152, .0722])).astype(np.float32)); l_ = np.log(l_ + .01); h = nd.gaussian_filter(l_, .7) - nd.gaussian_filter(l_, 4); gy, gx = np.gradient(np.clip(h, -.5, .5)); inn = nd.binary_erosion(have, iterations=2); nm[..., 0] -= gx * P['relief'] * inn; nm[..., 1] += gy * P['relief'] * inn
nm /= np.maximum(np.linalg.norm(nm, axis=2, keepdims=True), 1e-6); Image.fromarray(((nm + 1) * 127.5).astype(np.uint8)).save(p('_nrm.png'))
if P.get('glow'):
    G = np.zeros(len(Q), np.float32)
    for ex, s_ in P['glow']: G = np.maximum(G, np.clip(ev(ex).astype(np.float32), 0, 1) * s_)
    Image.fromarray((nd.gaussian_filter(pic(G), .7) * 255).astype(np.uint8)).save(p('_glow.png'))
elif os.path.exists(p('_glow.png')): os.remove(p('_glow.png'))
print(n, {k: round(float((K == q).mean()), 3) for q, k in enumerate(KN)})
