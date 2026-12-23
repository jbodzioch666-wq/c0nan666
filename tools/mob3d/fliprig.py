"""Rig an image-to-3D flippered swimmer (the plesiosaurus) as one skinned hide: a trunk, a neck chain, a head and a cut jaw, a tail
chain and four flippers of two bones each (RS-979). Plain Python (numpy, scipy, trimesh, PIL); Blender only decimates (flipdump.py).

  python tools/mob3d/fliprig.py <name> [--redump] [--plot]

qrig.py cannot rig this body: its leg finder follows four loops of the surface up from the ground, and a flippered body has no
columns under it (its paddles lie out to the sides, flat). Here nothing is read from horizontal sections:

  frame    - the trunk's own mirror plane, fitted on the thick points (a reflection's nearest distances, minimised), is x = 0; the
             picture's up and its head side (headDir, default the picture's left) give y and z for now;
  solid    - the mesh as voxels (`vox` cells along its longest side), filled; the distance inside to the surface is each place's
             radius. A point's radius is the largest met on the way in along its normal;
  straight - a neck or tail that leaves the mirror plane is sheared back: per (y, z) column the middle of the thick core
             (radius > coreR x the trunk's), smoothed, is taken off x (`straight`, on);
  mirror   - the mesh is cut on x = 0, the side the picture saw (`keep`, default L: x > 0) kept and mirrored, the seam welded: both
             sides are the same hide, flippers and all;
  line     - the middle slice of the solid (trunk, neck, head and tail: no flipper reaches it) and in it the centre line from the
             tail's tip to the nose: the shortest path that pays for leaving the middle. The trunk is where its radius is over
             `trunkR` x the greatest; the trunk's line laid level is z;
  flippers - seeds: thin points (radius < flipThin x the trunk's) standing off the middle (|x| > flipOut x the trunk's half-width);
             each grown over the surface through thin points only, so it stops where it joins the body; the four biggest are the
             flippers. Root = the ring where it meets the body, tip = the furthest point over the surface; bone a from the root,
             bone b from `flipT` of the way; the body's weights eased in over `rootBlend` of the flipper's length;
  chains   - a point off the flippers belongs to the centre line's nearest place; the neck from where the trunk ends to the head's
             joint (neckBones links, default 10 as the old figure's), the tail likewise (tailBones, 8); weights a hat between two
             links, then smoothed over the surface;
  jaw      - the mouth's line in the head's own side view (over.mouth [[z, y] corner, [z, y] front] in the kit's frame, or found
             from the pale teeth); triangles under it and before the corner are the jaw's, the points on the cut copied and laid
             on the line (a clean gap when it opens);
  paint    - the mesh's own colours (`level`: brought to the sheet view's back and belly by one gain and offset a channel).

Writes out/<name>.json ({skin, rig}) with rig.flip = 1 (read by m3dFlipKit), out/<name>_log.txt ending in DONE, out/<name>_head.json
(the head's sphere for flipdump.py's denseHead: rig twice, or --redump) and, with --plot, out/<name>_fr_*.png.
"""
import os, sys, json, math, time, base64, struct, subprocess, traceback
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out')


def ss(e0, e1, x):
    q = np.clip((np.asarray(x, float) - e0) / (e1 - e0), 0, 1); return q * q * (3 - 2 * q)


def dump(name):
    """the decimated mesh from Blender (flipdump.py): out/<name>_raw.npz"""
    sys.path.insert(0, HERE); import mob
    lg = os.path.join(OUT, name + '_raw.txt')
    if os.path.exists(lg): os.remove(lg)
    with open(os.path.join(OUT, name + '_blender.txt'), 'w') as f:
        subprocess.run([mob.BLENDER, '-b', '--factory-startup', '-P', os.path.join(HERE, 'flipdump.py'), '--', name], stdout=f, stderr=subprocess.STDOUT)
    for _ in range(600):   # (the launcher can return before Blender is done)
        if os.path.exists(lg) and open(lg).read().rstrip().endswith(('DONE', 'FAILED')): break
        time.sleep(1)
    txt = open(lg).read() if os.path.exists(lg) else '(no log)'
    if not txt.rstrip().endswith('DONE'): raise RuntimeError('flipdump.py did not finish: ' + txt[-600:])
    return txt.strip()


def vnormals(P, T):
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, T[:, k], fn)
    return N / np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]


def solid(P, T, cells):
    """the mesh as filled voxels: (G, origin, pitch, DT) - DT the distance inside to the surface"""
    import trimesh
    from scipy import ndimage as nd
    pitch = float(np.ptp(P, 0).max()) / cells
    vg = trimesh.Trimesh(P, T, process=False).voxelized(pitch).fill(); G = np.pad(vg.matrix, 2); org = np.asarray(vg.translation) - 2 * pitch
    return G, org, pitch, nd.distance_transform_edt(G) * pitch


def sample(F, org, pitch, Q, fill=0.0):
    iq = np.round((Q - org) / pitch).astype(int); ok = ((iq >= 0) & (iq < np.array(F.shape))).all(1)
    v = np.full(len(Q), fill, float); v[ok] = F[iq[ok, 0], iq[ok, 1], iq[ok, 2]]; return v


def radius(P, T, V, reach):
    """a point's radius: the largest distance-inside met going in along its normal (to `reach`)"""
    G, org, pitch, DT = V; N = vnormals(P, T); r = np.zeros(len(P)); alive = np.ones(len(P), bool)
    for s in np.arange(0, reach, pitch * .5):
        v = sample(DT, org, pitch, P - N * s); alive &= (v > 0) | (s < 2.5 * pitch); r = np.where(alive, np.maximum(r, v), r)   # (only to where the way in leaves the solid again: a flipper's underside looks at the trunk)
    return r


