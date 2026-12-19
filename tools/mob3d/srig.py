"""Blender: rig an image-to-3D snake as one skinned hide on a spine chain (RS-966).

  blender-launcher.exe -b --factory-startup -P tools/mob3d/srig.py -- <name>      (or: python tools/mob3d/mob.py rig <name>)

The snake's mobs.json entry has "body": "serpent". rig.py's helpers (the mesh load, the projection) and qrig.py's colour helpers
(paint_proj, colour_stats, colour_fix) are used as they are: their sources are run here without their mains. Writes out/<name>.json
({skin, rig}) in the packed form of the other kits, with rig.serpent = 1, the log out/<name>_log.txt ending in DONE, and check renders
out/<name>_*.png.

The hide is laid out STRAIGHT: the game's old serpent figure (m3dSerpent) is a tube swept along a line of spine points with a frame at
each (m3dSpineFrames: x across, y up, z along it toward the head), and the kit's bones are put on that same line in that same frame
(m3dSerpentKit), so a hide modelled straight along +z, its back up, bends exactly as the old tube did - its crawl, rear, strike and swim.

Steps:
  ends     - geodesic distance over the surface from any point, the farthest point from it, the farthest from that: the two tips; the
             head the one whose end is thicker (rig.headEnd 'a'/'b' to override);
  centre   - the points by their difference of geodesic distance to the two tips (constant round a section of a tube), in rings; each
             ring's middle a point of the centre line, smoothed, resampled by length;
  frame    - the ground: the plane of the centre line (the head's end left out, it may be raised), its normal up toward the camera;
             along the line, up the ground's normal square to the line, across their cross product;
  straight - each point by its nearest place on the line (near its ring's): along it (z), across (x) and up (y);
  colour   - from the picture where it sees the snake, the far side from its mirror image through the straight snake's middle plane, the
             rest filled along the surface; then the belly (points facing down) brought to the belly's colour with its plates;
  bones    - nBones (40) along the line from the tail's tip to the neck (the narrowest section behind the head; rig.neckS the neck's
             place as a share of the length), the last the head's; a jaw below the mouth's line, hinged at its back;
  weights  - each point between the two bones it lies between by its place along the line (the head's points all the head's), the
             jaw's points shared with it by how far below the mouth's line and forward of the hinge.
"""
import os, sys, math, json
HERE_ = os.path.dirname(os.path.abspath(__file__))
_qs = open(os.path.join(HERE_, 'qrig.py'), encoding='utf-8').read()
_qcut = _qs.rindex('\ntry:\n    main_q()')
exec(compile(_qs[:_qcut], os.path.join(HERE_, 'qrig.py'), 'exec'), globals())   # (qrig.py's and so rig.py's helpers: load, neighbours, gsmooth, project_q, paint_proj, colour_stats, colour_fix, ...)
import heapq
QU = QV = QPX = None   # (RS-966: the projection's picture coordinates per point and the picture, for the body texture)
exec(compile(_psrc.replace(_old, "    global QA, QS, QU, QV, QPX; QA = a.copy(); QS = smp.copy(); QU = U.copy(); QV = Vv.copy(); QPX = px\n" + _old), os.path.join(HERE_, 'rig.py'), 'exec'), globals())
NBN = int(RC.get('nBones', 40))
TENT = bool(RC.get('tentacle'))   # (batch 16 tentacle: one octopus arm - z from its thick base (0) to its thin tip (1), every bone along the whole length, no jaw, no belly plates, up the picture's up)
if TENT: RC.setdefault('mouthCut', False); RC.setdefault('neckS', 1.0); RC.setdefault('upZ', True)
SB = ['sp%d' % i for i in range(NBN)] + ['jaw']
JAWI = NBN


def geod(P, NB, s0):
    g = np.full(len(P), np.inf); g[s0] = 0; hq = [(0.0, s0)]
    while hq:
        d, i = heapq.heappop(hq)
        if d > g[i]: continue
        for j in NB[i]:
            nd = d + float(np.linalg.norm(P[i] - P[j]))
            if nd < g[j]: g[j] = nd; heapq.heappush(hq, (nd, j))
    g[~np.isfinite(g)] = g[np.isfinite(g)].max() if np.isfinite(g).any() else 0
    return g


