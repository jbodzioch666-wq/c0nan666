"""Depthcrawl AFK heroes: what each texel of a body in armour is made of (after photobake.py and headmarks.py, before pack.py).
python matmap.py outdir name [json]
From the painted colours: steel, gold (borders, rivets, emblem), dyed cloth, skin, the rest (leather, dark wool) by hue, colour and place; every texel goes
with most of its neighbours on the surface. Writes <name>_mr.png (G roughness, B metal, R 1 steel / 0 gold), <name>_mask.png (R steel, G gold, B cloth: mask.py's
form), <name>_col.png again with the studio's broad light taken out of steel, gold and cloth (their fine drawing stays), <name>_glow.png when asked, and
<name>_mat.jpg to look at. json: steel [greatest colour, least brightness], gold [h0, h1, least colour, least brightness], cloth [h0, h1, least colour],
even [share of the broad light taken out of steel, gold, cloth], size (m, what is broad), tone [brightness steel, gold, cloth (linear means)], sat [colour kept],
box [[kind, x0, y0, z0, x1, y1, z1, what, "after" (the vote) | "last" (`model` too: it has the last word over the others)] ...] (the file's frame), dirt (share of the brown spots taken out of steel), glow {"box": [[x0, y0, z0, x1, y1, z1] ...] the emblems, "stone": [boxes: what is `rest` in them, a set stone], "seam": m}, plates [[side 1 front | -1 back | 0 both, x, y, rx, ry, force, dome], ...]
(the only steel there is: ellipses; `force`: all of it is steel; `dome` (m): its normals are a smooth bowl's), own (true, or [least red share, greatest green, least blue, lowest y, highest y]: where the TRELLIS model itself is crimson there is cloth, whatever a picture's dirt or edge says),
model [[kind, r, g, b, brightness from, to], ...] the materials' colours in the TRELLIS model (linear, the chroma counts; modelview.py lists them): where all its points round a texel (`modelk`; `modelsure` their share) are of one of them, that is what it is, whatever a picture says,
dye [[x0, y0, z0, x1, y1, z1, crimson | skin | grey | leather | all, [r, g, b], how much lighter at most (1.4)], ...] stains on leather, rest [brightness, colour] of leather and wool, poly [[kind, side 1 front | -1 back, [[x, y], ...]], ...] (all but skin inside an outline seen from the front: a mail collar between tunic and neck; kind "mail": rings that keep their own dark paint and take no tier's metal, `mail` their brightness (.4)), crisp (cloth's fine drawing made stronger: 1.8), hands2 {"even": .75, "from": .06} (bare hands all skin, their dark hollows brought up, flecks on bare arms gone), islands {kind: cells} (specks smaller than that go to what is round them), mail [[x0, y0, z0, x1, y1, z1, brightness] ...] (ring mail made one grey), amber [box ...] (a set stone), skin [[box, [r, g, b]] flat: x0 .. z1, colour] (the body's own neck in the finished head's colour), neck (the head's own neck under this height takes the skin's colour from just over it), emboss (how strongly the
gold stands out in the normal map). Run it again as often as you like: it starts from <name>_col_pb.png / _nrm_mm.png, photobake's own (body.sh removes them before a new paint)."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
outd, name = sys.argv[1:3]; O = json.loads(sys.argv[3]) if len(sys.argv) > 3 else {}; j = lambda s: os.path.join(outd, name + s); S = 2048
KIND = ['rest', 'steel', 'gold', 'cloth', 'skin']
R = json.load(open(j('_rig.json'))); P = np.array(R['pos']); N = np.array(R['nrm']); UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3)
if not os.path.exists(j('_col_pb.png')): Image.open(j('_col.png')).save(j('_col_pb.png'))
C = np.asarray(Image.open(j('_col_pb.png')).convert('RGB')).astype(np.float32) / 255
pos = np.full((S, S, 3), np.nan, np.float32); nrm = np.zeros((S, S, 3), np.float32); tid = np.zeros((S, S), int); xy = UV * [S, -S] + [0, S]
for t, q in enumerate(I):
    p = xy[q]; x0, y0 = np.maximum(np.floor(p.min(0) - 1).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0) + 1).astype(int), S - 1); xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    a = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; b = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; c = 1 - a - b; e = -.75 / max(abs(d), 1) ** .5; m = (a >= e) & (b >= e) & (c >= e); L = np.stack([a[m], b[m], c[m]], 1); y, x = (ys[m] - .5).astype(int), (xs[m] - .5).astype(int); pos[y, x] = L @ P[q]; nrm[y, x] = L @ N[q]; tid[y, x] = t
have = ~np.isnan(pos[..., 0]); Q = pos[have]; Nq = nrm[have]; Nq /= np.maximum(np.linalg.norm(Nq, axis=1), 1e-6)[:, None]; col = C[have]; n = len(Q)
z = np.load(j('_C.npz')); VV = np.load(j('_V.npy')); VV = np.stack([VV[:, 0], VV[:, 2], -VV[:, 1]], 1); BU = np.zeros(n, bool)
if 'part' in z.files: up = Q[:, 1] > 1.4; BU[up] = z['part'][cKDTree(VV).query(Q[up], workers=-1)[1]] > 0.5
mx, mn = col.max(1), col.min(1); d = np.maximum(mx - mn, 1e-6); r, g, b = col.T; hue = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60; sat = (mx - mn) / np.maximum(mx, 1e-3)
K = np.zeros(n, np.int8); s_, v_ = O.get('steel', [0.17, 0.24]); K[(sat < s_) & (mx > v_)] = 1; h0, h1, gs, gv = O.get('gold', [32, 66, 0.27, 0.22]); K[(hue > h0) & (hue < h1) & (sat > gs) & (mx > gv)] = 2; c0, c1, cs = O.get('cloth', [318, 8, 0.3])[:3]; K[(((hue > c0) | (hue < c1)) if c0 > c1 else (hue > c0) & (hue < c1)) & (sat > cs) & (mx > 0.05)] = 3
hands = (np.abs(Q[:, 0]) > O.get('hand', [0.42, 0.95])[0]) & (Q[:, 1] < O.get('hand', [0.42, 0.95])[1]); K[hands & (sat > 0.18) & (mx > 0.3) & ((hue < 34) | (hue > 340))] = 4
warm = (r - b > .025) & (mx < .5); FILL = np.zeros(n, bool)
dark, pale, yellow, coloured = mx < .2, (sat < .22) & (mx > .45), (hue > 28) & (hue < 66) & (sat > .22), sat > .3
def boxes(when):
    for q in O.get('box', []):
        if (q[8] if len(q) > 8 else 'first') != when: continue
        m = np.all((Q >= q[1:4]) & (Q <= q[4:7]), 1); w = q[7] if len(q) > 7 else 'any'
        if w.startswith('back'): m &= Nq[:, 2] < 0
        elif w.startswith('front'): m &= Nq[:, 2] > 0
        elif w != 'any': m &= {'dark': dark, 'pale': pale, 'yellow': yellow, 'warm': warm, 'grey': pale | (sat < .3) & ~yellow, 'coloured': coloured}[w] if w in ('dark', 'pale', 'yellow', 'warm', 'grey', 'coloured') else K == KIND.index(w)
        if q[0] == 'rest': FILL[m & (K == 1) & (sat < .16) & (mx > .4)] = 1
        K[m] = KIND.index(q[0])
MAIL = np.zeros(n, bool)
def polys():
    def inside(pt): a_, b_ = np.array(pt, float), np.roll(np.array(pt, float), -1, 0); return sum((((u_[1] > Q[:, 1]) != (v_[1] > Q[:, 1])) & (Q[:, 0] < (v_[0] - u_[0]) * (Q[:, 1] - u_[1]) / (v_[1] - u_[1] + 1e-12) + u_[0])).astype(int) for u_, v_ in zip(a_, b_)) % 2 == 1
    for kd_, sd, pts in O.get('poly', []):
        t_ = 0 if kd_ == 'mail' else KIND.index(kd_); m = inside(pts) & (Nq[:, 2] * sd > -.2) & ((K != 4) | (kd_ == 'mail') & ~BU & (Q[:, 1] < O.get('mailskin', -9))) & ((K != t_) | (kd_ == 'mail')); K[m] = t_; print('poly', kd_, int(m.sum()))
        if kd_ == 'mail': MAIL[m] = 1
for x0, zf, zb, hh in O.get('belt', []):   # a leather belt: |x| to, its middle's height at the front and at the back, half its breadth
    f_ = np.clip((Q[:, 2] + .12) / .3, 0, 1); m = (np.abs(Q[:, 0]) < x0) & (np.abs(Q[:, 1] - (zb + (zf - zb) * f_)) < hh); K[m & (K != 2)] = 0
boxes('first'); K[BU] = 4
T = cKDTree(Q); keepg = K == 2
for near, k in O.get('vote', [[0.0035, 24], [0.0035, 24], [0.006, 32]]):
    dd, ix = T.query(Q, k=k, distance_upper_bound=near, workers=-1); ok = np.isfinite(dd); ix = np.where(ok, ix, 0); W = np.stack([((K[ix] == q) & ok).sum(1) for q in range(5)], 1).astype(np.float32); W[:, 2] *= 1.15; K = np.where(W.sum(1) > 3, W.argmax(1), K).astype(np.int8)
K[BU] = 4; boxes('after')
EM = []
for i in range(9):   # the emblems cut out of the pictures (emblem.py): outline, metal and relief straight from there
    if not os.path.exists(j('_emb%d.npz' % i)): break
    e = np.load(j('_emb%d.npz' % i)); z = np.load(j('_%s.npz' % e['tag'])); sg = 1 if str(e['tag']) == 'front' else -1; k, tx, ty, q = [float(z[c]) for c in ('k', 'tx', 'ty', 'Q')]; u0, v0, u1, v1 = e['box']
    u, v = Q[:, 0] * sg * k + tx, ty - Q[:, 1] * k; at = [(v + .5) / q - .5, (u + .5) / q - .5]; u, v = u + ndimage.map_coordinates(z['fx'], at, order=1, mode='nearest'), v + ndimage.map_coordinates(z['fy'], at, order=1, mode='nearest')
    dm = ndimage.distance_transform_edt(e['m'] < 0.5) / k; s_ = lambda a: ndimage.map_coordinates(a, [v, u], order=1, mode='nearest'); near = np.where((Nq[:, 2] * sg > 0.2) & (Q[:, 2] * sg > 0) & ~BU & (s_(dm) < 0.035) & (u > u0) & (u < u1) & (v > v0) & (v < v1))[0]
    zz = Q[near, 2] * sg; cell = (u[near] / 6).astype(int) * 10000 + (v[near] / 6).astype(int); _, inv = np.unique(cell, return_inverse=True); top = np.full(inv.max() + 1, -9.0); np.maximum.at(top, inv, zz); near = near[zz > top[inv] - 0.02]
    mm = s_(e['m'])[near]; K[near[mm > .5]] = 2; m_ = (mm <= .5) & (K[near] == 2) & (s_(dm)[near] < 0.012) & (v[near] < float(e['low']) - 6); K[near[m_]] = 1; gv, gu = np.gradient(e['h'] * k); EM.append((near, mm, s_(gu)[near] * sg, -s_(gv)[near], s_(dm)[near]))
PL = np.zeros(n, bool); NEW = np.zeros(n, bool)
if O.get('model'):   # what the TRELLIS model itself is made of there: its colours are few and flat, no light, dirt or edge of a picture misleads them
    zc = np.load(j('_C.npz')); vc = np.clip(zc['C'][:len(VV), :3], 0, None).astype(np.float32); vs = vc.sum(1, keepdims=True); ch = vc / np.maximum(vs, 1e-4); pr = O['model']; ds = np.stack([np.linalg.norm(ch - np.array(q[1:4]) / sum(q[1:4]), axis=1) + np.where((vs[:, 0] / 3 >= q[4]) & (vs[:, 0] / 3 < q[5]), 0, 9) for q in pr], 1)
    kv = np.array([KIND.index(q[0]) for q in pr])[ds.argmin(1)]; kv[ds.min(1) > O.get('modeltol', .12)] = -1; dv, iv = cKDTree(VV).query(Q, k=O.get('modelk', 6), workers=-1); kn = kv[iv]; top_ = kn[:, 0]; sure = ((kn == top_[:, None]).mean(1) >= O.get('modelsure', 1.0)) & (top_ >= 0) & ~BU
    for near_, mm, gx_, gy_, dd_ in EM: sure[near_] &= ~((dd_ < .012) | (top_[near_] == 2))   # (nor the lump TRELLIS made of the emblem)
    m = sure & (K != top_); print('by the model', round(float(m.mean()), 3), {q: int((m & (top_ == i)).sum()) for i, q in enumerate(KIND)}); NEW |= m; K[m] = top_[m]
K0 = K.copy(); boxes('last'); polys()
if O.get('islands'):   # specks: a patch of a kind smaller than so many cells of 2.5 mm goes to what lies round it
    G3_ = np.round((Q - Q.min(0)) / .0025).astype(int) + 1; small = np.zeros(n, bool)
    for kd, least in O['islands'].items(): m = np.where((K == KIND.index(kd)) & ~BU)[0]; vx = np.zeros(G3_.max(0) + 2, bool); vx[tuple(G3_[m].T)] = 1; lb = ndimage.label(vx, np.ones((3, 3, 3)))[0]; small[m] = np.bincount(lb.ravel())[lb[tuple(G3_[m].T)]] < least
    big = np.where(~small & ~BU)[0]; ix = big[cKDTree(Q[big]).query(Q[small], k=24, workers=-1)[1]]; K[small] = np.stack([(K[ix] == q).sum(1) for q in range(5)], 1).argmax(1); print('specks', int(small.sum()))
by_ = (K != K0) & (K == 4) & (mx > .4) & (r > b) | MAIL; NEW |= K != K0; NEW &= ~by_   # (skin by a box keeps its paint)
if O.get('plates') or O.get('own') or O.get('model'):
    zc = np.load(j('_C.npz')); vc = zc['C'][:, :3].astype(np.float32); vv = VV if 'part' not in zc.files else VV[zc['part'] < .5]; vc = vc if 'part' not in zc.files else vc[zc['part'] < .5]; vs = np.maximum(vc.sum(1, keepdims=True), 1e-4); ow = O['own'] if isinstance(O.get('own'), list) else [.54, .215, .125, -1, 3]; red = ((vc / vs)[:, 0] > ow[0]) & ((vc / vs)[:, 1] < ow[1]) & ((vc / vs)[:, 2] > ow[2])
    dv, iv = cKDTree(vv).query(Q, k=6, workers=-1); RED = (red[iv].mean(1) > .8) & (Q[:, 1] > ow[3]) & (Q[:, 1] < ow[4])
    for sd, x, y, rx, ry, force, dome in O.get('plates', []): m = (((Q[:, 0] - x) / rx) ** 2 + ((Q[:, 1] - y) / ry) ** 2 < 1) & ((Nq[:, 2] * sd > .15) & (Q[:, 2] * sd > 0) if sd else True); PL |= m; fc = m & bool(force) & ~BU & (Nq[:, 2] * sd > .4); NEW |= fc & (K != 1); K[fc] = 1
    if O.get('plates'): m = (K == 1) & ~PL; NEW |= m; K[m] = 0
    if O.get('own'): SK = (np.abs((vc / vs)[iv] - [.57, .265, .165]).max(2) < .07).mean(1) > .8; m = hands & SK & (K != 4); NEW |= m; K[m] = 4
    if O.get('own'): m = RED & (K != 3) & (K != 4) & ~PL; NEW |= m; K[m] = 3
    for kd in (0, 1, 2, 3, 4) if O.get('model') else (0, 1, 3, 4):   # their colour: from the nearest texels that were of that kind before
        m = NEW & (K == kd) & ~((kd == 4) & np.where(Q[:, 1] > 1.2, ((hue < 34) | (hue > 340)) & (sat > .15) & (mx > .35), ((hue < 40) | (hue > 330)) & (sat > .1) & (mx > .2))); s0 = (K == kd) & ~NEW & ((mx < .45) & (b < g) if kd == 0 and not O.get('model') else True)
        if m.sum() < 9 or s0.sum() < 500: continue
        near_ = lambda A_, c_, k_: (lambda di: (c_[di[1]] * (1 / (di[0] + .004) ** 2)[..., None]).sum(1) / (1 / (di[0] + .004) ** 2).sum(1)[:, None])(cKDTree(A_).query(Q[m], k=min(k_, len(A_)), workers=-1))
        own_ = col[m]; lo_ = own_.mean(1, keepdims=True); col[m] = near_(Q[s0][::9], col[s0][::9], 40) * np.clip(lo_ / np.maximum(near_(Q[m][::5], lo_[::5], 30), 1e-3), .65, 1.4)   # (its hue from them, its own fine drawing)
if O.get('neck'):
    yn = O['neck']; s0 = BU & (np.abs(Q[:, 1] - yn - .012) < .012) & (hue < 40) & (mx > .3); m = BU & (Q[:, 1] < yn + .012); t = np.clip((yn + .012 - Q[m, 1]) / .012, 0, 1)[:, None]; lm = lambda c: c.mean(1, keepdims=True); tone = np.median(col[s0], 0); col[m] = col[m] * (1 - t) + t * tone * np.clip(lm(col[m]) / np.maximum(ndimage.gaussian_filter1d(lm(col[m]), 1), 1e-3), .9, 1.1); print('neck', int(m.sum()), tone.round(2))
if O.get('hands2'):   # bare hands: all of it skin past the wrist (a painted sleeve's gold on a thumb, a nail as steel), the pictures' dark red hollows brought up to the lit side's tone; flecks of leather on bare arms
    e2 = O['hands2']; hw = np.array([(np.array(R['sw']).reshape(-1, 4) * (np.array(R['si']).reshape(-1, 4) == R['hosts'].index(h_))).sum(1) for h_ in ('hand-1', 'hand1')]); tq = tid[have]
    for i_, s_n in enumerate('RL'):
        wr, hd = np.array(R['joints']['wr' + s_n]), np.array(R['joints']['hand' + s_n]); ax_ = (hd - wr) / np.linalg.norm(hd - wr); m = (hw[i_][I[tq]].min(1) > .6) & ((Q - wr) @ ax_ > e2.get('from', .06)); sk = m & (K == 4) & (mx > .35); K[m] = 4; M = np.median(col[sk], 0); lm = col[m].mean(1); g_ = np.random.default_rng(1).permutation(m.sum())[:6000]
        br = lm[g_][cKDTree(Q[m][g_]).query(Q[m], k=60, workers=-1)[1]].mean(1); gain = np.clip((M.mean() / np.maximum(br, .02)) ** e2.get('even', .75), .75, 3)[:, None]; c2 = col[m] * gain; l2 = c2.mean(1, keepdims=True); col[m] = c2 * .35 + .65 * l2 * M / M.mean(); print('hand', s_n, int(m.sum()), M.round(2), 'gain', np.percentile(gain, [5, 50, 95]).round(2))
    g_ = np.random.default_rng(1).permutation(n)[:n // 12]; z_ = np.where((K != 4) & (np.abs(Q[:, 0]) > .28) & (Q[:, 1] > 1.0))[0]; dd, ix = cKDTree(Q[g_]).query(Q[z_], k=90, distance_upper_bound=.022, workers=-1); ok = np.isfinite(dd); fr_ = ((K[g_][np.where(ok, ix, 0)] == 4) & ok).sum(1) / np.maximum(ok.sum(1), 1); z_ = z_[fr_ > .62]; za = np.where((K == 4) & (np.abs(Q[:, 0]) > .28) & (Q[:, 1] > 1.0) & (Q[:, 1] < 1.3))[0]; zs = za[(mx[za] > .35)][::9]; lm_ = col[za].mean(1) / np.median(col[zs].mean(1)[cKDTree(Q[zs]).query(Q[za], k=60, workers=-1)[1]], 1) if len(zs) > 60 else np.ones(len(za)); z_ = np.unique(np.r_[z_, za[lm_ < .68]])
    if len(z_): s0 = np.where((K == 4) & (np.abs(Q[:, 0]) > .25) & (mx > .35))[0][::7]; di = cKDTree(Q[s0]).query(Q[z_], k=200, workers=-1)[1]; col[z_] = np.median(col[s0][di], 1); K[z_] = 4; print('flecks on bare arms', len(z_))
for x0, y0, z0, x1, y1, z1, what, c_, *up_ in O.get('dye', []):   # a stain in a box: its hue from c_, its own light and dark (crimson | skin | grey, or all that is no cloth)
    m = ~BU & np.all((Q >= [x0, y0, z0]) & (Q <= [x1, y1, z1]), 1) & {'crimson': (K == 0) & ((hue > 310) | (hue < 12)) & (sat > .2), 'skin': (hue < 45) & (mx > .3) & (K != 1), 'grey': (K != 3) & (sat < .3), 'leather': K == 0, 'all': K != 3}[what]
    if m.sum() < 9: continue
    lo_ = col[m].mean(1, keepdims=True); col[m] = np.array(c_) * np.clip(lo_ / np.median(lo_), .6, up_[0] if up_ else 1.4); K[m] = 0; print('dye', what, int(m.sum()))
for x0, y0, z0, x1, y1, z1, tone_ in O.get('mail', []):   # ring mail the picture showed skin or cloth through: one dark steel grey, the rings' own light and dark kept
    m = (K == 0) & ~BU & np.all((Q >= [x0, y0, z0]) & (Q <= [x1, y1, z1]), 1); lo_ = col[m].mean(1); s0 = np.arange(0, len(lo_), 7); br = lo_[s0][cKDTree(Q[m][s0]).query(Q[m], k=60, workers=-1)[1]].mean(1); col[m] = (np.array([.97, 1, 1.05]) * tone_)[None] * np.clip(lo_ / np.maximum(br, .02), .35, 2.1)[:, None]; print('mail', int(m.sum()))
for x0, y0, z0, x1, y1, z1, c_ in O.get('skin', []):   # the body's own neck under a finished head: that head's colour, its own light and dark
    m = (K == 4) & np.all((Q >= [x0, y0, z0]) & (Q <= [x1, y1, z1]), 1); lo_ = col[m].mean(1); s0 = np.arange(0, len(lo_), 5); br = lo_[s0][cKDTree(Q[m][s0]).query(Q[m], k=60, workers=-1)[1]].mean(1); col[m] = np.array(c_)[None] * np.clip(lo_ / np.maximum(br, .02), .5, 1.6)[:, None]; print('neck skin', int(m.sum()))
for x0, y0, z0, x1, y1, z1 in O.get('amber', []):   # a set stone
    m = (K == 0) & np.all((Q >= [x0, y0, z0]) & (Q <= [x1, y1, z1]), 1); lo_ = col[m].mean(1); lo_ = np.clip((lo_ - np.percentile(lo_, 3)) / max(np.ptp(np.percentile(lo_, [3, 97])), .02), 0, 1.3)[:, None]; col[m] = np.clip(np.array([.72, .26, .03]) * (1 - lo_) + np.array([1., .68, .2]) * lo_, 0, 1); print('stone', int(m.sum()))
print(name, 'texels', n, {q: round(float((K == i).mean()), 3) for i, q in enumerate(KIND)})
if FILL.any(): s0 = np.where((K == 0) & ~FILL & (mx < .4))[0]; col[FILL] = col[s0][cKDTree(Q[s0]).query(Q[FILL], k=12)[1]].mean(1)   # (plate's pale colour on what a box says is wool or leather)
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - .055)
A = lin(col); Lw = np.array([.2126, .7152, .0722]); L = A @ Lw; ev = O.get('even', [0.75, 0.6, 0.4]); tn = O.get('tone', [0.30, 0.30, None]); st = O.get('sat', [0.35, 0.35, 1]); size = O.get('size', 0.03); new = A.copy()
for i, kd in enumerate((1, 2, 3)):
    m = np.where(K == kd)[0]
    if len(m) < 500: continue
    # broad light: the mean of like texels in cells of `size` that face a like way, read smoothly between the cells
    key = np.c_[np.floor(Q[m] / size), np.round(Nq[m] * 1.4)].astype(int); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); cnt = np.bincount(inv); lg = np.log(L[m] + .01); mean = np.bincount(inv, weights=lg) / cnt; F = np.c_[Q[m], Nq[m] * size * 1.2]; cen = np.stack([np.bincount(inv, weights=F[:, q]) / cnt for q in range(6)], 1); g_ = cnt > 12
    dd, ix = cKDTree(cen[g_]).query(F, k=10, workers=-1); w = np.exp(-(dd / size) ** 2) * np.minimum(cnt[g_][ix], 400) + 1e-9; br = (mean[g_][ix] * w).sum(1) / w.sum(1); med = np.median(br); out = np.exp(lg - (br - med) * ev[i]) - .01
    if i == 2 and O.get('crisp'): lo_ = np.log(out + .01); fb = lo_[::4][cKDTree(Q[m][::4]).query(Q[m], k=24, workers=-1)[1]].mean(1); out = np.exp(fb + np.clip((lo_ - fb) * O['crisp'], -.4, .3)) - .01   # (quilting and folds the soft light washed out)
    if tn[i]: out = out * tn[i] / np.mean(np.clip(out, 0, 1))
    hv = A[m] / np.maximum(L[m], 1e-4)[:, None]; hm = np.median(hv, 0) if kd != 1 else np.ones(3); hv = 1 * (hm + (np.clip(hv, 0, 3) - hm) * st[i]); hv /= np.maximum(hv @ Lw, 1e-4)[:, None]; lo = np.percentile(out, 0.5); hi = np.percentile(out, 99.5); new[m] = np.clip(out, lo, hi)[:, None] * hv
if MAIL.any(): new[MAIL] *= O.get('mail', .4)
if O.get('rest'): m = K == 0; f_, c_ = O['rest']; l_ = (new[m] @ Lw)[:, None]; new[m] = np.clip(l_ + (new[m] - l_) * c_, 0, None) * f_
sm = np.zeros((S, S, 5), np.float32); sm[have] = np.eye(5)[K]; near = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True); sm = sm[tuple(near)]; sm = np.stack([ndimage.gaussian_filter(sm[..., q], 0.8) for q in range(5)], -1)
out = C.copy(); out[have] = np.clip(srgb(new), 0, 1); out = out[tuple(near)]; Image.fromarray((out * 255 + .5).astype(np.uint8)).save(j('_col.png'))
rough = np.array(O.get('rough', [0.74, 0.36, 0.34, 0.88, 0.68])); metal = np.array([0, 1.0, 1.0, 0, 0]); fine = np.zeros((S, S), np.float32); fine[have] = L; hr = np.zeros((S, S), np.float32); hr[have] = BU * np.clip((.16 - L) / .1, 0, 1); hr = ndimage.gaussian_filter(hr, 1.5)   # (hair and beard: matter than skin)
hp = fine - ndimage.gaussian_filter(fine, 4)
for near_, mm, *_ in EM:
    t_ = np.zeros((S, S)); t_[have] = np.bincount(near_, mm, n); on = np.zeros(n, bool); on[near_[(mm > .02) & (mm < .98)]] = 1; w_ = np.zeros((S, S), bool); w_[have] = on; sm[w_] = 0; sm[w_, 2] = t_[w_]; sm[w_, 1] = 1 - t_[w_]
ml = np.zeros((S, S), np.float32); ml[have] = MAIL; ml = ndimage.gaussian_filter(ml, 1)[..., None] * [0, -.12, .08]   # (mail: its own dark paint, no tier's plate; hardly a metal, or the sky's mirror makes it white)
mr = ml + np.stack([1 - sm[..., 2], np.clip(sm @ rough + hr * 0.2 - np.clip(hp, -.1, .1) * 0.6 * (sm[..., 1] + sm[..., 2]), .2, 1), sm @ metal], -1); Image.fromarray((np.clip(mr, 0, 1) * 255).astype(np.uint8)).save(j('_mr.png'))
Image.fromarray((np.clip(sm[..., [1, 2, 3]], 0, 1) * 255).astype(np.uint8)).save(j('_mask.png'))
kd_ = np.zeros((S, S), np.uint8); kd_[have] = np.where(MAIL, 6, K + 1); Image.fromarray(kd_).save(j('_kind.png'))   # (for quilt.py)
em_ = O.get('emboss', 0)
if em_ or EM:   # the gold stands out of the plate: a soft step at its edge in the normal map (kept in <name>_nrm_mm.png as it was before)
    if not os.path.exists(j('_nrm_mm.png')): Image.open(j('_nrm.png')).save(j('_nrm_mm.png'))
    nm = np.asarray(Image.open(j('_nrm_mm.png')).convert('RGB')).astype(np.float32) / 127.5 - 1; h_ = ndimage.gaussian_filter(sm[..., 2], 1.2); gy, gx = np.gradient(h_); edge = (ndimage.minimum_filter(have.astype(np.uint8), 5) > 0).astype(np.float32)   # (not across an island's border)
    for near_, *_ in EM: q_ = np.zeros(n, bool); q_[near_] = 1; w_ = np.zeros((S, S), bool); w_[have] = q_; edge[w_] = 0
    nm[..., 0] -= gx * em_ * edge; nm[..., 1] += gy * em_ * edge
    if EM:   # the relief as a slope along the texture's own axes on each triangle
        e1, e2 = P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]; d1, d2 = UV[I[:, 1]] - UV[I[:, 0]], UV[I[:, 2]] - UV[I[:, 0]]; dt = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; dt = np.where(np.abs(dt) < 1e-12, 1e-12, dt)
        Tn = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / dt[:, None]; Bn = (e2 * d1[:, :1] - e1 * d2[:, :1]) / dt[:, None]; Tn /= np.maximum(np.linalg.norm(Tn, axis=1), 1e-9)[:, None]; Bn /= np.maximum(np.linalg.norm(Bn, axis=1), 1e-9)[:, None]; tq = tid[have]
        for near_, mm, gx_, gy_, dd_ in EM:
            G3 = np.stack([gx_, gy_, np.zeros_like(gx_)], 1); G3 -= (G3 * Nq[near_]).sum(1)[:, None] * Nq[near_]; q_ = np.zeros((n, 3), np.float32); q_[near_, 0] = (G3 * Tn[tq[near_]]).sum(1); q_[near_, 1] = (G3 * Bn[tq[near_]]).sum(1); q_[near_, 2] = np.clip(1.3 - dd_ / 0.008, 0, 1); f_ = np.zeros((S, S, 3), np.float32); f_[have] = q_
            nm[..., :2] = nm[..., :2] * (1 - f_[..., 2:] * O.get('calm', 0.8)) - f_[..., :2]; nm[..., 2] = np.sqrt(np.clip(1 - (nm[..., :2] ** 2).sum(-1), 0.05, 1)) * np.where(f_[..., 2] > 0, 1, 0) + nm[..., 2] * (f_[..., 2] <= 0)
    nm /= np.maximum(np.linalg.norm(nm, axis=2, keepdims=True), 1e-6); Image.fromarray(((nm + 1) * 127.5).astype(np.uint8)).save(j('_nrm.png'))
DM = [q for q in O.get('plates', []) if q[6]]
if DM:   # a hammered bowl, not the decimated model's facets: the points' normals from the bowl, the normal map still there
    nm = np.asarray(Image.open(j('_nrm.png')).convert('RGB')).astype(np.float32) / 127.5 - 1; fl = np.zeros(n, bool); NN = N.copy()
    for sd, x, y, rx, ry, _, dome in DM:
        r = lambda q: ((q[:, 0] - x) / rx, (q[:, 1] - y) / ry); X, Y = r(P); on = (X * X + Y * Y < 1.05) & (N[:, 2] * sd > .1) & (P[:, 2] * sd > 0); X, Y, zz = X[on], Y[on], P[on, 2]
        if on.sum() < 6: continue
        co = np.linalg.lstsq(np.stack([np.ones(on.sum()), X, Y, X * X + Y * Y], 1), zz, rcond=None)[0]
        g_ = np.stack([-(co[1] * sd) / rx + 2 * dome * X / rx, -(co[2] * sd) / ry + 2 * dome * Y / ry, np.full(on.sum(), float(sd))], 1); g_ /= np.linalg.norm(g_, axis=1)[:, None]; w_ = np.clip((1.05 - np.hypot(X, Y)) / .15, 0, 1)[:, None]; k_ = N[on] * (1 - w_) + g_ * w_; NN[on] = k_ / np.linalg.norm(k_, axis=1)[:, None]
        X, Y = r(Q); fl |= (X * X + Y * Y < .97) & (Nq[:, 2] * sd > .1) & (Q[:, 2] * sd > 0) & (K == 1)
    w_ = np.zeros((S, S), np.float32); w_[have] = fl; w_ = ndimage.gaussian_filter(w_, 1)[..., None]; nm = nm * (1 - w_) + np.array([0, 0, 1]) * w_; nm /= np.maximum(np.linalg.norm(nm, axis=2, keepdims=True), 1e-6); Image.fromarray(((nm + 1) * 127.5).astype(np.uint8)).save(j('_nrm.png')); R['nrm'] = NN.round(5).tolist(); json.dump(R, open(j('_rig.json'), 'w'))
gl = O.get('glow')
if gl:   # what burns: the emblem, and thin seams: steel or dark texels within `seam` of a border's edge, where plate meets plate
    G = np.zeros(n, np.float32); em = (K == 2) & np.any([np.all((Q >= b_[:3]) & (Q <= b_[3:]), 1) for b_ in gl['box']], 0); G[em] = 1
    for near_, mm, *_ in EM: G[near_] = np.maximum(G[near_] * (mm > .02), mm)
    for b_ in gl.get('stone', []): G[(K == 0) & np.all((Q >= b_[:3]) & (Q <= b_[3:]), 1)] = 1
    gd = (K == 2) & ~em
    if gl.get('seam'):
        d1 = cKDTree(Q[gd][::2]).query(Q, distance_upper_bound=0.02, workers=-1)[0]; dk = L < np.percentile(L[K == 1], 100) * 0 + gl.get('dark', 0.55) * ndimage.median(L[K == 1]); G = np.maximum(G, np.where((K == 1) & (d1 < gl['seam']) & (d1 > 0.0006), np.clip(1 - d1 / gl['seam'], 0, 1) ** 0.5, 0))
    gm = np.zeros((S, S), np.float32); gm[have] = G; gm = ndimage.gaussian_filter(gm[tuple(near)], 0.7); Image.fromarray((np.clip(gm, 0, 1) * 255).astype(np.uint8)).save(j('_glow.png'))
def view(im):
    H = 1000; s = H / 1.8; out_ = []
    for ax, sg in ((0, 1), (2, -1), (0, -1)):
        dp = Q[:, 2] * sg if ax == 0 else Q[:, 0]; o = np.argsort(dp, kind='stable'); W_ = 760 if ax == 0 else 420; x = (Q[o, ax] * sg * s + W_ / 2).astype(int); y = (H - 10 - Q[o, 1] * s).astype(int); v = np.full((H, W_, 3), 0.3, np.float32); c_ = im[have][o]
        for a_ in (0, 1): v[np.clip(y + a_, 0, H - 1), np.clip(x, 0, W_ - 1)] = c_
        out_.append(v)
    return np.concatenate(out_, 1)
pk = np.array([[.15, .15, .15], [.3, .5, .9], [.95, .8, .2], [.8, .1, .2], [.8, .6, .5]]); Image.fromarray((np.clip(np.concatenate([view(out), view(sm @ pk)], 1), 0, 1) * 255).astype(np.uint8)).save(j('_mat.jpg'), quality=90)
