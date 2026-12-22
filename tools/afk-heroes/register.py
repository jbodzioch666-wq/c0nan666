"""Depthcrawl AFK heroes: the pictures laid onto the model exactly (after stage 1 and fit.py, before stage 2).
python register.py outdir name front.png [back.png]   (beside each x.png its cut-out xm.png: matte.py)
The front picture (the one the model was made from, or a sharper copy of it) and a picture of the same figure from behind are first
fitted as a whole (fit.py's numbers for the front; the same search on the silhouette for the back, mirrored), then a smooth field of
small shifts (demons on the silhouettes and the model's own colours) moves each part of the picture onto the model: the hands, the
hem, the ears. Writes <name>_front.npz and <name>_back.npz {k, tx, ty, W, H, fx, fy (shifts in picture pixels on a grid of Q-pixel
cells), Q, mask (bit-packed? no: uint8 at Q)} and <name>_regF.png / _regB.png to check: the model's colours over the picture."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage
outd, name, front = sys.argv[1:4]; back = sys.argv[4] if len(sys.argv) > 4 else None
side = sys.argv[5:11] if len(sys.argv) > 5 else None   # (side.png zc k tx ty [ymax]: a picture of the head in profile, looking left; zc the height it is used above; a first guess of its scale and place)
D = np.load(os.path.join(outd, name + '_C.npz')); V, C = D['V'], D['C']   # (points and linear colours, stage1.py)
fit = json.load(open(os.path.join(outd, name + '_fit.json')))
s2 = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, 1) ** (1 / 2.4) - 0.055)
def load(p, w):
    im = Image.open(p).convert('RGB'); return np.asarray(im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)).astype(np.float64) / 255, im.size
def figmask(path, w, h):   # the figure cut out (matte.py), by the picture: x.png -> xm.png
    m = np.asarray(Image.open(os.path.splitext(path)[0] + 'm.png').convert('L').resize((w, h), Image.LANCZOS)) > 127
    lab, n = ndimage.label(m); sz = ndimage.sum(m, lab, range(1, n + 1)); return np.isin(lab, 1 + np.where(sz >= 0.03 * sz.max())[0])
def splat(k, tx, ty, W, H, sgn, V=V, C=C, RAD=2):   # the model's silhouette and colours in the picture's frame: sgn -1 from the front, 1 from behind (mirrored)
    u = np.round((V[:, 0] * (1 if sgn < 0 else -1)) * k + tx).astype(int); v = np.round(ty - V[:, 2] * k).astype(int)
    dep = -V[:, 1] * sgn; im = np.zeros((H, W, 3)); zb = np.full((H, W), 1e9); m = np.zeros((H, W), bool)   # (smaller = nearer the camera; -Y is the front)
    ok = (u >= 0) & (u < W) & (v >= 0) & (v < H); m[v[ok], u[ok]] = True; c = np.clip(s2(C), 0, 1); R = range(-RAD, RAD + 1)   # (each point a disc 5 pixels across, the nearest wins: no far side showing through)
    for r2 in sorted({a * a + b * b for a in R for b in R}, reverse=True):
        for a in R:
            for b in R:
                if a * a + b * b != r2 or r2 > RAD * RAD + 1: continue
                uu, vv = u + a, v + b; ok = (uu >= 0) & (uu < W) & (vv >= 0) & (vv < H); d = dep + 0.016 * r2 / (RAD * RAD); o = np.argsort(-d[ok]); us, vs, ds, cs = uu[ok][o], vv[ok][o], d[ok][o], c[ok][o]
                t = np.full((H, W), 1e9); t[vs, us] = ds; tc = np.zeros((H, W, 3)); tc[vs, us] = cs; n = t < zb; zb[n] = t[n]; im[n] = tc[n]
    full = ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=RAD)); idx = ndimage.distance_transform_edt(zb > 1e8, return_distances=False, return_indices=True)
    return np.where(full[..., None], im[idx[0], idx[1]], 0), full
def whole(mask, W, H, sgn, k0, tx0, ty0):
    def iou(p):
        _, m = 0, sil(*p); return (m & mask).sum() / max(1, (m | mask).sum())
    def sil(k, tx, ty):
        u = np.round((V[:, 0] * (1 if sgn < 0 else -1)) * k + tx).astype(int); v = np.round(ty - V[:, 2] * k).astype(int); ok = (u >= 0) & (u < W) & (v >= 0) & (v < H)
        m = np.zeros((H, W), bool); m[v[ok], u[ok]] = True; return ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=2))
    best = (k0, tx0, ty0); bi = iou(best); st = [k0 * 0.03, 8, 8]
    for _ in range(60):
        imp = False
        for j in range(3):
            for g in (-1, 1):
                q = list(best); q[j] += g * st[j]; v = iou(q)
                if v > bi: bi, best, imp = v, tuple(q), True
        if not imp:
            st = [x * 0.5 for x in st]
            if st[1] < 0.2: break
    return best, bi
def demons(fix, mov, fm, mm, wc, D0=None, levels=((8, 80, 6), (4, 80, 7), (2, 60, 8), (1, 30, 9))):
    # fix: the model (what the field lives on), mov: the picture; returns shifts (dx, dy) so that mov(x + d) matches fix(x). levels:
    # (the pictures made smaller by, steps, how smooth the field is in cells of that level)
    H, W = fm.shape; DX, DY = D0 if D0 is not None else (np.zeros((H, W)), np.zeros((H, W))); mv = mov.copy()
    # the picture's colours brought to the model's (their mean and spread inside the figure)
    for c in range(3): a, b = mov[..., c][mm], fix[..., c][fm]; mv[..., c] = (mov[..., c] - a.mean()) / max(a.std(), 1e-3) * b.std() + b.mean()
    for f, n, sm in levels:
        def chan(im, m):
            sg = 0.6 * f; g0 = ndimage.gaussian_filter(m.astype(float), sg); g = ndimage.gaussian_filter(im * m[..., None], (sg, sg, 0)) / np.maximum(g0, 0.05)[..., None]
            return [x[f // 2::f, f // 2::f] for x in [g0] + [np.where(g0 > 0.3, g[..., c], g[..., c]) * wc for c in range(3)]]
        A, B = chan(fix, fm), chan(mv, mm); h, w = A[0].shape; yy, xx = np.mgrid[0:h, 0:w].astype(float)
        z = [np.clip(yy * f + f // 2, 0, H - 1), np.clip(xx * f + f // 2, 0, W - 1)]; dx, dy = [ndimage.map_coordinates(q, z, order=1) / f for q in (DX, DY)]
        ins = A[0] > 0.5
        for _ in range(n):
            ux = np.zeros((h, w)); uy = np.zeros((h, w)); wt = np.zeros((h, w))
            for k_, (a, b) in enumerate(zip(A, B)):
                bw = ndimage.map_coordinates(b, [yy + dy, xx + dx], order=1, mode='nearest'); gy, gx = np.gradient(bw); ay, ax = np.gradient(a); gx = (gx + ax) / 2; gy = (gy + ay) / 2
                d = a - bw; ww = 1.0 if k_ == 0 else ins; q = gx * gx + gy * gy; ux += ww * d * gx; uy += ww * d * gy; wt += ww * (q + 0.3 * d * d)
            ux = np.clip(ux / (wt + 2e-4), -1, 1); uy = np.clip(uy / (wt + 2e-4), -1, 1)
            dx = ndimage.gaussian_filter(dx + ndimage.gaussian_filter(ux, 1.0), sm * 0.35); dy = ndimage.gaussian_filter(dy + ndimage.gaussian_filter(uy, 1.0), sm * 0.35)
        yy, xx = np.mgrid[0:H, 0:W].astype(float); z = [(yy - f // 2) / f, (xx - f // 2) / f]; DX, DY = [ndimage.map_coordinates(q, z, order=1, mode='nearest') * f for q in (dx, dy)]
    return DX, DY
SP = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spec', name + '.json'); SP = json.load(open(SP)) if os.path.exists(SP) else {}
def rbf(A, B, W, H):   # shifts through the landmarks A -> B, straight between them (a thin sheet: |r|), over the whole picture
    yy, xx = np.mgrid[0:H, 0:W].astype(float); r2 = lambda P1, P2: np.sqrt(((P1[:, None] - P2[None]) ** 2).sum(2) + 1); n_ = len(A)
    M = np.block([[r2(A, A) + 0.5 * np.eye(n_), np.ones((n_, 1))], [np.ones((1, n_)), np.zeros((1, 1))]]); w = np.linalg.solve(M, np.r_[B - A, np.zeros((1, 2))]); f = r2(np.c_[xx.ravel(), yy.ravel()], A) @ w[:-1] + w[-1]
    return [ndimage.gaussian_filter(f[:, c].reshape(H, W), 2) for c in (0, 1)]
QW = 672
def one(path, sgn, tag, k0, tx0, ty0, wc, final=True):
    im, (W0, H0) = load(path, QW); q = W0 / QW; H, W = im.shape[:2]; mask = figmask(path, W, H)
    (k, tx, ty), i0 = whole(mask, W, H, sgn, k0, tx0, ty0)
    ren, full = splat(k, tx, ty, W, H, sgn); dx, dy = demons(ren, im, full, mask, wc)
    mk = SP.get('face') if tag == 'front' and final else None
    if mk:   # the face by its landmarks ([x, z] on the model, [u, v] in the picture: eyes, nose, mouth, chin): the colours alone drew the nose off its own bridge; the field round the head's edge kept
        A = np.array([[x * k + tx, ty - z_ * k] for (x, z_), _ in mk]); B = np.array([[u / q, v / q] for _, (u, v) in mk]); c = np.array([A[:, 0].mean(), (A[0, 1] + A[-1, 1]) / 2]); h_ = A[-1, 1] - A[0, 1]; rx, ry = 0.62 * h_, 1.05 * h_
        an = np.linspace(0, 2 * np.pi, 20, endpoint=False); E_ = np.stack([c[0] + rx * np.cos(an), c[1] - 0.12 * h_ + ry * np.sin(an)], 1); E_ = E_[E_[:, 1] < A[-1, 1] - 0.1 * h_]; at = [E_[:, 1], E_[:, 0]]
        A2 = np.r_[A, E_]; B2 = np.r_[B, E_ + np.stack([ndimage.map_coordinates(f, at, order=1) for f in (dx, dy)], 1)]; fx, fy = rbf(A2, B2, W, H)
        yy, xx = np.mgrid[0:H, 0:W].astype(float); rr = np.sqrt(((xx - c[0]) / rx) ** 2 + ((yy - c[1] + 0.12 * h_) / ry) ** 2); w = np.clip((1.05 - rr) / 0.25, 0, 1); w = w * w * (3 - 2 * w); dx, dy = dx * (1 - w) + fx * w, dy * (1 - w) + fy * w
    yy, xx = np.mgrid[0:H, 0:W].astype(float); wm = ndimage.map_coordinates(mask.astype(float), [yy + dy, xx + dx], order=1) > 0.5
    print(tag, 'iou %.4f -> %.4f' % (i0, (wm & full).sum() / (wm | full).sum()), 'k %.1f' % (k * q), 'shift max %.1f mean %.1f px of %d' % (np.hypot(dx, dy)[full].max() * q, np.hypot(dx, dy)[full].mean() * q, W0))
    np.savez_compressed(os.path.join(outd, name + '_' + tag + '.npz'), k=k * q, tx=(tx + 0.5) * q - 0.5, ty=(ty + 0.5) * q - 0.5, W=W0, H=H0, Q=q, fx=(dx * q).astype(np.float32), fy=(dy * q).astype(np.float32), mask=mask, full=full, ref=os.path.abspath(path))
    warped = np.stack([ndimage.map_coordinates(im[..., c], [yy + dy, xx + dx], order=1) for c in range(3)], -1); e = full ^ ndimage.binary_erosion(full); warped[e] = [1, 0, 1]
    ov = im.copy(); ov[mask ^ ndimage.binary_erosion(mask)] = [0, 1, 0]
    Image.fromarray((np.clip(np.concatenate([ov, warped, ren], 1), 0, 1) * 255).astype(np.uint8)).save(os.path.join(outd, name + '_reg' + tag[0].upper() + '.png'))
    return k, tx, ty
SIDE_ONLY = os.environ.get('SIDEONLY') == '1'   # (the front and back already done: their bent points taken from <name>_V.npy)
if SIDE_ONLY: V[:] = np.load(os.path.join(outd, name + '_V.npy'))
NOBEND = os.environ.get('NOBEND') == '1'   # (the points of <name>_V.npy as they are - headswap.py's: only lay the pictures on them)
if NOBEND: V[:] = np.load(os.path.join(outd, name + '_V.npy'))
r = QW / fit['W']; HT = float(V[:, 2].max())
if not SIDE_ONLY:
    k, tx, ty = one(front, -1, 'front', fit['k'] * r, fit['tx'] * r, fit['ty'] * r, 1.0, False)
    s_, x0, z0 = 1.0, 0.0, 0.0
    if not NOBEND:
        # TRELLIS stands the figure up with the picture's perspective still in it (big boots, a short head, arms a little off): the model bent to
        # the picture by the front's own field, each point moved across and up (its depth kept), the same for the points behind it; then
        # stood on the ground at its height again and both pictures laid on the bent model, which now needs hardly any shift
        z = np.load(os.path.join(outd, name + '_front.npz')); q = float(z['Q']); K, TX, TY = float(z['k']), float(z['tx']), float(z['ty'])
        def fld(f, u, v): return ndimage.map_coordinates(ndimage.gaussian_filter(f, 3), [(v + 0.5) / q - 0.5, (u + 0.5) / q - 0.5], order=1, mode='nearest')
        u, v = V[:, 0] * K + TX, TY - V[:, 2] * K; V[:, 0] = (u + fld(z['fx'], u, v) - TX) / K; V[:, 2] = (TY - v - fld(z['fy'], u, v)) / K
        z0, z1 = float(V[:, 2].min()), float(V[:, 2].max()); s_ = HT / (z1 - z0); x0 = float(V[:, 0].min() + V[:, 0].max()) / 2;   # (the middle: between the hands of the A-pose)
        V[:] = (V - np.array([x0, 0, z0], np.float32)) * s_
    k, tx, ty = one(front, -1, 'front', k / s_, tx + x0 * k, ty - z0 * k, 1.0)
    np.save(os.path.join(outd, name + '_V.npy'), V.astype(np.float32))   # (stage2 takes these points over the blend's)
    z = np.load(os.path.join(outd, name + '_front.npz')); fit.update(k=float(z['k']), tx=float(z['tx']), ty=float(z['ty']), W=int(z['W']), H=int(z['H']), head=None, ref=str(z['ref']).replace(os.sep, '/')); fit['reg'] = True
    json.dump(fit, open(os.path.join(outd, name + '_fit.json'), 'w'))
    if back: one(back, 1, 'back', k, QW - 1 - tx, ty, 0.35)
t = SP.get('tail')
if t and not SIDE_ONLY and not NOBEND:   # (a hanging tail TRELLIS gave a hair knot, pressed up into the knot: the points behind the head's back line below zb)
    yb = np.interp(V[:, 2], [q[0] for q in t['back']], [q[1] for q in t['back']]); from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    m = (V[:, 2] < t['zb']) & (V[:, 2] > t['z0']) & (V[:, 1] > yb) & (np.abs(V[:, 0]) < t.get('x', 0.06))
    e = D['E']; e = e[m[e[:, 0]] & m[e[:, 1]]]; nc, lb = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V), len(V))), False)
    zt = np.full(nc, -9.0); np.maximum.at(zt, lb[m], V[m, 2]); m &= zt[lb] > t['zb'] - 0.015   # (only what hangs from the knot: not the mantle under it)
    # (drawn together into the middle of the knot within the tail's first third: its hanging end is gone, the knot's underside closes)
    a_ = np.clip((t['zb'] - V[m, 2]) / (t['zb'] - t['z0']) * 3, 0, 1); a_ = a_ * a_ * (3 - 2 * a_); near = m & (V[:, 2] > t['zb'] - 0.02); c_ = np.array([np.median(V[near, 0]), min(np.median(V[near, 1]), t.get('ymax', 9)), t['zb'] + 0.012]); V[m] = V[m] * (1 - a_[:, None]) + c_ * a_[:, None]
    print('tail points', int(m.sum())); np.save(os.path.join(outd, name + '_V.npy'), V.astype(np.float32))
if side:   # the head in profile (its left side to the camera; photobake.py uses it mirrored for the right)
    path, zc = side[0], float(side[1]); im, (W0, H0) = load(path, 512); q = W0 / 512; H, W = im.shape[:2]; mask = figmask(path, W, H); k, tx, ty = [float(x) / q for x in side[2:5]]
    S_ = (V[:, 2] > zc - 0.03) & (np.abs(V[:, 0]) < 0.11) & (V[:, 1] < float(side[5]) if len(side) > 5 else True); Vs = np.stack([V[S_, 1], -V[S_, 0], V[S_, 2]], 1); Cs = C[S_]
    def cut(m, k, ty): m = m.copy(); m[max(0, int(round(ty - zc * k))):] = False; return m
    def iou(p): _, m = splat(*p, W, H, -1, Vs[::2], Cs[::2], 6); a, b = cut(m, p[0], p[2]), cut(mask, p[0], p[2]); return (a & b).sum() / max(1, (a | b).sum())
    best = (k, tx, ty); bi = iou(best); i0 = bi; st = [k * 0.04, 10, 10]
    for _ in range(40):
        imp = False
        for j in range(3):
            for g in (-1, 1):
                p = list(best); p[j] += g * st[j]; v = iou(p) if abs(p[0] / k - 1) < 0.05 and abs(p[1] - tx) < 14 and abs(p[2] - ty) < 14 else -1
                if v > bi: bi, best, imp = v, tuple(p), True
        if not imp:
            st = [x * 0.5 for x in st]
            if st[1] < 0.4: break
    k, tx, ty = best; ren, full = splat(k, tx, ty, W, H, -1, Vs, Cs, 6); full, m2 = cut(full, k, ty), cut(mask, k, ty); D0 = None; mk = SP.get('profile')   # ([[y, z on the model], [u, v in the picture]] ...: the ear, the nose, the chin - the skin has no edge there to find the ear by)
    if mk:
        A = np.array([[y * k + tx, ty - zz * k] for (y, zz), _ in mk]); B = np.array([[u / q, v / q] for _, (u, v) in mk]); D0 = tuple(rbf(A, B, W, H))
        dx, dy = demons(ren, im, full, m2, 0.6, D0, ((2, 40, 9), (1, 20, 9)))
    else: dx, dy = demons(ren, im, full, m2, 0.6)
    yy, xx = np.mgrid[0:H, 0:W].astype(float); wm = ndimage.map_coordinates(m2.astype(float), [yy + dy, xx + dx], order=1) > 0.5
    print('side iou %.4f -> %.4f -> %.4f' % (i0, bi, (wm & full).sum() / (wm | full).sum()), 'k %.1f tx %.1f ty %.1f' % (k * q, tx * q, ty * q), 'shift max %.1f' % (np.hypot(dx, dy)[full].max() * q))
    np.savez_compressed(os.path.join(outd, name + '_side.npz'), k=k * q, tx=(tx + 0.5) * q - 0.5, ty=(ty + 0.5) * q - 0.5, W=W0, H=H0, Q=q, fx=(dx * q).astype(np.float32), fy=(dy * q).astype(np.float32), mask=mask, full=full, ref=os.path.abspath(path), zc=zc)
    warped = np.stack([ndimage.map_coordinates(im[..., c], [yy + dy, xx + dx], order=1) for c in range(3)], -1); warped[full ^ ndimage.binary_erosion(full)] = [1, 0, 1]
    Image.fromarray((np.clip(np.concatenate([im, warped, ren], 1), 0, 1) * 255).astype(np.uint8)).save(os.path.join(outd, name + '_regS.png'))
