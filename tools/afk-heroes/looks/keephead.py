"""Depthcrawl AFK heroes: the finished head of a class's present body, taken out of its game file as it is and put on another body of the same person: the same points, the same texels, not a new decimation of it.
python keephead.py cut donor.js head.npz '{...}'     what is the head: json `box` [y from, |x| to], `hue` [from, to], `sat` (least; `tsat` in the braids over their band) (hair and skin by colour), `all` (over this height everything), `tubes` [[[y, x, half width], ...] ...] braids: under
                                                     `tubey` only what lies in a tube or in the `beard` [[y, half width] ...] or the `neck` [y0, y1, r] stays, `tie` [y0, y1, |x|, half width, z from] the band of the braids, of any colour, `front` (z from for those two). Pictures: head.jpg beside it.
python keephead.py put outdir name head.npz '{...}'  after matmap.py: the head joined to outdir/<name>_rig.json and its maps, everything written to outdir/k/ (pack.py outdir/k name). Its texels lie where stage2 left room for them (KEEPHEAD=head.npz:
                                                     <name>_headuv.npy). Beard, braids and hair move with the breast and back under them: json `rest` [y0, y1] (full under y0, none over y1), `clear` (m, how far over the new surface), `sink` (m, the open edge goes this deep), `cut` (m, the neck ends here), `plug` [y of the neck, y of the breast] (skin behind the gap between them), `dip`, `deep`, `flare` (m: a bare neck comes out to the breast over this height), `taper` [y from, over so many m, x, half width, how far] (the beard's middle drawn down to a point where the cut left it square), `drop` [[x0, y0, x1, y1], ...] loose strands of the hair behind that go, `press` [[x, y, half width, half height, m], ...] the body's back pushed in under the hair."""
import sys, os, json, re, base64, io
import numpy as np
from PIL import Image
from scipy import ndimage
def load(f):
    s = open(f, encoding='utf8').read(); o = json.loads(s[s.index('= {', s.index("']")) + 2:s.rindex(';')]); b = lambda k, t: np.frombuffer(base64.b64decode(o[k]), t); bx = np.array(o['box']); r = {'hosts': o['hosts'], 'joints': o['joints']}
    r['pos'] = b('p', np.uint16).reshape(-1, 3) / 65535 * (bx[3:] - bx[:3]) + bx[:3]; r['nrm'] = b('n', np.int8).reshape(-1, 3) / 127; r['tan'] = b('t', np.int8).reshape(-1, 4) / 127; r['uv'] = b('uv', np.uint16).reshape(-1, 2) / 65535
    r['si'] = b('si', np.uint8).reshape(-1, 4).astype(int); r['sw'] = b('sw', np.uint8).reshape(-1, 4) / 255; r['idx'] = b('i', np.uint32 if o.get('i32') else np.uint16).reshape(-1, 3).astype(int); r['free'] = b('free', np.uint8).astype(int) if 'free' in o else np.zeros(len(r['pos']), int)
    r['tex'] = {k: np.asarray(Image.open(io.BytesIO(base64.b64decode(v.split(',')[1]))).convert('RGB')) for k, v in o['tex'].items() if isinstance(v, str)}; return r
def raster(P, I, px, ox, oy, k, dep, w=None):   # the nearest triangle a pixel: P[:, 0], P[:, 1] on the picture's plane, dep the larger the nearer
    w = w or px; zb = np.full((px, w), -9.0); T = np.full((px, w), -1); B = np.zeros((px, w, 3)); U = np.stack([(P[:, 0] - ox) * k, (oy - P[:, 1]) * k], 1); A = U[I]; a0 = np.maximum(np.floor(A.min(1)).astype(int), 0); a1 = np.minimum(np.ceil(A.max(1)).astype(int) + 1, [w, px])
    for t in np.where((a1 > a0).all(1))[0]:
        (ax, ay), (bx, by), (cx, cy) = A[t]; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9: continue
        xs, ys = np.meshgrid(np.arange(a0[t, 0], a1[t, 0]) + .5, np.arange(a0[t, 1], a1[t, 1]) + .5); a = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; b = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; c = 1 - a - b; m = (a >= -1e-6) & (b >= -1e-6) & (c >= -1e-6)
        if not m.any(): continue
        z = a * dep[I[t, 0]] + b * dep[I[t, 1]] + c * dep[I[t, 2]]; r, q = (ys[m] - .5).astype(int), (xs[m] - .5).astype(int); v = z[m] > zb[r, q]; r, q = r[v], q[v]; zb[r, q] = z[m][v]; T[r, q] = t; B[r, q] = np.stack([a[m][v], b[m][v], c[m][v]], 1)
    return zb, T, B
