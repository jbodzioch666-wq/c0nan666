"""Depthcrawl AFK heroes: the body's colour texture painted anew from its pictures (after stage 3, before texfix.py / pack.py).
python photobake.py outdir name [--gamma g] [--tone t] [--bump b]
Every texel's point on the low mesh (<name>_rig.json) looks itself up in the front picture, the picture from behind and, on the head,
the profile (both ways round), each laid on the model by register.py's fields; the pictures are mixed by how squarely the surface
faces them, where they see it (a depth map of the low mesh) and inside their cut-out. Texels no picture sees (under the arms, inside
the legs, under a hem) take the nearest seen texels' colours that face a like way, with the grain of the cloth beside them put back.
Keeps stage2's own as <name>_col_s2.png. --bump: the pictures' fine light and dark (hair, fur, weave) into the normal map, b strong."""
import sys, os, json, argparse
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
ap = argparse.ArgumentParser(); ap.add_argument('outd'); ap.add_argument('name'); ap.add_argument('--tone', type=float, default=1.0); ap.add_argument('--bump', type=float, default=0.0)
ap.add_argument('--sidez', type=float, default=None, help='the profile is used above this height (default its own zc)')
a = ap.parse_args(); j = lambda s: os.path.join(a.outd, a.name + s)
R = json.load(open(j('_rig_orig.json') if os.path.exists(j('_rig_orig.json')) else j('_rig.json')))
P = np.array(R['pos']); N = np.array(R['nrm']); UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3); RES = 2048
SP = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spec', a.name + '.json'); SP = json.load(open(SP)) if os.path.exists(SP) else {}
if not os.path.exists(j('_col_s2.png')): Image.open(j('_col.png')).save(j('_col_s2.png'))
base = np.asarray(Image.open(j('_col_s2.png')).convert('RGB')).astype(np.float32) / 255
def raster(xy, W, H, pad, fn):   # each triangle's pixels: fn(rows, cols, bary, triangle)
    for t in range(len(I)):
        p = xy[I[t]]; x0, y0 = np.floor(p.min(0) - pad).astype(int); x1, y1 = np.ceil(p.max(0) + pad).astype(int); x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, W - 1), min(y1, H - 1)
        if x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5); (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9: continue
        l0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; l1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; l2 = 1 - l0 - l1
        e = -pad / max(abs(d), 1.0) ** 0.5; m = (l0 >= e) & (l1 >= e) & (l2 >= e)
        if m.any(): fn((ys[m] - 0.5).astype(int), (xs[m] - 0.5).astype(int), np.stack([l0[m], l1[m], l2[m]], 1), t)
pos = np.full((RES, RES, 3), np.nan, np.float32); nrm = np.zeros((RES, RES, 3), np.float32); uvp = UV * [RES, -RES] + [0, RES]
def put(y, x, L, t): L = np.clip(L, 0, 1); L /= L.sum(1, keepdims=True); pos[y, x] = L @ P[I[t]]; n = L @ N[I[t]]; nrm[y, x] = n / np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
raster(uvp, RES, RES, 0.75, put)
have = ~np.isnan(pos[..., 0]); Q = pos[have]; Nq = nrm[have]; n = len(Q); print('texels', n)
if SP.get('fur'):   # (a mantle round a neck: which texels are the model's own dark cold fur, which the head)
    z_ = np.load(j('_C.npz')); vv = np.load(j('_V.npy')); cm = z_['C'][cKDTree(np.stack([vv[:, 0], vv[:, 2], -vv[:, 1]], 1)).query(Q)[1]]; MANT = (cm[:, 2] > 0.95 * cm[:, 0]) & (cm.max(1) < 0.13) & (cm.max(1) > 0.02) & (Q[:, 1] < 1.6)
    nx, ny, nr = SP['neck']; yb = -Q[:, 2]; ear = (Q[:, 1] > 1.53) & (yb < -0.06) & (np.abs(Q[:, 0]) < 0.107)   # (the neck: a column; what stands outside it at its height, behind the jaw, is mantle whatever its colour)
    OUT = (np.sqrt((Q[:, 0] - nx) ** 2 + (yb - ny) ** 2) > nr) & (Q[:, 1] > 1.41) & (Q[:, 1] < 1.62) & (yb > -0.12) & ~ear; lining = (np.abs(cm - [0.045, 0.05, 0.05]).max(1) < 0.012) & (Q[:, 1] < 1.56)
    MANT = OUT | lining; HEADR = (Q[:, 1] > np.interp(yb, *np.array(SP['headline']).T)) & (np.abs(Q[:, 0]) < 0.1) & ~MANT; DARK = MANT | (~HEADR & (cm.max(1) < 0.13))
LIN = None
if SP.get('linen'):   # (pale cloth against green skin: a texel the model made linen takes no green from a picture that lies a little off)
    z_ = np.load(j('_C.npz')); vv = np.load(j('_V.npy')); LIN = z_['C'][cKDTree(np.stack([vv[:, 0], vv[:, 2], -vv[:, 1]], 1)).query(Q)[1]].min(1) > 0.36
smooth = lambda x, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((x - lo) / (hi - lo), 0, 1))
OWN = np.zeros(n, int)
if SP.get('kinds'):   # (what the model itself says a texel is - skin, hair, linen, horn - by its own colour: `lab` [L0 L1 a0 a1 b0 b1] and place `box` [|x|0 |x|1 y0 y1 z0 z1], the first that fits; a picture's
    # colour outside the kind's `pic` range (Lab too), or from a picture in its `not`, is not taken there, and like fills from like)
    def labof(c): M_ = np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]]); X = np.clip(c, 0, 1) @ M_.T / np.array([.9505, 1, 1.089]); f = np.where(X > .008856, np.cbrt(X), 7.787 * X + 16 / 116); return np.stack([116 * f[:, 1] - 16, 500 * (f[:, 0] - f[:, 1]), 200 * (f[:, 1] - f[:, 2])], 1)
    within = lambda v, r: np.all([(v[:, i] >= r[2 * i]) & (v[:, i] <= r[2 * i + 1]) for i in range(3)], 0)
    z_ = np.load(j('_C.npz')); vv = np.load(j('_V.npy')); VQ = np.stack([vv[:, 0], vv[:, 2], -vv[:, 1]], 1); VL = labof(z_['C']); VA = np.c_[np.abs(VQ[:, 0]), VQ[:, 1:]]; VO = np.zeros(len(VQ), int)
    for i_, o_ in enumerate(SP['kinds'], 1): VO[(VO == 0) & within(VL, o_['lab']) & (within(VA, o_['box']) if 'box' in o_ else True)] = i_
    for _ in range(2): v_ = VO[cKDTree(VQ).query(VQ, k=13)[1]]; VO = np.argmax(np.stack([(v_ == k_).sum(1) for k_ in range(len(SP['kinds']) + 1)], 1), 1)   # (each point goes with most of its neighbours: no lone specks, no ragged edge)
    d_, i_ = cKDTree(VQ).query(Q, k=24, distance_upper_bound=0.009); nb = np.r_[VO, -1][i_]; OWN = VO[cKDTree(VQ).query(Q)[1]]; OWNW = 1 - np.minimum(((nb != OWN[:, None]) & (nb >= 0)).sum(1) / np.maximum((nb >= 0).sum(1), 1) * 3, 1); print('own', np.bincount(OWN, minlength=len(SP['kinds']) + 1))   # (OWNW: how deep inside its kind a texel lies - near a border between two the picture is believed, or every hairline came out ragged)
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - 0.055)
def look(tag, hor, dep, flip, lo, hi):
    """One picture: its colour and weight at every texel. hor(P): the picture's rightward metres, dep(P): the distance behind the front."""
    z = np.load(j('_' + tag + '.npz')); im = np.asarray(Image.open(str(z['ref'])).convert('RGB')).astype(np.float32) / 255; k, tx, ty, q = [float(z[c]) for c in ('k', 'tx', 'ty', 'Q')]
    h, y, d = hor(Q), Q[:, 1], dep(Q); u, v = h * k + tx, ty - y * k; at = [(v + 0.5) / q - 0.5, (u + 0.5) / q - 0.5]
    fx, fy = [ndimage.map_coordinates(z[c], at, order=1, mode='nearest') for c in ('fx', 'fy')]; u2, v2 = u + fx, v + fy
    c = np.stack([ndimage.map_coordinates(im[..., i], [v2, u2], order=1, mode='nearest') for i in range(3)], 1)
    # inside the cut-out: the distance from its edge, in metres
    inn = ndimage.distance_transform_edt(z['mask']) * q / k; w = smooth(ndimage.map_coordinates(inn, [(v2 + 0.5) / q - 0.5, (u2 + 0.5) / q - 0.5], order=1), 0.0015, 0.006)
    # seen: a depth map of the low mesh, 700 pixels a metre
    g = 700; hv, dv = hor(P), dep(P); x0 = hv.min() - 0.01; W, H = int((hv.max() - x0 + 0.02) * g), int((P[:, 1].max() + 0.03) * g); zb = np.full((H, W), 1e9)
    def dp(yy, xx, L, t): zb[yy, xx] = np.minimum(zb[yy, xx], np.clip(L, 0, 1) @ dv[I[t]])
    raster(np.stack([(hv - x0) * g, (P[:, 1].max() + 0.01 - P[:, 1]) * g], 1), W, H, 0.5, dp)
    gy, gx = (P[:, 1].max() + 0.01 - y) * g - 0.5, (h - x0) * g - 0.5; near = ndimage.map_coordinates(np.where(zb > 1e8, 9, zb), [gy, gx], order=0, mode='nearest'); vis = smooth(near - d, -0.022, -0.010)
    ed = ndimage.map_coordinates(ndimage.minimum_filter(zb, 5), [gy, gx], order=0, mode='nearest'); vis = vis * (1 - 0.8 * smooth(d - ed, 0.03, 0.05))   # (beside a nearer edge the picture may already show the nearer thing)
    face = flip(Nq)
    ns = SP.get('noskin')   # (a picture's skin does not belong on the hair and fur behind: a mantle that stands higher on the model than in the picture took the neck's green)
    if ns and tag == 'back': L = c.mean(1); w = w * np.where((y < ns['ymax']) & (Q[:, 2] < ns['zmax']) & (c[:, 1] > c[:, 0] * 1.02) & (c[:, 1] > c[:, 2] * 1.05) & (L > 0.16), 0, 1)
    if SP.get('fur') and tag != 'side':   # (where the model itself is dark - fur, leather - the picture's pale skin or cloth beside it is not taken)
        g_ = ndimage.gaussian_filter(im, (6, 6, 0)); b_ = np.stack([ndimage.map_coordinates(g_[..., i], [v2, u2], order=1, mode='nearest') for i in range(3)], 1); w = w * np.where(DARK & (b_[:, 1] > SP['fur']) & (b_[:, 1] > b_[:, 0] * 0.98) & (y > 1.2), 0, 1) * np.where(OUT & (b_.mean(1) > 0.31), 0, 1)
    if SP.get('fur') and tag == 'side': w = w * HEADR
    if SP.get('fur'): w = w * np.where(MANT & ((c.max(1) - c.min(1)) / np.maximum(c.max(1), 1e-3) > 0.2), 0, 1)   # (fur is grey)
    if LIN is not None: w = w * np.where(LIN & (c[:, 1] > c[:, 0] * 1.015), 0, 1)
    np_ = SP.get('nape')
    if np_ and tag == 'back': w = w * (1 - smooth(y, np_[0], np_[0] + 0.006) * (1 - smooth(y, np_[1] - 0.006, np_[1])) * (np.abs(Q[:, 0]) < np_[2]))
    if tag == 'side': w = w * np.where((c.min(1) > 0.3) & (c[:, 1] < c[:, 0] * (1.03 if SP.get('fur') else 0)) & (y < SP.get('collar', 0)), 0, 1) * np.where((c.min(1) > 0.62) & (y < SP.get('collar', 0)), 0, 1)   # (the profile's shirt collar, on a body that wears none)
    for i_, o_ in enumerate(SP.get('kinds') or [], 1):
        m_ = OWN == i_; no = np.zeros(n)
        if tag in o_.get('not', []): no[m_] = 1
        elif 'pic' in o_: g_ = ndimage.gaussian_filter(im, (3, 3, 0)); b_ = np.stack([ndimage.map_coordinates(g_[..., i], [v2[m_], u2[m_]], order=1, mode='nearest') for i in range(3)], 1); no[m_] = ~within(labof(lin(b_)), o_['pic'])
        if tag == 'front' and o_.get('free'): no = no * (np.abs(Q[:, 0]) > o_['free'])   # (the face itself, within `free` of the middle: always the front picture)
        w = w * (1 - no * (1 if tag in o_.get('not', []) or o_.get('matte') else OWNW))
    return c, w * vis * smooth(face, lo, hi), vis, face