def ends(P, NB):
    """the two tips: the farthest point (over the surface) from a point, and the farthest from that; the head's the thicker end"""
    big = max(range(len(NB)), key=lambda i: 0)   # (the first point; the mesh is one piece after load's join)
    if RC.get('pcaEnds'):   # (RS-971 pcaEnds: a short fat worm's farthest surface points go round its girth and into its hollow maw - take the tips at the two ends of its long axis instead)
        X = P - P.mean(0); w_, v_ = np.linalg.eigh(X.T @ X); pr = X @ v_[:, -1]; a = int(np.argmin(pr)); b = int(np.argmax(pr)); ga = geod(P, NB, a); gb = geod(P, NB, b)
    else:
        gA = geod(P, NB, big); a = int(np.argmax(gA)); ga = geod(P, NB, a); b = int(np.argmax(ga)); gb = geod(P, NB, b)
    Lg = float(ga[b])
    def thick(g):
        m = g < .06 * Lg; c = P[m].mean(0); return float(np.linalg.norm(P[m] - c, axis=1).mean())
    ta, tb = thick(ga), thick(gb)
    he = RC.get('headEnd')
    head_is_a = (he == 'a') if he in ('a', 'b') else (ta < tb if TENT else ta > tb)   # (a tentacle's 'head' end is its thin tip: z runs from the base)
    log('ends: a', a, 'b', b, 'surface length', round(Lg, 4), 'end sizes', round(ta, 4), round(tb, 4), '-> head', 'a' if head_is_a else 'b')
    return (a, ga, b, gb) if head_is_a else (b, gb, a, ga)


def resample(C, n):
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; L = seg[-1]
    t = np.linspace(0, L, n); return np.stack([np.interp(t, seg, C[:, k]) for k in range(3)], 1), t


def centre_line(P, gH, gT):
    """rings of the points by gT - gH (the tail's tip -Lg, the nose +Lg), their middles from the tail's tip to the nose"""
    u = gT - gH
    if RC.get('axisRings'):   # (RS-971: a worm's rings cut along its long axis, nose positive - the hollow of its maw, surface-far from both tips, stays in its own ring)
        X = P - P.mean(0); w_, v_ = np.linalg.eigh(X.T @ X); ax_ = v_[:, -1]; u = X @ ax_
        if np.corrcoef(u, gT - gH)[0, 1] < 0: u = -u
    lo, hi = u.min(), u.max(); nr = int(RC.get('rings', 140)); e = np.linspace(lo, hi, nr + 1); C = []
    for k in range(nr):
        m = (u >= e[k]) & (u < e[k + 1] + 1e-9)
        if m.sum() >= 4: C.append(P[m].mean(0))
    C = np.array(C)
    C = np.vstack([P[int(np.argmin(u))][None], C, P[int(np.argmax(u))][None]])   # (out to the two tips)
    for _ in range(int(RC.get('lineSmooth', 6))):   # (the ends kept)
        C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
    return resample(C, int(RC.get('lineN', 240)))


def ground(C, t):
    L = t[-1]; m = t < float(RC.get('groundTo', .8)) * L; X = C[m] - C[m].mean(0)
    w, v = np.linalg.eigh(X.T @ X); n = v[:, 0]
    if RC.get('upZ'): n = np.array([0, 0, 1.0])   # (batch 16 upZ: a side view's line has no plane of its own - up is the picture's up)
    if RC.get('upVec'): n = np.array(RC['upVec'], float); n /= np.linalg.norm(n)   # (RS-978 upVec: up given outright - a straight body seen from straight above has its back toward the camera, -y)
    if n @ np.array([0, -1.0, .5]) < 0: n = -n
    log('ground normal', np.round(n, 3).tolist(), 'spread', np.round(np.sqrt(w / m.sum()), 4).tolist())
    return n


def frames(C, n):
    Tg = np.gradient(C, axis=0); Tg /= np.linalg.norm(Tg, axis=1)[:, None]
    B = n[None, :] - (Tg @ n)[:, None] * Tg; B /= np.linalg.norm(B, axis=1)[:, None]
    N = np.cross(B, Tg); N /= np.linalg.norm(N, axis=1)[:, None]
    return Tg, N, B


def straighten(P, C, t, Tg, N, B, u, uC):
    """each point by its nearest place on the line among the segments near its ring's (uC: the ring value at each line point)"""
    n = len(P); out = np.zeros((n, 3)); S = len(C) - 1; W = max(3, int(float(RC.get('window', .035)) * S))
    j0 = np.clip(np.searchsorted(uC, u), 0, S)   # (only the segments near the point's own ring: on the inside of a bend the nearest may be across it)
    best = np.full(n, np.inf)
    for dj in range(-W, W + 1):
        j = np.clip(j0 + dj, 0, S - 1); A = C[j]; Bq = C[j + 1]; d = Bq - A; ll = (d * d).sum(1)
        f = np.clip(((P - A) * d).sum(1) / np.maximum(ll, 1e-12), 0, 1); Q = A + d * f[:, None]; dist = np.linalg.norm(P - Q, axis=1)
        k = dist < best; best[k] = dist[k]
        if not k.any(): continue
        s = t[j] + f * (t[j + 1] - t[j]); Nn = N[j] * (1 - f)[:, None] + N[j + 1] * f[:, None]; Bn = B[j] * (1 - f)[:, None] + B[j + 1] * f[:, None]
        rel = P - Q; out[k, 0] = (rel * Nn).sum(1)[k]; out[k, 1] = (rel * Bn).sum(1)[k]; out[k, 2] = s[k]
    return out