def shade(R, yaw, cy, size, px, col=None):
    P, I = np.asarray(R['pos']), np.asarray(R['idx']).reshape(-1, 3); c, s = np.cos(yaw), np.sin(yaw); Q = np.c_[P[:, 0] * c - P[:, 2] * s, P[:, 1]]; zb, T, B = raster(Q, I, px, -size / 2, cy + size / 2, px / size, P[:, 0] * s + P[:, 2] * c); M = T >= 0; f = I[T[M]]; b = B[M][..., None]
    n = (np.asarray(R['nrm'])[f] * b).sum(1); uv = (np.asarray(R['uv'])[f] * b).sum(1); C = R['tex']['col']; h = C.shape[0]; e = C[np.clip(((1 - uv[:, 1]) * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * h).astype(int), 0, h - 1)] / 255. if col is None else col[T[M]]
    L = np.array([np.sin(yaw) * .7 + .2, .5, np.cos(yaw) * .7]); sh = .55 + .5 * np.clip(n @ L / np.linalg.norm(L), 0, 1); im = np.full((px, px, 3), .3); im[M] = np.clip(e * sh[:, None], 0, 1); return (im * 255).astype(np.uint8)
def weld(P): return np.unique(np.asarray(P).round(5), axis=0, return_inverse=True)[1].ravel()
if __name__ == '__main__' and sys.argv[1] == 'cut':
    R = load(sys.argv[2]); O = json.loads(sys.argv[4]); P, I, UV = R['pos'], R['idx'], R['uv']; C = R['tex']['col'] / 255.; h = C.shape[0]; S = 0
    for w in ((1/3, 1/3, 1/3), (.6, .2, .2), (.2, .6, .2), (.2, .2, .6)): q = (UV[I] * np.array(w)[None, :, None]).sum(1); S = S + C[np.clip(((1 - q[:, 1]) * h).astype(int), 0, h - 1), np.clip((q[:, 0] * h).astype(int), 0, h - 1)] / 4
    mx, mn = S.max(1), S.min(1); r, g, b = S.T; sat = (mx - mn) / np.maximum(mx, 1e-3); hue = np.where(mx == r, (g - b) / (mx - mn + 1e-6), 9) * 60; ct = P[I].mean(1); y0, xm = O['box']; own = (hue > O['hue'][0]) & (hue < O['hue'][1]) & (sat > O['sat']); fr = R['free'][I].min(1) > 0
    K = (own | (ct[:, 1] > O['all'])) & (ct[:, 1] > y0) & (np.abs(ct[:, 0]) < xm); tube = np.zeros(len(I), bool)
    for t in O.get('tubes', []): t = np.array(sorted(t)); tube |= (np.abs(ct[:, 0] - np.interp(ct[:, 1], t[:, 0], t[:, 1])) < np.interp(ct[:, 1], t[:, 0], t[:, 2])) & (ct[:, 1] > t[0, 0]) & (ct[:, 1] < t[-1, 0]) & (ct[:, 2] > O.get('front', 0))
    be = np.array(sorted(O.get('beard', [[0, 0]]))); beard = own & (hue < O.get('bhue', 99)) & (np.abs(ct[:, 0] - O.get('beardx', 0)) < np.interp(ct[:, 1], be[:, 0], be[:, 1])) & (ct[:, 1] > be[0, 0]) & (ct[:, 2] > O.get('front', 0)); n0, n1, nr = O.get('neck', [0, 0, 0]); nk = own & (ct[:, 1] > n0) & (ct[:, 1] < n1) & (np.hypot(ct[:, 0], ct[:, 2] - O.get('neckz', 0)) < nr)
    K = np.where(ct[:, 1] < O.get('tubey', 0), tube & (own & ((sat > O.get('tsat', 0)) | (ct[:, 1] < O['tie'][0])) | (ct[:, 2] > O['tie'][4]) & (ct[:, 1] > O['tie'][0]) & (ct[:, 1] < O['tie'][1]) & (np.abs(np.abs(ct[:, 0]) - O['tie'][2]) < O['tie'][3]) & (sat < 0.3) & (mx < 0.36) & (np.ptp(P[I], 1).max(1) < 0.02)) | beard | nk | fr & own, K | fr & own)
    # holes a triangle wide filled, and what hangs on by nothing goes
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    at = weld(P); T = at[I]; e = np.sort(np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]], 1); f = np.tile(np.arange(len(I)), 3); o = np.lexsort(e.T[::-1]); e, f = e[o], f[o]; s = np.where((e[1:] == e[:-1]).all(1))[0]; A, B = f[s], f[s + 1]
    for _ in range(3): c = np.bincount(np.r_[A, B], np.r_[K[B], K[A]].astype(float), len(I)); K = np.where(c >= 2, True, np.where(c <= 0.5, False, K))
    m = K[A] & K[B]; _, lb = connected_components(coo_matrix((np.ones(m.sum()), (A[m], B[m])), shape=(len(I),) * 2), False); sz = np.bincount(lb, K); K &= sz[lb] >= O.get('least', 150); print('triangles', int(K.sum()), 'pieces', sorted(sz[sz >= O.get('least', 150)].astype(int).tolist()))
    im = [shade(R, y, 1.42, .75, 700) for y in (0, .7, -.7, np.pi)]; u = np.unique(I[K]); re_ = np.full(len(P), -1); re_[u] = np.arange(len(u)); H = {k: R[k][u] for k in ('pos', 'nrm', 'tan', 'uv', 'si', 'sw', 'free')}; H['idx'] = re_[I[K]]; H['tex'] = R['tex']; D = dict(R); D['idx'] = I[~K]
    a = lambda uv, i: (lambda p, q: np.abs(p[:, 0] * q[:, 1] - p[:, 1] * q[:, 0]).sum() / 2)(uv[i[:, 1]] - uv[i[:, 0]], uv[i[:, 2]] - uv[i[:, 0]]); print('share of the atlas', round(float(a(UV, I[K])), 3), 'body', round(float(a(UV, I[~K])), 3))
    Image.fromarray(np.concatenate([np.concatenate(im, 1), np.concatenate([shade(H, y, 1.42, .75, 700) for y in (0, .7, -.7, np.pi)], 1), np.concatenate([shade(D, y, 1.42, .75, 700) for y in (0, .7, -.7, np.pi)], 1)])).save(os.path.splitext(sys.argv[3])[0] + '.jpg', quality=90)
    np.savez_compressed(sys.argv[3], **{k: v for k, v in H.items() if k != 'tex'}, hosts=R['hosts'], joints=json.dumps(R['joints']), col=R['tex']['col'], tnrm=R['tex']['nrm'], tmr=R['tex'].get('mr', np.zeros((4, 4, 3), np.uint8)), bpos=P, bidx=I[~K])
