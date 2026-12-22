"""Depthcrawl AFK: after finish.py, before pack.py: python facefin.py outdir name place.json head_views.pkl [--tone 0.6 0.6 0.6] [--shade 0.8] [--mm 11]
The face, ears and neck painted again texel by texel from the head's own pictures (as elfhead.py laid them), front, three-quarter and side meeting in one soft line instead of the model's ragged
sheets; the picture's soft shading taken out of the colour (the game lights her again: lit twice she looked older and gaunt) with brows, eyes, lips, freckles and markings kept; the skin's
normals calmed. Hair that a picture shows before the skin is filled from the skin round it."""
import sys, os, json, pickle, argparse
import numpy as np
from PIL import Image
from scipy import ndimage as N
from scipy.spatial import cKDTree
ap = argparse.ArgumentParser(); [ap.add_argument(q) for q in ('outd', 'name', 'place', 'views')]; ap.add_argument('--tone', type=float, nargs=3, default=[0.6, 0.6, 0.6]); ap.add_argument('--shade', type=float, default=0.8); ap.add_argument('--mm', type=float, default=11); ap.add_argument('--nrad', type=float, default=11); ap.add_argument('--hue', type=float, default=0.55); ap.add_argument('--eye', type=float, default=1.1)
a = ap.parse_args(); j = lambda s: os.path.join(a.outd, a.name + s); R = json.load(open(j('_rig.json'))); PL = json.load(open(a.place)); VW = pickle.load(open(a.views, 'rb')); sm = lambda x, p, q: (lambda t: t * t * (3 - 2 * t))(np.clip((x - p) / (q - p), 0, 1))
P = np.array(R['pos']); I = np.array(R['idx']).reshape(-1, 3); UV = np.array(R['uv']); NR = np.array(R['nrm']); Z = np.load(j('_hi.npz')); g = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1); B = g(np.concatenate([Z['V1'], Z['V2'], Z['V3']]).astype(float)); KD = np.concatenate([Z['kind1'], Z['kind2'], Z['kind3']]); bd = g(Z['V0'].astype(float)); d1, i1 = cKDTree(B).query(P); d0, _ = cKDTree(bd[::2]).query(P); kind = np.where(d1 < d0, KD[i1], -1)
jy = R['joints']['head'][1]; skinv = kind == 1; Up = (np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1) - np.array(PL['d'])) / PL['s']; wn = (kind == 2) & (np.abs(Up[:, 0]) < 0.121) & (Up[:, 2] > 0.5) & (Up[:, 2] < 0.735) & (Up[:, 1] < -0.13); skinv |= wn; print('bits of lash and brow taken as skin', int(wn.sum()))
# the skin's normals calmed (a gaussian over the points round each, ears less)
ear = np.abs(P[:, 0]) > 0.078; vs = np.where(skinv)[0]; T_ = cKDTree(P[vs]); s_ = a.nrad / 1000; old = NR.copy(); d, i = T_.query(P[vs], k=60, distance_upper_bound=3 * s_); w = np.where(np.isfinite(d), np.exp(-d ** 2 / (2 * s_ ** 2)), 0); nn = np.concatenate([NR[vs], np.zeros((1, 3))])[i]; w = w * ((nn * NR[vs][:, None]).sum(2) > 0.1); n2 = (nn * w[..., None]).sum(1); n2 /= np.maximum(np.linalg.norm(n2, axis=1), 1e-6)[:, None]; f_ = np.where(ear[vs], 0.35, 0.9)[:, None]; n2 = NR[vs] * (1 - f_) + n2 * f_; NR[vs] = n2 / np.maximum(np.linalg.norm(n2, axis=1), 1e-6)[:, None]
if PL.get('down'): q9 = skinv & (P[:, 1] < PL['down'][0]) & (np.abs(P[:, 0]) < 0.08); P[q9, 2] -= 0.012 * sm(PL['down'][0] - P[q9, 1], 0.005, 0.03); R['pos'] = P.round(5).tolist()   # (the neck's drawn-down foot well behind the shirt)
R['nrm'] = NR.round(4).tolist(); tn = np.array(R['tan']); t3 = tn[:, :3] - (tn[:, :3] * NR).sum(1)[:, None] * NR; tn[:, :3] = t3 / np.maximum(np.linalg.norm(t3, axis=1), 1e-6)[:, None]; R['tan'] = tn.round(4).tolist()
# the texels of the skin
C = np.asarray(Image.open(j('_col.png')).convert('RGB')).astype(np.float32) / 255; S = C.shape[0]; own = np.full((S, S), -1, np.int32); TP = np.zeros((S, S, 3), np.float32); TN = np.zeros((S, S, 3), np.float32); uvp = UV * [S, -S] + [0, S]
for t_ in np.where(skinv[I].sum(1) >= 2)[0]:
    p = uvp[I[t_]]; x0, y0 = np.floor(p.min(0)).astype(int); x1, y1 = np.ceil(p.max(0)).astype(int); xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1, S - 1) + 1), np.arange(max(y0, 0), min(y1, S - 1) + 1)); X, Y = xs + .5, ys + .5; (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    u = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d; v = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d; q = (u >= -.03) & (v >= -.03) & (u + v <= 1.03); own[ys[q], xs[q]] = t_; L3 = np.clip(np.stack([u[q], v[q], 1 - u[q] - v[q]], 1), 0, 1); L3 /= L3.sum(1, keepdims=True); TP[ys[q], xs[q]] = L3 @ P[I[t_]]; TN[ys[q], xs[q]] = L3 @ NR[I[t_]]
M = own >= 0; p = TP[M].astype(float); n = TN[M].astype(float); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-6)[:, None]; now = C[M] ** 2.2
bl = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1); U = (bl(p) - np.array(PL['d'])) / PL['s']; un = bl(n)
if PL.get('neck'):   # (place.py drew the neck in: back to the picture's own)
    A_ = PL['axis']; z_ = bl(p)[:, 2]; f = np.interp(z_, [q[0] for q in PL['neck']], [q[1] for q in PL['neck']]); yc = np.interp(z_, [A_[1], A_[3]], [A_[0], A_[2]]); U[:, 0] = (p[:, 0] / f - PL['d'][0]) / PL['s']; U[:, 1] = (yc + (bl(p)[:, 1] - yc) / f - PL['d'][1]) / PL['s']