def profile(S, L, nb=200):
    """per stretch of the length: the half width, the top and the bottom"""
    e = np.linspace(0, L, nb + 1); w = np.zeros(nb); top = np.zeros(nb); bot = np.zeros(nb)
    for k in range(nb):
        m = (S[:, 2] >= e[k]) & (S[:, 2] < e[k + 1])
        if m.sum() >= 6: w[k] = np.percentile(np.abs(S[m, 0]), 95); top[k] = np.percentile(S[m, 1], 97); bot[k] = np.percentile(S[m, 1], 3)
    for arr in (w, top, bot):   # (gaps filled from their neighbours)
        z = arr == 0
        if z.any() and (~z).any(): arr[z] = np.interp(np.nonzero(z)[0], np.nonzero(~z)[0], arr[~z])
    return (e[:-1] + e[1:]) / 2, w, top, bot


def drop_islands(mo, me, P, T, col):
    """(RS-966) loose bits apart from the body (a horn the mesher left floating) dropped: their geodesics were none, so they sat at the tail's ring and stretched across the body"""
    NB = neighbours(me); lab = np.full(len(P), -1); k = 0
    for s0 in range(len(P)):
        if lab[s0] >= 0: continue
        st = [s0]; lab[s0] = k
        while st:
            i = st.pop()
            for j in NB[i]:
                if lab[j] < 0: lab[j] = k; st.append(j)
        k += 1
    if k < 2: return mo, me, P, T, col
    keep = lab == np.argmax(np.bincount(lab)); log('islands', k, 'dropped verts', int((~keep).sum()))
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.nonzero(~keep)[0]], context='VERTS'); bm.to_mesh(me); bm.free(); me.update(); me.calc_loop_triangles()
    P = np.array([v.co[:] for v in me.vertices], dtype=np.float64); T = np.array([t.vertices[:] for t in me.loop_triangles], dtype=np.int64)
    return mo, me, P, T, col[keep]


