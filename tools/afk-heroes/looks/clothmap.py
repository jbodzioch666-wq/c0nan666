"""Depthcrawl AFK heroes: what each texel of a robed body is made of (the cloth classes' matmap.py: after photobake.py, before keephead.py / pack.py).
python clothmap.py outdir name json
Kinds: main (R, the main cloth), trim (G, metal fittings), second (B, over-robe, lining), own (keeps its painted colour in every finish: leather, gold thread, orange silk), metal (the same, but shines: brass that keeps its colour), skin.
Every texel is the kind of the prototype it is nearest to, in the painted colours and in the TRELLIS model's own (few, flat, no light or dirt); then `box` by place; then the vote of its neighbours on the surface.
json: like [[kind, "#rrggbb", (weight of a miss, 1)], ...] prototypes in the painted picture; model [[kind, r, g, b, (brightness from, to)], ...] in the model (linear; modelview.py lists them), `modelw` how much it counts against the picture (0.5)
 box [[kind, x0, y0, z0, x1, y1, z1, WHAT], ...] WHAT: any (default) | front | back | a kind now | dark | bright, joined by + ; "first": before the vote those with a 9th field
 poly [[kind, "front" | "back" | "both", [[x, y] ...], WHAT], ...] an outline on that view, what faces that way;  vote [[metres, neighbours], ...]
 even {kind: share of the broad light taken out}, size (m, what is broad), tone {kind: linear mean}, sat {kind: colour kept}, hue {kind: [r, g, b] sRGB, share}: a kind's own colour brought to that hue
 dye [[x0, y0, z0, x1, y1, z1, kind, [r, g, b], (what it was: WHAT)], ...] a stain in a box: that colour, its own light and dark
 rule [[kind, expression, ([r, g, b] painted over, only a little of its light and dark left; "near": in the colour of that kind within 5 cm round it)], ...] last of all, the later wins: x y z nx ny nz | L A B the painted colour in Lab | l a b the model's own there | main trim second own metal skin: what it is now; `last` the same after the closing vote, L0 A0 B0 the texel's own colour (thin threads)
 fur [[expression of x y z nx ny nz own second, strength], ...], strand (how long, 7): strands drawn into fur no picture showed any in;  power {kind: g}: light and dark of a kind drawn further apart (g > 1: black velvet whose folds read)
 rough {kind: r}, glow {"like": ["#rrggbb", tolerance in Lab], "boxes": [[...6]], "stones": [[...6]]} -> <name>_glow.png: coloured threads that glow, stones whole;  emboss: trim and gold thread stand out in the normal map
Writes <name>_col.png, _mr.png (R 1, G roughness, B metal), _mask.png (R main, G trim, B second), _glow.png, _mat.jpg to look at. Starts every time from <name>_col_pb.png / _nrm_mm.png, photobake's own."""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree
outd, name = sys.argv[1:3]; O = json.loads(sys.argv[3]); j = lambda s: os.path.join(outd, name + s); S = 2048
KIND = ['main', 'trim', 'second', 'own', 'metal', 'skin']; NK = len(KIND); kx = KIND.index
R = json.load(open(j('_rig.json'))); P = np.array(R['pos']).reshape(-1, 3); N = np.array(R['nrm']).reshape(-1, 3); UV = np.array(R['uv']).reshape(-1, 2); I = np.array(R['idx']).reshape(-1, 3)
if not os.path.exists(j('_col_pb.png')): Image.open(j('_col.png')).save(j('_col_pb.png'))
C = np.asarray(Image.open(j('_col_pb.png')).convert('RGB')).astype(np.float32) / 255
pos = np.full((S, S, 3), np.nan, np.float32); nrm = np.zeros((S, S, 3), np.float32); xy = UV * [S, -S] + [0, S]
for q in I:
    p = xy[q]; x0, y0 = np.maximum(np.floor(p.min(0) - 1).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0) + 1).astype(int), S - 1); xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    a = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; b = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; c = 1 - a - b; e = -.75 / max(abs(d), 1) ** .5; m = (a >= e) & (b >= e) & (c >= e); L = np.stack([a[m], b[m], c[m]], 1); y, x = (ys[m] - .5).astype(int), (xs[m] - .5).astype(int); pos[y, x] = L @ P[q]; nrm[y, x] = L @ N[q]