if PL.get('down'): z0_, f_ = PL['down']; zz = bl(p)[:, 2]; U[:, 2] = np.where(zz < z0_, (z0_ - (z0_ - zz) / f_ - PL['d'][2]) / PL['s'], U[:, 2])
turn = lambda X, t: np.stack([X[:, 0] * np.cos(t) - X[:, 1] * np.sin(t), X[:, 0] * np.sin(t) + X[:, 1] * np.cos(t), X[:, 2]], 1)
PIC = {}
def picture(k):   # one picture, its skin's soft light brought even by itself (so that the three meet without a step): light by --shade, its drift of hue by --hue
    if k in PIC: return PIC[k]
    r = VW[k]; im = (np.asarray(Image.open(r['pic']).convert('RGB')).astype(float) / 255) ** 2.2; im = np.stack([N.gaussian_filter(im[..., c], 0.8) for c in range(3)], -1); s = im ** (1 / 2.2); mx, mn = s.max(2), s.min(2); r_, g_, b_ = s[..., 0], s[..., 1], s[..., 2]; sk = (mx > 0.42) & (r_ > g_ * 1.05) & (g_ > b_ * 1.0) & (mx - mn < 0.45 * mx) & (mx - mn > 0.07)
    if k == 'f': fy = (np.mgrid[0:sk.shape[0], 0:sk.shape[1]] + .5) / r['q']; X_ = (fy[1] - r['tx']) / r['k']; Z_ = (r['ty'] - fy[0]) / r['k']; lipeye = (np.abs(X_) < 0.1) & (Z_ > 0.622) & (Z_ < 0.70) | (np.abs(X_) < 0.06) & (Z_ > 0.485) & (Z_ < 0.53) | (np.abs(X_) < 0.03) & (Z_ > 0.565) & (Z_ < 0.59)
    else: lipeye = np.zeros(sk.shape, bool)
    sk = N.binary_opening(sk, iterations=2); lb, n_ = N.label(sk); sz = N.sum(sk, lb, range(1, n_ + 1)); sk = np.isin(lb, 1 + np.where(sz > 0.02 * sz.max())[0]); cl = N.binary_erosion(sk, iterations=10) & ~lipeye; mark = (mx > 0.42) & (g_ > b_ * 1.12) & (r_ > g_ * 0.93) & (r_ < g_ * 1.12); sk = N.binary_closing(sk | mark & N.binary_dilation(sk, iterations=8), iterations=2); wd = cl.astype(float); sg = a.mm / 1000 / PL['s'] * r['k'] * r['q']; lo = np.zeros_like(im); den = N.gaussian_filter(wd, sg) + 1e-3 * N.gaussian_filter(wd, sg * 4) + 1e-9
    for c in range(3): lo[..., c] = np.exp((N.gaussian_filter(np.log(im[..., c] + 1e-3) * wd, sg) + 1e-3 * N.gaussian_filter(np.log(im[..., c] + 1e-3) * wd, sg * 4)) / den)
    ref = np.percentile(im[cl], 62, axis=0) if k != 'f' else np.array([np.percentile(im[cl][:, c], 62) for c in range(3)]); Ll, Lr = lo.mean(2), ref.mean(); gL = np.clip((Lr / Ll) ** a.shade, 0.75, 1.9); gC = ((ref / Lr) / (lo / Ll[..., None])) ** a.hue; far = np.clip(N.gaussian_filter(wd, sg * 1.5) / 0.05, 0, 1)[..., None]; im = im * (1 + (gL[..., None] * gC - 1) * far)
    # (what still shines over the skin's own light is the studio's: held down to it, its hue half way to the skin's)
    Li = im.mean(2); over = np.clip(Li / ref.mean() / 1.06, 1, None); eyes = N.gaussian_filter((lipeye & (np.mgrid[0:sk.shape[0], 0:sk.shape[1]][0] < sk.shape[0] * 0.8)).astype(float), 6) if k == 'f' else np.zeros(sk.shape); t_ = ((1 - 1 / over ** 0.8) * (1 - eyes))[..., None]; im = im * (1 - t_); hs = np.clip((over - 1) / 0.25, 0, 1)[..., None] * 0.6 * (1 - eyes[..., None]); im = im * (1 - hs) + ref / ref.mean() * im.mean(2, keepdims=True) * hs
    if k != 'f': im = im * (picture('f')[2] / ref); ref = picture('f')[2]
    keep = N.gaussian_filter(N.binary_erosion(sk, iterations=4).astype(float), 2)
    if k != 'f': q_ = N.gaussian_filter(N.binary_erosion(sk, iterations=9).astype(float), 3)[..., None]; im = im * q_ + ref * (1 - q_)   # (brows, eyes and locks only ever from the front: a second brow's end lay beside the first)
    PIC[k] = (im, keep, ref); return PIC[k]