F = look('front', lambda p: p[:, 0], lambda p: -p[:, 2], lambda m: m[:, 2], 0.05, 0.55)
layers = [F]
headY = R['joints']['head'][1]; topY = R['joints']['top'][1]
if os.path.exists(j('_back.npz')): layers.append(look('back', lambda p: -p[:, 0], lambda p: p[:, 2], lambda m: -m[:, 2], 0.05, 0.55))
SIDE = os.path.exists(j('_side.npz'))
if SIDE:
    zs = np.load(j('_side.npz')); zc = a.sidez if a.sidez is not None else float(zs['zc']) + 0.01; up = smooth(Q[:, 1], zc, zc + 0.03)
    if SP.get('sidey'): up = up * smooth(-Q[:, 2], *SP['sidey'])   # (the profile only behind here: before it the front picture has the eye and the brow already)
    for sg in (1, -1):
        c, w, vis, f = look('side', lambda p: -p[:, 2], (lambda p: -p[:, 0]) if sg > 0 else (lambda p: p[:, 0]), (lambda m: m[:, 0]) if sg > 0 else (lambda m: -m[:, 0]), 0.35, 0.8); layers.append((c, w * up * 1.0, vis, f))
    # (the front picture owns the face's middle, and gives way at the sides of the head to the profile)
    s = layers[-1][1] + layers[-2][1]; mid = 1 - smooth(np.abs(Q[:, 0]), 0.03, 0.055) * up; layers[0] = (F[0], F[1] * np.maximum(1 - s, mid), F[2], F[3]); s2 = 1 - 0.9 * (1 - smooth(np.abs(Q[:, 0]), 0.03, 0.055)) * (Nq[:, 2] > 0.1)
    for i in (-1, -2): layers[i] = (layers[i][0], layers[i][1] * s2, layers[i][2], layers[i][3])
