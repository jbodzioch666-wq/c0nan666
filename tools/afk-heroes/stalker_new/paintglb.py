"""Depthcrawl AFK: a TRELLIS model painted from pictures of it, point by point, before anything is made smaller.
python paintglb.py raw.glb out.glb views.json [check.jpg]
views.json {yaw: degrees that turn the model's face to +Z, rows..., views [{pic, mask (white = figure; "auto": off its backdrop), yaw (degrees the figure is turned in that picture: 0 its
front, 45 its right shoulder nearer .., 180 its back; side: 90 = its right side seen), flip (the picture mirrored), w weight, lo hi (how squarely a point must
face it), box [x0 x1 y0 y1 (model heights, 0 foot 1 top) x z limits..], field smooth factor, colour (how much colours lead the field), k (a first guess)}], own (the share kept of the
model's own colour where a picture paints)}.
Each picture is laid on the model by its silhouette (scale and place), then by a smooth field of small shifts led by silhouette and colours
(register.py's demons); every point takes the pictures that see it squarely; what none sees keeps the model's own colour brought to the painted
colours near it. The colour goes back linear into COLOR_0."""
import sys, os, json, struct
import numpy as np
from PIL import Image
from scipy import ndimage as N
from scipy.spatial import cKDTree
H_ = os.path.dirname(os.path.abspath(__file__)); src = open(os.path.join(H_, '..', 'register.py')).read(); g = {'np': np, 'ndimage': N}; exec(src[src.index('def demons'):src.index('SP = os.path.join')], g); demons = g['demons']
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - 0.055); smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def read(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); off = 28 + n; pr = J['meshes'][0]['primitives'][0]
    def acc(i):
        a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[a['componentType']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; o = off + v.get('byteOffset', 0) + a.get('byteOffset', 0)
        x = np.frombuffer(b, t, a['count'] * c, o).reshape(-1, c); return (x / np.iinfo(t).max if a.get('normalized') else x), (o, t, c)
    P, _ = acc(pr['attributes']['POSITION']); C, ci = acc(pr['attributes']['COLOR_0']); F, _ = acc(pr['indices']); return bytearray(b), P.astype(float), C.astype(float), F.reshape(-1, 3).astype(np.int64), ci
def turn(P, deg): a = np.radians(deg); c, s = np.cos(a), np.sin(a); return np.stack([c * P[:, 0] + s * P[:, 2], P[:, 1], -s * P[:, 0] + c * P[:, 2]], 1)
def automask(a):
    h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w]; y = y / h - .5; x = x / w - .5; e = np.zeros((h, w), bool); q = max(4, w // 40); e[:q] = e[:, :q] = e[:, -q:] = True; B = lambda y, x: np.stack([np.ones_like(x), x, y, x * x, y * y, x * y], -1); c = np.linalg.lstsq(B(y[e], x[e])[::7], a[e][::7], rcond=None)[0]
    m = np.abs(a - B(y, x) @ c).max(2) > 0.075; m = N.binary_opening(m); l, n = N.label(m); s = N.sum(m, l, range(1, n + 1)); return np.isin(l, 1 + np.where(s > 0.02 * s.max())[0])
def see(R, P, Nn):
    """One laid picture (R: what main() keeps of it) at any points of the model (its own frame: heights, the middle at 0): colours and weights."""
    v, k, tx, ty, Q = R['v'], R['k'], R['tx'], R['ty'], R['Q']; a, m, zb, x0, y0 = R['a'], R['m'], R['zb'], R['x0'], R['y0']; B, Bn = turn(P, v['yaw']), turn(Nn, v['yaw']); u, z = B[:, 0] * k + tx, ty - B[:, 1] * k; fx, fy = [N.map_coordinates(q, [z, u], order=1, mode='nearest') for q in (R['dx'], R['dy'])]; U, Z = (u + fx + .5) / Q - .5, (z + fy + .5) / Q - .5
    K = lin(np.stack([N.map_coordinates(a[..., c], [Z, U], order=1, mode='nearest') for c in range(3)], 1)); inn = N.map_coordinates(R['dt'], [Z, U], order=1) * Q / k; G = 900; at = [(B[:, 1] - y0) * G, (B[:, 0] - x0) * G]
    near = N.map_coordinates(zb, at, order=0, mode='nearest'); e = N.map_coordinates(R['ed'], at, order=0, mode='nearest'); w_ = (1 - smooth(near - B[:, 2], 0.004, 0.012)) * (1 - 0.9 * smooth(e - B[:, 2], 0.02, 0.04)) * smooth(Bn[:, 2], v.get('lo', 0.15), v.get('hi', 0.6)) * smooth(inn, 0.0015 * v.get('edge', 1), 0.006 * v.get('edge', 1)) * v.get('w', 1.0); yh = P[:, 1] + 0.5
    if 'range' in v: r_ = v['range']; w_ = w_ * smooth(yh, r_[0] - 0.02, r_[0] + 0.02) * (1 - smooth(yh, r_[1] - 0.02, r_[1] + 0.02))
    for b in v.get('less', []):   # ([|x|0 |x|1 y0 y1 z0 z1 factor] in heights, the model's own frame, y from the foot)
        q = (np.abs(P[:, 0]) >= b[0]) & (np.abs(P[:, 0]) <= b[1]) & (yh >= b[2]) & (yh <= b[3]) & (P[:, 2] >= b[4]) & (P[:, 2] <= b[5]); w_ = np.where(q, w_ * b[6], w_)
    return K, w_
def blend(W, K, sharp): W2 = W ** sharp; return (K * W2[..., None]).sum(1) / np.maximum(W2.sum(1), 1e-9)[:, None], W.max(1)
if __name__ == '__main__':
    buf, P, C, F, (co, ct, cc) = read(sys.argv[1]); J = json.load(open(sys.argv[3])); P = turn(P, J.get('yaw', 0)); P -= (P.min(0) + P.max(0)) / 2; HT = np.ptp(P[:, 1]); P /= HT; own = C[:, :3].copy()
    f = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); Nn = np.zeros_like(P); [np.add.at(Nn, F[:, k], f) for k in range(3)]; Nn /= np.maximum(np.linalg.norm(Nn, axis=1), 1e-12)[:, None]
    if (P * Nn).sum(1).mean() < 0: Nn = -Nn
    W = np.zeros((len(P), len(J['views']))); K = np.zeros((len(P), len(J['views']), 3)); chk = []; RS = []; rng = np.random.default_rng(0)
    # (points between the points, so a splat has no holes)
    fa = np.linalg.norm(f, axis=1); fi = rng.choice(len(F), 1500000, p=fa / fa.sum()); r = rng.random((len(fi), 2)); r = np.where(r.sum(1)[:, None] > 1, 1 - r, r); D = P[F[fi, 0]] * (1 - r.sum(1))[:, None] + P[F[fi, 1]] * r[:, :1] + P[F[fi, 2]] * r[:, 1:]; DC = own[F[fi]].mean(1); DN = Nn[F[fi]].mean(1)
    for vi, v in enumerate(J['views']):
        im = Image.open(v['pic']).convert('RGB'); a = np.asarray(im).astype(np.float32) / 255; m = automask(a) if v.get('mask', 'auto') == 'auto' else np.asarray(Image.open(v['mask']).convert('L').resize(im.size)) > 110
        if v.get('flip'): a, m = a[:, ::-1], m[:, ::-1]
        h0, w0 = m.shape; Q = 640 / max(h0, w0); w, h = round(w0 * Q), round(h0 * Q); sm = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)).astype(np.float32) / 255; mm = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)) > 127
        A, An = turn(D, v['yaw']), turn(DN, v['yaw']); y0, y1 = v.get('y', [0, 1]); y0 -= 0.5; y1 -= 0.5; keep = (D[:, 1] >= y0) & (D[:, 1] <= y1)
        def ras(k, tx, ty, colour=False):
            u, z = np.round(A[:, 0] * k + tx).astype(int), np.round(ty - A[:, 1] * k).astype(int); ok = keep & (u >= 0) & (u < w) & (z >= 0) & (z < h); s = np.zeros((h, w), bool); s[z[ok], u[ok]] = True; s = N.binary_closing(s, iterations=2)
            if not colour: return s
            i = np.where(ok)[0]; i = i[np.argsort(A[i, 2])]; zb = np.full((h, w), -9.0); c = np.zeros((h, w, 3)); c[z[i], u[i]] = DC[i]; zb[z[i], u[i]] = A[i, 2]; zz = N.grey_closing(N.maximum_filter(zb, 3), 3); hole = zb < zz - 0.03; c[hole] = 0; ix = N.distance_transform_edt(hole | (zb < -8), return_distances=False, return_indices=True); return s, np.where(s[..., None], srgb(c[ix[0], ix[1]]), 0)
        yb = lambda m: np.where(m.any(1))[0][[0, -1]]; xb = lambda m: np.where(m.any(0))[0][[0, -1]]
        # the picture's rows compared: between the top of its figure and (when the picture cuts the figure) its lower edge
        my = yb(mm); mx = xb(mm); xx = A[keep, 0]; k0 = v.get('k', 0) * Q or (my[1] - my[0]) / (y1 - y0); tx0 = v['at'][0] * Q if 'at' in v else mx.mean() - (xx.min() + xx.max()) / 2 * k0; ty0 = v['at'][1] * Q if 'at' in v else my[0] + y1 * k0
        cut = np.ones((h, w), bool); cut[: max(0, my[0] - 40)] = False
        def iou(q): s = ras(*q); e = cut.copy(); lo = int(q[2] - y0 * q[0]); e[max(0, min(h, lo - 2)):] = False; return (s & mm & e).sum() / max(1, ((s | mm) & e).sum())
        best = (k0, tx0, ty0); bi = iou(best); i0 = bi; st = [k0 * 0.05, 12, 12]
        for _ in range(50):
            imp = False
            for q in range(3):
                for sg in (-1, 1): t = list(best); t[q] += sg * st[q]; e = iou(t); (bi, best, imp) = (e, tuple(t), True) if e > bi + 1e-5 else (bi, best, imp)
            if not imp:
                st = [x * 0.5 for x in st]
                if st[1] < 0.3: break
        k, tx, ty = best; s, rc = ras(k, tx, ty, True); lo = int(ty - y0 * k); mm2 = mm.copy(); mm2[max(0, min(h, lo)):] = False; D0 = None
        if v.get('lm'):   # ([[x, y of the model (this view: across, up, heights)], [u, v picture pixels]] ...)
            A_ = np.array([[x * k + tx, ty - y * k] for (x, y), _ in v['lm']]); B_ = np.array([[(w0 - 1 - u if v.get('flip') else u) * Q, z * Q] for _, (u, z) in v['lm']]); n = len(A_); r2 = lambda X, Y: np.sqrt(((X[:, None] - Y[None]) ** 2).sum(2) + 1); M = np.block([[r2(A_, A_) + 0.5 * np.eye(n), np.ones((n, 1))], [np.ones((1, n)), np.zeros((1, 1))]]); wt = np.linalg.solve(M, np.r_[B_ - A_, np.zeros((1, 2))]); yy, xx_ = np.mgrid[0:h, 0:w].astype(float); fl = (r2(np.c_[xx_.ravel(), yy.ravel()], A_) @ wt[:-1] + wt[-1]); D0 = tuple(fl[:, c].reshape(h, w) for c in (0, 1))
        fs = v.get('field', 1.0); lv = ((8, 60, 6 * fs), (4, 60, 7 * fs), (2, 50, 8 * fs), (1, 25, 9 * fs)) if not D0 else ((4, 40, 8 * fs), (2, 50, 9 * fs), (1, 25, 10 * fs)); dx, dy = demons(rc, sm.astype(np.float64), s, mm2, v.get('colour', 0.8), D0, lv)
        yy, xx_ = np.mgrid[0:h, 0:w].astype(float); wa = np.stack([N.map_coordinates(sm[..., c], [yy + dy, xx_ + dx], order=1) for c in range(3)], -1); wm = N.map_coordinates(mm2.astype(float), [yy + dy, xx_ + dx], order=1) > .5; print(os.path.basename(v['pic']), 'yaw', v['yaw'], 'iou %.3f -> %.3f -> %.3f' % (i0, bi, (wm & s).sum() / (wm | s).sum()), 'k %.0f at %.0f %.0f' % (k / Q, tx / Q, ty / Q), 'shift max %.0f px' % (np.hypot(dx, dy)[s].max() / Q)); wa[s ^ N.binary_erosion(s)] = [1, 0, 1]; chk.append(np.concatenate([sm, wa, np.clip(rc, 0, 1)], 1))
        # every point
        G = 900; gu, gz = A[:, 0] - A[:, 0].min(), A[:, 1] - A[:, 1].min(); zb = np.full((int(gz.max() * G) + 3, int(gu.max() * G) + 3), -9.0); np.maximum.at(zb, ((gz * G).astype(int), (gu * G).astype(int)), A[:, 2]); zb = N.grey_closing(zb, 3); zb = N.minimum_filter(N.maximum_filter(zb, 3), 3)
        R = dict(v=v, k=k, tx=tx, ty=ty, Q=Q, dx=dx, dy=dy, a=a, m=m, zb=zb, x0=A[:, 0].min(), y0=A[:, 1].min(), dt=N.distance_transform_edt(m).astype(np.float32), ed=N.maximum_filter(zb, 7), gain=np.ones(3)); RS.append(R); K[:, vi], W[:, vi] = see(R, P, Nn)
    # the pictures' light together: each one's gain against the first where both see
    for i in range(1, len(J['views'])):
        q = np.minimum(W[:, 0], W[:, i]) > 0.15
        if J['views'][i].get('gain'): RS[i]['gain'] = np.array(J['views'][i]['gain']); K[:, i] *= RS[i]['gain']
        elif q.sum() > 500 and J.get('match', 1): gn = np.exp(np.median(np.log(K[q, 0] + .01) - np.log(K[q, i] + .01), 0) * J.get('match', 1)); gn = np.clip(gn, .7, 1.4); print('gain', i, gn.round(2)); RS[i]['gain'] = gn; K[:, i] *= gn
    pn, tot = blend(W, K, J.get('sharp', 3)); import pickle; pickle.dump(dict(views=RS, sharp=J.get('sharp', 3)), open(os.path.splitext(sys.argv[2])[0] + '_views.pkl', 'wb')); good = tot > 0.35; ratio = np.log(pn + 0.008) - np.log(own + 0.008); gi = np.where(good)[0]; gs = gi[:: max(1, len(gi) // 60000)]; tr = cKDTree(np.c_[P[gs], srgb(own[gs]) * 0.25]); rest = np.where(tot < 0.9)[0]; d, i = tr.query(np.c_[P[rest], srgb(own[rest]) * 0.25], k=24); w = 1 / (d + 0.004) ** 2; w /= w.sum(1, keepdims=True); cn = (pn[gs][i] * w[..., None]).sum(1); lo_ = (own[gs][i].mean(2) * w).sum(1); fill = own.copy(); fill[rest] = cn * np.clip((own[rest].mean(1) + 0.01) / (lo_ + 0.01), 0.5, 1.5)[:, None]; f = smooth(tot, 0.08, 0.5)[:, None]; out = np.clip(pn * f + fill * (1 - f), 0, 1); print('painted', round(float(good.mean()), 3), 'by', [round(float((W[:, i] > 0.35).mean()), 3) for i in range(W.shape[1])])
    X = np.frombuffer(bytes(buf), ct, len(P) * cc, co).reshape(-1, cc).copy(); X[:, :3] = out if ct == np.float32 else np.round(out * np.iinfo(ct).max).astype(ct); buf[co:co + X.nbytes] = X.tobytes(); open(sys.argv[2], 'wb').write(buf)
    if len(sys.argv) > 4: wd = max(c.shape[1] for c in chk); Image.fromarray((np.clip(np.concatenate([np.pad(c, ((0, 0), (0, wd - c.shape[1]), (0, 0))) for c in chk], 0), 0, 1) * 255).astype(np.uint8)).save(sys.argv[4])
