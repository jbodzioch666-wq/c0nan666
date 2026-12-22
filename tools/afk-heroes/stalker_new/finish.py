"""Depthcrawl AFK: after low.py and stage3.py, before pack.py: python finish.py outdir name [--tone 0.7] [--bump 2] [--hands]
The long hair's weights (the head above, the chest below, nothing of the arms), its mask for body3d.js (`hair`: how far out over the clothes it lies), the tooling, weave and strands of the
painted colours as fine relief in the normal map, the studio's light brought down for the game's, the hands' skin in the face's own tone."""
import sys, os, json, argparse
import numpy as np
from PIL import Image
from scipy import ndimage as N
from scipy.spatial import cKDTree
ap = argparse.ArgumentParser(); ap.add_argument('outd'); ap.add_argument('name'); ap.add_argument('--tone', type=float, default=0.7); ap.add_argument('--bump', type=float, default=2.0); ap.add_argument('--facebump', type=float, default=0.0); ap.add_argument('--hands', action='store_true'); ap.add_argument('--z', default='1.38,1.55'); ap.add_argument('--sat', type=float, default=1.0); ap.add_argument('--gloss', type=float, default=0.35); ap.add_argument('--views', default=''); ap.add_argument('--face', type=float, default=None, help='the skin\'s own tone'); ap.add_argument('--facesat', type=float, default=1.0); ap.add_argument('--leather', default='1,1,1')
a = ap.parse_args(); j = lambda s: os.path.join(a.outd, a.name + s)
for s in ('_rig.json', '_col.png', '_nrm.png'):
    k = j(s.replace('.', '_raw.'))
    if not os.path.exists(k) or os.path.getmtime(j(s)) > os.path.getmtime(k) + 1 and not os.path.exists(j('_done')): open(k, 'wb').write(open(j(s), 'rb').read())
R = json.load(open(j('_rig_raw.json'))); P = np.array(R['pos']); I = np.array(R['idx']).reshape(-1, 3); UV = np.array(R['uv']); NR = np.array(R['nrm']); Z = np.load(j('_hi.npz')); g = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1); B = g(np.concatenate([Z['V1'], Z['V2'], Z['V3']]).astype(float)); KD = np.concatenate([Z['kind1'], Z['kind2'], Z['kind3']]); bd = g(Z['V0'].astype(float)); tb, tc = cKDTree(B), cKDTree(bd[::2]); d1, i1 = tb.query(P); d0, _ = tc.query(P); bust = d1 < d0; kind = np.where(bust, KD[i1], -1); hair = kind >= 2
H = R['hosts']; si, sw = np.array(R['si']), np.array(R['sw']); W = np.zeros((len(P), len(H))); np.add.at(W, (np.repeat(np.arange(len(P)), 4), si.ravel()), sw.ravel()); z0, z1 = [float(x) for x in a.z.split(',')]; t = np.clip((P[:, 1] - z0) / (z1 - z0), 0, 1); t = t * t * (3 - 2 * t); iT, iN, iH = [H.index(x) for x in ('torsoIn', 'neck', 'head')]
W[hair] = 0; W[hair, iH] = t[hair]; W[hair, iT] = 1 - t[hair]
jaw = R['joints']['head'][1] + np.where(P[:, 2] > 0.02, -0.035, 0.03); ear = bust & (kind == 1) & (P[:, 1] > jaw); W[ear] = 0; W[ear, iH] = 1   # (the face, jaw and ears one with the skull)
# (what the A-pose's arms lent weight to beside themselves: the pouch by the hand, the breast and the side under the arm - drawn out to a cone and a flap when the arm rose)
J_ = {k_: np.array(v_) for k_, v_ in R['joints'].items()}; hipi = H.index('hips')
for s_, k_ in (('-1', 'R'), ('1', 'L')):
    def off(a_, b_, m_): t_ = np.clip(((P - a_) @ (b_ - a_)) / ((b_ - a_) @ (b_ - a_)), 0, m_); return np.linalg.norm(P - (a_ + t_[:, None] * (b_ - a_)), axis=1)
    d_ = off(J_['el' + k_], J_['hand' + k_], 1.4); f_ = (d_ > 0.088) & (np.abs(P[:, 0]) < np.abs(J_['wr' + k_][0]) - 0.06)
    for b_ in ('el', 'hand'): q_ = H.index(b_ + s_); mv = W[:, q_] * f_; W[:, q_] -= mv; lo_ = P[:, 1] < J_['hips'][1] + 0.1; W[:, hipi] += mv * lo_; W[:, iT] += mv * ~lo_
    d_ = off(J_['sh' + k_], J_['el' + k_], 1); ax_ = np.abs(P[:, 0]); g_ = np.clip((d_ - 0.07) / 0.04, 0, 1) * np.clip((np.abs(J_['sh' + k_][0]) + 0.0 - ax_) / 0.03, 0, 1); q_ = H.index('sh' + s_); mv = W[:, q_] * g_; W[:, q_] -= mv; W[:, iT] += mv; print('strays', k_, int((f_ & (d_ > 0)).sum()), int((mv > 0.1).sum()))