for i_, sd in enumerate('LR'):   # (the whole body from its sides, hdet/bodyside.py: under the neck, where neither front nor back looks squarely)
    if os.path.exists(j('_body%s.npz' % sd)):
        sg = 1 - 2 * i_; c, w, vis, f = look('body' + sd, lambda p: -p[:, 2], lambda p: -p[:, 0] * sg, lambda m: m[:, 0] * sg, 0.3, 0.75); tz = float(np.load(j('_body%s.npz' % sd))['top']); layers.append((c, w * (1 - smooth(Q[:, 1], tz - 0.04, tz)), vis, f))
# the pictures' light brought together: each one's mean lightness where two of them both see (a gain a channel, the front the rule)
Wt = np.stack([l[1] for l in layers], 1); Ct = np.stack([lin(l[0]) for l in layers], 1); tot = Wt.sum(1)
W2 = Wt ** 2; col = (Ct * W2[..., None]).sum(1) / np.maximum(W2.sum(1), 1e-9)[:, None]
good = tot > 0.6; print('seen', float(good.mean()), 'by', [round(float((w > 0.3).mean()), 3) for w in Wt.T])
# a head made on its own (bust.py): its points' own colours, brought to the front picture's light where that sees them; on their own (spec `bust` {"pictures": 0}: a head
# whose shape is not the picture's to the scale) or only where no picture looks squarely
BUST = np.zeros(n, bool); bs = SP.get('bust') or {}; z_ = np.load(j('_C.npz'))
if 'part' in z_.files:
    vv = np.load(j('_V.npy')); vv = np.stack([vv[:, 0], vv[:, 2], -vv[:, 1]], 1); tr_ = cKDTree(vv); BV = z_['part'][tr_.query(P)[1]] > 0.5
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components   # (each loose piece of the low mesh is the bust's or the body's as a whole: hair colour lay on the plate beside it)
    _, inv_ = np.unique(np.round(P, 5), axis=0, return_inverse=True); inv_ = inv_.ravel(); e_ = inv_[np.r_[I[:, :2], I[:, 1:]]]; lb_ = connected_components(coo_matrix((np.ones(len(e_)), (e_[:, 0], e_[:, 1])), shape=(inv_.max() + 1,) * 2), False)[1][inv_]; fr_ = (np.bincount(lb_, weights=BV) / np.maximum(np.bincount(lb_), 1))[lb_]; BV = np.where(fr_ > 0.85, True, np.where(fr_ < 0.15, False, BV))   # (a mixed one, welded somewhere, point by point)
    bt_ = np.zeros((RES, RES), bool); raster(uvp, RES, RES, 0.75, lambda y, x, L, t: bt_.__setitem__((y, x), BV[I[t][0]])); BUST = bt_[have]; hv = z_['part'] > 0.5; d, i = cKDTree(vv[hv]).query(Q[BUST], k=4); w = 1 / (d + 0.0002) ** 2; cb = (z_['C'][hv][i] * w[..., None]).sum(1) / w.sum(1)[:, None]
    r_ = W2[BUST, 0] > 0.4; A_, B_ = np.log(cb[r_] + 0.01), np.log(col[BUST][r_] + 0.01); ma, mb = A_.mean(0), B_.mean(0); g_ = np.clip(B_.std() / max(A_.std(), 1e-3), 0.7, 1.3) if bs.get('pictures', 1) else 1.0; cb = np.clip(np.exp((np.log(cb + 0.01) - ma) * g_ + mb) - 0.01, 0, 1) * np.array(bs.get('gain', [1, 1, 1]))
    if bs.get('raw'): cb = (z_['C'][hv][i] * w[..., None]).sum(1) / w.sum(1)[:, None] * np.array(bs.get('gain', [1, 1, 1]))   # (a head already painted from its own pictures, hdet/headpaint.py: as it is)
    if bs.get('fine'):   # (points painted finer than the mesh's, hdet/headpaint.py `fine`: {"npz", "s", "d"}, beside outdir; body metres = theirs x s + d, up z)
        fz = np.load(os.path.join(a.outd, '..', bs['fine']['npz'])); fv = fz['V'] * bs['fine']['s'] + np.array(bs['fine']['d']); fv = np.stack([fv[:, 0], fv[:, 2], -fv[:, 1]], 1); d, i = cKDTree(fv).query(Q[BUST], k=5, workers=-1); w = 1 / (d + 0.00012) ** 2; cf = (fz['C'][i] * w[..., None]).sum(1) / w.sum(1)[:, None] * np.array(bs.get('gain', [1, 1, 1])); fw = 1 - smooth(d[:, 0], 0.0007, 0.0015); cb = cb * (1 - fw[:, None]) + cf * fw[:, None]; print('fine texels', int((fw > 0.5).sum()))
    print('bust texels', int(BUST.sum()), 'gain', np.exp(mb - ma).round(2), 'gamma', round(float(g_), 2))
    pi_ = np.full(len(cb), float(bs.get('pictures', 1))); qb = Q[BUST]
    hb = smooth(cb.mean(1), 0.3, 0.45) * (1 - smooth((cb.max(1) - cb.min(1)) / np.maximum(cb.max(1), 1e-3), 0.25, 0.42)) if bs.get('hair') else np.zeros(len(cb))
    if bs.get('zp'):   # (under the beard and jaw no picture lies true: the bust's own neck there, in the skin tone of the front picture's cheeks, a little darker; hair stays hair)
        ck = bs['cheek']; m_ = (Wt[BUST, 0] > 0.5) & (qb[:, 1] > ck[0]) & (qb[:, 1] < ck[1]) & (np.abs(qb[:, 0]) > ck[2]) & (np.abs(qb[:, 0]) < ck[3]) & (qb[:, 2] > 0); nk = (qb[:, 1] < bs['zp'] - 0.005) & (hb < 0.3); t_ = np.median(col[BUST][m_], 0) * 0.8 / np.median(cb[nk], 0); print('neck tone', t_.round(2))
        nw = (1 - smooth(qb[:, 1], bs['zp'], bs['zp'] + 0.03)) * (1 - hb); tg = np.median(col[BUST][m_], 0) * 0.8; Ln = cb.mean(1) / np.median(cb[nk].mean(1)); cb = cb * (1 - nw[:, None]) + (0.35 * cb * t_ + 0.65 * tg * Ln[:, None]) * nw[:, None]; pi_ *= smooth(qb[:, 1], bs['zp'] - 0.004, bs['zp'] + 0.014)
    if bs.get('hair'):   # (the picture's bare forehead does not belong on the bust's fuller hair)
        sp = (col[BUST].max(1) - col[BUST].min(1)) / np.maximum(col[BUST].max(1), 1e-3); pi_ *= 1 - hb * smooth(sp, 0.2, 0.34) * (qb[:, 1] > bs['hair']['face'][1] - 0.05)
    if bs.get('hair'): cb = cb * (1 - (1 - bs['hair'].get('own', 0.65)) * hb)[:, None]
    if bs.get('hair'):   # (white hair in the game's strong key light: brought down, its strands' light and dark drawn out)
        h_ = bs['hair']
    f = smooth(tot[BUST], 0.35, 0.8) * pi_; col[BUST] = col[BUST] * f[:, None] + cb * (1 - f[:, None]); good = good | BUST
    if bs.get('hair'):
        c_ = col[BUST]; L_ = c_.mean(1); st = (c_.max(1) - c_.min(1)) / np.maximum(c_.max(1), 1e-3); hw = smooth(L_, 0.2, 0.36) * (1 - smooth(st, 0.22, 0.4)) * np.where((qb[:, 2] > 0.045) & (np.abs(qb[:, 0]) < 0.04) & (qb[:, 1] > h_['face'][0]) & (qb[:, 1] < h_['face'][1]), 0, 1)
        im_ = np.zeros((RES, RES), np.float32); im_[have] = col.mean(1); wt_ = ndimage.gaussian_filter(have.astype(np.float32), 9); lo_ = (ndimage.gaussian_filter(im_, 9) / np.maximum(wt_, 1e-3))[have][BUST]
        n_ = h_['gain'] * lo_ * np.clip(L_ / np.maximum(lo_, 1e-3), 0.3, 1.8) ** h_['contrast']; ng = c_ * (n_ / np.maximum(L_, 1e-3))[:, None] * np.array(h_.get('tint', [1, 0.985, 0.95])); col[BUST] = c_ * (1 - hw[:, None]) + ng * hw[:, None]; print('hair texels', int((hw > 0.5).sum()))