have = ~np.isnan(pos[..., 0]); Q = pos[have]; Nq = nrm[have]; Nq /= np.maximum(np.linalg.norm(Nq, axis=1), 1e-6)[:, None]; col = C[have].copy(); n = len(Q)
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - .055)
def lab(c): X = lin(np.asarray(c, float)) @ np.array([[.4124, .2126, .0193], [.3576, .7152, .1192], [.1805, .0722, .9505]]) / [.9505, 1, 1.089]; f = np.where(X > .008856, np.cbrt(X), 7.787 * X + 16 / 116); return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
hx = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)]) / 255
LB = lab(col); D = np.full((n, NK), 60.0)
for q in O['like']: d = np.linalg.norm((LB - lab(hx(q[1]))) * [O.get('lw', .6), 1, 1], axis=1) * (q[2] if len(q) > 2 else 1); D[:, kx(q[0])] = np.minimum(D[:, kx(q[0])], d)
VV = np.load(j('_V.npy')); VV = np.stack([VV[:, 0], VV[:, 2], -VV[:, 1]], 1); vc = np.clip(np.load(j('_C.npz'))['C'][:len(VV), :3], 0, None).astype(np.float32); mt = cKDTree(VV); dv, iv = mt.query(Q, k=6, workers=-1)
if O.get('model'):
    ch = lab(srgb(np.clip(vc, 0, 1))); M = np.full((len(VV), NK), 60.0)
    for q in O['model']: M[:, kx(q[0])] = np.minimum(M[:, kx(q[0])], np.linalg.norm((ch - lab(srgb(np.array(q[1:4], float)))) * [O.get('lw', .6), 1, 1], axis=1))
    D = D * (1 - O.get('modelw', .5)) + M[iv].mean(1) * O.get('modelw', .5)
K = D.argmin(1).astype(np.int8); Lm = LB[:, 0]
def what(w, m):
    for t in (w or 'any').split('+'):
        if t == 'any': continue
        if t == 'front': m = m & (Nq[:, 2] > 0)
        elif t == 'back': m = m & (Nq[:, 2] < 0)
        elif t == 'dark': m = m & (Lm < O.get('dark', 22))
        elif t == 'bright': m = m & (Lm > O.get('bright', 45))
        elif t == 'red': m = m & (LB[:, 1] > 14)
        elif t == 'crimson': m = m & (LB[:, 1] > 14) & (LB[:, 1] > LB[:, 2] * 1.25)
        elif t == 'grey': m = m & (np.hypot(LB[:, 1], LB[:, 2]) < 9)
        elif t == 'yellow': m = m & (LB[:, 2] > 16) & (LB[:, 2] > LB[:, 1])
        elif t[0] == '!': m = m & (K != kx(t[1:]))
        else: m = m & (K == kx(t))
    return m
def place(first):
    for q in O.get('box', []):
        if (len(q) > 8) != first: continue
        K[what(q[7] if len(q) > 7 else 'any', np.all((Q >= q[1:4]) & (Q <= q[4:7]), 1))] = kx(q[0])
    for q in O.get('poly', []):
        if (len(q) > 4) != first: continue
        im = Image.new('1', (1300, 1300)); ImageDraw.Draw(im).polygon([(650 + x * 1000, 1290 - y * 1000) for x, y in q[2]], fill=1); im = np.asarray(im); m = im[np.clip(1290 - Q[:, 1] * 1000, 0, 1299).astype(int), np.clip(650 + Q[:, 0] * 1000, 0, 1299).astype(int)]
        if q[1] != 'both': m = m & (Nq[:, 2] * (1 if q[1] == 'front' else -1) > O.get('face', .05))
        K[what(q[3] if len(q) > 3 else 'any', m)] = kx(q[0])
place(True); T = cKDTree(Q)
for near, k in O.get('vote', [[0.0025, 24], [0.0025, 24]]):
    dd, ix = T.query(Q, k=k, distance_upper_bound=near, workers=-1); ok = np.isfinite(dd); ix = np.where(ok, ix, 0); W = np.stack([((K[ix] == q) & ok).sum(1) for q in range(NK)], 1); K = np.where(W.sum(1) > 3, W.argmax(1), K).astype(np.int8)