if __name__ == '__main__' and sys.argv[1] == 'put':
    outd, name, hf = sys.argv[2:5]; O = json.loads(sys.argv[5]) if len(sys.argv) > 5 else {}; j = lambda s: os.path.join(outd, name + s); H = dict(np.load(hf)); R = json.load(open(j('_rig.json'))); S = 2048
    P = np.array(R['pos']); I = np.array(R['idx']).reshape(-1, 3); UV = np.array(R['uv']); hp = H['pos'].copy(); hi, huv = H['idx'], H['uv']; free = H['free']; cor = np.load(j('_headuv.npy')).reshape(-1, 3, 2); nuv = np.zeros((len(hp), 2)); nuv[hi.ravel()] = cor.reshape(-1, 2)
    odd = np.argwhere(np.abs(nuv[hi] - cor).max(2) > 1e-4)   # (a point two pieces of the atlas touch in: the packer laid them apart, a triangle would run right across the atlas)
    if len(odd): hi = hi.copy(); v = hi[odd[:, 0], odd[:, 1]]; hi[odd[:, 0], odd[:, 1]] = len(hp) + np.arange(len(odd)); nuv = np.r_[nuv, cor[odd[:, 0], odd[:, 1]]]; hp = np.r_[hp, hp[v]]; free = np.r_[free, free[v]]; huv = np.r_[huv, huv[v]]; H.update({k_: np.r_[H[k_], H[k_][v]] for k_ in ('pos', 'nrm', 'tan', 'si', 'sw')}); print('corners parted', len(odd))
    for q_ in O.get('drop', []): ct = hp[hi].mean(1); hi = hi[~(np.all((ct[:, :2] > q_[:2]) & (ct[:, :2] < q_[2:4]), 1) & (free[hi].min(1) > 0))]
    if 'cut' in O: ct = hp[hi].mean(1); hi = hi[~((ct[:, 1] < O['cut']) & (free[hi].min(1) == 0))]   # (the old collar's ledge at the neck's foot; `dip`: the new edge goes so much lower, behind the breast's own upper edge)
    # 1. beard, braids and hair on the new breast and back
    px, k, ox, oy = 640, 1000, -.32, 1.69; ip = lambda A, X, Y: ndimage.map_coordinates(A, [(oy - Y) * k - .5, (X - ox) * k - .5], order=1, mode='nearest'); y0, y1 = O.get('rest', [1.40, 1.53]); w = lambda y: (lambda t: 1 - t * t * (3 - 2 * t))(np.clip((y - y0) / (y1 - y0), 0, 1)); sm = O.get('soft', .05) * k
    fill = lambda A, ok: A[tuple(ndimage.distance_transform_edt(~ok, return_distances=False, return_indices=True))]
    new = raster(P, I, px, ox, oy, k, P[:, 2])[0]; old = raster(H['bpos'], H['bidx'], px, ox, oy, k, H['bpos'][:, 2])[0]; okn, oko = new > -.02, old > -.02; oko &= ndimage.binary_erosion(oko, iterations=2)
    if 'taper' in O: yt, hh, x0, sx, by = O['taper']; m = (free == 0) & (hp[:, 2] > 0) & (np.abs(hp[:, 0] - x0) < 3 * sx) & (np.abs(hp[:, 0]) < .1); hp[:, 1] -= m * by * np.exp(-((hp[:, 0] - x0) / sx) ** 2) * np.clip((yt - hp[:, 1]) / hh, 0, 1) ** 1.5   # (a beard cut off square: its middle drawn down to a point)
    fr = (hp[:, 2] > -.01) & (free == 0); d = ndimage.gaussian_filter(np.where(okn & oko, new - old, 0), sm) / np.maximum(ndimage.gaussian_filter((okn & oko).astype(float), sm), 1e-4); d = fill(d, ndimage.binary_dilation(okn & oko, iterations=int(sm)))
    mv = np.clip(ip(d, hp[:, 0], hp[:, 1]), -.05, .06) * w(hp[:, 1]) * fr; hp[:, 2] += mv
    # (a braid's or the beard's middle never under the breast: per cell of the picture its foremost point must stand `clear` over the plate)
    top = raster(hp, hi[(fr[hi]).all(1)], px, ox, oy, k, hp[:, 2])[0]; on = top > -5; need = np.where(on & okn, new + O.get('clear', .012) - top, 0); core = ndimage.binary_erosion(on, iterations=8); need = np.where(core, np.maximum(need, 0), 0); q_ = O.get('lift', 12); need = ndimage.gaussian_filter(ndimage.maximum_filter(need, 2 * q_ + 1), q_); up = ip(need, hp[:, 0], hp[:, 1]) * w(hp[:, 1]) * fr; hp[:, 2] += up
    # the hair behind: pushed back until its inner side is clear of the back
    b = -P[:, 2]; hb = -hp[:, 2]; bk = raster(P, I, px, ox, oy, k, b)[0]; ft = free[hi].min(1) > 0; inn = -raster(hp, hi[ft], px, ox, oy, k, -hb)[0]; on = inn < 5; need = np.where(on & (bk > -.1), bk + O.get('hair', .006) - inn, 0); need = np.clip(need, 0, O.get('hairmost', .06)); need = ndimage.gaussian_filter(ndimage.maximum_filter(np.where(on, need, 0), 21), 14)
    wh = (lambda t: 1 - t * t * (3 - 2 * t))(np.clip((hp[:, 1] - O.get('hrest', [1.5, 1.66])[0]) / (O.get('hrest', [1.5, 1.66])[1] - O.get('hrest', [1.5, 1.66])[0]), 0, 1)); bh = ip(need, hp[:, 0], hp[:, 1]) * wh * (free > 0); hp[:, 2] -= bh
    # the open edge: a little into what it lies on
    at = weld(H['pos']); T = at[hi]; e = np.sort(np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]], 1); ue, c = np.unique(e, axis=0, return_counts=True); ed = np.zeros(at.max() + 1, bool); ed[ue[c == 1].ravel()] = 1; ed = ed[at] & fr & (hp[:, 1] < y1); s_ = ip(np.where(okn, new, fill(new, okn)), hp[:, 0], hp[:, 1]); far = hp[:, 2] - s_
    if 'cut' in O: ed &= hp[:, 1] < O['cut'] + .012
    if O.get('dip'): hp[ed, 1] -= O['dip']; s_ = ip(np.where(okn, new, fill(new, okn)), hp[:, 0], hp[:, 1]); far = hp[:, 2] - s_
    q = ed & (far > -O.get('deep', .02)) & (far < O.get('reach', .05)); e0 = hp.copy(); hp[q, 2] = s_[q] - O.get('sink', .002)
    if O.get('flare') and q.any():   # (the neck comes out to the breast over so many metres, not in a ledge at its last row)
        from scipy.spatial import cKDTree
        dz = hp[q, 2] - e0[q, 2]; dd, ii = cKDTree(e0[q][:, :2] * [1, .35]).query(hp[:, :2] * [1, .35], k=12); ww = 1 / (dd + .002); dz_ = (dz[ii] * ww).sum(1) / ww.sum(1); ye = (e0[q, 1][ii] * ww).sum(1) / ww.sum(1); t_ = np.clip((hp[:, 1] - ye) / O['flare'], 0, 1); k_ = (1 - t_ * t_ * (3 - 2 * t_)) * np.clip((e0[:, 2] - O.get('flarez', -.03)) / .04, 0, 1); hp[:, 2] = np.where(q, hp[:, 2], hp[:, 2] + dz_ * k_ * (free == 0))
    print(name, 'beard and braids moved mm', (np.percentile(mv[fr & (hp[:, 1] < y0)], [5, 50, 95]) * 1000).round(1), 'lifted', round(float(up.max() * 1000), 1), 'hair back', round(float(bh.max() * 1000), 1), 'edge points laid on', int(q.sum()))
    # (new smooth normals only where points moved against one another: the difference of the old and new face normals)
    def vn(X): f = np.cross(X[hi[:, 1]] - X[hi[:, 0]], X[hi[:, 2]] - X[hi[:, 0]]); n = np.zeros((at.max() + 1, 3)); [np.add.at(n, T[:, c_], f) for c_ in range(3)]; n = n[at]; return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
    hn = H['nrm'] + vn(hp) - vn(H['pos']); hn /= np.maximum(np.linalg.norm(hn, axis=1), 1e-9)[:, None]
    # 2. its texels: turned with their pieces
    a_, b_ = huv[hi], nuv[hi]; u, v = a_[:, 1] - a_[:, 0], b_[:, 1] - b_[:, 0]; u2, v2 = a_[:, 2] - a_[:, 0], b_[:, 2] - b_[:, 0]; cs = (u * v).sum(1) + (u2 * v2).sum(1); sn = (u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]) + (u2[:, 0] * v2[:, 1] - u2[:, 1] * v2[:, 0]); r_ = np.maximum(np.hypot(cs, sn), 1e-15); cs, sn = cs / r_, sn / r_
    zb, tid, B = raster(np.c_[nuv[:, 0], nuv[:, 1]], hi, S, 0, 1, S, np.zeros(len(hp))); M = tid >= 0; bz, btid, _ = raster(UV, I, S, 0, 1, S, np.zeros(len(P))); body = btid >= 0; print('atlas: head', round(float(M.mean()), 3), 'body', round(float(body.mean()), 3), 'both', int((M & body).sum()))
    f = hi[tid[M]]; suv = (huv[f] * B[M][..., None]).sum(1)
    def samp(A): h = A.shape[0]; return np.stack([ndimage.map_coordinates(A[..., c_].astype(np.float32), [(1 - suv[:, 1]) * h - .5, suv[:, 0] * h - .5], order=1, mode='nearest') for c_ in range(3)], 1)
    n_ = samp(H['tnrm']) / 127.5 - 1; c_, s1 = cs[tid[M]], sn[tid[M]]; n_ = np.stack([c_ * n_[:, 0] - s1 * n_[:, 1], s1 * n_[:, 0] + c_ * n_[:, 1], n_[:, 2]], 1); mr = samp(H['tmr']) if H['tmr'].shape[0] > 8 else np.tile([255., 185., 0.], (M.sum(), 1))
    di, ix = ndimage.distance_transform_edt(~M, return_indices=True); ring = M | (di < 5) & ~body; os.makedirs(os.path.join(outd, 'k'), exist_ok=True)
    for s, val in (('_col', samp(H['col'])), ('_nrm', (n_ + 1) * 127.5), ('_mr', mr), ('_mask', np.zeros((int(M.sum()), 3))), ('_glow', np.zeros((int(M.sum()), 3)))):
        if not os.path.exists(j(s + '.png')): continue
        im = np.asarray(Image.open(j(s + '.png')).convert('RGB').resize((S, S), Image.LANCZOS)).copy(); g = np.zeros((S, S, 3), np.float32); g[M] = val; im[ring] = np.clip(g[ix[0], ix[1]][ring] + .5, 0, 255).astype(np.uint8); Image.fromarray(im if s != '_glow' else im[..., 0]).save(os.path.join(outd, 'k', name + s + '.png'))
    ep = os.path.join(outd, 'k', name + '_eyes.png')
    if 'teyes' in H: g = np.zeros((S, S, 3), np.float32); g[M] = samp(H['teyes']); g[ring] = g[ix[0], ix[1]][ring]; Image.fromarray(np.clip(g + .5, 0, 255).astype(np.uint8)).save(ep)   # (irises that glow: their own map, black elsewhere)
    elif os.path.exists(ep): os.remove(ep)
    # 3. one figure
    c_ = np.zeros(len(hp)); s_ = np.zeros(len(hp)); [(np.add.at(c_, hi[:, q_], cs), np.add.at(s_, hi[:, q_], sn)) for q_ in range(3)]; r_ = np.maximum(np.hypot(c_, s_), 1e-9); c_, s_ = c_ / r_, s_ / r_; t0, sg = H['tan'][:, :3], np.sign(H['tan'][:, 3] + 1e-6); bt = np.cross(H['nrm'], t0) * sg[:, None]; t1 = t0 * c_[:, None] - bt * s_[:, None]; t1 -= hn * (t1 * hn).sum(1)[:, None]; t1 /= np.maximum(np.linalg.norm(t1, axis=1), 1e-9)[:, None]
    assert list(H['hosts']) == R['hosts']; n0 = len(P); J = json.loads(str(H['joints'])); print('neck and head joints: this body', R['joints']['neck'], R['joints']['head'], 'the head\'s own', J['neck'], J['head'])
    for q_ in ('neck', 'head', 'top'): R['joints'][q_] = J[q_]
    for x_, y_, rx, ry, dz in O.get('press', []): m = (P[:, 2] < -.02) & (np.abs(P[:, 0] - x_) < rx) & (np.abs(P[:, 1] - y_) < ry); P[m, 2] += dz * np.cos((P[m, 0] - x_) / rx * np.pi / 2) ** .5 * np.cos((P[m, 1] - y_) / ry * np.pi / 2) ** .5; R['pos'] = P.round(5).tolist()   # (a collar's back that pokes through the hair)
    R['pos'] = R['pos'] + hp.round(5).tolist(); R['nrm'] = R['nrm'] + hn.round(4).tolist(); R['tan'] = R['tan'] + np.c_[t1, sg].round(4).tolist(); R['uv'] = R['uv'] + nuv.round(5).tolist(); R['si'] = R['si'] + H['si'].tolist(); R['sw'] = R['sw'] + H['sw'].round(4).tolist(); R['free'] = [0] * n0 + free.tolist(); R['idx'] = R['idx'] + (hi + n0).ravel().tolist()
    if 'plug' in O:   # (between the neck's foot and the breast's upper edge: a strip of skin just behind both, in one of the neck's own colours, so no gap looks into the dark)
        ya, yb = O['plug'][:2]; sk = (free == 0) & (np.abs(hp[:, 1] - ya) < .02); used = np.zeros(len(hp), bool); used[hi.ravel()] = 1; sk &= used; zc = hp[sk, 2].mean() if len(O['plug']) < 3 else O['plug'][2]; A = np.radians(np.linspace(-95, 95, 25)); an = np.arctan2(hp[sk, 0], hp[sk, 2] - zc); ra = np.hypot(hp[sk, 0], hp[sk, 2] - zc)
        rt = np.array([np.percentile(ra[np.abs(an - t) < .3], 30) if (np.abs(an - t) < .3).any() else np.median(ra) for t in A]); rt = np.convolve(np.pad(rt, 2, 'edge'), np.ones(5) / 5, 'valid') - .003; rows = []
        xb = np.sin(A) * rt * O.get('plugw', 1.25); zb_ = ip(np.where(okn, new, -9), xb, np.full(25, yb)); zb_ = np.where(zb_ > -1, zb_ - O.get('plugd', .011), zc + np.cos(A) * rt * 1.05); zb_ = np.maximum(np.convolve(np.pad(zb_, 1, 'edge'), [.25, .5, .25], 'valid'), zc + np.cos(A) * rt * .9)
        for v_ in np.linspace(0, 1, 7): k_ = v_ * v_ * (3 - 2 * v_); rows.append(np.c_[np.sin(A) * rt * (1 - k_) + xb * k_, np.full(25, ya + (yb - ya) * v_), (zc + np.cos(A) * rt) * (1 - k_) + zb_ * k_])
        G = np.concatenate(rows); n1 = len(R['pos']); F = np.array([[a_, a_ + 25, a_ + 1, a_ + 1, a_ + 25, a_ + 26] for r2 in range(6) for a_ in range(r2 * 25, r2 * 25 + 24)]).reshape(-1, 3); gn = np.zeros_like(G); fn = np.cross(G[F[:, 1]] - G[F[:, 0]], G[F[:, 2]] - G[F[:, 0]]); [np.add.at(gn, F[:, q_], fn) for q_ in range(3)]; gn /= np.linalg.norm(gn, axis=1)[:, None]
        gn[:, 1] *= .25; gn /= np.linalg.norm(gn, axis=1)[:, None]
        cand = np.where(sk & (np.abs(hp[:, 0]) < .05) & (hp[:, 2] > zc))[0]; cc = np.array([H['col'][int(np.clip((1 - huv[c_, 1]) * H['col'].shape[0], 0, H['col'].shape[0] - 1)), int(np.clip(huv[c_, 0] * H['col'].shape[0], 0, H['col'].shape[0] - 1))] for c_ in cand]).astype(float); cl = np.median(cc[cc.sum(1) >= np.percentile(cc.sum(1), 60)], 0); c0 = cand[np.argmin(np.abs(cc - cl).sum(1))]
        print('plug', len(F), 'skin', cl, 'zc', round(float(zc), 3), 'r', rt[[0, 12, 24]].round(3)); T_ = np.cross(gn, [0, 1, 0]); T_ /= np.linalg.norm(T_, axis=1)[:, None]; m_ = len(G)
        R['pos'] += G.round(5).tolist(); R['nrm'] += gn.round(4).tolist(); R['tan'] += np.c_[T_, np.ones(m_)].round(4).tolist(); R['uv'] += np.repeat(nuv[c0][None], m_, 0).round(5).tolist(); R['si'] += np.repeat(H['si'][c0][None], m_, 0).tolist(); R['sw'] += np.repeat(H['sw'][c0][None], m_, 0).round(4).tolist(); R['free'] += [0] * m_; R['idx'] += (F + n1).ravel().tolist()
    json.dump(R, open(os.path.join(outd, 'k', name + '_rig.json'), 'w')); print('points', len(R['pos']), 'triangles', len(R['idx']) // 3, '(head', len(hi), ')')