# the unseen: the 16 nearest seen texels by place and facing (3 cm of distance for a right angle)
src = np.where(good & ~(DARK & (col.mean(1) > 0.09)) if SP.get('fur') else good & ~BUST)[0]; src = src[:: max(1, len(src) // 400000)]; K = 0.05; X_ = np.c_[Q, Nq * K]
if SP.get('fur'): X_ = np.c_[X_, DARK * 0.3]   # (fur fills from fur, skin from skin)
if LIN is not None: X_ = np.c_[X_, LIN * 0.3]
if SP.get('kinds'): X_ = np.c_[X_, np.eye(len(SP['kinds']) + 1)[np.array([0] + [o_.get('fill', i_) for i_, o_ in enumerate(SP['kinds'], 1)])[OWN]] * 0.3]   # (`fill`: the number of the kind it is filled from)
if SP.get('own'):   # (and like fills from like: by the model's own colours too, red sleeve from red sleeve and not from the black vest beside it)
    vv = np.load(j('_V.npy')); cm_ = np.sqrt(np.clip(z_['C'], 0, 1))[cKDTree(np.stack([vv[:, 0], vv[:, 2], -vv[:, 1]], 1)).query(Q, k=6)[1]].mean(1); X_ = np.c_[X_, cm_ * SP['own']]
tr = cKDTree(X_[src]); dst = np.where(~good)[0]
if len(dst):
    d, i = tr.query(X_[dst], k=16)
    if SP.get('kinds'): q_ = OWN[dst] == 0; d[q_], i[q_] = cKDTree(X_[src][:, :6]).query(X_[dst][q_][:, :6], k=16)   # (of no kind: from whatever is beside it)
    w = 1 / (d + 0.003) ** 2; near = (col[src[i]] * w[..., None]).sum(1) / w.sum(1)[:, None]
    one = col[src[i[:, 0]]]; b0 = lin(base[have][dst]); f = smooth(tot[dst], 0.05, 0.6)[:, None]; near = near * 0.6 + one * 0.4; near = near * (0.9 if 1 else 1)
    col[dst] = col[dst] * f + near * (1 - f)
if bs.get('zp') and BUST.any():   # (the body's own bare skin under the bust's neck: that neck's tone, the model's own light and dark - the pictures' ragged edge of beard and collar lies on it)
    cq = z_['C'][tr_.query(Q)[1]]; sk_ = ~BUST & (Q[:, 1] > bs['zp'] - 0.08) & (Q[:, 1] < bs['zp']) & (np.abs(Q[:, 0]) < 0.07) & (Q[:, 2] > 0) & (np.abs(cq / np.maximum(cq.sum(1, keepdims=True), 1e-3) - [0.48, 0.29, 0.23]).max(1) < 0.13) & (cq.max(1) > 0.18) & (cq[:, 0] > 0.42 * cq.sum(1))
    if sk_.sum() > 50: Ls_ = cq[sk_].mean(1); col[sk_] = tg * np.clip(Ls_ / np.median(Ls_), 0.75, 1.2)[:, None]; print('throat texels', int(sk_.sum()))
sk = SP.get('skin')
if sk:   # (a skin of one hue - an orc's green - where the arms' sides, seen by neither picture, came out grey or tan: ab the Lab hue at L 60, x the arms begin, y0 y1 their heights)
    if not SP.get('fur'): z_ = np.load(j('_C.npz')); vv = np.load(j('_V.npy')); cm = z_['C'][cKDTree(np.stack([vv[:, 0], vv[:, 2], -vv[:, 1]], 1)).query(Q)[1]]
    M3 = np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]]); WP = np.array([.9505, 1, 1.089]); X = np.clip(col, 0, 1) @ M3.T / WP; f = np.where(X > .008856, np.cbrt(X), 7.787 * X + 16 / 116); L_ = 116 * f[:, 1] - 16
    is_ = (cm.max(1) > 0.13) & (cm.min(1) < (0.9 if SP.get('fur') else 0.45)) & (cm[:, 0] < 1.9 * cm[:, 2]) & (np.abs(Q[:, 0]) > np.where(Q[:, 1] > 1.0, sk['x'], 0.36)) & (Q[:, 1] > sk['y'][0]) & (Q[:, 1] < sk['y'][1]) & (500 * (f[:, 0] - f[:, 1]) < 9)
    if SP.get('fur'): is_ &= ~MANT
    L0 = np.median(L_[is_]); L_ = np.where(L_ > L0, L0 + (L_ - L0) * 0.4, L0 + (L_ - L0) * 0.85)   # (the pictures' rim light brought down)
    g_ = np.clip(L_ / 60, 0.3, 1.15); fy = (L_ + 16) / 116; f2 = np.stack([fy + sk['ab'][0] * g_ / 500, fy, fy - sk['ab'][1] * g_ / 200], 1); X2 = np.where(f2 > .2069, f2 ** 3, (f2 - 16 / 116) / 7.787) * WP; c2 = np.clip(X2 @ np.linalg.inv(M3).T, 0, 1); col[is_] = c2[is_]; print('skin texels', int(is_.sum()))
    if sk.get('brow'):   # (the photographer's lamp on the forehead: the shine given the skin's hue and brought down)
        X = np.clip(col, 0, 1) @ M3.T / WP; f = np.where(X > .008856, np.cbrt(X), 7.787 * X + 16 / 116); L_ = 116 * f[:, 1] - 16; b0, b1 = sk['brow']; hs = smooth(Q[:, 1], b0, b0 + 0.01) * (1 - smooth(Q[:, 1], b1 - 0.01, b1)) * (Nq[:, 2] > 0.2) * smooth(L_, 60, 68) * (np.abs(Q[:, 0]) < 0.08)
        L2_ = np.where(L_ > 60, 60 + (L_ - 60) * 0.35, L_); g_ = np.clip(L2_ / 60, 0.3, 1.15); fy = (L2_ + 16) / 116; f2 = np.stack([fy + sk['ab'][0] * g_ / 500, fy, fy - sk['ab'][1] * g_ / 200], 1); X2 = np.where(f2 > .2069, f2 ** 3, (f2 - 16 / 116) / 7.787) * WP; c2 = np.clip(X2 @ np.linalg.inv(M3).T, 0, 1); col = col * (1 - hs[:, None]) + c2 * hs[:, None]