def main_s():
    mo, me, P0, T, col = drop_islands(*load())
    NB = neighbours(me); n = len(P0)
    proj, a = project_q(me, P0, col); smp = QS if QS is not None else proj
    h, gH, tl, gT = ends(P0, NB)
    C, t = centre_line(P0, gH, gT); L = float(t[-1])
    nrm = ground(C, t); Tg, N, B = frames(C, nrm)
    u = gT - gH
    if RC.get('axisRings'):   # (RS-971: the worm's ring value along its long axis, as centre_line cut it)
        X_ = P0 - P0.mean(0); w_, v_ = np.linalg.eigh(X_.T @ X_); u2 = X_ @ v_[:, -1]; u = u2 if np.corrcoef(u2, u)[0, 1] > 0 else -u2
    uC = np.interp(t, [0, L], [u.min(), u.max()])   # (a ring value along the line, near enough: the points' own search the segments either side)
    # (each line point's ring value measured: the points nearest it, their mean u)
    from mathutils.kdtree import KDTree
    kd = KDTree(n)
    for i in range(n): kd.insert(V(P0[i]), i)
    kd.balance()
    uC = np.array([np.mean([u[i] for (_, i, _) in kd.find_n(V(c), 12)]) for c in C]); uC = np.maximum.accumulate(uC)
    S = straighten(P0, C, t, Tg, N, B, u, uC)
    if float(RC.get('rigidHead', 0)) > 0:   # (batch 13: the head and its horns carried whole in one frame, the line's from rigidHead x L behind the nose to the nose, blended over rigidBand x L behind it - a neck that curls up into a level head sheared the horns into shards)
        sR = L * (1 - float(RC['rigidHead'])); bd = L * float(RC.get('rigidBand', .04)); jR = int(np.searchsorted(t, sR)); jR = min(jR, len(C) - 2)
        Th = C[-1] - C[jR]; Th /= np.linalg.norm(Th); Bh = nrm - (Th @ nrm) * Th; Bh /= np.linalg.norm(Bh); Nh = np.cross(Bh, Th)
        rel = P0 - C[jR]; RG = np.stack([rel @ Nh, rel @ Bh, t[jR] + rel @ Th], 1)
        near = (np.linalg.norm(P0 - C[-1], axis=1) < (L - sR)) & (S[:, 2] > sR)
        wq = np.clip((S[:, 2] - (sR - bd)) / max(bd, 1e-9), 0, 1); wq[near] = 1
        S = S * (1 - wq[:, None]) + RG * wq[:, None]; log('rigid head from', round(sR / L, 3), 'L, points', int((wq > .99).sum()), 'blended', int(((wq > 0) & (wq < .99)).sum()))
    # (the middle across and up: the line through the ring middles is the middle of the skin, not of the body's bulk; each stretch's
    # middle by its widest points set on 0)
    zc, w, top, bot = profile(S, L)
    xl, xr = profile_x(S, L, zc); S[:, 0] -= np.interp(S[:, 2], zc, gsmooth_1d((xl + xr) / 2, 30))
    yc = (top + bot) / 2; S[:, 1] -= np.interp(S[:, 2], zc, gsmooth_1d(yc, 30))
    zc, w, top, bot = profile(S, L)
    # the neck: the narrowest section behind the head's widest
    hw_i = np.nonzero(zc > L * .9)[0]; hk = int(hw_i[np.argmax(w[hw_i])]); wh = w[hk]
    if RC.get('neckS') is not None: sN = float(RC['neckS']) * L
    else:
        b_ = np.nonzero((zc < zc[hk]) & (zc > zc[hk] - 2.5 * wh))[0]; sN = float(zc[b_[np.argmin(w[b_])]]) if len(b_) else zc[hk] - 1.5 * wh
        sN = min(sN, zc[hk] - .6 * wh)
    R0 = float(np.median(w[(zc > .3 * L) & (zc < .7 * L)]))
    log('length', round(L, 4), 'body half width', round(R0, 4), 'head half width', round(wh, 4), 'at', round(zc[hk] / L, 4), 'neck at', round(sN / L, 4), 'L')
    # the jaw: below the mouth's line from the hinge to the nose
    hingeZ = max(sN + .1 * (L - sN), L - float(RC.get('mouthLen', 3.3)) * wh); mf = float(RC.get('mouthY', .56))   # (the mouth's corner mouthLen head half widths back from the nose, behind the eye; its line mouthY of the way up the head)
    ymouth = np.interp(S[:, 2], zc, bot + mf * (top - bot))
    JL = RC.get('jawLine')   # (RS-980 jawLine [[z0, y0], [z1, y1]]: the gape's line given outright, in the kit's units (neck at z 1), from the mouth's corner (the hinge) forward - a mouth modelled wide open, the sandworm's, has no mouth line at a share of the head's height)
    if JL:
        (jz0, jy0), (jz1, jy1) = [[float(v) * sN for v in p] for p in JL]; fy = lambda z: jy0 + (z - jz0) * (jy1 - jy0) / (jz1 - jz0)
        hingeZ = jz0; ymouth = fy(S[:, 2])
    band = .12 * float(np.interp(hingeZ, zc, top - bot))
    ss = lambda e0, e1, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - e0) / (e1 - e0), 0, 1))
    rz = ss(hingeZ - .6 * wh, hingeZ + .5 * wh, S[:, 2])
    wj = ss(band, -band, S[:, 1] - ymouth) * rz
    # (the mouth cut: forward of the hinge the skin is split along the mouth's line - each triangle to the jaw or the head by its middle,
    # a point on the line copied, one for each - so the jaw opens on a gap, the hide's inside dark, not a curtain of skin stretched down)
    TRc = np.array([tt.vertices[:] for tt in me.loop_triangles], dtype=np.int64); cen = S[TRc].mean(1)
    cut = ss(hingeZ - .6 * wh, hingeZ + .5 * wh, cen[:, 2]) > .02; lowT = cen[:, 1] < (fy(cen[:, 2]) if JL else np.interp(cen[:, 2], zc, bot + mf * (top - bot)))
    lowV = np.zeros(n, bool); upV = np.zeros(n, bool); lowV[TRc[cut & lowT].ravel()] = True; upV[TRc[cut & ~lowT].ravel()] = True
    dup = np.nonzero(lowV & upV)[0]; DUP = {int(v): n + k for k, v in enumerate(dup)}
    for t_ in np.nonzero(cut & lowT)[0]: TRc[t_] = [DUP.get(int(v), int(v)) for v in TRc[t_]]
    inz = rz > .02; wj = np.where(inz, np.where(lowV & ~upV, rz, 0.0), wj)
    if TENT or RC.get('noJaw'): wj = np.zeros(n)   # (in the cut: below the line the jaw's by the hinge's ramp, above it none)   (RS-980 noJaw: a round maw with no hinged jaw - the purple worm - the head carried whole, mandibles and all)
    if RC.get('mouthCut', True) and not RC.get('noJaw') and len(dup):
        S = np.vstack([S, S[dup]]); wj = np.concatenate([wj, rz[dup]]); n0 = n; n = len(S); log('mouth cut: points copied', len(dup), 'triangles to the jaw', int((cut & lowT).sum()))
    else: TRc = np.array([tt.vertices[:] for tt in me.loop_triangles], dtype=np.int64); n0 = n; dup = np.array([], int)
    hy = float(fy(hingeZ)) if JL else float(np.interp(hingeZ, zc, bot + mf * (top - bot)))
    # weights: the chain's bones at even steps from the tail's tip (0) to the neck (sN)
    zb = np.linspace(0, sN, NBN); W = []
    for i in range(n):
        z = S[i, 2]
        if z >= sN: ws = [(NBN - 1, 1.0)]
        else:
            f = z / sN * (NBN - 1); i0 = min(NBN - 2, int(f)); k = f - i0; ws = [(i0, 1 - k), (i0 + 1, k)]
        if wj[i] > .01:
            ws = [(b, f_ * (1 - wj[i])) for b, f_ in ws] + [(JAWI, float(wj[i]))]
        ws = [x for x in ws if x[1] > .004]; sm = sum(f_ for _, f_ in ws); W.append(sorted([(b, f_ / sm) for b, f_ in ws], key=lambda x: -x[1])[:4])
    # colours: the picture, mirrored through the straight snake's middle plane, filled
    Sx = S; S = S[:n0]   # (the colours on the points as they were; the mouth's copies take their originals' after)
    Ps = S.copy(); out, src = paint_proj(a, smp, Ps, col, {'cx': 0.0}, L * float(RC.get('mirrorL', .08)), NB)
    me.update(); NRM0 = np.array([v.normal[:] for v in me.vertices])
    j_ = np.clip(np.searchsorted(t, S[:, 2]), 0, len(t) - 1); ny = (NRM0 * B[j_]).sum(1)
    lab = np.where(S[:, 2] > sN, 0, np.where(S[:, 2] < .2 * L, 9, np.where(ny > .5, 2, np.where(ny < -.4, 4, 3))))
    colour_stats(out, lab, smp, a, 'proj')
    if RC.get('colourFix', True): out = colour_fix(out, lab, smp, a, src, NB)
    # the belly: what faces down, brought to the belly's colour, darker seams between its plates
    seen = a > .5; lowf = seen & (ny < -.05) & (ny > -.6) & (S[:, 2] < sN)
    if RC.get('belly'): bc = np.array(RC['belly'], float) / 255
    elif lowf.sum() > 30:
        Lm = smp[lowf] @ LUM; bc = np.median(smp[lowf][Lm >= np.percentile(Lm, 70)], 0)
    else: bc = np.array([.85, .8, .65])
    wb = ss(float(RC.get('bellyA', -.15)), float(RC.get('bellyB', -.6)), ny) * (S[:, 2] < L - .2 * (L - sN))
    if TENT: wb = np.zeros(len(S))   # (an arm's underside is its suckers, from the picture: no plates)
    pitch = L / float(RC.get('plates', 150)); ph = (S[:, 2] / pitch) % 1; seam = 1 - .22 * ss(.82, .97, ph) * ss(1.0, .9, ph)
    bel = bc[None, :] * (seam * (1 - .08 * np.abs(S[:, 0]) / max(1e-4, R0)))[:, None]
    out = out * (1 - wb[:, None]) + bel * wb[:, None]
    crow, chue = colour_stats(out, lab, smp, a, 'final')
    TR = np.array([tt.vertices[:] for tt in me.loop_triangles], dtype=np.int64)
    stex = None
    if RC.get('texture', True) and QU is not None:
        stex, tz = bake(S, TR, a, out, wb, bc, pitch, R0, L)
    log('belly colour', np.round(bc * 255).astype(int).tolist(), 'points', int((wb > .5).sum()))
    # paint class: 1 the scales, 2 the belly, 0 nothing to recolour (none yet)
    kc = np.where(wb > .5, 2, 1)
    S = Sx; out = np.vstack([out, out[dup]]); kc = np.concatenate([kc, kc[dup]])
    # out: scaled to the neck's place, z from the tail's tip
    K = 1.0 / sN
    Gp = lambda p: [round(float(p[0] * K), 5), round(float(p[1] * K), 5), round(float(p[2] * K), 5)]
    keep = [tuple(int(v) for v in tt) for tt in TRc]
    used = sorted({i for tt in keep for i in tt}); remap = {o: k for k, o in enumerate(used)}
    Pp = [Gp(S[i]) for i in used]; Wu = [W[i] for i in used]; Cu = [out[i] for i in used]; Ku = [int(kc[i]) for i in used]; Tu = [tuple(remap[i] for i in tt) for tt in keep]
    lo = [min(p[k] for p in Pp) for k in range(3)]; hi = [max(p[k] for p in Pp) for k in range(3)]
    assert len(Pp) < 65536
    e_ = lambda b: base64.b64encode(b).decode()
    jb = bytes(x for w_ in Wu for x in ([b for b, _ in w_] + [0] * (4 - len(w_))))
    wb_ = bytearray()
    for w_ in Wu:
        q = [int(round(f * 255)) for _, f in w_]; q[0] += 255 - sum(q); wb_ += bytes([max(0, min(255, x)) for x in q] + [0] * (4 - len(w_)))
    skin = dict(lo=[round(x, 5) for x in lo], hi=[round(x, 5) for x in hi],
                p=e_(b''.join(struct.pack('<3H', *[int(round((p[k] - lo[k]) / (hi[k] - lo[k] or 1) * 65535)) for k in range(3)]) for p in Pp)),
                c=e_(bytes(max(0, min(255, int(round(x * 255)))) for c in Cu for x in c)), i=e_(b''.join(struct.pack('<3H', *tt) for tt in Tu)),
                j=e_(jb), w=e_(bytes(wb_)), k=e_(bytes(Ku)), ref=[[round(float(x), 4) for x in np.mean([c for c, k in zip(Cu, Ku) if k == 1] or [[.5, .5, .5]], 0)]], bones=SB)
    mid = (zc > .25 * L) & (zc < .75 * L)
    rig = {'serpent': 1, 'n': NBN, 'tentacle': 1 if TENT else 0, 'L': round(L * K, 4), 'R': round(R0 * K, 5), 'top': round(float(np.median(top[mid])) * K, 5), 'bot': round(float(np.median(bot[mid])) * K, 5),
           'head': [round(float(wh * K), 5), round(float(np.interp(zc[hk], zc, top)) * K, 5), round(float(np.interp(zc[hk], zc, bot)) * K, 5)],
           'jaw': [0, round(hy * K, 5), round(hingeZ * K, 5)], 'nose': round(L * K, 4),
           'prof': [[round(float(z * K), 4), round(float(x * K), 5), round(float(y0 * K), 5), round(float(y1 * K), 5)] for z, x, y0, y1 in zip(zc[::5], w[::5], bot[::5], top[::5])]}
    if crow:
        gs = {}
        for nm, r_ in crow.items():
            if r_.get('pic'): gs.setdefault(GRP[nm], []).append((r_['seen'], r_['pic']))
        rig['cref'] = {g: [round(sum(w_ * c[k] for w_, c in v) / sum(w_ for w_, _ in v) / 255, 3) for k in range(3)] for g, v in gs.items()}
        rig['chue'] = [round(x, 4) for x in chue[:2]]
    # (the picture's own pose, for the comparison: the line from the tail's tip to the neck in the ground's frame - y its normal, x the
    # picture's across turned square to it - and where the picture's camera stood, as a direction)
    e1 = np.array([1.0, 0, 0]) - nrm[0] * nrm; e1 /= np.linalg.norm(e1); e3 = np.cross(e1, nrm); cg = C.mean(0)
    tq = np.linspace(0, sN, 41); Lq = np.stack([np.interp(tq, t, C[:, k]) for k in range(3)], 1) - cg
    rig['pic'] = {'line': [[round(float(q @ e1) * K, 4), round(float(q @ nrm) * K, 4), round(float(q @ e3) * K, 4)] for q in Lq],
                  'view': [round(float(v), 4) for v in (np.array([0, -1.0, 0]) @ e1, np.array([0, -1.0, 0]) @ nrm, np.array([0, -1.0, 0]) @ e3)]}
    if stex is not None:
        save_png(stex, os.path.join(OUT, NAME + '_stex.png')); rig['stz'] = [round(tz[0] * K, 5), round(tz[1] * K, 5)]   # (pack.py puts the texture in as a JPEG, rig.stex; stz its length's ends)
    log('rig', json.dumps({k: v for k, v in rig.items() if k != 'prof'})); log('verts', len(Pp), 'tris', len(Tu))
    json.dump({'skin': skin, 'rig': rig}, open(os.path.join(OUT, NAME + '.json'), 'w'), separators=(',', ':'))
    if SHOTS: shots_s(TRc, S, out, W, kc, zb, hingeZ, hy)
    log('DONE')