def fit_plane(Q, n0):
    """the mirror plane of the points Q: the unit normal n (near n0) and offset d whose reflection lands nearest the points again"""
    from scipy.spatial import cKDTree
    from scipy.optimize import minimize
    tree = cKDTree(Q); c = Q.mean(0); a = np.eye(3)[int(np.argmin(np.abs(n0)))]; u = np.cross(n0, a); u /= np.linalg.norm(u); v = np.cross(n0, u)
    nd_ = lambda x: (n0 + x[0] * u + x[1] * v) / np.linalg.norm(n0 + x[0] * u + x[1] * v)
    def f(x):
        n = nd_(x); R = Q - 2 * ((Q @ n) - (c @ n + x[2]))[:, None] * n[None]; dist, _ = tree.query(R); return float(np.mean(np.sort(dist)[:int(len(dist) * .85)]))
    best = None
    for x0 in ([0, 0, 0], [.1, 0, 0], [-.1, 0, 0], [0, .1, 0], [0, -.1, 0]):
        r = minimize(f, x0, method='Nelder-Mead', options=dict(xatol=1e-4, fatol=1e-7, maxiter=500))
        if best is None or r.fun < best.fun: best = r
    n = nd_(best.x); return n, float(c @ n + best.x[2]), float(best.fun)


def cut_mirror(S, T, C, keep=1):
    """the mesh cut on x = 0, the side keep*x > 0 kept and mirrored, the seam's points shared. Gives (S, T, C, mirror index)"""
    eps = 1e-6; s = S[:, 0] * keep; S = S.copy(); S[np.abs(s) <= eps, 0] = 0; s = S[:, 0] * keep
    V = [tuple(p) for p in S]; Cc = [tuple(c) for c in C]; edge = {}; out = []
    def cross(a, b):
        k = (a, b) if a < b else (b, a)
        if k not in edge:
            t = s[k[0]] / (s[k[0]] - s[k[1]]); p = S[k[0]] + t * (S[k[1]] - S[k[0]]); p[0] = 0
            edge[k] = len(V); V.append(tuple(p)); Cc.append(tuple(C[k[0]] + t * (C[k[1]] - C[k[0]])))
        return edge[k]
    for tr in T:
        neg = [s[i] < 0 for i in tr]
        if not any(neg): out.append(tuple(int(i) for i in tr)); continue
        if all(neg): continue
        poly = []
        for q in range(3):
            a, b = int(tr[q]), int(tr[(q + 1) % 3])
            if not neg[q]: poly.append(a)
            if neg[q] != neg[(q + 1) % 3] and s[a] != 0 and s[b] != 0: poly.append(cross(a, b))
        for q in range(1, len(poly) - 1): out.append((poly[0], poly[q], poly[q + 1]))
    V = np.array(V); Cc = np.array(Cc); out = np.array([t for t in out if len(set(t)) == 3])
    out = out[np.linalg.norm(np.cross(V[out[:, 1]] - V[out[:, 0]], V[out[:, 2]] - V[out[:, 0]]), axis=1) > 1e-12]
    # weld the seam's points that coincide, keep the biggest piece
    used = np.unique(out); re = -np.ones(len(V), int); re[used] = np.arange(len(used)); V = V[used]; Cc = Cc[used]; out = re[out]
    import scipy.sparse as sp, scipy.sparse.csgraph as cg
    n = len(V); E = np.vstack([out[:, [0, 1]], out[:, [1, 2]], out[:, [2, 0]]]); nc, lab = cg.connected_components(sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(n, n)), directed=False)
    if nc > 1:
        big = int(np.argmax(np.bincount(lab))); kt = (lab[out] == big).all(1); out = out[kt]
        used = np.unique(out); re = -np.ones(len(V), int); re[used] = np.arange(len(used)); V = V[used]; Cc = Cc[used]; out = re[out]
    n = len(V); on = np.abs(V[:, 0]) < 1e-9; mi = np.where(on, np.arange(n), 0); off = np.nonzero(~on)[0]; mi[off] = n + np.arange(len(off))
    V2 = np.vstack([V, V[off] * np.array([-1, 1, 1])]); C2 = np.vstack([Cc, Cc[off]]); T2 = np.vstack([out, mi[out][:, ::-1]])
    mir = np.concatenate([mi, np.zeros(len(off), int)]); mir[n:] = off
    return V2, T2, C2, mir, nc


class Plot:
    """check pictures: the points painted, from the side (z right, y up), the top (z right, x down) and the front (x right, y up)"""
    def __init__(s, P, px=520):
        s.P = P; s.lo = P.min(0); s.sc = (px - 20) / float(np.ptp(P, 0).max()); s.px = px
    def view(s, col, v, marks=(), lines=()):
        from PIL import Image, ImageDraw
        P = s.P; a, b, dep = {'side': (2, 1, 0), 'top': (2, 0, 1), 'front': (0, 1, 2), 'below': (2, 0, 1), 'far': (2, 1, 0)}[v]; sg = -1 if v in ('below', 'far') else 1
        U = lambda Q: 10 + (np.asarray(Q)[..., a] - s.lo[a]) * s.sc; Vv = lambda Q: s.px - 10 - (np.asarray(Q)[..., b] - s.lo[b]) * s.sc
        im = np.full((s.px, s.px, 3), 118, np.uint8); o = np.argsort(sg * P[:, dep]); u = np.clip(U(P[o]).astype(int), 0, s.px - 2); w = np.clip(Vv(P[o]).astype(int), 0, s.px - 2)
        cc = np.clip(np.asarray(col)[o] * 255, 0, 255).astype(np.uint8)
        for du in (0, 1):
            for dv in (0, 1): im[w + dv, u + du] = cc
        img = Image.fromarray(im); dr = ImageDraw.Draw(img)
        for ln, c in lines:
            ln = np.asarray(ln); dr.line([(float(U(q)), float(Vv(q))) for q in ln], fill=c, width=2)
        for q, c in marks: dr.ellipse([float(U(q)) - 4, float(Vv(q)) - 4, float(U(q)) + 4, float(Vv(q)) + 4], outline=c, width=2)
        return img
    def sheet(s, col, fp, views=('side', 'top', 'front'), marks=(), lines=()):
        from PIL import Image
        ims = [s.view(col, v, marks, lines) for v in views]; sh = Image.new('RGB', (s.px * len(ims), s.px))
        for i, im in enumerate(ims): sh.paste(im, (i * s.px, 0))
        sh.save(fp)