place(False); print(name, 'texels', n, {q: round(float((K == i).mean()), 3) for i, q in enumerate(KIND)})
if O.get('rule'):
    ml = lab(srgb(np.clip(vc[iv].mean(1), 0, 1))); kk_ = cKDTree(Q).query(Q, k=12, workers=-1)[1]; sL = LB[kk_].mean(1)
    F_ = np.c_[Q, Nq * .02]; soft = cKDTree(F_[::4]).query(F_, k=48, workers=-1)[1]   # (a soft edge, 4 to 6 mm: a stain cut out by colour had teeth; by facing too: a dyed lining came through a thin plate)
    def put(m, dy, kd_=None):
        if not dy or not m.any(): return m
        if dy[0] == 'near': dr = cKDTree(Q[m][::5]).query(Q, distance_upper_bound=.05, workers=-1)[0]; r_ = np.isfinite(dr) & ~m & (K == kx(kd_)) & (dr > .004); dy = [np.median(col[r_], 0) * 255 if r_.sum() > 50 else np.median(col[m], 0) * 255]
        w = m[::4][soft].mean(1); t_ = np.clip((w - .25) / .4, 0, 1); t_ = t_ * t_ * (3 - 2 * t_); l_ = np.clip(lin(col) @ [.2126, .7152, .0722], .0005, 1); f_ = lin(np.array(dy[0]) / 255) * (np.clip(l_ / np.median(l_[m]), .4, 2.2) ** .35)[:, None]; col[:] = srgb(lin(col) * (1 - t_[:, None]) + f_ * t_[:, None]); return w > .45
    def rules(what):
     for kd, ex, *dy in what: g = dict(np=np, x=Q[:, 0], y=Q[:, 1], z=Q[:, 2], nx=Nq[:, 0], ny=Nq[:, 1], nz=Nq[:, 2], L=sL[:, 0], A=sL[:, 1], B=sL[:, 2], l=ml[:, 0], a=ml[:, 1], b=ml[:, 2], ax=np.abs(Q[:, 0]), L0=LB[:, 0], A0=LB[:, 1], B0=LB[:, 2], **{q: K == i for i, q in enumerate(KIND)}); m = put(eval(ex, g), dy, kd); K[m] = kx(kd)
    rules(O['rule']); ix = T.query(Q, k=16, workers=-1)[1]; W = np.stack([(K[ix] == q).sum(1) for q in range(NK)], 1); K = W.argmax(1).astype(np.int8); rules(O.get('last', [])); print('ruled', {q: round(float((K == i).mean()), 3) for i, q in enumerate(KIND)})
for q in O.get('dye', []):
    m = what(q[8] if len(q) > 8 else 'any', np.all((Q >= q[:3]) & (Q <= q[3:6]), 1)); l_ = col[m].mean(1, keepdims=True); col[m] = np.array(q[7]) * np.clip(l_ / np.median(l_), .6, 1.4) if m.any() else 0; K[m] = kx(q[6]); print('dye', q[6], int(m.sum()))