def look(k, flip):
    r = VW[k]; m = np.array([-1.0 if flip else 1.0, 1, 1]); t = np.radians(r['a']); X, Nn = turn(U * m, t), turn(un * m, t); im, keep, _ = picture(k); u, v = X[:, 0] * r['k'] + r['tx'], r['ty'] - X[:, 2] * r['k']; dx, dy = [N.map_coordinates(r[c], [v, u], order=1, mode='nearest') for c in ('dx', 'dy')]; at = [(v + dy + .5) * r['q'] - .5, (u + dx + .5) * r['q'] - .5]
    K = np.stack([N.map_coordinates(im[..., c], at, order=1, mode='nearest') for c in range(3)], 1); return K, -Nn[:, 1], N.map_coordinates(keep, at, order=1), X
Kf, nf, sf, _ = look('f', False); z = U[:, 2]; ax_ = np.abs(U[:, 0]); feat = (ax_ < np.where(z > 0.6, 0.124, 0.108)) & (z > 0.47) & (z < 0.80) & (un[:, 1] < -0.2)   # (brows, eyes, nostrils, lips: what is dark there is hers)
wf = sm(nf, 0.42, 0.66) * np.where(feat, 1, sf); wf = np.maximum(wf, sm(ax_, 0.122, 0.112) * (z > 0.47) * (z < 0.8) * (U[:, 1] < -0.12)); wf = np.maximum(wf, sm(ax_, 0.06, 0.045) * (z > 0.4) * (z < 0.5) * (U[:, 1] < -0.12)); Kn, Wn = [Kf], [wf]
for k, lo, hi, cap in (('q', 0.45, 0.75, 1.0), ('s', 0.35, 0.7, 1.0)):
    for fl in (False, True):
        K, nk, sk, _ = look(k, fl); side = sm(-U[:, 0] if VW[k]['a'] > 0 else U[:, 0], -0.01, 0.03); side = side if not fl else sm(U[:, 0] if VW[k]['a'] > 0 else -U[:, 0], -0.01, 0.03); w = sm(nk, lo, hi) * sk * side * (1 - sm(nf, 0.42, 0.66)) * cap; b = (wf > 0.5) & (sk > 0.8) & (nk > 0.3) & (side > 0.5)
        if b.sum() > 300: gn = np.clip(np.median(Kf[b], 0) / np.median(K[b], 0), 0.6, 1.4); K = K * gn; print(k, fl, 'texels', int((w > 0.5).sum()), 'gain', gn.round(2))
        Kn.append(K); Wn.append(w)