def render(P, T, C, view='side', px=700, box=None, light=(.3, .8, .5), marks=(), lines=()):
    """a flat-shaded z-buffered picture of the mesh. view: side (from +x: z right... the creature's left side, head right), far, top, below, front, back"""
    from PIL import Image, ImageDraw
    ax = {'side': (2, 1, 0, 1), 'far': (2, 1, 0, -1), 'top': (2, 0, 1, 1), 'below': (2, 0, 1, -1), 'front': (0, 1, 2, 1), 'back': (0, 1, 2, -1)}[view]; a, b, dep, sg = ax
    lo = P.min(0) if box is None else np.array(box[0], float); hi = P.max(0) if box is None else np.array(box[1], float); sc = (px - 20) / max(hi[a] - lo[a], hi[b] - lo[b])
    fl = -1 if view in ('far', 'back', 'top') else 1
    U = lambda Q: (10 + (np.asarray(Q)[..., a] - lo[a]) * sc) if fl > 0 else (px - 10 - (np.asarray(Q)[..., a] - lo[a]) * sc); Vv = lambda Q: px - 10 - (np.asarray(Q)[..., b] - lo[b]) * sc
    u = U(P); v = Vv(P); z = P[:, dep] * sg; fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); fn /= np.maximum(1e-12, np.linalg.norm(fn, axis=1))[:, None]
    L = np.array(light, float); L /= np.linalg.norm(L); sh = .45 + .65 * np.clip(fn @ L, 0, 1); back = fn[:, dep] * sg < 0
    im = np.full((px, px, 3), 118, np.float32); zb = np.full((px, px), -1e9)
    tu = u[T]; tv = v[T]; inb = (tu.max(1) >= 0) & (tu.min(1) < px) & (tv.max(1) >= 0) & (tv.min(1) < px)
    if box is not None: inb &= (P[T][:, :, dep].min(1) >= lo[dep]) & (P[T][:, :, dep].max(1) <= hi[dep])
    for t in np.nonzero(inb)[0]:
        x0, x1 = max(0, int(tu[t].min())), min(px - 1, int(tu[t].max()) + 1); y0, y1 = max(0, int(tv[t].min())), min(px - 1, int(tv[t].max()) + 1)
        if x1 < x0 or y1 < y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); ax_, ay_, bx_, by_, cx_, cy_ = tu[t, 0], tv[t, 0], tu[t, 1], tv[t, 1], tu[t, 2], tv[t, 2]
        den = (by_ - cy_) * (ax_ - cx_) + (cx_ - bx_) * (ay_ - cy_)
        if abs(den) < 1e-9: continue
        w0 = ((by_ - cy_) * (gx - cx_) + (cx_ - bx_) * (gy - cy_)) / den; w1 = ((cy_ - ay_) * (gx - cx_) + (ax_ - cx_) * (gy - cy_)) / den; w2 = 1 - w0 - w1
        ins = (w0 >= -1e-3) & (w1 >= -1e-3) & (w2 >= -1e-3)
        if not ins.any(): continue
        zz = w0 * z[T[t, 0]] + w1 * z[T[t, 1]] + w2 * z[T[t, 2]]; sub = zb[y0:y1 + 1, x0:x1 + 1]; ok = ins & (zz > sub)
        if not ok.any(): continue
        cc = (w0[..., None] * C[T[t, 0]] + w1[..., None] * C[T[t, 1]] + w2[..., None] * C[T[t, 2]]) * (sh[t] if not back[t] else .25)
        sub[ok] = zz[ok]; im[y0:y1 + 1, x0:x1 + 1][ok] = np.clip(cc[ok] * 255, 0, 255)
    img = Image.fromarray(im.astype(np.uint8)); dr = ImageDraw.Draw(img)
    for ln, c in lines: dr.line([(float(U(q)), float(Vv(q))) for q in np.asarray(ln)], fill=c, width=2)
    for q, c in marks: dr.ellipse([float(U(q)) - 4, float(Vv(q)) - 4, float(U(q)) + 4, float(Vv(q)) + 4], outline=c, width=2)
    return img


def rsheet(fp, P, T, C, views, **kw):
    from PIL import Image
    ims = [render(P, T, C, v, **kw) for v in views]; sh = Image.new('RGB', (sum(i.width for i in ims), ims[0].height))
    x = 0
    for i in ims: sh.paste(i, (x, 0)); x += i.width
    sh.save(fp)


PAL = np.array([[.55, .55, .55], [.9, .2, .2], [.2, .7, .2], [.2, .3, .9], [.9, .8, .1], [.8, .2, .8], [.1, .8, .8], [1, .5, 0], [.5, .25, 0], [.6, 1, .6], [1, .6, .8]])