hr = SP.get('hair')
if hr:   # (dark hair given one hue, a little lighter: under the forest's light the pictures' brown read grey: ab at L 35, over height y, the face left out)
    M3 = np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]]); WP = np.array([.9505, 1, 1.089]); X = np.clip(col, 0, 1) @ M3.T / WP; f = np.where(X > .008856, np.cbrt(X), 7.787 * X + 16 / 116); L_ = 116 * f[:, 1] - 16
    fc = (Nq[:, 2] > 0.1) & (Q[:, 1] < hr['face']) & (np.abs(Q[:, 0]) < 0.062); hs = (Q[:, 1] > hr['y']) * ~fc * (1 - smooth(L_, 40, 52)); hs = hs * (Q[:, 1] > np.interp(-Q[:, 2], [-0.03, 0.05], [hr['y'], hr['y'] + 0.025]))
    L2_ = L_ * hr['gain']; g_ = np.clip(L2_ / 35, 0.3, 1.4); fy = (L2_ + 16) / 116; f2 = np.stack([fy + hr['ab'][0] * g_ / 500, fy, fy - hr['ab'][1] * g_ / 200], 1); X2 = np.where(f2 > .2069, f2 ** 3, (f2 - 16 / 116) / 7.787) * WP; c2 = np.clip(X2 @ np.linalg.inv(M3).T, 0, 1); col = col * (1 - hs[:, None]) + c2 * hs[:, None]