W /= np.maximum(W.sum(1, keepdims=True), 1e-9); o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w /= w.sum(1, keepdims=True); R['si'] = o.tolist(); R['sw'] = w.round(4).tolist()
low = hair & (P[:, 1] < z1 + 0.02); m = np.zeros(len(P), int); m[low] = 1 + np.round(254 * np.clip(d0[low] / 0.05, 0, 1)).astype(int); R['hair'] = m.tolist(); print('hair points', int(hair.sum()), 'over the clothes', int(low.sum()))
json.dump(R, open(j('_rig.json'), 'w'))
# the maps
C = np.asarray(Image.open(j('_col_raw.png')).convert('RGB')).astype(np.float32) / 255; M = np.asarray(Image.open(j('_nrm_raw.png')).convert('RGB')).astype(np.float32) / 127.5 - 1; S = C.shape[0]
own = np.full((S, S), -1, np.int32); TP = np.zeros((S, S, 3), np.float32); TN = np.zeros((S, S, 3), np.float32); uvp = UV * [S, -S] + [0, S]
for t_ in range(len(I)):
    p = uvp[I[t_]]; x0, y0 = np.floor(p.min(0)).astype(int); x1, y1 = np.ceil(p.max(0)).astype(int); xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1, S - 1) + 1), np.arange(max(y0, 0), min(y1, S - 1) + 1)); X, Y = xs + .5, ys + .5; (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    u = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d; v = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d; q = (u >= -.02) & (v >= -.02) & (u + v <= 1.02); own[ys[q], xs[q]] = t_; L3 = np.clip(np.stack([u[q], v[q], 1 - u[q] - v[q]], 1), 0, 1); L3 /= L3.sum(1, keepdims=True); TP[ys[q], xs[q]] = L3 @ P[I[t_]]; TN[ys[q], xs[q]] = L3 @ NR[I[t_]]
have = own >= 0; cen = P[I].mean(1); T = np.where(have, own, 0); py, px, pz = cen[T, 1], cen[T, 0], cen[T, 2]; kt = kind[I[:, 0]][T]; ny = NR[I[:, 0]][T]
face = have & (kt == 1) & (py > R['joints']['head'][1] - 0.02) & (np.abs(px) < 0.075); lin = C ** 2.2
if a.views:   # (the clothes painted again texel by texel from the pictures themselves, laid as paintglb.py laid them: the high model's points are two millimetres apart, the pictures' pixels under one)
    import pickle; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from paintglb import see, blend; VW = pickle.load(open(a.views, 'rb')); fr = np.load(j('_frame.npz')); md = have & (kt < 0); p_ = TP[md].astype(np.float64); n_ = TN[md].astype(np.float64); n_ /= np.maximum(np.linalg.norm(n_, axis=1), 1e-6)[:, None]; b_ = np.stack([p_[:, 0], -p_[:, 2], p_[:, 1]], 1) / fr['k'] + fr['og']; b_ = (b_ - fr['mid']) / fr['h']; q_ = np.stack([b_[:, 0], b_[:, 2], -b_[:, 1]], 1)
    KK, WW = [], []
    for R_ in VW['views']: k_, w_ = see(R_, q_, n_); KK.append(k_ * R_['gain']); WW.append(w_)
    WW = np.stack(WW, 1); pn, tot = blend(WW, np.stack(KK, 1), VW['sharp']); f_ = np.clip((tot - 0.08) / 0.42, 0, 1); f_ = (f_ * f_ * (3 - 2 * f_))[:, None]; lin[md] = lin[md] * (1 - f_) + pn * f_; print('texels from the pictures', round(float((f_ > 0.5).mean()), 3)); C = lin ** (1 / 2.2)
hand = have & (kt < 0) & (np.abs(px) > 0.30) & (py < R['joints']['wrR'][1] + 0.03); mx, mn = lin.max(2), lin.min(2)
if a.hands:   # (skin by its hue, not the cuffs)
    f = face & (np.abs(px) > 0.02) & (py < R['joints']['head'][1] + 0.10) & (py > R['joints']['head'][1] + 0.03) & (ny[..., 2] > 0.3); fm = np.median(lin[f], 0); s_ = C.max(2) > 0.3; sk = hand & s_ & (C[..., 0] > C[..., 1] * 1.08) & ((C[..., 0] - C[..., 2]) / np.maximum(C[..., 0], .01) < 0.62) & (py < R['joints']['wrR'][1] + 0.005); hm = np.median(lin[sk], 0); g_ = fm / hm * 0.92; print('hands', hm.round(3), 'face', fm.round(3), 'gain', g_.round(2)); k = N.gaussian_filter(sk.astype(np.float32), 2)[..., None]; lin = lin * (1 - k + k * g_)
if a.gloss:   # (the lamp's shine on the leather brought down: the game's own light makes it again)
    L = lin.mean(2); wt = N.gaussian_filter(have.astype(np.float32), 14); b = N.gaussian_filter(L * have, 14) / np.maximum(wt, 1e-3); c = have & (kt < 0) & ~hand; t2 = np.maximum(L / np.maximum(b, 1e-3) - 1.3, 0) * c; lin = lin / (1 + a.gloss * 2 * t2)[..., None]
lt = np.array([float(x) for x in a.leather.split(',')]); lea = have & (kt < 0) & ~hand & (lin[..., 0] > lin[..., 1] * 1.55); lw = N.gaussian_filter(lea.astype(np.float32), 1.5)[..., None]; lin = lin * (1 + (lt - 1) * lw)   # (the leather's red brought to the sheet's brown under the game's warm light)
if a.face: skm = have & ((kt == 1) | hand & (C[..., 0] > C[..., 1] * 1.08)); fw = N.gaussian_filter(skm.astype(np.float32), 1.5)[..., None]; Lf = lin.mean(2, keepdims=True); lin = lin * (1 - fw) + (Lf + (lin - Lf) * a.facesat) * (a.face / a.tone) * fw
Lm = lin.mean(2, keepdims=True); lin = Lm + (lin - Lm) * a.sat; ix = N.distance_transform_edt(~have, return_distances=False, return_indices=True); lin = lin[ix[0], ix[1]]; out = np.clip(lin * a.tone, 0, 1) ** (1 / 2.2); Image.fromarray((out * 255 + .5).astype(np.uint8)).save(j('_col.png'))
bad = M[..., 2] < 0.3; ok = (have & ~bad).astype(np.float32); gk = N.gaussian_filter(ok, 3); sm = np.stack([N.gaussian_filter(M[..., i] * ok, 3) for i in range(3)], -1) / np.maximum(gk, 1e-3)[..., None]; M = np.where((bad & (gk > 0.02))[..., None], sm, M); print('sideways normals', round(float((bad & have).mean()), 4))
L = C[ix[0], ix[1]].mean(2); L = N.gaussian_filter(L, 0.7); hp = L - N.gaussian_filter(L, 5); hp /= N.gaussian_filter(L, 9) + 0.06; gy, gx = np.gradient(hp); amt = np.where(face, a.facebump, np.where(kt == 1, 0.3 * a.bump, np.where(kt >= 2, 0.8 * a.bump, a.bump))) * (N.distance_transform_edt(have) > 2); amt = N.gaussian_filter(amt.astype(np.float32), 1.5)
if (~face).any(): M = np.where(face[..., None], np.concatenate([M[..., :2] * 0.55, M[..., 2:]], -1), M)   # (the picture carries the face's own shading)
M[..., 0] -= gx * amt; M[..., 1] += gy * amt; M /= np.maximum(np.linalg.norm(M, axis=2, keepdims=True), 1e-6); M = M[ix[0], ix[1]]; Image.fromarray(((M + 1) * 127.5).clip(0, 255).astype(np.uint8)).save(j('_nrm.png')); open(j('_done'), 'w').write('1')