def main(NAME, args):
    CFG = json.load(open(os.path.join(HERE, 'mobs.json')))[NAME]; RC = CFG.get('flip', {}); OV = CFG.get('over', {})
    LOG = open(os.path.join(OUT, NAME + '_log.txt'), 'w')
    def log(*a):
        t = ' '.join(str(x) for x in a); print(t); LOG.write(t + '\n'); LOG.flush()
    PLOT = '--plot' in args; fp = lambda k: os.path.join(OUT, NAME + '_fr_' + k + '.png')
    raw = os.path.join(OUT, NAME + '_raw.npz')
    if '--redump' in args or not os.path.exists(raw): log(dump(NAME))
    d = np.load(raw); P0, T, C = d['P'], d['T'], d['C'][:, :3]; log('mesh: points', len(P0), 'triangles', len(T))
    CELLS = int(RC.get('vox', 160))
    # ---- frame: the trunk's mirror plane
    V0 = solid(P0, T, CELLS); r0 = radius(P0, T, V0, .25 * float(np.ptp(P0, 0).max())); rm0 = float(V0[3].max())
    up = np.array([0, 0, 1.0]); f0 = np.array([-1.0, 0, 0]) if RC.get('headDir', 'left') == 'left' else np.array([1.0, 0, 0]); left = np.cross(up, f0)
    n, dd, err = fit_plane(P0[r0 > float(RC.get('planeR', .35)) * rm0], left)
    xg = n; yg = up - (up @ xg) * xg; yg /= np.linalg.norm(yg); zg = np.cross(xg, yg)
    S = np.stack([P0 @ xg - dd, P0 @ yg, P0 @ zg], 1)
    log('frame: mirror plane normal', np.round(n, 4).tolist(), 'offset', round(dd, 4), 'fit', round(err, 5), 'tilt from the picture plane', round(math.degrees(math.acos(min(1, abs(float(n @ left))))), 2), 'deg')
    if PLOT: Plot(S).sheet(C * 1.6, fp('0frame'))
    # ---- straight: a neck or tail off the plane sheared back
    if RC.get('straight', True):
        from scipy import ndimage as nd
        G, org, pitch, DT = solid(S, T, CELLS); core = DT > float(RC.get('coreR', .15)) * float(DT.max())
        xs = org[0] + np.arange(G.shape[0]) * pitch; cnt = core.sum(0).astype(float); mid = (core * xs[:, None, None]).sum(0) / np.maximum(1, cnt)
        sg = float(RC.get('straightSm', 4)); wgt = nd.gaussian_filter(np.minimum(cnt, 1.0), sg); fld = nd.gaussian_filter(mid * np.minimum(cnt, 1.0), sg) / np.maximum(1e-6, wgt)
        ok = wgt > .05; ii = nd.distance_transform_edt(~ok, return_distances=False, return_indices=True); fld = fld[ii[0], ii[1]]
        iy = np.clip((S[:, 1] - org[1]) / pitch, 0, G.shape[1] - 1.001); iz = np.clip((S[:, 2] - org[2]) / pitch, 0, G.shape[2] - 1.001)
        off = nd.map_coordinates(fld, [iy, iz], order=1); S[:, 0] -= off
        log('straight: the middle off the plane by', np.round(np.percentile(off, [1, 50, 99]), 4).tolist(), '(1%, median, 99% of the points)')
    # ---- mirror
    n0 = len(S); S, T, C, MIR, nc = cut_mirror(S, T, C, 1 if RC.get('keep', 'L') == 'L' else -1)
    log('mirror: points', n0, '->', len(S), 'triangles', len(T), 'pieces at the cut', nc)
    if PLOT: Plot(S).sheet(C * 1.6, fp('1mirror'), views=('side', 'top', 'front', 'below'))
    np.savez(os.path.join(OUT, NAME + '_sym.npz'), S=S, T=T, C=C, MIR=MIR)
    # ---- the solid again, the middle slice, the centre line
    import scipy.sparse as sp, scipy.sparse.csgraph as cg
    from scipy import ndimage as nd
    from scipy.spatial import cKDTree
    n = len(S); G, org, pitch, DT = Vx = solid(S, T, CELLS); rm = float(DT.max()); rad = radius(S, T, Vx, 2.2 * rm)
    ix0 = int(round((0 - org[0]) / pitch)); M = G[ix0] & G[ix0 - 1] | G[ix0]; D2 = DT[ix0]
    lab2, nl = nd.label(M, structure=np.ones((3, 3)));
    if nl > 1: M = lab2 == 1 + int(np.argmax(nd.sum(M, lab2, range(1, nl + 1))))
    idx = -np.ones(M.shape, int); pts = np.argwhere(M); idx[M] = np.arange(len(pts)); rows, cols, wts, wtu = [], [], [], []
    pw = float(RC.get('linePow', 2.0))
    for dy, dz in ((0, 1), (1, 0), (1, 1), (1, -1)):
        a = pts; b = pts + (dy, dz); ok = (b[:, 0] < M.shape[0]) & (b[:, 1] >= 0) & (b[:, 1] < M.shape[1]); a = a[ok]; b = b[ok]; ok = M[b[:, 0], b[:, 1]]; a = a[ok]; b = b[ok]
        st = math.hypot(dy, dz); rr = np.minimum(D2[a[:, 0], a[:, 1]], D2[b[:, 0], b[:, 1]]) + pitch * .25
        rows.append(idx[a[:, 0], a[:, 1]]); cols.append(idx[b[:, 0], b[:, 1]]); wts.append(st * (rm / rr) ** pw); wtu.append(np.full(len(a), st))
    rows = np.concatenate(rows); cols = np.concatenate(cols); A2 = sp.coo_matrix((np.concatenate(wts), (rows, cols)), shape=(len(pts), len(pts))).tocsr(); A2u = sp.coo_matrix((np.concatenate(wtu), (rows, cols)), shape=(len(pts), len(pts))).tocsr()
    c0 = int(np.argmax(D2[pts[:, 0], pts[:, 1]])); d0 = cg.dijkstra(A2u, directed=False, indices=c0); d0[~np.isfinite(d0)] = -1
    e1 = int(np.argmax(d0)); d1 = cg.dijkstra(A2u, directed=False, indices=e1); d1[~np.isfinite(d1)] = -1; e2 = int(np.argmax(d1))
    zc = lambda k: org[2] + pts[k, 1] * pitch; head, tail = (e1, e2) if zc(e1) > zc(e2) else (e2, e1)
    dist, pred = cg.dijkstra(A2, directed=False, indices=tail, return_predecessors=True); path = [head]
    while path[-1] != tail: path.append(int(pred[path[-1]]))
    path = path[::-1]; LN = np.stack([np.zeros(len(path)), org[1] + pts[path, 0] * pitch, org[2] + pts[path, 1] * pitch], 1)
    def smooth_line(L, k):
        for _ in range(k): L = np.vstack([L[:1], (L[:-2] + 2 * L[1:-1] + L[2:]) / 4, L[-1:]])
        return L
    LN = smooth_line(LN, int(RC.get('lineSmooth', 30)))
    def resample(L, m):
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]); t = np.linspace(0, s[-1], m); return np.stack([np.interp(t, s, L[:, k]) for k in range(3)], 1), t
    LN, sL = resample(LN, 600); rL = sample(DT, org, pitch, LN); Ltot = float(sL[-1])
    rs = nd.uniform_filter1d(rL, 15); rT = float(rs.max()); big = np.nonzero(rs > float(RC.get('trunkR', .6)) * rT)[0]
    kt = int(np.nonzero(rs > float(RC.get('tailR', RC.get('trunkR', .6))) * rT)[0][0]); kn = int(np.nonzero(rs > float(RC.get('neckR', RC.get('trunkR', .6))) * rT)[0][-1])
    log('line: length', round(Ltot, 4), 'trunk radius', round(rT, 4), 'tail root at', round(sL[kt] / Ltot, 3), 'neck root at', round(sL[kn] / Ltot, 3), 'of the length')
    # ---- level: the trunk's line laid along z
    dv = LN[kn] - LN[kt]; th = math.atan2(dv[1], dv[2]) + math.radians(float(RC.get('pitch', 0))); ct, st_ = math.cos(th), math.sin(th)
    rot = lambda Q: np.stack([Q[:, 0], Q[:, 1] * ct - Q[:, 2] * st_, Q[:, 1] * st_ + Q[:, 2] * ct], 1)
    rot_inv = lambda Q: np.stack([Q[:, 0], Q[:, 1] * ct + Q[:, 2] * st_, -Q[:, 1] * st_ + Q[:, 2] * ct], 1)
    S = rot(S); LN = rot(LN); log('level: the trunk pitched', round(math.degrees(th), 1), 'deg down to level')
    # ---- flippers
    E = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); E = np.unique(np.sort(E, 1), axis=0); el = np.linalg.norm(S[E[:, 0]] - S[E[:, 1]], axis=1)
    Ag = sp.coo_matrix((np.concatenate([el, el]), (np.concatenate([E[:, 0], E[:, 1]]), np.concatenate([E[:, 1], E[:, 0]]))), shape=(n, n)).tocsr()
    trunkPts = rad > .5 * rm; Wt = float(np.abs(S[trunkPts, 0]).max())
    thin = rad < float(RC.get('flipThin', .3)) * rm; grow = (rad < float(RC.get('flipGrow', .42)) * rm) & (np.abs(S[:, 0]) > float(RC.get('flipIn', .3)) * Wt)
    seed = thin & (np.abs(S[:, 0]) > float(RC.get('flipOut', .8)) * Wt) & (S[:, 0] > 0)
    okE = grow[E[:, 0]] & grow[E[:, 1]]; ncg, labg = cg.connected_components(sp.coo_matrix((np.ones(okE.sum()), (E[okE, 0], E[okE, 1])), shape=(n, n)), directed=False)
    cnt = np.bincount(labg[seed], minlength=ncg); top = np.argsort(-cnt)[:2]; assert cnt[top[1]] > 30, 'two flippers a side not found: ' + str(cnt[top].tolist())
    regs = sorted([np.nonzero((labg == k) & grow)[0] for k in top], key=lambda r: -S[r, 2].mean())   # (front, hind) on x > 0
    FL = -np.ones(n, int); FLIP = []
    nbr = [[] for _ in range(n)]
    for a, b in E: nbr[a].append(b); nbr[b].append(a)
    for fi, reg in enumerate(regs):
        inR = np.zeros(n, bool); inR[reg] = True
        ring = np.array([i for i in reg if any(not inR[j] for j in nbr[i])]); assert len(ring) > 3
        sub = Ag[reg][:, reg]; loc = -np.ones(n, int); loc[reg] = np.arange(len(reg)); g = cg.dijkstra(sub, directed=False, indices=loc[ring], min_only=True); g[~np.isfinite(g)] = 0
        tip = int(reg[int(np.argmax(g))]); Lf = float(g.max()); root = S[ring].mean(0)
        FLIP.append(dict(reg=reg, ring=ring, g=g, tip=tip, L=Lf, root=root)); FL[reg] = fi
        log('flipper', fi, 'points', len(reg), 'ring', len(ring), 'root', np.round(root, 3).tolist(), 'tip', np.round(S[tip], 3).tolist(), 'length over the surface', round(Lf, 3))
    if PLOT:
        cc = PAL[np.where(FL >= 0, FL + 1, 0)].copy(); cc[seed & (FL < 0)] = PAL[4]; rr_ = np.clip(rad / rm, 0, 1)[:, None] * np.ones(3)
        mk = [(f['root'], (255, 255, 255)) for f in FLIP] + [(S[f['tip']], (255, 255, 0)) for f in FLIP] + [(LN[kt], (255, 0, 0)), (LN[kn], (0, 255, 0))]
        Plot(S).sheet(cc, fp('2flip'), views=('side', 'top', 'front'), marks=mk, lines=[(LN, (255, 255, 255))]); Plot(S).sheet(rr_, fp('2rad'), views=('side', 'top', 'front'))
    # ---- stations: each point's place along the centre line; the head's joint where the neck swells into the skull
    kd = cKDTree(LN[:, 1:]); _, near = kd.query(S[:, 1:]); st = sL[near].copy()
    for f in FLIP: st[f['reg']] = sL[int(kd.query(f['root'][1:])[1])]
    k1 = int(len(sL) * .75); kp = k1 + int(np.argmax(rs[k1:int(len(sL) * .97)])); km = kn + int(np.argmin(rs[kn:kp])); cutR = rs[km] + (rs[kp] - rs[km]) * float(RC.get('headAt', .3))
    kh = km + int(np.nonzero(rs[km:kp + 1] >= cutR)[0][0]); kh = int(RC['headS'] * (len(sL) - 1)) if RC.get('headS') else kh
    log('head: neck thinnest', round(rs[km], 4), 'at', round(sL[km] / Ltot, 3), 'skull', round(rs[kp], 4), 'at', round(sL[kp] / Ltot, 3), 'joint at', round(sL[kh] / Ltot, 3))
    isHead = (st > sL[kh]) & (FL < 0)
    hc = S[isHead].mean(0); hr = float(np.linalg.norm(S[isHead] - hc, axis=1).max()) * 1.12
    hc0 = rot_inv(hc[None])[0]; hcm = xg * (hc0[0] + dd) + yg * hc0[1] + zg * hc0[2]
    json.dump({'c': [round(float(x), 5) for x in hcm], 'r': round(hr, 5)}, open(os.path.join(OUT, NAME + '_head.json'), 'w'))
    log('head sphere (the mesh\'s frame)', np.round(hcm, 4).tolist(), round(hr, 4), 'points in the head', int(isHead.sum()))
    # ---- the chains' weights: a hat between two links by the place along the line
    NN = int(RC.get('neckBones', 10)); NT = int(RC.get('tailBones', 8)); s_t, s_n, s_h = float(sL[kt]), float(sL[kn]), float(sL[kh])
    qn = s_n + (s_h - s_n) * np.arange(NN + 1) / NN; qt = s_t * (1 - np.arange(NT + 1) / NT)
    BB = ['body'] + ['neck%d' % i for i in range(NN)] + ['head', 'jaw'] + ['tail%d' % i for i in range(NT)] + ['f%d%s' % (i, c) for i in range(4) for c in 'ab']
    bi = {b_: i for i, b_ in enumerate(BB)}; nb = len(BB)
    order = [bi['tail%d' % i] for i in range(NT - 1, -1, -1)] + [bi['body']] + [bi['neck%d' % i] for i in range(NN)] + [bi['head']]
    joints = np.array(list(qt[1:NT][::-1]) + [s_t, s_n] + list(qn[1:NN]) + [s_h]); assert len(joints) == len(order) - 1 and (np.diff(joints) > 0).all()
    ends = np.concatenate([[0], joints, [Ltot]]); ln_ = np.diff(ends); bl = float(RC.get('blend', 1.0)); hw = bl * .5 * np.minimum(ln_[:-1], ln_[1:])
    jb = order.index(bi['body']); hw[jb - 1] = float(RC.get('tailRoot', 1.0)) * ln_[jb - 1]; hw[jb] = float(RC.get('neckRoot', 1.0)) * ln_[jb + 1]   # (the trunk's two joints eased over a whole link: a shoulder, not a hinge)
    W = np.zeros((n, nb)); k = np.searchsorted(joints, st)   # (the bone a place falls in)
    for i in range(n):
        b0 = int(k[i]); w = {order[b0]: 1.0}
        for j in (b0 - 1, b0):
            if 0 <= j < len(joints) and abs(st[i] - joints[j]) < hw[j]:
                u = float(ss(joints[j] - hw[j], joints[j] + hw[j], st[i])); w = {order[j]: 1 - u, order[j + 1]: u}
                if j == b0 - 1 and b0 < len(joints) and abs(st[i] - joints[b0]) < hw[b0]:   # (inside two joints' reach: a short link)
                    u2 = float(ss(joints[b0] - hw[b0], joints[b0] + hw[b0], st[i])); w = {order[j]: (1 - u) * (1 - u2), order[j + 1]: u * (1 - u2), order[j + 2]: u2}
                break
        for b_, f in w.items(): W[i, b_] += f
    # ---- the flippers' weights, their joints, their undersides' paint
    RB = float(RC.get('rootBlend', .22)); RBo = float(RC.get('rootBlendOut', .12)); FT = float(RC.get('flipT', .5)); FTB = float(RC.get('flipTBlend', .22)); FJ = []; Nv = vnormals(S, T)
    for fi, f in enumerate(FLIP):
        reg, g, Lf = f['reg'], f['g'], f['L']; t = g / Lf; go = cg.dijkstra(Ag, directed=False, indices=f['ring'], min_only=True, limit=RBo * Lf * 1.01)
        wf = np.zeros(n); out_ = np.isfinite(go) & (FL < 0); wf[out_] = .5 - .5 * ss(0, RBo * Lf, go[out_]); wf[reg] = .5 + .5 * ss(0, RB * Lf, g)
        ub = np.zeros(n); ub[reg] = ss(FT - FTB, FT + FTB, t)
        ia, ib = bi['f%da' % (2 * fi + 1)], bi['f%db' % (2 * fi + 1)]   # (x > 0: the game's fx = +1 flipper of the pair)
        W *= (1 - wf)[:, None]; W[:, ia] += wf * (1 - ub); W[:, ib] += wf * ub
        band = reg[np.abs(t - FT) < .04]; mid = S[band].mean(0); tipP = S[f['tip']]; ctr = S[reg].mean(0); u_, sv, vt = np.linalg.svd(S[reg] - ctr, full_matrices=False); nB = vt[2] * np.sign(vt[2][1] or 1)
        FJ.append(dict(r=f['root'], m=mid, t=tipP, n=nB, w=float(sv[1] / math.sqrt(len(reg)) * 2)))
        if RC.get('flipUnder', True):   # (the underside the picture never saw came out black: the upper side's paint laid through the blade, a shade darker)
            dn = Nv[reg] @ nB; top = reg[dn > .2]; a1 = vt[0]; a2 = vt[1]; kt2 = cKDTree(np.stack([(S[top] - ctr) @ a1, (S[top] - ctr) @ a2], 1)); _, jn = kt2.query(np.stack([(S[reg] - ctr) @ a1, (S[reg] - ctr) @ a2], 1), k=6)
            kk = ss(.15, -.25, dn)[:, None]; C[reg] = C[reg] * (1 - kk) + C[top][jn].mean(1) * float(RC.get('underK', .85)) * kk
    # the mirrored side: its flippers' bones, the same weights
    left = np.nonzero(S[:, 0] < 0)[0]; Wm = W[MIR[left]].copy()
    for fi in range(2):
        for c in 'ab': Wm[:, bi['f%d%s' % (2 * fi, c)]] = Wm[:, bi['f%d%s' % (2 * fi + 1, c)]]; Wm[:, bi['f%d%s' % (2 * fi + 1, c)]] = 0
    W[left] = Wm; C[left] = C[MIR[left]]
    An = sp.coo_matrix((np.ones(2 * len(E)), (np.concatenate([E[:, 0], E[:, 1]]), np.concatenate([E[:, 1], E[:, 0]]))), shape=(n, n)).tocsr(); deg = np.asarray(An.sum(1)).ravel()
    for _ in range(int(RC.get('smooth', 3))): W = .5 * W + .5 * (An @ W) / deg[:, None]
    W /= W.sum(1)[:, None]
    # ---- the jaw: under the mouth's line, before its corner; the cut's points copied and laid on the line
    HZ = S[isHead]
    if 'mouth' in OV: (az, ay), (bz, by) = OV['mouth']
    else:   # (a first guess: from two thirds of the way down the head's back to just under the nose)
        nose = LN[-1]; hj = LN[kh]; az, ay = (hj[2] * .55 + nose[2] * .45), (hj[1] * .55 + nose[1] * .45); bz, by = nose[2], nose[1] - .012
    A_ = np.array([0, ay, az]); B_ = np.array([0, by, bz]); dln = (B_ - A_) / np.linalg.norm(B_ - A_); nj = np.array([0, -dln[2], dln[1]]); nj *= -1 if nj[1] > 0 else 1
    tp = (S - A_) @ dln; dp = (S - A_) @ nj; Rj = float(np.linalg.norm(B_ - A_)) * float(RC.get('jawReach', 1.35)); nearA = np.linalg.norm(S - A_, axis=1) < Rj
    JS = float(RC.get('jawSoft', .012)); LB = float(RC.get('lipBand', .008)); JAW, HEAD = bi['jaw'], bi['head']
    tc = tp[T].mean(1); dc = dp[T].mean(1); jawT = (tc > 0) & (dc > 0) & nearA[T].all(1)
    inJ = np.zeros(n, bool); inJ[np.unique(T[jawT])] = True; inH = np.zeros(n, bool); inH[np.unique(T[~jawT])] = True
    wj = np.where(inJ, ss(0, JS, tp), 0.0) * ss(Rj, Rj * .8, np.linalg.norm(S - A_, axis=1))
    dup = np.nonzero(inJ & inH & (tp > 0) & (np.abs(dp) < LB))[0]; D = -np.ones(n, int); D[dup] = n + np.arange(len(dup))
    T2 = T.copy(); m_ = jawT[:, None] & (D[T] >= 0); T2[m_] = D[T][m_]
    S2 = np.vstack([S, S[dup]]); C2 = np.vstack([C, C[dup]]); W2 = np.vstack([W, W[dup]]); wj2 = np.concatenate([np.where(D >= 0, 0.0, wj), wj[dup]])
    if RC.get('lipSnap', True):
        for i in list(dup) + list(D[dup]): S2[i] = S2[i] - nj * float((S2[i] - A_) @ nj)
    W2 *= (1 - wj2)[:, None]; W2[:, JAW] += wj2
    log('jaw: corner', [round(az, 4), round(ay, 4)], 'front', [round(bz, 4), round(by, 4)], 'triangles', int(jawT.sum()), 'points copied', len(dup), 'jaw points', int((wj2 > .5).sum()))
    # ---- paint: the mesh's own, brought to the picture's back and belly
    if RC.get('level', True):
        from PIL import Image
        im = np.asarray(Image.open(os.path.join(HERE, 'img', CFG['img'])).convert('RGB')).astype(float) / 255; fg = im.min(2) < .9; px_ = im[fg]; lp = px_ @ [.2126, .7152, .0722]
        band = lambda v, l, a, b: v[(l >= np.percentile(l, a)) & (l <= np.percentile(l, b))].mean(0)
        seen = (vnormals(S2, T2)[:, 0] > .3); lm = C2 @ [.2126, .7152, .0722]; p0, p1 = band(px_, lp, 20, 50), band(px_, lp, 94, 99); m0, m1 = band(C2[seen], lm[seen], 20, 50), band(C2[seen], lm[seen], 94, 99)
        ga = np.clip((p1 - p0) / np.maximum(1e-3, m1 - m0), .6, 2.4); gb = p0 - ga * m0; LV = float(RC.get('levelK', 1.0)); C2 = np.clip(C2 * (1 - LV) + (C2 * ga + gb) * LV, 0, 1)
        C2 = np.clip(C2 * float(RC.get('gain', 1.0)), 0, 1)
        log('level: the mesh\'s back', np.round(m0 * 255).tolist(), 'belly', np.round(m1 * 255).tolist(), '-> the picture\'s', np.round(p0 * 255).tolist(), np.round(p1 * 255).tolist(), 'gain', np.round(ga, 2).tolist(), 'offset', np.round(gb, 3).tolist())
    # ---- out
    n2 = len(S2); body_ = np.concatenate([FL < 0, (FL < 0)[dup]]) & (W2[:, [bi[b_] for b_ in BB if b_[0] == 'f']].sum(1) < .3)
    y0 = float(S2[:, 1].min()); H = float(S2[:, 1].max()) - y0; zm = float((S2[:, 2].max() + S2[:, 2].min()) / 2); K_ = 1 / H
    Gp = lambda p: [round(float(p[0] * K_), 5), round(float((p[1] - y0) * K_), 5), round(float((p[2] - zm) * K_), 5)]
    at = lambda s_: np.array([0, np.interp(s_, sL, LN[:, 1]), np.interp(s_, sL, LN[:, 2])])
    Wt4 = []
    for i in range(n2):
        o = np.argsort(-W2[i])[:4]; w = W2[i, o]; kq = w > .004; o = o[kq]; w = w[kq] / w[kq].sum(); Wt4.append(list(zip(o.tolist(), w.tolist())))
    Pp = [Gp(p) for p in S2]; lo = [min(p[k] for p in Pp) for k in range(3)]; hi = [max(p[k] for p in Pp) for k in range(3)]; assert n2 < 65536
    e_ = lambda b: base64.b64encode(b).decode()
    jbb = bytes(x for w_ in Wt4 for x in ([b for b, _ in w_] + [0] * (4 - len(w_)))); wb_ = bytearray()
    for w_ in Wt4:
        q = [int(round(f * 255)) for _, f in w_]; q[0] += 255 - sum(q); wb_ += bytes([max(0, min(255, x)) for x in q] + [0] * (4 - len(w_)))
    lmf = C2 @ [.2126, .7152, .0722]; Kc = np.where(lmf > np.percentile(lmf, 75), 2, 1)   # (2 the pale belly, 1 the back: for a portrait that recolours)
    skin = dict(lo=[round(x, 5) for x in lo], hi=[round(x, 5) for x in hi],
                p=e_(b''.join(struct.pack('<3H', *[int(round((p[k] - lo[k]) / (hi[k] - lo[k] or 1) * 65535)) for k in range(3)]) for p in Pp)),
                c=e_(bytes(max(0, min(255, int(round(x * 255)))) for c in C2 for x in c)), i=e_(b''.join(struct.pack('<3H', *[int(v) for v in tt]) for tt in T2)),
                j=e_(jbb), w=e_(bytes(wb_)), k=e_(bytes(Kc.astype(np.uint8).tolist())), ref=[[round(float(x), 4) for x in C2.mean(0)]], bones=BB)
    fl4 = []
    for fx, fz in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
        f = FJ[0 if fz > 0 else 1]; mx = np.array([fx, 1, 1.0]); fl4.append({'r': Gp(f['r'] * mx), 'm': Gp(f['m'] * mx), 't': Gp(f['t'] * mx), 'n': [round(float(x), 4) for x in f['n'] * mx], 'w': round(f['w'] * K_, 4)})
    rig = {'flip': 1, 'H': 1.0, 'L': round(float(np.ptp(S2[:, 2])) * K_, 4), 'W': round(float(np.ptp(S2[:, 0])) * K_, 4), 'mid': Gp(at((s_t + s_n) / 2)), 'floor': round((float(S2[body_, 1].min()) - y0) * K_, 4),
           'trunk': [Gp(at(s_t)), Gp(at(s_n))], 'rT': round(rT * K_, 4), 'neckJ': [Gp(at(q)) for q in qn], 'nose': Gp(LN[-1]), 'jaw': [Gp(A_)], 'mouth': Gp(B_),
           'tail': [Gp(at(q)) for q in qt], 'fl': fl4, 'pitch': round(th, 4)}
    log('rig', json.dumps(rig)); log('points', n2, 'triangles', len(T2), 'bones', nb)
    json.dump({'skin': skin, 'rig': rig}, open(os.path.join(OUT, NAME + '.json'), 'w'), separators=(',', ':'))
    if PLOT:
        lead = np.array([w_[0][0] for w_ in Wt4]); cb = PAL[1 + lead % 10]; Cs = np.clip(C2 * 1.25, 0, 1)
        jm = [(p, (255, 255, 255)) for p in [at(q) for q in qn] + [at(q) for q in qt]] + [(f[k_], (255, 255, 0)) for f in FJ for k_ in 'rmt'] + [(A_, (255, 0, 0)), (B_, (255, 0, 0))]
        rsheet(fp('3paint'), S2, T2, Cs, ('side', 'top', 'front', 'below', 'back'), px=560)
        rsheet(fp('3bones'), S2, T2, cb, ('side', 'top', 'front', 'below'), px=560, marks=jm, lines=[(LN, (255, 255, 255))])
        hb = (HZ.min(0) - .02, HZ.max(0) + .02); hb[0][0] = -1; hb[1][0] = 1
        rsheet(fp('3head'), S2, T2, Cs, ('side', 'front', 'top'), px=640, box=hb, lines=[([A_, B_], (255, 0, 0))])
        wjc = np.stack([W2[:, JAW], W2[:, HEAD] * .6, np.full(n2, .2)], 1); rsheet(fp('3jaw'), S2, T2, wjc, ('side', 'below', 'front'), px=640, box=hb, lines=[([A_, B_], (255, 255, 255))])
        from PIL import ImageDraw
        lo_ = np.array([0.0, HZ[:, 1].min() - .01, HZ[:, 2].min() + .25 * np.ptp(HZ[:, 2])]); hi_ = np.array([1.0, HZ[:, 1].max(), HZ[:, 2].max() + .01]); ext = max(hi_[2] - lo_[2], hi_[1] - lo_[1]); im = render(S2, T2, Cs, 'side', px=1200, box=(lo_, hi_)); dr = ImageDraw.Draw(im); sc = 1180 / ext
        for z in np.arange(math.ceil(lo_[2] * 50) / 50, lo_[2] + ext, .02): dr.line([(10 + (z - lo_[2]) * sc, 0), (10 + (z - lo_[2]) * sc, 1200)], fill=(255, 255, 0)); dr.text((12 + (z - lo_[2]) * sc, 2), '%.2f' % z, fill=(255, 255, 0))
        for y in np.arange(math.ceil(lo_[1] * 50) / 50, lo_[1] + ext, .02): dr.line([(0, 1190 - (y - lo_[1]) * sc), (1200, 1190 - (y - lo_[1]) * sc)], fill=(255, 255, 0)); dr.text((2, 1192 - (y - lo_[1]) * sc), '%.2f' % y, fill=(255, 255, 0))
        im.save(fp('3mouth'))   # (the grid over.mouth is read from: [[z, y] the corner, [z, y] the front])
    log('DONE')


if __name__ == '__main__':
    a = sys.argv[1:]; nm = [x for x in a if not x.startswith('--')][0]
    try: main(nm, a)
    except Exception: print(traceback.format_exc()); open(os.path.join(OUT, nm + '_log.txt'), 'a').write(traceback.format_exc() + '\nFAILED\n'); sys.exit(1)