mt = SP.get('metal')
if mt:   # (steel, brass and cloth told apart by place and colour, before the tone: `cloth` [[y0, y1, |x| max] ...] is never metal; brass keeps its own colour - R 0: body3d.js puts no tier tint there)
    s_ = srgb(col); mx, mn = s_.max(1), s_.min(1); sat = (mx - mn) / np.maximum(mx, 1e-3); warm = (s_[:, 0] > s_[:, 2] * 1.3) & (s_[:, 1] > s_[:, 2] * 1.15)
    cl_ = np.zeros(n, bool)
    for y0, y1, xm in mt['cloth']: cl_ |= (Q[:, 1] > y0) & (Q[:, 1] < y1) & (np.abs(Q[:, 0]) < xm)
    br_ = np.zeros(n, bool)
    for x0, y0, x1, y1 in mt.get('brass', []): br_ |= (Q[:, 0] > x0) & (Q[:, 0] < x1) & (Q[:, 1] > y0) & (Q[:, 1] < y1) & (Q[:, 2] > 0)
    br_ &= warm & (sat > 0.3) & (mx > 0.25); st_ = ~cl_ & ~br_ & ~BUST & (sat < mt.get('sat', 0.17)) & (mx > 0.12); mr = np.zeros((RES, RES, 3), np.float32); mr[..., 0] = 1; mr[..., 1] = 0.85
    v_ = np.where(st_, 1.0, 0) + br_ * 0.9; ro = np.where(st_, 0.34 + 0.25 * (1 - smooth(mx, 0.12, 0.4)), np.where(br_, 0.4, 0.85)); q_ = np.zeros((RES, RES), np.float32); q_[have] = v_; q_ = ndimage.median_filter(q_, 5); r2_ = np.full((RES, RES), 0.85, np.float32); r2_[have] = ro; t_ = np.ones((RES, RES), np.float32); t_[have] = np.where(br_, 0, 1)
    mr[..., 1] = r2_; mr[..., 2] = q_; mr[..., 0] = t_; ix_ = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True); Image.fromarray((mr[ix_[0], ix_[1]] * 255).astype(np.uint8)).save(j('_mr.png')); print('steel', round(float(st_.mean()), 3), 'brass', round(float(br_.mean()), 4))
