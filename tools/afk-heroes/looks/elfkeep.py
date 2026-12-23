"""Depthcrawl AFK heroes: what the Stalker's other shapes keep of her present body as it is - head, face, ears, leaves, braids and long hair (loose pieces of that mesh, with their `hair` bytes) and both hands.
python elfkeep.py cut donor.js keep.npz             the loose pieces over the breast, and the skin of the hands cut off at the cuffs, their open wrists led 5 cm on into the sleeve. keep.jpg beside it. (stage2.py lays its atlas beside the body's: KEEPHEAD=keep.npz)
python elfkeep.py put outdir name keep.npz '{...}'  after clothmap.py: the new clothes brought from the joints of their own picture (spec) to the donor's joints, bone by bone, by their weights; then the kept parts joined point for point, texel for texel, at their own places;
                                                    the hair laid on the new breast and back (`clear`, `hair`: metres off it; `most`), its bytes measured again. Writes outdir/k/<name>_*.
 json: wrist [m, ...]: the cuffs drawn this much on over the hand (R, L), neck [y0, y1, factor]: the kept neck narrowed under a tight collar, press / pull [[x, y, z, r, dx, dy, dz], ...] places of the clothes moved after all (metres), drop [[x0, y0, z0, x1, y1, z1], ...] triangles of the clothes that go"""