Wn = np.stack(Wn, 1); W3 = Wn ** 2; tot = Wn.max(1); pn = (np.stack(Kn, 1) * W3[..., None]).sum(1) / np.maximum(W3.sum(1), 1e-9)[:, None]
rng = np.random.default_rng(0); good = np.where((tot > 0.7) & (pn.mean(1) > 0.6 * picture('f')[2].mean()))[0]; gs = rng.choice(good, min(40000, len(good)), replace=False); rest = np.where(tot < 0.7)[0]; d, i = cKDTree(np.c_[p[gs], n[gs] * 0.02]).query(np.c_[p[rest], n[rest] * 0.02], k=40); w = 1 / (d + 0.004) ** 2; w /= w.sum(1, keepdims=True); fill = (pn[gs][i] * w[..., None]).sum(1); f = sm(tot[rest], 0.1, 0.7)[:, None]; pn[rest] = pn[rest] * f + fill * (1 - f); print('skin', len(p), 'from pictures', round(float((tot > 0.7).mean()), 3))
ref = picture('f')[2]; out = pn
# (her right cheek's leaf marking, which a lock covers in the front picture, from the three-quarter one; plain skin for the torn bits past her left brow)
def stamp(k, box):   # what is drawn on the skin inside a box of a picture (x0 y0 x1 y1, its pixels), as a ratio to the skin round it
    r = VW[k]; im = (np.asarray(Image.open(r['pic']).convert('RGB')).astype(float) / 255) ** 2.2; x0, y0, x1, y1 = box; bg = im[..., 2] / np.maximum(im[..., 1], 1e-3); b0 = N.median_filter(bg[y0 - 60:y1 + 60, x0 - 60:x1 + 60], 61); m = np.zeros(bg.shape); m[y0 - 60:y1 + 60, x0 - 60:x1 + 60] = sm(bg[y0 - 60:y1 + 60, x0 - 60:x1 + 60] / b0, 0.90, 0.80); yy, xx = np.mgrid[0:bg.shape[0], 0:bg.shape[1]]; m *= np.clip(np.minimum.reduce([xx - x0, x1 - xx, yy - y0, y1 - yy]) / 6, 0, 1); hole = 1 - N.grey_dilation(m, 9); w = N.gaussian_filter(hole, 14) + 1e-6; loc = np.stack([N.gaussian_filter(im[..., c] * hole, 14) / w for c in range(3)], -1); rt = 1 + (im / np.maximum(loc, 1e-3) - 1) * m[..., None]
    X = turn(U, np.radians(r['a'])); u, v = X[:, 0] * r['k'] + r['tx'], r['ty'] - X[:, 2] * r['k']; dx, dy = [N.map_coordinates(r[c], [v, u], order=1, mode='nearest') for c in ('dx', 'dy')]; at = [(v + dy + .5) * r['q'] - .5, (u + dx + .5) * r['q'] - .5]; return np.stack([N.map_coordinates(rt[..., c], at, order=1, mode='nearest') for c in range(3)], 1)
