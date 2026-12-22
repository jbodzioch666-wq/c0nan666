"""Depthcrawl AFK: the painted head (headparts.py) set on a painted body (paintglb.py), its hair laid over the body's clothes.
python place.py config.json   {body: painted.glb, yaw, height 1.75, bust: head.npz, s, d [x, y, z] (the bust's origin in metres, Blender's frame: up z, front -y), tilt (degrees, nose down),
head: {z: the body's own head goes above this height, keep [[r, g, b, tolerance]] ... its collar's colours (sRGB hue) that stay, x},
neck: [[z, factor] ...] the bust's neck drawn in about its axis, cut (its bare neck under this z goes), hair: {gap, far, reach}, stray [[x0 x1 y0 y1 z0 z1] ...] body points to drop, out dir, name}
Writes <name>_hi.npz (low.py), <name>_fit.json with a front picture for landmarks.py, and <name>_place.jpg to look at."""
import sys, os, json
import numpy as np
from scipy.spatial import cKDTree
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H); from paintglb import read, srgb
from PIL import Image
def normals(V, F): N = np.zeros_like(V); f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); [np.add.at(N, F[:, k], f) for k in range(3)]; return N / np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]
def sub(V, F, keep, *rest): f = F[keep[F].all(1)]; u, i = np.unique(f, return_inverse=True); return (V[u], i.reshape(-1, 3)) + tuple(r[u] for r in rest)
def pieces(n, F):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    return connected_components(coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(n, n)), False)[1]
if __name__ == '__main__':
    P = json.load(open(sys.argv[1])); o = lambda s: os.path.join(P.get('out', 'b'), P['name'] + s); _, V, C, F, _ = read(P['body']); C = C[:, :3]; a = np.radians(P.get('yaw', 0)); V = np.stack([np.cos(a) * V[:, 0] + np.sin(a) * V[:, 2], -(-np.sin(a) * V[:, 0] + np.cos(a) * V[:, 2]), V[:, 1]], 1); mid0 = (V.min(0) + V.max(0)) / 2; h0 = np.ptp(V[:, 2]); HT = P.get('height', 1.75)
    lb = pieces(len(V), F); sz = np.bincount(lb); V, F, C = sub(V, F, sz[lb] > 0.01 * sz.max(), C); hb = P.get('body_h'); lo, hi = V[:, 2].min(), V[:, 2].max(); k = (HT * P.get('hk', 1.0)) / (hi - lo); low = V[:, 2] < lo + 0.5 * (hi - lo); og = np.array([np.median(V[low, 0]), np.median(V[:, 1]), lo]); V = (V - og) * k; np.savez(o('_frame.npz'), og=og - np.array(P.get('shift', [0, 0, 0])) / k, k=k, mid=mid0, h=h0); V += np.array(P.get('shift', [0, 0, 0]))
    for z0, z1, y0, f_ in P.get('flat', []): w_ = np.clip(np.minimum(V[:, 2] - z0, z1 - V[:, 2]) / 0.06, 0, 1); V[:, 1] = np.where(V[:, 1] > y0, y0 + (V[:, 1] - y0) * (1 - (1 - f_) * w_), V[:, 1])   # (what stands out too far behind)
    N = normals(V, F); keep = np.ones(len(V), bool); h = P['head']; s = srgb(C); hue = s / np.maximum(s.sum(1, keepdims=True), 1e-3); cl = np.zeros(len(V), bool)
    for r, g, b, t in h['keep']: cl |= np.abs(hue - np.array([r, g, b]) / (r + g + b)).max(1) < t
    cl &= V[:, 2] < h.get('top', 9)
    for _ in range(4): tr = cKDTree(V[::3]); break
    q = cKDTree(V[V[:, 2] > h['z'] - 0.05]); near = np.where(V[:, 2] > h['z'] - 0.05)[0]; vt = cl[near][q.query(V[near], k=25)[1]].mean(1); c2 = cl.copy(); c2[near] = vt > 0.5; keep &= ~((V[:, 2] > h['z']) & ~c2 & (np.abs(V[:, 0]) < h.get('x', 0.14)))
    if P.get('throat'): mx_, mn_ = s.max(1), s.min(1); keep &= ~((V[:, 2] > P['throat']) & (np.abs(V[:, 0]) < 0.1) & (V[:, 1] < 0.1) & (mx_ > 0.4) & (mx_ - mn_ > P.get('throatsat', 0.24) * mx_) & (s[:, 0] > s[:, 1]) & (s[:, 1] > s[:, 2]))   # (the body's own bare throat inside an open collar: the head brings its own)
    for x0, x1, y0, y1, z0, z1 in P.get('stray', []): keep &= ~((V[:, 0] > x0) & (V[:, 0] < x1) & (V[:, 1] > y0) & (V[:, 1] < y1) & (V[:, 2] > z0) & (V[:, 2] < z1))
    V, F, C, N = sub(V, F, keep, C, N); lb = pieces(len(V), F); sz = np.bincount(lb); V, F, C, N = sub(V, F, sz[lb] > 0.004 * sz.max(), C, N)
    Z = np.load(P['bust']); B, BC, BF, kd = Z['V'].astype(float), Z['C'].astype(float), Z['F'], Z['kind']; t = np.radians(P.get("tilt", 0)); piv = np.array([0, 0, 0.45]); B = B - piv; B = np.stack([B[:, 0], np.cos(t) * B[:, 1] - np.sin(t) * B[:, 2] , B[:, 2] * np.cos(t) + B[:, 1] * np.sin(t)], 1) + piv; B = B * P['s'] + np.array(P['d']); BN = normals(B, BF)
    hair = kd >= 2; sk = kd == 1
    if P.get('neck'): ax = P['axis']; f = np.interp(B[:, 2], [z for z, _ in P['neck']], [q_ for _, q_ in P['neck']]); ay = np.interp(B[:, 2], [ax[1], ax[3]], [ax[0], ax[2]]); m = sk; B[m, 0] *= f[m]; B[m, 1] = ay[m] + (B[m, 1] - ay[m]) * f[m]
    if P.get('cut'): m = ~(sk & (B[:, 2] < P['cut'])); B, BF, BC, BN, kd = sub(B, BF, m, BC, BN, kd); hair = kd >= 2; sk = kd == 1
    if P.get('down'): z0_, f_ = P['down']; m = sk & (B[:, 2] < z0_); B[m, 2] = z0_ - (z0_ - B[m, 2]) * f_   # (the bare neck drawn down behind the shirt: it ended above the shirt's edge)
    for x0, x1, y0, y1, z0, z1 in P.get('skinbox', []): s2 = srgb(C); st = (s2.max(1) - s2.min(1)) / np.maximum(s2.max(1), 1e-3); V, F, C, N = sub(V, F, ~((V[:, 0] > x0) & (V[:, 0] < x1) & (V[:, 1] > y0) & (V[:, 1] < y1) & (V[:, 2] > z0) & (V[:, 2] < z1) & (st > 0.18)), C, N)   # (the body's own throat, standing before the new one)
    if P.get('oldneck'):   # (what is left of the body's own neck inside or against the new one goes: two skins in one place came out in patches)
        q_ = np.where((V[:, 2] > P['oldneck']) & (np.abs(V[:, 0]) < 0.1) & (V[:, 1] < 0.11))[0]; ts = cKDTree(B[sk]); d_, i_ = ts.query(V[q_]); ins = ((V[q_] - B[sk][i_]) * BN[sk][i_]).sum(1) < 0.001; s2 = srgb(C[q_]); st = (s2.max(1) - s2.min(1)) / np.maximum(s2.max(1), 1e-3); go = (ins & (d_ < 0.035)) | ((d_ < 0.012) & (st > 0.26)); kp = np.ones(len(V), bool); kp[q_[go]] = False; V, F, C, N = sub(V, F, kp, C, N); lb = pieces(len(V), F); sz = np.bincount(lb); V, F, C, N = sub(V, F, sz[lb] > 0.004 * sz.max(), C, N); print('old neck', int(go.sum()))
    if P.get('hem'):   # ([|x|, y0, y1, z0, z1, rounds]: the cut edges there drawn smooth - a collar cut by its colour, point by point, was torn like paper - and the cloth beside them after)
        x1, y0, y1, z0, z1, rd = P['hem']; e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); u, ct = np.unique(e, axis=0, return_counts=True); b = u[ct == 1]; zn = lambda i: (np.abs(V[i, 0]) < x1) & (V[i, 1] > y0) & (V[i, 1] < y1) & (V[i, 2] > z0) & (V[i, 2] < z1); b = b[zn(b).all(1)]; n_ = np.bincount(b.ravel(), minlength=len(V)); mv = np.where(n_ == 2)[0]; X = V.copy()
        for _ in range(int(rd)): s_ = np.zeros_like(V); np.add.at(s_, b[:, 0], X[b[:, 1]]); np.add.at(s_, b[:, 1], X[b[:, 0]]); X[mv] = X[mv] * 0.5 + s_[mv] / 2 * 0.5
        D = X - V; fix = np.zeros(len(V), bool); fix[np.unique(b)] = True; dg = np.bincount(u.ravel(), minlength=len(V)); 
        for _ in range(60): s_ = np.zeros_like(V); np.add.at(s_, u[:, 0], D[u[:, 1]]); np.add.at(s_, u[:, 1], D[u[:, 0]]); q_ = s_ / np.maximum(dg, 1)[:, None] * 0.97; D = np.where(fix[:, None], D, q_)
        V = V + D; N = normals(V, F); print('hem', len(mv), 'moved up to %.4f' % np.linalg.norm(D, axis=1).max())
    # the hair over the clothes: what lies in them comes out to `gap`, the push spread along the hair
    hp = P.get('hair', {}); gap = hp.get('gap', 0.004); hi_ = np.where(hair & (B[:, 2] < h['z'] + 0.06))[0]
    # (the braids before the shoulders let back onto the chest where they hang free of it, height by height)
    fb = hair & (B[:, 1] < 0.0) & (B[:, 2] < h['z'] + 0.05)
    if fb.any() and hp.get('rest', 1):
        from scipy import ndimage as N_
        zs = np.arange(h['z'] - 0.35, h['z'] + 0.06, 0.01); sh = np.zeros(len(zs)); vf = V[(np.abs(V[:, 0]) < 0.2) & (V[:, 1] < 0.05)]
        for q, z_ in enumerate(zs):
            b_ = B[fb & (np.abs(B[:, 2] - z_) < 0.01)]; v_ = vf[np.abs(vf[:, 2] - z_) < 0.01]
            if len(b_) < 20 or len(v_) < 20: continue
            for sg in (-1, 1): b2 = b_[b_[:, 0] * sg > 0.02]; v2 = v_[np.abs(v_[:, 0] - (np.median(b2[:, 0]) if len(b2) else 9)) < 0.015]; sh[q] += 0.5 * np.clip(np.percentile(v2[:, 1], 5) - np.percentile(b2[:, 1], 85) - 0.002, 0, 0.09) if len(b2) and len(v2) else 0
        sh = N_.gaussian_filter1d(sh, 2.5) * np.clip((h['z'] + 0.05 - zs) / 0.08, 0, 1); B[fb, 1] += np.interp(B[fb, 2], zs, sh); print('braids let back up to %.3f' % sh.max())
    # (the hair down the back first moved as a whole, height by height: as far out as the clothes ask of its under side, eased in from the nape, never back in further down)
    bk = hair & (B[:, 1] > 0.0) & (B[:, 2] < h['z'] + 0.18); cel = 0.012
    if hp.get('long'): z0_, f_ = hp['long']; w_ = bk * np.clip(B[:, 1] / 0.04, 0, 1); B[:, 2] = np.where(B[:, 2] < z0_, B[:, 2] - (z0_ - B[:, 2]) * (f_ - 1) * w_, B[:, 2])   # (down the back as long as in the sheet of the whole figure)
    if bk.any():
        ci = lambda p: (np.round(p[:, 0] / cel).astype(int) + 40, np.round(p[:, 2] / cel).astype(int)); nz = int(2 / cel); yb = np.full((80, nz), -9.0); m_ = (np.abs(V[:, 0]) < hp.get('wide', 0.095)) & (V[:, 1] > -0.02); i_, k_ = ci(V[m_]); np.maximum.at(yb, (i_, k_), V[m_, 1]); from scipy import ndimage as N_; yb = N_.maximum_filter(yb, 3); yh = np.full((80, nz), 9.0); i_, k_ = ci(B[bk]); np.minimum.at(yh, (i_, k_), B[bk, 1]); yo = np.full((80, nz), -9.0); np.maximum.at(yo, (i_, k_), B[bk, 1]); ok_ = (yh < 8).astype(float)
        def fill(f, m, sg): w_ = N_.gaussian_filter(m.astype(float), sg); return N_.gaussian_filter(np.where(m, f, 0), sg) / np.maximum(w_, 1e-4)
        both = (yb > -8) & (yh < 8); S_ = fill(np.maximum(yb + gap - yh, 0), both, 2.5); S_ = np.maximum(S_, fill(np.where(both, yb + gap - yh, 0), both, 1.2)); Yi = fill(yh, yh < 8, 2.5); T_ = fill(yo - yh, yh < 8, 2.5)
        for q in range(nz - 2, -1, -1): S_[:, q] = np.maximum(S_[:, q], S_[:, q + 1] - 0.0035)   # (hanging straight down from where it stands furthest out, not curling back in)
        z_ = np.arange(nz) * cel; ez = np.clip((h['z'] + hp.get('from', 0.17) - z_) / 0.17, 0, 1); S_ = S_ * (ez * ez * (3 - 2 * ez))[None]; at_ = [B[bk, 0] / cel + 40, B[bk, 2] / cel]; mp = lambda f: N_.map_coordinates(f, at_, order=1, mode='nearest'); s_, yi_, th_ = mp(S_), mp(Yi), mp(T_); c_ = np.clip(hp.get('thick', 0.045) / np.maximum(th_, 1e-3), 0.45, 1); f_ = np.clip(s_ / 0.02, 0, 1); wb = np.clip(B[bk, 1] / 0.05, 0, 1); y_ = B[bk, 1]; B[bk, 1] = y_ + (s_ - (y_ - yi_) * (1 - c_) * f_ * (y_ > yi_)) * wb; print('back hair moved out up to %.3f' % s_.max())
    if len(hi_):
        tb = cKDTree(V[::2]); Vn, Nn = V[::2], N[::2]; sm = cKDTree(B[hi_]).query(B[hi_][::1], k=12, distance_upper_bound=0.02)[1]; pad = np.zeros((1, 3)); th = cKDTree(B[hi_][::7]); nb = th.query(B[hi_], k=24)[1]
        for it in range(hp.get('rounds', 5)):
            d, i = tb.query(B[hi_], k=6); nn = Nn[i].mean(1); nn /= np.maximum(np.linalg.norm(nn, axis=1), 1e-9)[:, None]; sd = ((B[hi_] - Vn[i].mean(1)) * nn).sum(1); need = np.where((d[:, 0] < hp.get('reach', 0.07)), np.clip(gap - sd, 0, hp.get('most', 0.02)), 0); mv = nn * need[:, None]; ms = mv[::7][nb]; amt = np.linalg.norm(ms, axis=2); w = amt ** 2 + 1e-9; push = (ms * w[..., None]).sum(1) / w.sum(1)[:, None]; big = np.linalg.norm(mv, axis=1) > np.linalg.norm(push, axis=1); push[big] = mv[big]; B[hi_] += push * np.clip((h['z'] + 0.06 - B[hi_][:, 2]) / 0.05, 0, 1)[:, None]
            print('hair in the clothes', int((need > 0.001).sum()), 'deepest %.3f' % need.max())
    # what nobody can see goes (looked at from 60 sides, a millimetre and a half a cell): the body by itself, the head with the body in the way; then the head in two - the skin and
    # the hair with the leaves - each reaching a little under the other: a collapse of both at once spends every triangle on the strands and leaves no face
    def seen(Vs, Fs, OV, OF, cell=0.0015):
        n_ = 60; i_ = np.arange(n_) + .5; ph = np.arccos(1 - 2 * i_ / n_); th = np.pi * (1 + 5 ** .5) * i_; D_ = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1); D_ = D_[D_[:, 2] > -0.45]; T_ = OV[OF]; pts = np.concatenate([OV, T_.mean(1), (T_[:, 0] + T_[:, 1]) / 2, (T_[:, 1] + T_[:, 2]) / 2, (T_[:, 0] + T_[:, 2]) / 2]).astype(np.float32); vis = np.zeros(len(Vs), int)
        for d_ in D_:
            u_ = np.cross([0, 0, 1.0] if abs(d_[2]) < .9 else [0, 1.0, 0], d_); u_ /= np.linalg.norm(u_); v_ = np.cross(d_, u_); pu, pv, pd = pts @ u_, pts @ v_, pts @ d_; u0, v0 = pu.min(), pv.min(); W_ = int((pu.max() - u0) / cell) + 2; zb = np.full(W_ * (int((pv.max() - v0) / cell) + 2), -9.0, np.float32); np.maximum.at(zb, ((pv - v0) / cell).astype(int) * W_ + ((pu - u0) / cell).astype(int), pd); q_ = np.clip(((Vs @ v_ - v0) / cell).astype(int), 0, None) * W_ + np.clip(((Vs @ u_ - u0) / cell).astype(int), 0, W_ - 1); vis += (Vs @ d_ > zb[np.clip(q_, 0, len(zb) - 1)] - 0.004)
        k_ = vis > 1; e_ = np.concatenate([Fs[:, [0, 1]], Fs[:, [1, 2]], Fs[:, [2, 0]]])
        for _ in range(4): m_ = k_[e_].any(1); k_[e_[m_].ravel()] = True
        return k_
    vb = seen(V, F, V, F); V, F, C = sub(V, F, vb, C); vh = seen(B, BF, np.concatenate([V, B]), np.concatenate([F, BF + len(V)])); B, BF, BC, kd = sub(B, BF, vh, BC, kd); print('seen', round(vb.mean(), 2), round(vh.mean(), 2))
    e_ = np.concatenate([BF[:, [0, 1]], BF[:, [1, 2]], BF[:, [2, 0]]]); face = (B[:, 1] < P.get('facey', -0.075)) & (np.abs(B[:, 0]) < 0.055) & (B[:, 2] > P['d'][2] + 0.42 * P['s']) & (B[:, 2] < P['d'][2] + 0.83 * P['s']); s1 = (kd == 1) | face; s2 = ~s1; lb = pieces(len(B), BF[s1[BF].all(1)]); sz = np.bincount(lb); s1 &= sz[lb] > 60; s2 = ~s1
    grow = lambda k_, r_: [k_.__setitem__(e_[k_[e_].any(1)].ravel(), True) for _ in range(r_)] and k_
    s1 = grow(s1.copy(), P.get('lap', 6)); lf = kd >= 3; lf = grow(lf.copy(), 1); s2 = grow(s2 & ~(kd >= 3), 1); S1, S2, S3 = [sub(B, BF, q_, BC, kd) for q_ in (s1, s2, lf)]
    np.savez(o('_hi.npz'), n=4, V0=V.astype(np.float32), F0=F.astype(np.int32), C0=C.astype(np.float32), V1=S1[0].astype(np.float32), F1=S1[1].astype(np.int32), C1=S1[2].astype(np.float32), V2=S2[0].astype(np.float32), F2=S2[1].astype(np.int32), C2=S2[2].astype(np.float32), kind1=np.minimum(S1[3], 1), kind2=np.maximum(S2[3], 2), V3=S3[0].astype(np.float32), F3=S3[1].astype(np.int32), C3=S3[2].astype(np.float32), kind3=np.maximum(S3[3], 2)); print('faces', len(F), len(S1[1]), len(S2[1]), len(S3[1]))
    print('body', len(V), 'bust', len(B), 'box', B.min(0).round(3), B.max(0).round(3))
    # to look at: front, side, back (whole), and the head close; shaded
    A = [(V, F, C), (B, BF, BC)]; rng = np.random.default_rng(0); X, K, M = [], [], []
    for v, f, c in A: T = v[f]; n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ar = np.linalg.norm(n, axis=1); i = rng.choice(len(f), 1800000, p=ar / ar.sum()); r = rng.random((len(i), 2)); r = np.where(r.sum(1)[:, None] > 1, 1 - r, r); X.append(T[i, 0] * (1 - r.sum(1))[:, None] + T[i, 1] * r[:, :1] + T[i, 2] * r[:, 1:]); K.append(srgb(c)[f[i, 0]]); M.append(n[i] / np.maximum(ar[i], 1e-12)[:, None])
    X, K, M = map(np.concatenate, (X, K, M)); out = []; L = np.array([-.4, -.7, .6])
    def view(ang, zc, S, W=640, Ht=900, col=True):
        t = np.radians(ang); R = np.array([[np.cos(t), -np.sin(t), 0], [np.sin(t), np.cos(t), 0], [0, 0, 1]]); Y, n = X @ R.T, M @ R.T; u, v = (Y[:, 0] * S + W / 2).astype(int), (Ht / 2 - (Y[:, 2] - zc) * S).astype(int); ok = (u >= 0) & (u < W) & (v >= 0) & (v < Ht); i = np.where(ok)[0]; i = i[np.argsort(-Y[i, 1])]; im = np.full((Ht, W, 3), .22); im[v[i], u[i]] = (K[i] if col else .8) * (0.45 + 0.55 * np.clip(n[i] @ L, 0, 1))[:, None]; return im
    im = np.concatenate([np.concatenate([view(q, HT / 2, 490, 620) for q in (0, 90, 180)], 1), np.concatenate([view(q, HT - 0.27, 1500, 620, col=(q != 1)) for q in (0, 90, 180)], 1)], 0); Image.fromarray((im.clip(0, 1) * 255).astype(np.uint8)).save(o('_place.jpg'), quality=92)
    S = 1000; f = view(0, HT / 2, S, 1300, 1850); Image.fromarray((f.clip(0, 1) * 255).astype(np.uint8)).save(o('_frontview.png')); json.dump({'k': S, 'tx': 650, 'ty': 925 + HT / 2 * S, 'W': 1300, 'H': 1850, 'ref': os.path.abspath(o('_frontview.png')).replace(os.sep, '/')}, open(o('_fit.json'), 'w')); np.save(o('_V.npy'), np.concatenate([V, B]).astype(np.float32))