import sys, os, json, base64
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from keephead import load, raster, shade, weld
def pieces(at, I): T = at[I]; return connected_components(coo_matrix((np.ones(len(T) * 2), (np.r_[T[:, 0], T[:, 1]], np.r_[T[:, 1], T[:, 2]])), shape=(at.max() + 1,) * 2), False)[1][T[:, 0]]
def tricol(R, I): C = R['tex']['col'] / 255.; h = C.shape[0]; return sum(C[np.clip(((1 - q[:, 1]) * h).astype(int), 0, h - 1), np.clip((q[:, 0] * h).astype(int), 0, h - 1)] for q in [(R['uv'][I] * np.array(w)[None, :, None]).sum(1) for w in ((1/3, 1/3, 1/3), (.6, .2, .2), (.2, .6, .2), (.2, .2, .6))]) / 4
KEYS = ('pos', 'nrm', 'tan', 'uv', 'si', 'sw', 'hair', 'part')
if sys.argv[1] == 'cut':
    f = sys.argv[2]; R = load(f); s = open(f, encoding='utf8').read(); o = json.loads(s[s.index('= {', s.index("']")) + 2:s.rindex(';')]); P, I = R['pos'], R['idx']; R['hair'] = np.frombuffer(base64.b64decode(o['hair']), np.uint8).astype(int); R['part'] = np.zeros(len(P), int); J = {k: np.array(v) for k, v in R['joints'].items()}
    at = weld(P); lb = pieces(at, I); sz = np.bincount(lb); body = lb == sz.argmax(); lowest = np.full(len(sz), 9.); np.minimum.at(lowest, lb, P[I][:, :, 1].min(1)); wide = np.zeros(len(sz)); np.maximum.at(wide, lb, np.abs(P[I][:, :, 0]).min(1)); K = ~body & (lowest[lb] > 1.2) & (wide[lb] < .14); R['part'][np.unique(I[K])] = 1
    c = tricol(R, I); mx, mn = c.max(1), c.min(1); skin = (c[:, 0] > c[:, 1] * 1.08) & (mx > .36) & (c[:, 1] > c[:, 2] * .98) & ((mx - mn) / mx < .43); ct = P[I].mean(1); hand = np.zeros(len(I), bool); T = at[I]
    e = np.sort(np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]], 1); fi = np.tile(np.arange(len(I)), 3); q = np.lexsort(e.T[::-1]); e, fi = e[q], fi[q]; w_ = np.where((e[1:] == e[:-1]).all(1))[0]; A, B = fi[w_], fi[w_ + 1]
    for k in 'RL':
        d = J['hand' + k] - J['wr' + k]; d /= np.linalg.norm(d); t = (ct - J['wr' + k]) @ d; near = body & (np.linalg.norm(ct - J['hand' + k], axis=1) < .2) & (ct[:, 0] * J['wr' + k][0] > 0); h = near & ((t > .075) | (t > .0) & skin)
        for _ in range(3): n = np.bincount(np.r_[A, B], np.r_[h[B], h[A]].astype(float), len(I)); h = np.where(n >= 2, True, np.where(n <= .5, False, h)) & near
        m = h[A] & h[B]; l2 = connected_components(coo_matrix((np.ones(m.sum()), (A[m], B[m])), shape=(len(I),) * 2), False)[1]; h &= l2 == np.bincount(l2[h]).argmax(); hand |= h; print('hand', k, int(h.sum()), 'triangles, from', round(float(t[h].min()), 3))
    R['part'][np.unique(I[hand])] = np.where(P[np.unique(I[hand]), 0] < 0, 2, 3); K |= hand; u = np.unique(I[K]); re_ = np.full(len(P), -1); re_[u] = np.arange(len(u)); H = {k: R[k][u] for k in KEYS}; Q = re_[I[K]]; H['tex'] = R['tex']
    # the wrists led on into the sleeves
    at2 = weld(H['pos']); XT, XS, NP = [], [], len(H['pos'])
    for k, p_ in (('R', 2), ('L', 3)):
        d = J['hand' + k] - J['wr' + k]; d /= np.linalg.norm(d); q = Q[H['part'][Q[:, 0]] == p_]; T = at2[q]; ed = np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]; ei = np.r_[q[:, [0, 1]], q[:, [1, 2]], q[:, [2, 0]]]; key = np.sort(ed, 1); _, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); op = ei[cn[inv.ravel()] == 1]; t = (H['pos'][op].mean(1) - J['wr' + k]) @ d; op = op[t < .09]
        v = np.unique(op); X = H['pos'][v]; ax = X.mean(0); r = X - ax; r -= (r @ d)[:, None] * d; to = ax - d * (.05 + ((ax - X) @ d).max()) + r * .6; cc = tricol(R, I); q0 = np.unique(q); tq = (H['pos'][q0] - J['wr' + k]) @ d; h_ = H['tex']['col'].shape[0]; cv = np.stack([ndimage.gaussian_filter(H['tex']['col'][..., c_].astype(np.float32), 5)[np.clip(((1 - H['uv'][q0, 1]) * h_).astype(int), 0, h_ - 1), np.clip((H['uv'][q0, 0] * h_).astype(int), 0, h_ - 1)] for c_ in range(3)], 1)
        md = np.median(cv, 0); star = q0[np.argmin(np.abs(cv - md).sum(1) + 1e3 * ((tq < .02) | (tq > .06)))]; n0 = len(H['pos']); mp = {a: n0 + i for i, a in enumerate(v)}; n = {kk: H[kk][v].copy() for kk in KEYS}; far = {kk: H[kk][v].copy() for kk in KEYS}; far['pos'] = to   # (of one plain skin texel: the ring itself once more, and drawn on up the arm)
        H.update({kk: np.concatenate([H[kk], n[kk], far[kk]]) for kk in KEYS}); m_ = len(v); XT += [[mp[b], mp[a] + m_, mp[b] + m_] for a, b in op] + [[mp[b], mp[a], mp[a] + m_] for a, b in op]; XS += [star] * (2 * m_); print('wrist', k, 'open edges', len(op))
    H['uv'][NP:] = H['uv'][XS]; H['idx'] = np.r_[Q, XT]; D = dict(R); D['idx'] = I[~K]; im = np.concatenate([np.concatenate([shade(H, y, 1.25, 1.05, 620) for y in (0, .7, np.pi)], 1), np.concatenate([shade(D, y, 1.25, 1.05, 620) for y in (0, .7, np.pi)], 1)]); Image.fromarray(im).save(os.path.splitext(sys.argv[3])[0] + '.jpg', quality=90)
    H['idx'] = Q; np.savez_compressed(sys.argv[3], xidx=np.array(XT), xsrc=np.array(XS), np_=NP, **{k: v for k, v in H.items() if k != 'tex'}, hosts=R['hosts'], joints=json.dumps(R['joints']), col=R['tex']['col'], tnrm=R['tex']['nrm'], bpos=P, bidx=I[~K]); print('kept triangles', len(Q), 'points', len(H['pos']), 'the clothes had', int((~K).sum()))