def bake(S, TR, a, out, wb, bc, pitch, R0, L):
    """RS-966 the body texture: the straight hide unrolled - across the texture its length (z), down it the way round (the angle
    atan2(x, y) from the back, the seam under the belly) - each texel's place on the skin found by a ray in from outside at that
    length and angle; where the picture saw that place squarely, the picture's own pixel there (by the projection's coordinates over
    the triangle), where it didn't, its mirror image's across the middle plane, else the points' own filled colours; then the belly's
    plates. Vertex colours hold a few pixels of the picture each: the python's blotches and the asp's bands came out smudges"""
    from mathutils.bvhtree import BVHTree
    TW, TH = int(RC.get('texW', 2048)), int(RC.get('texH', 256))
    bvh = BVHTree.FromPolygons([tuple(map(float, p)) for p in S], [tuple(map(int, t)) for t in TR])
    z0, z1 = float(S[:, 2].min()), float(S[:, 2].max()); RB = float(np.abs(S[:, :2]).max()) * 3 + 1e-3
    zs = z0 + (np.arange(TW) + .5) / TW * (z1 - z0); th = -np.pi + (np.arange(TH) + .5) / TH * 2 * np.pi
    FI = np.full((TH, TW), -1, np.int64); LOC = np.zeros((TH, TW, 3))
    for r, t_ in enumerate(th):
        d = V((math.sin(t_), math.cos(t_), 0))
        for c, z in enumerate(zs):
            hit = bvh.ray_cast(V((d.x * RB, d.y * RB, z)), -d, RB * 1.2)
            if hit[0] is not None: FI[r, c] = hit[2]; LOC[r, c] = hit[0][:]
    ok = FI >= 0; f = FI[ok]; A = S[TR[f, 0]]; B_ = S[TR[f, 1]]; C_ = S[TR[f, 2]]; p = LOC[ok]
    v0 = B_ - A; v1 = C_ - A; v2 = p - A; d00 = (v0 * v0).sum(1); d01 = (v0 * v1).sum(1); d11 = (v1 * v1).sum(1); d20 = (v2 * v0).sum(1); d21 = (v2 * v1).sum(1)
    den = np.maximum(d00 * d11 - d01 * d01, 1e-20); bv = (d11 * d20 - d01 * d21) / den; bw = (d00 * d21 - d01 * d20) / den; bu = 1 - bv - bw
    Bc = np.clip(np.stack([bu, bv, bw], 1), 0, 1); Bc /= Bc.sum(1)[:, None]
    I3 = TR[f]; itp = lambda X: (X[I3] * Bc[..., None]).sum(1) if X.ndim > 1 else (X[I3] * Bc).sum(1)
    Uq, Vq, aq, oq, wq = itp(QU), itp(QV), itp(a), itp(out), itp(wb)
    h, w = QPX.shape[:2]
    def samp(U_, V_):   # (bilinear, in the picture's sRGB)
        U_ = np.clip(U_, 0, w - 1.001); V_ = np.clip(V_, 0, h - 1.001); x0 = np.floor(U_).astype(int); y0 = np.floor(V_).astype(int); fx = (U_ - x0)[:, None]; fy = (V_ - y0)[:, None]
        return (QPX[y0, x0] * (1 - fx) + QPX[y0, x0 + 1] * fx) * (1 - fy) + (QPX[y0 + 1, x0] * (1 - fx) + QPX[y0 + 1, x0 + 1] * fx) * fy
    pic = samp(Uq, Vq)
    IMG = np.zeros((TH, TW, 3)); AQ = np.zeros((TH, TW)); IMG[ok] = pic; AQ[ok] = aq; OQ = np.zeros((TH, TW, 3)); OQ[ok] = oq; WQ = np.zeros((TH, TW)); WQ[ok] = wq
    # (the far side: the mirror texel, the angle's sign turned - row r to TH-1-r)
    MI = IMG[::-1]; MA = AQ[::-1]
    ka = np.clip((AQ - .25) / .5, 0, 1)[..., None]; km = np.clip((MA - .25) / .5, 0, 1)[..., None] * (1 - ka)
    # (the fill's light level matched to the picture's: the points' colours are smoother, a little brighter on the back)
    col = IMG * ka + MI * km + OQ * (1 - ka - km)
    pz = ((zs[None, :] / pitch) % 1); ssf = lambda e0, e1, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - e0) / (e1 - e0), 0, 1))
    seam = 1 - .25 * ssf(.8, .96, pz) * ssf(1.0, .9, pz); bel = bc[None, None, :] * seam[..., None] * (1 - .06 * np.abs(np.sin(th))[:, None, None])
    col = col * (1 - WQ[..., None]) + bel * WQ[..., None]
    miss = ~ok
    if miss.any():   # (the tips, where no ray met the skin: the nearest texel along the length)
        for r in range(TH):
            okr = ok[r]
            if okr.any() and (~okr).any():
                idx = np.nonzero(okr)[0]; nn = idx[np.clip(np.searchsorted(idx, np.arange(TW)), 0, len(idx) - 1)]; col[r, ~okr] = col[r, nn[~okr]]
    log('texture', TW, 'x', TH, 'hit', int(ok.sum()), 'of', ok.size, 'picture', round(float((ka[..., 0] > .5).mean()), 3), 'mirror', round(float((km[..., 0] > .5).mean()), 3))
    return (np.clip(col, 0, 1) * 255).round().astype(np.uint8)[::-1], (z0, z1)   # (row 0 the image's top: angle +pi there, the texture's v = 1)