A = lin(col); Lw = np.array([.2126, .7152, .0722]); L = A @ Lw; new = A.copy(); size = O.get('size', .03); ev = O.get('even', {}); tn = O.get('tone', {}); st = O.get('sat', {}); hu = O.get('hue', {})
for i, kd in enumerate(KIND):
    m = np.where(K == i)[0]
    if len(m) < 500 or kd == 'skin' and 'skin' not in ev: continue
    key = np.c_[np.floor(Q[m] / size), np.round(Nq[m] * 1.4)].astype(int); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); cnt = np.bincount(inv); lg = np.log(L[m] + .004); mean = np.bincount(inv, weights=lg) / cnt; F = np.c_[Q[m], Nq[m] * size * 1.2]; cen = np.stack([np.bincount(inv, weights=F[:, q]) / cnt for q in range(6)], 1); g_ = cnt > 12
    kk = min(10, int(g_.sum()))
    if not kk: continue
    dd, ix = cKDTree(cen[g_]).query(F, k=kk, workers=-1); dd, ix = dd.reshape(len(m), -1), ix.reshape(len(m), -1); w = np.exp(-(dd / size) ** 2) * np.minimum(cnt[g_][ix], 400) + 1e-9; br = (mean[g_][ix] * w).sum(1) / w.sum(1); med = np.median(br); out = np.maximum(np.exp(lg - (br - med) * ev.get(kd, .3)) - .004, .0004)
    if kd in O.get('power', {}): md = np.median(out); out = md * (out / md) ** O['power'][kd]
    if kd in tn: out = out * tn[kd] / np.mean(np.clip(out, 0, 1))
    hv = A[m] / np.maximum(L[m], 1e-4)[:, None]; hm = np.median(hv, 0); sk = st.get(kd, 1); hv = hm + (np.clip(hv, 0, 4) - hm) * sk
    if kd in hu: t_ = lin(np.array(hu[kd][:3], float) / 255); t_ = t_ / (t_ @ Lw); hv = hv * (1 - hu[kd][3]) + t_ * hu[kd][3]
    hv /= np.maximum(hv @ Lw, 1e-4)[:, None]; new[m] = np.clip(out, np.percentile(out, .5), np.percentile(out, 99.7))[:, None] * hv
if O.get('fur'):   # (clothgear.py's strands)
    g_ = np.random.default_rng(5); an = np.zeros(n)
    for f_, w_ in ((300, 1.), (650, .7), (130, .6)): G_ = g_.random((64, 64, 64)); an += w_ * (ndimage.map_coordinates(G_, np.stack([Q[:, 0] * f_ + Q[:, 1] * f_ * .12 * np.sin(Q[:, 0] * 40), Q[:, 1] * f_ / O.get('strand', 7), Q[:, 2] * f_ + Q[:, 1] * f_ * .12 * np.cos(Q[:, 2] * 35)], 0), order=1, mode='grid-wrap') - .5)
    an /= an.std(); w = np.zeros(n); dF = dict(np=np, x=Q[:, 0], y=Q[:, 1], z=Q[:, 2], nx=Nq[:, 0], ny=Nq[:, 1], nz=Nq[:, 2], own=K == kx('own'), second=K == kx('second'))
    for ex, k_ in O['fur']: w = np.where(eval(ex, dF), k_, w)
    new *= np.exp(an * w)[:, None]
near = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True); sm = np.zeros((S, S, NK), np.float32); sm[have] = np.eye(NK)[K]; sm = sm[tuple(near)]; sm = np.stack([ndimage.gaussian_filter(sm[..., q], .8) for q in range(NK)], -1)
out = C.copy(); out[have] = np.clip(srgb(new), 0, 1); out = out[tuple(near)]; Image.fromarray((out * 255 + .5).astype(np.uint8)).save(j('_col.png'))
ro = {'main': .88, 'trim': .42, 'second': .88, 'own': .62, 'metal': .36, 'skin': .68, **O.get('rough', {})}; rough = np.array([ro[k] for k in KIND]); fine = np.zeros((S, S), np.float32); fine[have] = L; hp = fine - ndimage.gaussian_filter(fine, 4)
thread = np.zeros(n, bool)
if O.get('thread'): c_, tol = O['thread']; thread = (K == kx('own')) & (np.linalg.norm((LB - lab(hx(c_))) * [.35, 1, 1], axis=1) < tol)   # (gold thread among what keeps its colour: a dull shine of its own)
th = np.zeros((S, S), np.float32); th[have] = thread; th = ndimage.gaussian_filter(th[tuple(near)], .8)
mr = np.stack([np.ones((S, S)), np.clip(sm @ rough - th * .12 - np.clip(hp, -.1, .1) * .5 * (sm[..., 1] + sm[..., 4]), .2, 1), sm[..., 1] + sm[..., 4] + th * .45], -1); mr[..., 0] = 1 - np.clip(sm[..., 1] + sm[..., 4] + th, 0, 1); Image.fromarray((np.clip(mr, 0, 1) * 255).astype(np.uint8)).save(j('_mr.png'))
Image.fromarray((np.clip(sm[..., [0, 1, 2]], 0, 1) * 255).astype(np.uint8)).save(j('_mask.png'))
if not os.path.exists(j('_nrm_mm.png')): Image.open(j('_nrm.png')).save(j('_nrm_mm.png'))
nm = np.asarray(Image.open(j('_nrm_mm.png')).convert('RGB')).astype(np.float32) / 127.5 - 1; em = O.get('emboss', 0)
if em: h_ = ndimage.gaussian_filter(sm[..., 1] + sm[..., 4] + th, 1.1); gy, gx = np.gradient(h_); eg = (ndimage.minimum_filter(have.astype(np.uint8), 5) > 0); nm[..., 0] -= gx * em * eg; nm[..., 1] += gy * em * eg; nm /= np.maximum(np.linalg.norm(nm, axis=2, keepdims=True), 1e-6)
Image.fromarray(((nm + 1) * 127.5).astype(np.uint8)).save(j('_nrm.png')); gl = O.get('glow'); gm = None
if gl:
    G = np.zeros(n, np.float32)
    if 'like' in gl:
        c_, tol = gl['like']; q_ = lab(hx(c_)); d = np.linalg.norm((LB - q_) * [.3, 1, 1], axis=1); on = np.clip((tol - d) / (tol * .35), 0, 1) * np.clip((Lm - gl.get('least', 28)) / 14, 0, 1); bx = np.any([np.all((Q >= b_[:3]) & (Q <= b_[3:]), 1) for b_ in gl.get('boxes', [[-9, -9, -9, 9, 9, 9]])], 0); no = np.any([np.all((Q >= b_[:3]) & (Q <= b_[3:]), 1) for b_ in gl.get('not', [[9, 9, 9, 9, 9, 9]])], 0); G = np.where(bx & ~no, on, 0).astype(np.float32)
        if gl.get('thin'):   # (what is broad - a silk lining, a piped edge - is no thread)
            t2 = cKDTree(Q[::3]); dd, ix = t2.query(Q, k=40, distance_upper_bound=gl['thin'], workers=-1); ok = np.isfinite(dd); g3 = np.append(G[::3], 0); G *= np.clip((gl.get('most', .55) - (g3[np.where(ok, ix, len(g3) - 1)] * ok).sum(1) / np.maximum(ok.sum(1), 1)) / .1, 0, 1)
    for b_ in gl.get('stones', []): m = np.all((Q >= b_[:3]) & (Q <= b_[3:6]), 1) & (LB[:, 1] + LB[:, 2] > 30); G[m] = np.clip(Lm[m] / 60, .3, 1)
    gm = np.zeros((S, S), np.float32); gm[have] = G; gm = ndimage.gaussian_filter(gm[tuple(near)], .7); Image.fromarray((np.clip(gm, 0, 1) * 255).astype(np.uint8)).save(j('_glow.png')); print('glow', round(float(G.mean()), 4))
elif os.path.exists(j('_glow.png')): os.remove(j('_glow.png'))
H0 = max(P[:, 1].max(), 1)
def view(im):
    H = 1000; s = H / (H0 * 1.04); o_ = []
    for ax, sg in ((0, 1), (2, -1), (0, -1)):
        dp = Q[:, 2] * sg if ax == 0 else Q[:, 0]; o = np.argsort(dp, kind='stable'); W_ = 700 if ax == 0 else 420; x = (Q[o, ax] * sg * s + W_ / 2).astype(int); y = (H - 10 - Q[o, 1] * s).astype(int); v = np.full((H, W_, 3), .3, np.float32); c_ = im[have][o]
        for a_ in (0, 1): v[np.clip(y + a_, 0, H - 1), np.clip(x, 0, W_ - 1)] = c_
        o_.append(v)
    return np.concatenate(o_, 1)
pk = np.array([[.75, .12, .12], [.95, .85, .2], [.2, .3, .9], [.35, .35, .35], [.9, .55, .1], [.9, .7, .6]]); kv = sm @ pk
if gm is not None: kv = kv + gm[..., None] * np.array([0, 1, 0])
Image.fromarray((np.clip(np.concatenate([view(out), view(kv)], 1), 0, 1) * 255).astype(np.uint8)).save(j('_mat.jpg'), quality=90)
