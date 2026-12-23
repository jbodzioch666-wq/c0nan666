"""The Shieldwarden's new gear (looks 1, 3, 4): a baked piece's colours made neutral, its trim crisp, its masks drawn. After gear.py, before packgear.py.
python finish.py outdir name json        (re-runnable: gear.py's own maps kept as _col_g.png, _nrm_g.png)
json (expressions speak of x y z, the game's frame in metres, nx ny nz the normal, az degrees round the up axis from the front; from `rest` on also of L A B, the texel's own Lab colour, and L5 A5, the same evened over 5 texels):
 paint [{pic, on: front|back|both, flipy, flipx, sym: l|r, only: expr, bg, mask (its cut-out by matte.py; else told from the backdrop)}]  a picture seen square-on laid on by the two outlines, row by row (sym: that half of the picture on both sides)
 sides  true: the narrow sides (between front and back) take the nearest painted colours
 rest [[expr, kind], ...]     there, all that is not cloth, leather or dark is `kind`
 part [[expr, [r, g, b] sRGB 0-255, keep, kind], ...]   a place repainted that colour, `keep` of its light and dark left; kind steel | gold | cloth | leather | wood | dark
 force [[expr, kind], ...]    a place's kind given (else by colour)
 gold [r, g, b, keep], steel [r, g, b, keep], cloth [r, g, b, keep], leather [r, g, b, keep], dark [r, g, b, keep]   each kind's own neutral colour and how much of the light and dark under `blur` metres is left
 kinds "model"   what is gold and cloth is read from the model's own colours, not from the picture laid on it (a raised emblem's edges lie where the model has them)
 warm [lo, hi]   Lab b - 0.35 a from which a texel is gold;  red [lo, hi]  Lab a from which it is cloth or leather (`redis`)
 clean n   the kinds' map cleaned of specks under n texels;  blur metres;  raise k   gold stands k over the steel in the normal map;  relief k  the colours' own fine light and dark as relief
 bulge [across, up, tilt]   a flat face's normals opened out as a shallow bowl's
 liner [y0, y1, az, gap]   a closed helm's dark inside: a sheet `gap` metres within its shell from height y0 to y1, `az` degrees to either side, so no skin shows in slits and holes (_lo.json is written again, the first kept as _lo_g.json)
 strap {pts, w, rgb}   a kettle hat's chin strap
 patch {x, y0, y1, drop: expr, ridge [m, waves]}   a clean steel sheet over the back in place of the triangles `drop` takes away
 seam [lo, hi]  how dark a line must be to glow
 hide true   a piece of leather: `steel` is its main leather, no metal but the gold
 glow [[kind | "seam" | "fuller", expr, strength], ...]
Writes _col, _nrm, _mr, _mask (R steel, G gold, B cloth) and _glow (only with `glow`)."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hdet'))
from lab import lab
o, n, P = sys.argv[1], sys.argv[2], json.loads(sys.argv[3]); p = lambda s: os.path.join(o, n + s)
for k in ('_col', '_nrm'):
    q = p(k + '_g.png')
    if not os.path.exists(q) or os.path.getmtime(p('_gear.log')) > os.path.getmtime(q): Image.open(p(k + '.png')).convert('RGB').save(q)
if not os.path.exists(p('_lo_g.json')) or os.path.getmtime(p('_gear.log')) > os.path.getmtime(p('_lo_g.json')): json.dump(json.load(open(p('_lo.json'))), open(p('_lo_g.json'), 'w'))
R = json.load(open(p('_lo_g.json'))); X = np.array(R['pos']); NV = np.array(R['nrm']); F = np.array(R['idx']).reshape(-1, 3)
C = np.asarray(Image.open(p('_col_g.png')).convert('RGB')).astype(np.float32) / 255; S = C.shape[0]; U = np.array(R['uv']) * [S, -S] + [0, S]
pos = np.full((S, S, 3), np.nan, np.float32); nrm = np.zeros((S, S, 3), np.float32)
for t in F:
    q = U[t]; x0, y0 = np.maximum(np.floor(q.min(0) - 1).astype(int), 0); x1, y1 = np.minimum(np.ceil(q.max(0) + 1).astype(int), S - 1); xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5); (ax, ay), (bx, by), (cx, cy) = q; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    a = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; b = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; c = 1 - a - b; e = -0.75 / max(abs(d), 1) ** 0.5; m = (a >= e) & (b >= e) & (c >= e)
    L_ = np.stack([a[m], b[m], c[m]], 1); r_, c_ = (ys[m] - 0.5).astype(int), (xs[m] - 0.5).astype(int); pos[r_, c_] = L_ @ X[t]; nrm[r_, c_] = L_ @ NV[t]
have = ~np.isnan(pos[..., 0]); idx = tuple(nd.distance_transform_edt(~have, return_distances=False, return_indices=True)); Q = pos[have]; N = nrm[have]; N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
V = {'np': np, 'x': Q[:, 0], 'y': Q[:, 1], 'z': Q[:, 2], 'nx': N[:, 0], 'ny': N[:, 1], 'nz': N[:, 2], 'az': np.degrees(np.arctan2(Q[:, 0], Q[:, 2]))}; ev = lambda s: np.broadcast_to(np.asarray(eval(s, dict(V)), np.float32), len(Q))
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - 0.055); st = lambda x, lo, hi: np.clip((x - lo) / (hi - lo), 0, 1)
col = C[have].copy()
def outline(pic, flipy, flipx, sym, bg, mask=None):   # the picture cut out: its colours spread past the outline, its left and right edge by height (0 the foot, 1 the top)
    im = Image.open(pic).convert('RGB'); A = np.asarray(im).astype(np.float32) / 255
    Mk = np.asarray(Image.open(mask).convert('L').resize(im.size)) > 127 if mask else None
    if flipy: A = A[::-1]; Mk = Mk[::-1] if mask else None
    if flipx: A = A[:, ::-1]; Mk = Mk[:, ::-1] if mask else None
    h, w = A.shape[:2]; f = np.zeros((h, w), bool); f[:14] = f[-14:] = True; f[:, :14] = f[:, -14:] = True; yy, xx = np.mgrid[0:h, 0:w]; B = np.stack([xx / w, yy / h, (xx / w) ** 2, (yy / h) ** 2, xx * yy / w / h, np.ones((h, w))], 2)
    df = np.abs(A - B @ np.linalg.lstsq(B[f], A[f], rcond=None)[0]).max(2); L = lab(A); chroma = np.hypot(L[..., 1], L[..., 2]); m = (df > bg) & ((chroma > 6) | (L[..., 0] < 58) | (df > bg * 2.5)); m = nd.binary_fill_holes(nd.binary_opening(m if Mk is None else Mk, iterations=2)); l, k = nd.label(m); m = l == 1 + np.argmax(nd.sum(m, l, range(1, k + 1)))
    i = nd.distance_transform_edt(~nd.binary_erosion(m, iterations=3), return_distances=False, return_indices=True); A = A[i[0], i[1]]; rows = np.where(m.any(1))[0]; r0, r1 = rows.min(), rows.max(); a = m.argmax(1).astype(float); b = w - 1 - m[:, ::-1].argmax(1).astype(float); Image.fromarray((m * 255).astype(np.uint8)).save(p('_cut.png')); return A, r0, r1, a, b, sym
def edges(sel):   # the mesh's own outline by height
    K = 700; E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); t = np.linspace(0, 1, 40)[:, None]; px = (X[E[:, 0], 0] * (1 - t) + X[E[:, 1], 0] * t).ravel(); py = (X[E[:, 0], 1] * (1 - t) + X[E[:, 1], 1] * t).ravel(); y0, y1 = X[:, 1].min(), X[:, 1].max(); b = np.clip(((py - y0) / (y1 - y0) * K).astype(int), 0, K - 1); lo = np.full(K, 9.0); hi = np.full(K, -9.0); np.minimum.at(lo, b, px); np.maximum.at(hi, b, px); ok = hi > -9; g = np.arange(K); return y0, y1, np.interp(g, g[ok], lo[ok]), np.interp(g, g[ok], hi[ok]), K
painted = np.zeros(len(Q), np.float32)
for q in P.get('paint', []):
    A, r0, r1, a, b, sym = outline(q['pic'], q.get('flipy'), q.get('flipx'), q.get('sym'), q.get('bg', 0.1), q.get('mask')); y0, y1, lo, hi, K = edges(None); g = np.clip((Q[:, 1] - y0) / (y1 - y0) * K - 0.5, 0, K - 1); u = np.clip((Q[:, 0] - np.interp(g, np.arange(K), lo)) / np.maximum(np.interp(g, np.arange(K), hi) - np.interp(g, np.arange(K), lo), 1e-5), 0, 1); row = r1 - (Q[:, 1] - y0) / (y1 - y0) * (r1 - r0)
    if q.get('on') == 'back': u = 1 - u
    if q.get('on') == 'both': u = np.where(N[:, 2] < 0, 1 - u, u)
    if sym: u = np.where(u > 0.5, 1 - u, u) if sym == 'l' else np.where(u < 0.5, 1 - u, u)
    ia, ib = np.interp(row, np.arange(len(a)), a), np.interp(row, np.arange(len(b)), b); xx = ia + u * (ib - ia); c = np.stack([nd.map_coordinates(A[..., i], [row, xx], order=1, mode='nearest') for i in range(3)], 1)
    face = {'front': N[:, 2], 'back': -N[:, 2], 'both': np.abs(N[:, 2])}[q.get('on', 'front')]; lo_, hi_ = q.get('turn', [0.15, 0.4]); w = st(face, lo_, hi_)
    if q.get('only'): w = w * ev(q['only'])
    col = col * (1 - w[:, None]) + c * w[:, None]; painted = np.maximum(painted, w)
if P.get('sides') and painted.any():
    from scipy.spatial import cKDTree
    s_ = np.where(painted > 0.9)[0]; d_ = np.where((painted < 1) & (np.abs(N[:, 2]) < 0.5 if P['sides'] is True else ev(P['sides']) > 0.5))[0]
    if len(d_): i = cKDTree(Q[s_]).query(Q[d_], k=5)[1]; c = col[s_[i]].mean(1); w = painted[d_, None]; col[d_] = col[d_] * w + c * (1 - w)
# ---- the kinds
def back(v, fill=0.0): A = np.full((S, S) + v.shape[1:], fill, np.float32); A[have] = v; return A
def smooth(v, s): A = back(v); w = nd.gaussian_filter(have.astype(np.float32), s); return (nd.gaussian_filter(A, s) / np.maximum(w, 1e-3))[have]
KC = C[have] if P.get('kinds') == 'model' else col; LB = lab(KC.reshape(1, -1, 3).astype(np.float64)).reshape(-1, 3); a_, b_ = smooth(LB[:, 1], 0.7), smooth(LB[:, 2], 0.7); V.update(L=smooth(LB[:, 0], 0.7), A=a_, B=b_, A5=smooth(LB[:, 1], 5), L5=smooth(LB[:, 0], 5)); lo, hi = P.get('warm', [9, 16]); gold = st(b_ - 0.35 * np.maximum(a_, 0), lo, hi); lo, hi = P.get('red', [14, 22]); red = st(a_ - 0.45 * np.maximum(b_, 0), lo, hi) * (1 - gold)
W = {'gold': gold, 'cloth': red if P.get('redis', 'cloth') == 'cloth' else red * 0, 'leather': red if P.get('redis') == 'leather' else red * 0, 'dark': np.zeros(len(Q), np.float32), 'wood': np.zeros(len(Q), np.float32)}
if P.get('soot'): W['dark'] = 1 - st(smooth(LB[:, 0], 0.7), *P['soot'])   # (holes and slits: under that lightness)
for k in ('gold', 'cloth', 'leather'): W[k] = W[k] * (1 - W['dark'])
for ex, kind in P.get('rest', []):   # (there, what is neither cloth nor told otherwise is `kind`: bare wood through a shield's paint)
    w = ev(ex); r0 = np.clip(1 - W['cloth'] - W['leather'] - W['dark'], 0, 1) * w; W['gold'] = W['gold'] * (1 - w); W[kind] = np.maximum(W[kind], r0)
own = {}
for ex, kind in P.get('force', []):
    w = ev(ex)
    for k in W: W[k] = W[k] * (1 - w)
    if kind in W: W[kind] = np.maximum(W[kind], w)
for i, (ex, c, keep, kind) in enumerate(P.get('part', [])):
    w = ev(ex)
    for k in W: W[k] = W[k] * (1 - w)
    if kind in W: W[kind] = np.maximum(W[kind], w)
    own[i] = (w, np.array(c) / 255, keep)
if P.get('clean'):
    for k in W:
        A = back(W[k]) > 0.5; A = nd.binary_dilation(A & have) & have if False else A
        for inv in (0, 1):
            B = (~A & have) if inv else A; l, m = nd.label(B, np.ones((3, 3))); sz = nd.sum(B, l, range(1, m + 1)); small = np.isin(l, 1 + np.where(sz < P['clean'])[0]) & B
            # (a speck by itself: not one end of an island that is all of it)
            ring = nd.binary_dilation(small, iterations=1) & have & ~small; big = nd.binary_dilation(ring, iterations=2) & small; A = A ^ big if not inv else A | big
        W[k] = np.where((back(W[k]) > 0.5) == A, back(W[k]), A.astype(np.float32))[have]
tot = np.maximum(sum(W.values()), 1.0)
for k in W: W[k] = W[k] / tot
W['steel'] = np.clip(1 - sum(W.values()), 0, 1)
# ---- the light taken out: each texel's brightness over that of its own kind round it on the same side (a gaussian in space)
lum = lin(col) @ np.array([0.2126, 0.7152, 0.0722]); ll = np.log(np.maximum(lum, 1e-3)); vs = P.get('vox', 0.004)
def local(v, w, s):
    out = np.zeros(len(Q))
    for sd in (0, 1):
        k = (N[:, 2] >= 0) == bool(sd); q0 = Q[k]
        if not len(q0): continue
        g = (q0 - Q.min(0)) / vs + 2; dims = tuple(np.ceil(np.ptp(Q, 0) / vs + 5).astype(int)); i = np.round(g).astype(int); G = np.zeros(dims); H = np.zeros(dims); np.add.at(G, tuple(i.T), v[k] * w[k]); np.add.at(H, tuple(i.T), w[k]); G = nd.gaussian_filter(G, s / vs); H = nd.gaussian_filter(H, s / vs); out[k] = nd.map_coordinates(G, g.T, order=1) / np.maximum(nd.map_coordinates(H, g.T, order=1), 1e-9)
    return out
DEF = {'steel': [168, 172, 178, 0.6], 'gold': [186, 138, 62, 0.7], 'cloth': [122, 22, 32, 0.6], 'leather': [92, 58, 38, 0.8], 'dark': [14, 13, 14, 0.3], 'wood': [112, 82, 54, 0.8]}; blur = P.get('blur', 0.012); out = np.zeros_like(col); det = np.zeros(len(Q)); DT = {}
for k, w in W.items():
    if w.max() < 0.02: continue
    c = P.get(k, DEF[k]); d = np.clip(ll - local(ll, w + 1e-6, blur), -1.6, 0.7); DT[k] = d; det += d * w; out += (lin(np.array(c[:3]) / 255.0) * np.exp(np.clip(d * c[3], -1.8, P.get('top', 0.35)))[:, None]) * w[:, None]
if P.get('kinds') == 'model':   # (where picture and model differ - a raised emblem seen a little beside its place - no painted light and dark)
    lo, hi = P.get('warm', [9, 16]); LP = lab(col.reshape(1, -1, 3).astype(np.float64)).reshape(-1, 3); gp = st(smooth(LP[:, 2], 1.5) - 0.35 * np.maximum(smooth(LP[:, 1], 1.5), 0), lo * 0.5, hi * 0.7); off = np.clip(nd.gaussian_filter(nd.maximum_filter(back(gp * W['steel']), 7), 2)[have] * 1.6, 0, 1) * W['steel']; out = out * (1 - off[:, None]) + lin(np.array(P.get('steel', DEF['steel'])[:3]) / 255.0) * 0.93 * off[:, None]; det *= 1 - off
for w, c, keep in own.values(): d = np.clip(ll - local(ll, np.ones(len(Q)), blur), -1.6, 0.7); out = out * (1 - w[:, None]) + lin(c) * np.exp(np.clip(d * keep, -1.5, 0.35))[:, None] * w[:, None]
if P.get('wear'):   # ([strength, metres]: a used surface: broad faint clouds and fine scratches in the steel)
    rg = np.random.default_rng(4); G = rg.random((40, 40, 40)); cl = nd.map_coordinates(G, (Q / P['wear'][1]).T, order=1, mode='grid-wrap') - 0.5; out *= np.exp(cl * P['wear'][0] * (W['steel'] + 0.6 * W['gold']))[:, None]
save = lambda A, s: Image.fromarray((np.clip(A, 0, 1)[idx] * 255 + 0.5).astype(np.uint8)).save(p(s))
save(back(srgb(out)), '_col.png')
mk = np.stack([W['steel'], W['gold'], W['cloth']], 1); save(back(mk), '_mask.png')
metal = W['gold'] * 0.6 if P.get('hide') else np.clip(W['steel'] + W['gold'], 0, 1); wr = np.clip(0.5 - 0.25 * det, 0.3, 0.75); ro = P.get('rough', {}); r_ = W['steel'] * ro.get('steel', 0.62 if P.get('hide') else 0.40) + W['gold'] * ro.get('gold', 0.42) + np.clip(1 - W['steel'] - W['gold'], 0, 1) * ro.get('rest', 0.85); r_ = np.clip(r_ - 0.12 * np.clip(det, -1, 0.5) * metal, 0.28, 0.95); mr = np.stack([1 - W['gold'], r_, metal], 1); save(back(mr), '_mr.png')
# ---- relief: gear.py's bake where it is sound, the trim raised, the colours' own fine relief
B = np.asarray(Image.open(p('_nrm_g.png')).convert('RGB').resize((S, S), Image.BILINEAR)).astype(np.float32) / 127.5 - 1; ok = nd.binary_opening(have & (B[..., 2] > 0.6), iterations=1); w = ok.astype(np.float32); g = nd.gaussian_filter(w, 3); fl = np.stack([nd.gaussian_filter(B[..., i] * w, 3) / np.maximum(g, 1e-3) for i in (0, 1)], -1) * st(g, 0.02, 0.15)[..., None]; N2 = np.where(ok[..., None], B[..., :2], fl) * P.get('bake', 1.0)
if P.get('flat'): k = back(ev(P['flat']))[..., None]; N2 = N2 * (1 - k)
hh = back(np.exp(np.clip(det, -1.2, 0.6)))[idx]; hh = nd.gaussian_filter(hh, P.get('fine', 0.9)); hh = (hh - nd.gaussian_filter(hh, 7)) * P.get('relief', 2.5) + nd.gaussian_filter(back(W['gold'])[idx], 1.1) * P.get('raise', 2.0) - nd.gaussian_filter(back(W['dark'])[idx], 1.1) * P.get('sink', 1.5)
gy, gx = np.gradient(hh); gx, gy = np.clip(gx, -1, 1), np.clip(gy, -1, 1); nn = np.stack([N2[..., 0] - gx, N2[..., 1] + gy, np.maximum(np.sqrt(np.clip(1 - (N2 ** 2).sum(2), 0, 1)), 0.35)], -1); nn /= np.linalg.norm(nn, axis=2, keepdims=True); Image.fromarray(((nn[idx] + 1) * 127.5).astype(np.uint8)).save(p('_nrm.png'))
if P.get('glow'):
    G = np.zeros(len(Q))
    for kind, ex, k in P['glow']:
        w = ev(ex); G = np.maximum(G, k * w * (st(-det, *P.get('seam', [0.22, 0.6])) * W['steel'] if kind == 'seam' else np.ones(len(Q)) if kind == 'place' else W[kind] * np.clip(0.28 - 0.9 * det, 0.12, 1)))
    save(back(np.clip(smooth(G.astype(np.float32), 1.0), 0, 1)), '_glow.png')
def spot(col_, mr_, mk_):   # a free place in the atlas painted one plain colour: its uv
    global free
    e = nd.distance_transform_edt(~free); c = np.unravel_index(np.argmax(e[8:-8, 8:-8]), (S - 16, S - 16)); cy, cx = c[0] + 8, c[1] + 8; sl = (slice(cy - 6, cy + 7), slice(cx - 6, cx + 7)); free = free.copy(); free[sl] = True
    for k_, v in (('_col', col_), ('_nrm', (128, 128, 255)), ('_mr', mr_), ('_mask', mk_), ('_glow', 0)):
        if os.path.exists(p(k_ + '.png')) and (k_ != '_glow' or P.get('glow')): A = np.array(Image.open(p(k_ + '.png'))); A[sl] = v; Image.fromarray(A).save(p(k_ + '.png'))
    if e[cy, cx] < 9: print('NO FREE PLACE IN THE ATLAS')
    return [(cx + 0.5) / S, 1 - (cy + 0.5) / S]
def sheet(L_, d_, uv, turn=False):   # a grid of points [rows, columns] added to the mesh
    t = len(R['pos']); g = np.arange(L_.shape[0] * L_.shape[1]).reshape(L_.shape[:2]) + t; a_, b_, c_, dd = g[:-1, :-1], g[:-1, 1:], g[1:, 1:], g[1:, :-1]; I2 = np.concatenate([np.stack([a_, b_, c_], 2).reshape(-1, 3), np.stack([a_, c_, dd], 2).reshape(-1, 3)])
    if turn: I2 = I2[:, ::-1]
    R['pos'] += L_.reshape(-1, 3).tolist(); R['nrm'] += d_.reshape(-1, 3).tolist(); R['uv'] += [uv] * (len(g.ravel())); R['idx'] += I2.ravel().tolist()
if P.get('bulge'):   # ([across, up] a metre: a flat shield's face shaded as the shallow bowl it is: it catches the sky somewhere instead of mirroring one dark spot)
    v = np.array(R['nrm']); m = (v[:, 2] > 0.3)[:, None]; v = v + m * np.stack([X[:, 0] * P['bulge'][0], X[:, 1] * P['bulge'][1] + P['bulge'][2], 0 * X[:, 0]], 1); R['nrm'] = (v / np.linalg.norm(v, axis=1, keepdims=True)).tolist()
free = have
if P.get('liner'):
    y0, y1, am, gap = P['liner']; na, ny = 33, 17; Z0 = P.get('axis', 0.02); T_ = X[F]; rg = np.random.default_rng(1); k = rg.integers(0, len(T_), 400000); b = rg.random((400000, 2)); b = np.where(b.sum(1)[:, None] > 1, 1 - b, b); q = T_[k, 0] + (T_[k, 1] - T_[k, 0]) * b[:, :1] + (T_[k, 2] - T_[k, 0]) * b[:, 1:]
    az = np.degrees(np.arctan2(q[:, 0], q[:, 2] - Z0)); r = np.hypot(q[:, 0], q[:, 2] - Z0); i = np.round((az + am) / (2 * am) * (na - 1)).astype(int); j = np.round((q[:, 1] - y0) / (y1 - y0) * (ny - 1)).astype(int); m = (i >= 0) & (i < na) & (j >= 0) & (j < ny); G = np.full((ny, na), 9.0); np.minimum.at(G, (j[m], i[m]), r[m]); G = np.minimum(G, G[:, ::-1])
    G = nd.gaussian_filter(nd.minimum_filter(G, (3, 5), mode='nearest'), 1.2, mode='nearest') - gap; A_, Y_ = np.meshgrid(np.radians(np.linspace(-am, am, na)), np.linspace(y0, y1, ny)); sheet(np.stack([np.sin(A_) * G, Y_, np.cos(A_) * G + Z0], 2), np.stack([np.sin(A_), 0 * A_, np.cos(A_)], 2), spot((10, 9, 10), (255, 235, 0), (0, 0, 0))); print('liner at', G.min().round(3), G.max().round(3))
if P.get('strap'):   # {pts: half its way [[x, y, z] ...] from the brim down to under the chin, w, rgb}: a leather chin strap, mirrored, its stitched leather in a free place of the atlas
    from scipy.interpolate import CubicSpline
    q = P['strap']; h = np.array(q['pts'], float); h = np.concatenate([h, (h * [-1, 1, 1])[::-1][1:]]); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(h, axis=0), axis=1))]); cs = CubicSpline(d, h); t = np.linspace(0, d[-1], 61); c = cs(t); tg = cs(t, 1); tg /= np.linalg.norm(tg, axis=1, keepdims=True); m_ = c - [0, -0.04, 0]; m_[:, 2] = 0; side = np.cross(tg, m_); side /= np.linalg.norm(side, axis=1, keepdims=True); out_ = np.cross(side, tg); out_ *= np.sign((out_ * m_).sum(1))[:, None]
    e = nd.distance_transform_edt(~np.pad(free, 1, constant_values=True))[1:-1, 1:-1]; k = np.unravel_index(np.argmax(e), e.shape); g = int(min(e[k] / 1.5, 48)); y_, x_ = k[0] - g, k[1] - g; free = free.copy(); free[y_:y_ + 2 * g, x_:x_ + 2 * g] = True; rg = np.random.default_rng(3); L_ = nd.gaussian_filter(rg.random((2 * g, 2 * g)), 1.2); L_ = (L_ - 0.5) * 2.2; u_ = np.abs(np.linspace(-1, 1, 2 * g)); st_ = (np.abs(u_ - 0.72) < 0.05)[None] & ((np.arange(2 * g) * 12 // (2 * g)) % 2 == 0)[:, None]; T_ = np.clip(np.array(q.get('rgb', [96, 62, 42]))[None, None] * (1 + L_ - 0.35 * st(u_, 0.85, 1)[None])[..., None], 0, 255); T_[st_] = [150, 122, 88]
    for k_, v in (('_col', T_), ('_nrm', (128, 128, 255)), ('_mr', (255, 200, 0)), ('_mask', (0, 0, 0)), ('_glow', 0)):
        if os.path.exists(p(k_ + '.png')) and (k_ != '_glow' or P.get('glow')): A = np.array(Image.open(p(k_ + '.png'))); A[y_:y_ + 2 * g, x_:x_ + 2 * g] = v; Image.fromarray(A).save(p(k_ + '.png'))
    w = np.array([-1, -0.5, 0.5, 1]) * q.get('w', 0.014) / 2; bow = np.array([-0.0012, 0.0006, 0.0006, -0.0012]); G_ = c[:, None] + side[:, None] * w[None, :, None] + out_[:, None] * bow[None, :, None]; n_ = out_[:, None] + side[:, None] * np.array([-0.6, -0.1, 0.1, 0.6])[None, :, None]; n_ /= np.linalg.norm(n_, axis=2, keepdims=True); v_ = np.abs((t / (d[-1] / 7)) % 2 - 1); F0 = len(R['idx'])
    for i in (1, -1):   # (both sides)
        sheet(G_ - (0.0012 * out_[:, None] if i < 0 else 0), n_ * i, [0, 0]); j = len(R['uv']) - G_.shape[0] * 4
        for a in range(len(t)):
            for b in range(4): R['uv'][j + a * 4 + b] = [(x_ + 2 + (2 * g - 4) * (0.0, 0.25, 0.75, 1.0)[b]) / S, 1 - (y_ + 2 + (2 * g - 4) * v_[a]) / S]
    I_ = np.array(R['idx'][F0:]).reshape(-1, 3); Pp, Nn = np.array(R['pos']), np.array(R['nrm']); f_ = (np.cross(Pp[I_[:, 1]] - Pp[I_[:, 0]], Pp[I_[:, 2]] - Pp[I_[:, 0]]) * Nn[I_[:, 0]]).sum(1) < 0; I_[f_] = I_[f_][:, ::-1]; R['idx'][F0:] = I_.ravel().tolist(); print('strap', d[-1].round(3), 'm, tile', 2 * g)
if P.get('patch'):   # {x, y0, y1, drop, ridge [m, waves a metre]}: a clean steel sheet in place of a spoilt part of the back, spanned from the sound surface round it
    from scipy.interpolate import RBFInterpolator
    q = P['patch']; f_ = X[F].mean(1); g_ = dict(np=np, x=f_[:, 0], y=f_[:, 1], z=f_[:, 2]); gone = eval(q['drop'], g_); R['idx'] = F[~gone].ravel().tolist() + R['idx'][len(F) * 3:]
    m = ~gone & (NV[F].mean(1)[:, 2] < -0.25) & (f_[:, 2] < -0.02) & (abs(f_[:, 0]) < q['x'] + 0.02) & (f_[:, 1] > q['y0'] - 0.004) & (f_[:, 1] < q['y1'] + 0.03); B_ = f_[m]
    bz = {}; [bz.__setitem__(k, v if k not in bz or v[2] < bz[k][2] else bz[k]) for k, v in ((tuple(np.round(v[:2] / 0.006).astype(int)), v) for v in B_)]; B_ = np.array(list(bz.values())); B_ = np.concatenate([B_, B_ * [-1, 1, 1]]); rb = RBFInterpolator(B_[:, :2], B_[:, 2], smoothing=1e-5, kernel='thin_plate_spline', neighbors=None)
    am_, wv = q.get('ridge', [0, 1]); xs, ys = np.meshgrid(np.linspace(-q['x'], q['x'], 73), np.linspace(q['y0'], q['y1'], 15)); fz = lambda x, y: rb(np.stack([x.ravel(), y.ravel()], 1)).reshape(x.shape) + am_ * np.cos(x * wv) * np.clip(np.minimum.reduce([q['x'] - abs(x), y - q['y0'], q['y1'] - y]) / 0.012, 0, 1)
    z_ = fz(xs, ys); h_ = 1e-4; d_ = np.stack([(fz(xs + h_, ys) - fz(xs - h_, ys)) / 2 / h_, (fz(xs, ys + h_) - fz(xs, ys - h_)) / 2 / h_, -np.ones_like(xs)], 2); d_ /= np.linalg.norm(d_, axis=2, keepdims=True)
    z_ = z_.copy(); z_[[0, -1]] += 0.0015; z_[:, [0, -1]] += 0.0015; sheet(np.stack([xs, ys, z_], 2), d_, spot(tuple(P.get('steel', DEF['steel'])[:3]), (255, 102, 255), (255, 0, 0)), True); print('patch over', int(gone.sum()), 'triangles, spanned from', len(B_))
json.dump(R, open(p('_lo.json'), 'w'))
print(n, 'covered %.2f' % have.mean(), 'baked normals kept %.2f' % ok[have].mean(), {k: round(float(w.mean()), 3) for k, w in W.items()}, 'mean', (srgb(out).mean(0) * 255).round())