def save_png(A, fp):   # (Blender's Python has no PIL: through a Blender image, rows bottom up)
    hh, ww = A.shape[:2]; im = bpy.data.images.new('stex', ww, hh, alpha=False); im.colorspace_settings.name = 'sRGB'
    rgba = np.concatenate([A[::-1].astype(np.float32) / 255, np.ones((hh, ww, 1), np.float32)], 2)
    im.pixels.foreach_set(rgba.ravel()); im.filepath_raw = fp; im.file_format = 'PNG'; im.save()


def profile_x(S, L, zc):
    """per stretch: the left and right edges (the 3rd and 97th percentiles across)"""
    e = np.linspace(0, L, len(zc) + 1); xl = np.zeros(len(zc)); xr = np.zeros(len(zc)); ok = np.zeros(len(zc), bool)
    for k in range(len(zc)):
        m = (S[:, 2] >= e[k]) & (S[:, 2] < e[k + 1])
        if m.sum() >= 6: xl[k] = np.percentile(S[m, 0], 3); xr[k] = np.percentile(S[m, 0], 97); ok[k] = True
    for arr in (xl, xr): arr[~ok] = np.interp(np.nonzero(~ok)[0], np.nonzero(ok)[0], arr[ok])
    return xl, xr


def gsmooth_1d(x, k):
    x = np.array(x, float)
    for _ in range(k): x[1:-1] = (x[:-2] + 2 * x[1:-1] + x[2:]) / 4
    return x