mt_ = [i_ for i_, o_ in enumerate(SP.get('kinds') or [], 1) if o_.get('matte')]
if mt_ and os.path.exists(j('_mr.png')):   # (a bare hand beside its plate: stage2 made it half steel)
    m2 = np.asarray(Image.open(j('_mr.png')).convert('RGB')).copy(); q_ = np.zeros((RES, RES), bool); q_[have] = np.isin(OWN, mt_) & ~BUST; q_ = np.asarray(Image.fromarray(q_).resize((m2.shape[1], m2.shape[0]), Image.NEAREST)); q_ = ndimage.binary_dilation(q_, iterations=2); m2[q_] = (255, 175, 0); Image.fromarray(m2).save(j('_mr.png')); print('matte texels', int(q_.sum()))
col = col * a.tone
out = base.copy(); out[have] = np.clip(srgb(col), 0, 1)
idx = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True); out = out[idx[0], idx[1]]
Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(j('_col.png'))
for f in ('_col_orig.png',):   # (texfix keeps its first colour: this is a new one)
    if os.path.exists(j(f)): os.remove(j(f))
if a.bump > 0:   # hair, fur and weave: the picture's own fine relief as a height, turned into the tangent normals
    src_ = j('_nrm_orig.png') if os.path.exists(j('_nrm_orig.png')) else j('_nrm.png')
    if not os.path.exists(j('_nrm_s2.png')): Image.open(src_).save(j('_nrm_s2.png'))
    nm = np.asarray(Image.open(j('_nrm_s2.png')).convert('RGB')).astype(np.float32) / 127.5 - 1; L = out.mean(2); L = ndimage.gaussian_filter(L, 0.7); hp = L - ndimage.gaussian_filter(L, 5); hp = hp / (ndimage.gaussian_filter(L, 9) + 0.06)
    if 'part' in z_.files:   # (bake rays lost between strands and scales left texels that look sideways: those take the relief round them)
        bad = np.zeros((RES, RES), bool); bad[have] = BUST; bad &= nm[..., 2] < 0.45; ok_ = (~bad).astype(np.float32); g_ = ndimage.gaussian_filter(ok_, 4); nb = np.stack([ndimage.gaussian_filter(nm[..., i] * ok_, 4) / np.maximum(g_, 1e-3) for i in range(3)], -1); nm = np.where(bad[..., None], nb, nm); nm /= np.maximum(np.linalg.norm(nm, axis=2, keepdims=True), 1e-6)
    gy, gx = np.gradient(hp); fade = np.zeros((RES, RES), np.float32); fc = (Q[:, 1] > headY - 0.02) & (np.abs(Q[:, 0]) < 0.075) & (Nq[:, 2] > 0.15); fade[have] = np.where(fc, 0.0, 1.0); fade[have] *= smooth(tot, 0.1, 0.7) * np.where(BUST, bs.get('bump', 0), 1); fade = ndimage.gaussian_filter(fade, 3)
    nm[..., 0] -= gx * a.bump * fade; nm[..., 1] += gy * a.bump * fade; nm[np.linalg.norm(nm, axis=2) < 0.05] = (0, 0, 1); nm /= np.linalg.norm(nm, axis=2, keepdims=True); nm = nm[idx[0], idx[1]]; Image.fromarray(((nm + 1) * 127.5).astype(np.uint8)).save(j('_nrm.png'))
    if os.path.exists(j('_nrm_orig.png')): os.remove(j('_nrm_orig.png'))
print('wrote', j('_col.png'))