on = ((U[:, 0] < -0.06) & (U[:, 1] < -0.06) & (z > 0.55) & (z < 0.72))[:, None]; out = out * np.where(on, stamp('q', (553, 893, 714, 1054)), 1)
bw = (U[:, 0] > 0) * sm(ax_, 0.121, 0.126) * sm(ax_, 0.16, 0.15) * sm(z, 0.69, 0.70) * sm(z, 0.775, 0.76) * (U[:, 1] < -0.08); out = out * (1 - bw[:, None]) + ref * bw[:, None]
# (the hairline and the ears keep what finish.py painted, brought to the new skin's light)
sn = now ** (1 / 2.2); skn = (sn[:, 0] > sn[:, 1] * 1.05); o0 = np.median(now[(tot > 0.8) & (un[:, 1] < -0.5) & (z > 0.45) & skn], 0); nw = now / o0 * ref; dark = sm(now.mean(1) / o0.mean(), 0.62, 0.38); hl = dark * np.maximum(sm(z, 0.77, 0.80), sm(ax_, 0.140, 0.150)); er = sm(ax_, 0.128, 0.142) * (z > 0.5) * sm(U[:, 1], -0.088, -0.066); h_ = np.maximum(hl, er)[:, None]; out = out * (1 - h_) + nw * h_
# (the throat: the picture there is the green collar's edge and its shadow, drawn down the bare neck as dark lines: her skin's own tone instead, a little deeper than the face)
nk = sm(z, 0.50, 0.46) * sm(U[:, 1], -0.15, -0.125) + sm(z, 0.405, 0.385); nk = np.clip(nk, 0, 1) * (1 - hl); out = out * (1 - nk[:, None]) + ref * np.array([0.93, 0.90, 0.88]) * nk[:, None]
eye = sm(ax_, 0.025, 0.035) * sm(ax_, 0.098, 0.088) * sm(z, 0.632, 0.644) * sm(z, 0.676, 0.664) * (un[:, 1] < -0.3); out = out * (1 + (a.eye - 1) * eye)[:, None]
print('skin colour of the picture', (ref ** (1 / 2.2) * 255).round(), 'in the game', ((ref * np.array(a.tone)) ** (1 / 2.2) * 255).round())
out = np.clip(out * np.array(a.tone), 0, 1) ** (1 / 2.2); C[M] = out; ix = N.distance_transform_edt(~M, return_distances=False, return_indices=True); dist = N.distance_transform_edt(~M); R0 = np.array(Image.open(j('_col.png')).convert('RGB'))
full = np.full((S, S), False)
for t_ in np.where(skinv[I].sum(1) < 2)[0]: q = uvp[I[t_]]; x0, y0 = np.floor(q.min(0)).astype(int); x1, y1 = np.ceil(q.max(0)).astype(int); full[max(y0, 0):y1 + 1, max(x0, 0):x1 + 1] = True
e = (dist > 0) & (dist < 6) & ~full; C[e] = C[ix[0], ix[1]][e]; Image.fromarray((C * 255 + .5).clip(0, 255).astype(np.uint8)).save(j('_col.png'))
Mn = np.asarray(Image.open(j('_nrm.png')).convert('RGB')).astype(np.float32) / 127.5 - 1; k_ = np.zeros((S, S), np.float32); k_[M] = np.where(np.abs(p[:, 0]) > 0.078, 0.5, 0.12) if False else np.where(ax_ > 0.17, 0.5, 0.12)
if Mn.shape[0] != S: k_ = np.asarray(Image.fromarray(k_).resize(Mn.shape[:2], Image.BILINEAR)); M = np.asarray(Image.fromarray(M).resize(Mn.shape[:2]))
Mn = np.where(M[..., None], np.stack([Mn[..., 0] * k_, Mn[..., 1] * k_, np.maximum(Mn[..., 2], 0.4)], -1), Mn); Mn /= np.maximum(np.linalg.norm(Mn, axis=2, keepdims=True), 1e-6); Image.fromarray(((Mn + 1) * 127.5).clip(0, 255).astype(np.uint8)).save(j('_nrm.png')); json.dump(R, open(j('_rig.json'), 'w'))