def shots_s(TRc, S, col, W, KC, zb, hz, hy):
    sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    S = np.stack([S[:, 0], -S[:, 2], S[:, 1]], 1)   # (shown in Blender's frame: x across, -y along toward the head, z up - a turn, not a mirror)
    m = bpy.data.meshes.new('s'); m.from_pydata([tuple(p) for p in S], [], [tuple(int(v) for v in tt) for tt in TRc]); m.update()
    ob = bpy.data.objects.new('s', m); sc.collection.objects.link(ob)
    lin = lambda c: [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
    pal = [colorsys.hsv_to_rgb((i * .37) % 1, .75, .95) for i in range(len(SB))]
    for an, cs in (('col', [lin(c) for c in col.tolist()]), ('wt', [tuple(sum(pal[b][x] * f for b, f in w) for x in range(3)) for w in W]), ('kc', [(.9, .15, .1) if k == 1 else (.2, .2, .9) for k in KC])):
        a_ = m.color_attributes.new(an, 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(cs): a_.data[i].color = (c[0], c[1], c[2], 1)
    mat = bpy.data.materials.new('vc'); mat.use_nodes = True; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']; bs.inputs['Roughness'].default_value = .6
    an = nt.nodes.new('ShaderNodeAttribute'); nt.links.new(an.outputs['Color'], bs.inputs['Base Color']); m.materials.append(mat)
    sc.render.engine = 'BLENDER_EEVEE'; sc.render.film_transparent = True
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs['Color'].default_value = (.6, .6, .6, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 2.5; sun.rotation_euler = (math.radians(40), 0, math.radians(-30)); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'
    lo = S.min(0); hi = S.max(0); mid = V(((lo + hi) / 2).tolist()); Lz = float(hi[1] - lo[1])
    hz0 = -float(np.percentile(-S[:, 1], 99.9)); hm = S[:, 1] < -zb[-1]
    if hm.sum() < 10: hm = S[:, 1] < -zb[-1] * .85   # (batch 16: a tentacle has no head beyond its last bone - its tip end shown)
    hsz = (zb[-1] + hz0 * -1) * 0 + (abs(hz0) - zb[-1]) * 1.6 + 2 * float(np.percentile(np.abs(S[hm, 0]), 95))
    views = (('side', 'col', (1, 0, 0), Lz * 1.05, 1600, 260), ('top', 'col', (0, 0, 1), Lz * 1.05, 1600, 260), ('under', 'col', (0, 0, -1), Lz * 1.05, 1600, 260), ('wt', 'wt', (1, 0, 0), Lz * 1.05, 1600, 260),
             ('head', 'col', (1, 0, 0), None, 700, 500), ('headwt', 'wt', (1, 0, 0), None, 700, 500), ('head3q', 'col', (1, -.4, .3), None, 700, 500), ('headtop', 'col', (0, 0, 1), None, 700, 500))
    for vn, attr, d, osz, rx, ry in views:
        an.attribute_name = attr; sc.render.resolution_x = rx; sc.render.resolution_y = ry
        tgt = mid if osz else V((0, -(zb[-1] + abs(hz0)) / 2, 0)); cam.data.ortho_scale = osz or hsz
        dv = V(d).normalized(); cam.location = tgt + dv * Lz
        R90 = math.radians(90)
        cam.rotation_euler = (R90, 0, R90) if d == (1, 0, 0) else (0, 0, R90) if d == (0, 0, 1) else (2 * R90, 0, R90) if d == (0, 0, -1) else (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(OUT, NAME + '_' + vn + '.png'); bpy.ops.render.render(write_still=True)


import colorsys
try:
    main_s()
except Exception:
    traceback.print_exc(); log('FAILED')