else:
    outd, name, kf = sys.argv[2:5]; O = json.loads(sys.argv[5]) if len(sys.argv) > 5 else {}; j = lambda s: os.path.join(outd, name + s); H = dict(np.load(kf)); R = json.load(open(j('_rig.json'))); S = 2048; HO = R['hosts']; J0 = {k: np.array(v, float) for k, v in R['joints'].items()}; J1 = {k: np.array(v, float) for k, v in json.loads(str(H['joints'])).items()}; assert list(H['hosts']) == HO
    P = np.array(R['pos'], float); N = np.array(R['nrm'], float); TA = np.array(R['tan'], float); I = np.array(R['idx']).reshape(-1, 3); UV = np.array(R['uv']); W = np.zeros((len(P), len(HO))); np.add.at(W, (np.repeat(np.arange(len(P)), 4), np.array(R['si']).ravel()), np.array(R['sw']).ravel()); W /= W.sum(1, keepdims=True)
    # 1. from this picture's joints to the donor's
    SEG = {'hips': ('hips', 'torso'), 'torsoIn': ('torso', 'neck'), 'neck': ('neck', 'head'), 'head': ('head', 'top')}
    for s, k in (('-1', 'R'), ('1', 'L')): SEG.update({'hip' + s: ('hip' + k, 'knee' + k), 'knee' + s: ('knee' + k, 'ankle' + k), 'ankle' + s: ('ankle' + k, 'toe' + k), 'sh' + s: ('sh' + k, 'el' + k), 'el' + s: ('el' + k, 'wr' + k), 'hand' + s: ('wr' + k, 'hand' + k)})
    def turn(a, b): v = np.cross(a, b); c = a @ b; x = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + x + x @ x / (1 + c)
    X, NN, TT = np.zeros_like(P), np.zeros_like(N), np.zeros_like(P); mv = {}
    for b, (a, c) in SEG.items():
        i = HO.index(b); u0, u1 = J0[c] - J0[a], J1[c] - J1[a]; l0, l1 = np.linalg.norm(u0), np.linalg.norm(u1); u0, u1 = u0 / l0, u1 / l1; f = l1 / l0
        if b in ('hips', 'torsoIn', 'neck', 'head'): M = np.eye(3); u0 = np.array([0, 1., 0]); f = (J1[c][1] - J1[a][1]) / (J0[c][1] - J0[a][1])
        elif b.startswith('ankle'): M = np.eye(3); f = 1
        else: M = turn(u0, u1)
        if b.startswith('hand'): f = 1
        d = P - J0[a]; d = d + np.outer(d @ u0, u0) * (f - 1); X += W[:, i:i + 1] * (d @ M.T + J1[a]); NN += W[:, i:i + 1] * (N @ M.T); TT += W[:, i:i + 1] * (TA[:, :3] @ M.T); mv[b] = (round(float(np.degrees(np.arccos(np.clip((np.trace(M) - 1) / 2, -1, 1)))), 1), round(float(f), 3))
    print('turned (degrees), drawn (factor)', mv); X[:, 1] -= X[:, 1].min(); N = NN / np.maximum(np.linalg.norm(NN, axis=1), 1e-9)[:, None]; TT -= N * (TT * N).sum(1)[:, None]; TA[:, :3] = TT / np.maximum(np.linalg.norm(TT, axis=1), 1e-9)[:, None]; P = X
    for (s, k), w in zip((('-1', 'R'), ('1', 'L')), O.get('wrist', [0, 0])): d = J1['hand' + k] - J1['wr' + k]; d /= np.linalg.norm(d); t = (P - J1['wr' + k]) @ d; g = (W[:, HO.index('el' + s)] + W[:, HO.index('hand' + s)] > .5); P += np.outer(g * np.clip((t + .12) / .12, 0, 1) * w, d)
    for x, y, z, r, dx, dy, dz in O.get('pull', []): w = np.clip(1 - np.linalg.norm(P - [x, y, z], axis=1) / r, 0, 1); P += (w * w * (3 - 2 * w))[:, None] * [dx, dy, dz]
    for q in O.get('drop', []): I = I[~np.all((P[I] > q[:3]) & (P[I] < q[3:]), 2).all(1)]
    hp = H['pos'].copy(); hi, huv, part, hb = H['idx'], H['uv'], H['part'], H['hair']; cor = np.load(j('_headuv.npy')).reshape(-1, 3, 2); nuv = np.zeros((len(hp), 2)); nuv[hi.ravel()] = cor.reshape(-1, 2); NP = int(H['np_']); xs, xe = H['xsrc'], NP + len(H['xsrc']); nuv[NP:xe] = nuv[xs]; huv = huv.copy(); huv[NP:xe] = huv[xs]; odd = np.argwhere(np.abs(nuv[hi] - cor).max(2) > 1e-4)
    if len(odd): hi = hi.copy(); v = hi[odd[:, 0], odd[:, 1]]; hi[odd[:, 0], odd[:, 1]] = len(hp) + np.arange(len(odd)); nuv = np.r_[nuv, cor[odd[:, 0], odd[:, 1]]]; hp = np.r_[hp, hp[v]]; part = np.r_[part, part[v]]; hb = np.r_[hb, hb[v]]; huv = np.r_[huv, huv[v]]; H.update({k_: np.r_[H[k_], H[k_][v]] for k_ in ('pos', 'nrm', 'tan', 'si', 'sw')}); print('corners parted', len(odd))
    ng = len(hi); hi = np.r_[hi, H['xidx']]   # (the wrists' own: one texel of skin, no place in the atlas)
    if 'neck' in O: y0, y1, f = O['neck']; m = (part == 1) & (hb == 0) & (hp[:, 1] < y1); g = 1 - (1 - f) * np.clip((y1 - hp[m, 1]) / (y1 - y0), 0, 1); hp[m, 0] *= g; zc = J1['neck'][2] + .02; hp[m, 2] = zc + (hp[m, 2] - zc) * g
    # 2. braids and long hair on the new breast and back: the difference of the old clothes' and the new ones' surface, spread softly, then whatever still lies too deep drawn out
    px, k, ox, oy = 640, 1000, -.32, 1.69; ip = lambda A, X_, Y_: ndimage.map_coordinates(A, [(oy - Y_) * k - .5, (X_ - ox) * k - .5], order=1, mode='nearest'); fill = lambda A, ok: A[tuple(ndimage.distance_transform_edt(~ok, return_distances=False, return_indices=True))]
    y0, y1 = O.get('rest', [1.40, 1.53]); up = lambda y: (lambda t: 1 - t * t * (3 - 2 * t))(np.clip((y - y0) / (y1 - y0), 0, 1)); hr = hb > 0; hz = J1['neck'][2] + .02
    for sg, m, gap in ((1, hr & (hp[:, 2] > hz), O.get('clear', .004)), (-1, hr & (hp[:, 2] <= hz), O.get('hair', .004))):
        new = raster(P, I, px, ox, oy, k, P[:, 2] * sg)[0]; old = raster(H['bpos'], H['bidx'], px, ox, oy, k, H['bpos'][:, 2] * sg)[0]; okn, oko = new > -.05, old > -.05; both = ndimage.binary_erosion(okn & oko, iterations=2); sm = O.get('soft', .02) * k
        d = ndimage.gaussian_filter(np.where(both, new - old, 0), sm) / np.maximum(ndimage.gaussian_filter(both.astype(float), sm), 1e-4); d = np.clip(fill(d, ndimage.binary_dilation(both, iterations=int(sm))), -O.get('back', .03), O.get('most', .07))
        if sg < 0:   # (behind it hangs straight down from where it stands furthest out)
            for r in range(1, px): d[r] = np.maximum(d[r], d[r - 1] - .0005)
        s1 = ip(d, hp[:, 0], hp[:, 1]) * up(hp[:, 1]) * m; hp[:, 2] += sg * s1; tri = hi[m[hi].all(1)]; inn = -raster(hp, tri, px, ox, oy, k, -hp[:, 2] * sg)[0]; on = inn < 5; need = np.where(on & okn, new + gap - inn, 0); need = np.clip(np.where(ndimage.binary_erosion(on, iterations=2), need, 0), 0, O.get('push', .03)); need = ndimage.gaussian_filter(ndimage.maximum_filter(need, 13), 7)
        s2 = ip(need, hp[:, 0], hp[:, 1]) * up(hp[:, 1]) * m; hp[:, 2] += sg * s2; print('front' if sg > 0 else 'back', 'hair moved mm', (np.percentile(s1[m], [5, 50, 95]) * 1000).round(1), 'drawn out most', round(float(s2.max() * 1000), 1))
    dn = cKDTree(np.r_[P, P[I].mean(1)]).query(hp[hr])[0]; hb = hb.copy(); hb[hr] = 1 + np.round(254 * np.clip(dn / .05, 0, 1)).astype(int)
    at = weld(H['pos']); T = at[hi]
    def vn(Y): f = np.cross(Y[hi[:, 1]] - Y[hi[:, 0]], Y[hi[:, 2]] - Y[hi[:, 0]]); n = np.zeros((at.max() + 1, 3)); [np.add.at(n, T[:, c_], f) for c_ in range(3)]; n = n[at]; return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
    hn = H['nrm'] + vn(hp) - vn(H['pos']); hn /= np.maximum(np.linalg.norm(hn, axis=1), 1e-9)[:, None]
    # 3. the kept parts' texels, turned with their pieces (as keephead.py)
    a_, b_ = huv[hi], nuv[hi]; u, v = a_[:, 1] - a_[:, 0], b_[:, 1] - b_[:, 0]; u2, v2 = a_[:, 2] - a_[:, 0], b_[:, 2] - b_[:, 0]; cs = (u * v).sum(1) + (u2 * v2).sum(1); sn = (u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]) + (u2[:, 0] * v2[:, 1] - u2[:, 1] * v2[:, 0]); r_ = np.maximum(np.hypot(cs, sn), 1e-15); cs, sn = cs / r_, sn / r_
    zb, tid, B = raster(np.c_[nuv[:, 0], nuv[:, 1]], hi, S, 0, 1, S, np.zeros(len(hp))); M = tid >= 0; body = raster(UV, I, S, 0, 1, S, np.zeros(len(P)))[1] >= 0; print('atlas: kept', round(float(M.mean()), 3), 'clothes', round(float(body.mean()), 3), 'both', int((M & body).sum())); f = hi[tid[M]]; suv = (huv[f] * B[M][..., None]).sum(1)
    def samp(A): h = A.shape[0]; return np.stack([ndimage.map_coordinates(A[..., c_].astype(np.float32), [(1 - suv[:, 1]) * h - .5, suv[:, 0] * h - .5], order=1, mode='nearest') for c_ in range(3)], 1)
    col = samp(H['col']); hd = part[f[:, 0]] > 1
    if hd.any():   # (dark flecks of the cuffs' leather on the fingers: the hand's own middle tone there)
        pp = (hp[f] * B[M][..., None]).sum(1)[hd]; c_ = col[hd]; L = c_.mean(1); md = np.median(L); bad = (L < md * O.get('fleck', .66)) | (c_[:, 0] < c_[:, 1] * 1.04) | ((c_[:, 0] - c_[:, 2]) > .62 * c_[:, 0]); g_ = np.where(~bad)[0][::3]; i_ = cKDTree(pp[g_]).query(pp, k=12)[1]; nb = c_[g_][i_].mean(1); w = np.clip(cKDTree(pp[::2]).query_ball_point(pp[::40], .003, return_length=True).mean(), 0, 0) + bad.astype(float); c_ = np.where(bad[:, None], nb, c_); col[hd] = c_; print('hands: flecks mended', round(float(bad.mean()), 3))
    n_ = samp(H['tnrm']) / 127.5 - 1; c_, s1 = cs[tid[M]], sn[tid[M]]; n_ = np.stack([c_ * n_[:, 0] - s1 * n_[:, 1], s1 * n_[:, 0] + c_ * n_[:, 1], n_[:, 2]], 1); di, ix = ndimage.distance_transform_edt(~M, return_indices=True); ring = M | (di < 5) & ~body; os.makedirs(os.path.join(outd, 'k'), exist_ok=True); nM = int(M.sum())
    for s, val in (('_col', col), ('_nrm', (n_ + 1) * 127.5), ('_mr', np.tile([255., 175., 0.], (nM, 1))), ('_mask', np.zeros((nM, 3))), ('_glow', np.zeros((nM, 3)))):
        if not os.path.exists(j(s + '.png')): continue
        im = np.asarray(Image.open(j(s + '.png')).convert('RGB').resize((S, S), Image.LANCZOS)).copy(); g = np.zeros((S, S, 3), np.float32); g[M] = val; im[ring] = np.clip(g[ix[0], ix[1]][ring] + .5, 0, 255).astype(np.uint8); Image.fromarray(im if s != '_glow' else im[..., 0]).save(os.path.join(outd, 'k', name + s + '.png'))
    c_ = np.zeros(len(hp)); s_ = np.zeros(len(hp)); [(np.add.at(c_, hi[:, q_], cs), np.add.at(s_, hi[:, q_], sn)) for q_ in range(3)]; r_ = np.maximum(np.hypot(c_, s_), 1e-9); c_, s_ = c_ / r_, s_ / r_; c_[NP:xe] = 1; s_[NP:xe] = 0; t0, sg = H['tan'][:, :3], np.sign(H['tan'][:, 3] + 1e-6); bt = np.cross(H['nrm'], t0) * sg[:, None]; t1 = t0 * c_[:, None] - bt * s_[:, None]; t1 -= hn * (t1 * hn).sum(1)[:, None]; t1 /= np.maximum(np.linalg.norm(t1, axis=1), 1e-9)[:, None]
    n0 = len(P); u_ = np.unique(I); R = {'hosts': HO, 'joints': {k_: v_.tolist() for k_, v_ in J1.items()}, 'pos': P.round(5).tolist() + hp.round(5).tolist(), 'nrm': N.round(4).tolist() + hn.round(4).tolist(), 'tan': TA.round(4).tolist() + np.c_[t1, sg].round(4).tolist(), 'uv': UV.tolist() + nuv.round(5).tolist(), 'si': R['si'] + H['si'].tolist(), 'sw': R['sw'] + H['sw'].round(4).tolist(), 'hair': [0] * n0 + hb.astype(int).tolist(), 'idx': np.r_[I, hi + n0].ravel().tolist()}
    json.dump(R, open(os.path.join(outd, 'k', name + '_rig.json'), 'w')); print('points', len(R['pos']), 'triangles', len(R['idx']) // 3, '(kept', len(hi), ')')
