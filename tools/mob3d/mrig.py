"""Blender: rig an image-to-3D mimic as one skinned hide on the old mimic's joints (RS-971).

  blender-launcher.exe -b --factory-startup -P tools/mob3d/mrig.py -- <name>      (or: python tools/mob3d/mob.py rig <name>)

The mobs.json entry has "body": "mimic"; its picture is a chest on legs seen from the front quarter, its lid gaping open on teeth (the
MIMIC recipe). rig.py's helpers (the mesh load, the projection) and qrig.py's (paint_proj, colour_stats, colour_fix) are used as they are.
Writes out/<name>.json ({skin, rig}) in the packed form of the other kits, with rig.mimic = 1, the log out/<name>_log.txt ending in DONE,
and out/<name>_dbg.npz (the points in the chest's frame and their leading bone, for dbgplot.py).

The game's old mimic (m3dMimic) is a chest body lifted on its legs; its lid is hinged along the back of the chest's top and swings open
(lid.rotation.x = -open) on the breath, the wind-up and the bite; its legs swing at the hip as it scuttles. The kit's six bones are those:
body, lid, and four legs (leg0 left back, leg1 left front, leg2 right back, leg3 right front) - so the old hop and bite drive the hide
(m3dMimicKit).

Steps:
  frame   - up is up; the box's walls (a band of heights round the middle of the chest) give its two level axes, by the yaw of the tightest
            box round them (a chest is near square); front to back (z) is the axis the open lid leans along, the front away from it;
  box     - the walls' extents across and front to back; its bottom the lowest slice holding half the walls' share of the points (the legs
            below are thin; over.bot overrides), its top where the count falls off above the walls' densest slice (over.top overrides);
  lid     - the lid stands lifted over the box: a point above the line through the gap between the lower teeth and the lid's hanging
            teeth is the lid's (at the front just under the lid's lower edge on the front skin,
            at the back just over the walls' top, where the lid's back panel hangs; between them straight; over.lidLine [back, front] overrides, fractions of the height), eased over lidBlend x height; the hinge at the line's
            back end; a triangle across the line goes whole to the side of its middle, the points it shares copied with that side's
            weights (the lid opens on a gap, not a curtain of stretched skin); the lid's tilt (from the plane of its top) is logged and written as rig.open;
  squash  - legSquash/legThick: the legs pulled up toward the box's bottom and fattened round their own line (the picture's stilts);
  legs    - the points under the box bottom (eased over blend x height), each to the leg of its quarter (left/right, back/front);
  colour  - the mesh's own paint (own), or the picture's projection with its mirror and colour_fix (own false; the mimic's own paint was
            darker and more orange than its picture), the thin legs keeping their own paint (ownLegs: the projection catches the
            background round them); each region's colours checked against the picture (colour_stats); matFix moves each cluster of
            the paint's colours to the picture's over the points of it seen (mat_stats: brass, ivory, red, plank, dark); lidMirror
            paints the lid's back from its front.
"""
import os, sys, math, json
HERE_ = os.path.dirname(os.path.abspath(__file__))
_qs = open(os.path.join(HERE_, 'qrig.py'), encoding='utf-8').read()
_qcut = _qs.rindex('\ntry:\n    main_q()')
exec(compile(_qs[:_qcut], os.path.join(HERE_, 'qrig.py'), 'exec'), globals())
BB = ['body', 'lid', 'leg0', 'leg1', 'leg2', 'leg3']   # (leg0 left back, leg1 left front, leg2 right back, leg3 right front; left: x < 0, the old rig's s = -1)


def ss(e0, e1, x):
    q = np.clip((x - e0) / (e1 - e0), 0, 1); return q * q * (3 - 2 * q)


def kmeans(X, k, it=30, seed=0):
    r = np.random.default_rng(seed); C = X[r.choice(len(X), k, replace=False)].copy()
    for _ in range(it):
        L = np.argmin(((X[:, None, :] - C[None]) ** 2).sum(2), 1)
        for j in range(k):
            if (L == j).any(): C[j] = X[L == j].mean(0)
    return C, L


MAT = [('brass', lambda h, s, v: (h > 25) & (h < 62) & (s > .38) & (v > .5)), ('ivory', lambda h, s, v: (h > 20) & (h < 65) & (s <= .38) & (v > .62)),
       ('red', lambda h, s, v: ((h < 18) | (h > 335)) & (s > .45) & (v > .18)), ('plank', lambda h, s, v: (h >= 12) & (h <= 50) & (s > .12) & (v > .18) & (v <= .62)),
       ('dark', lambda h, s, v: v <= .12)]


def hsv(C):
    mx, mn = C.max(1), C.min(1); s = (mx - mn) / np.maximum(1e-4, mx); r, g, b = C[:, 0], C[:, 1], C[:, 2]; d = np.maximum(1e-4, mx - mn)
    h = np.where(mx == r, 60 * (((g - b) / d) % 6), np.where(mx == g, 60 * ((b - r) / d + 2), 60 * ((r - g) / d + 4))); return h, s, mx


def mat_stats(C, tag, ref=None):
    """the materials by colour (brass, ivory teeth, red tongue and gums, planks, the dark inside): each one's share and mean colour, 0-255"""
    h, s_, v = hsv(C); rows = {}
    for nm, f in MAT:
        m = f(h, s_, v); rows[nm] = dict(share=round(float(m.mean()), 3), mean=np.round(C[m].mean(0) * 255).astype(int).tolist() if m.sum() >= 10 else None)
    log('materials', tag, json.dumps(rows)); return rows


def mat_fix(C, smp, a):
    """RS-971 matFix: the mesh's own paint has the materials apart (brass, teeth, tongue, planks) but its hues and depths are its own; each
    cluster of its colours (matK of them) moved to the picture's median colour over the points of that cluster the picture sees, softly
    (each point by its nearness to the clusters' middles), so every material takes the picture's colour and the paint's grain stays"""
    seen = a > .5; K_ = int(RC.get('matK', 16)); Cc, L = kmeans(C, K_)
    sh = np.zeros((K_, 3)); nn = []
    for j in range(K_):
        ms = (L == j) & seen; nn.append(int(ms.sum()))
        if ms.sum() >= 60: sh[j] = np.median(smp[ms], 0) - C[L == j].mean(0)
    sg = float(RC.get('matSig', .07)); d2 = ((C[:, None, :] - Cc[None]) ** 2).sum(2); w = np.exp(-(d2 - d2.min(1, keepdims=True)) / (2 * sg * sg)); w /= w.sum(1, keepdims=True)
    out = np.clip(C + (w @ sh) * float(RC.get('matAmt', 1.0)), 0, 1)
    log('matFix: clusters', K_, 'seen', nn, 'shifts', np.round(sh * 255).astype(int).tolist())
    mat_stats(smp[seen], 'picture'); mat_stats(C, 'paint'); mat_stats(out, 'fixed')
    return out


def lid_mirror(C, S, lead, NB, zb0, zb1, yb, yf, H):
    """RS-971 lidMirror: the back of the lid is a guess, smooth and dark; it takes the paint of the lid's front at its mirror point front
    to back - planks, bands and corners (the lid only: the chest's front wall has the tongue on it)"""
    from mathutils.kdtree import KDTree
    X, Y, Z = S[:, 0], S[:, 1], S[:, 2]; zc = (zb0 + zb1) / 2; D = zb1 - zb0
    lid = lead == 1; fr = lid & (Z > zc + .2 * D); kd = KDTree(int(fr.sum())); ix = np.nonzero(fr)[0]
    for t, i in enumerate(ix): kd.insert(V(S[i]), t)
    kd.balance(); out = C.copy(); nm = 0; R_ = float(RC.get('mirrorR', .03)) * H
    bk = np.nonzero(lid & (Z < zc - .2 * D))[0]
    for i in bk:
        q, t, d = kd.find(V((X[i], Y[i], 2 * zc - Z[i])))
        if t is not None and d < R_:
            f = float(np.clip((zc - .2 * D - Z[i]) / (.1 * D), 0, 1)); out[i] = (1 - f) * C[i] + f * C[ix[t]]; nm += 1
    log('lidMirror: back points', len(bk), 'mirrored', nm)
    return out


def main_m():
    mo, me, P0, T, col = load()
    NB = neighbours(me); n = len(P0)
    proj, a = project_q(me, P0, col); smp = proj
    zmin = float(P0[:, 2].min()); H = float(P0[:, 2].max()) - zmin
    lo_, hi_ = RC.get('wallBand', [.42, .55])
    band = (P0[:, 2] > zmin + lo_ * H) & (P0[:, 2] < zmin + hi_ * H)
    c2 = np.median(P0[band][:, :2], 0); X2 = P0[band][:, :2] - c2
    def area(t):
        u = np.array([math.cos(t), math.sin(t)]); v = np.array([-u[1], u[0]]); a_, b_ = X2 @ u, X2 @ v
        return float(np.subtract(*np.percentile(a_, [99, 1])) * np.subtract(*np.percentile(b_, [99, 1])))
    t0 = min(np.radians(np.arange(0, 90, .5)), key=area)   # (a near-square chest: the yaw of the tightest box round its walls)
    u0 = np.array([math.cos(t0), math.sin(t0)]); v0 = np.array([-u0[1], u0[0]])
    top = P0[:, 2] > zmin + .8 * H; lidc = P0[top][:, :2].mean(0) - c2
    dp = u0 if abs(lidc @ u0) > abs(lidc @ v0) else v0; ax = v0 if dp is u0 else u0   # (front to back: the way the open lid leans)
    if lidc @ dp > 0: dp = -dp   # (the lid swings back: the front the other way)
    log('yaw of the box', round(math.degrees(t0), 1), 'lid lean', np.round(lidc, 4).tolist())
    if np.cross(np.r_[ax, 0], np.r_[dp, 0])[2] > 0: ax = -ax   # (a right-handed frame: x across, y up, z forward - det[ax, up, dp] = -cross(ax, dp).z; the first cut had it the wrong way, mirroring the hide and turning its faces inside out: all of it drawn as dkBack's dark inside)
    Q = P0[:, :2] - c2
    S = np.stack([Q @ ax, P0[:, 2] - zmin, Q @ dp], 1)
    if RC.get('flipZ'): S[:, 0] *= -1; S[:, 2] *= -1
    X, Y, Z = S[:, 0], S[:, 1], S[:, 2]
    bw = band
    x0, x1 = np.percentile(X[bw], [1, 99]); zb0, zb1 = np.percentile(Z[bw], [1, 99]); W = x1 - x0; D = zb1 - zb0
    xm = (x0 + x1) / 2; X -= xm; S[:, 0] = X; zm = (zb0 + zb1) / 2
    log('frame: height', round(H, 4), 'box width', round(W, 4), 'depth', round(D, 4))
    # the box's bottom: the lowest slice most of the width wide
    yB = None; cnt = [int(((Y > f * H) & (Y < (f + .02) * H)).sum()) for f in np.arange(0, 1, .02)]; ref = np.median(cnt[15:35])
    for k_, c_ in enumerate(cnt):   # (the legs are thin: the lowest slice with a fair share of the walls' points)
        if k_ > 1 and c_ > .5 * ref: yB = k_ * .02 * H; break
    log('slices', cnt)
    if OV.get('bot') is not None: yB = float(OV['bot']) * H
    if yB is None: yB = .3 * H
    # the box's top: the front wall's highest point
    pk = int(np.argmax(cnt[int(yB / H / .02):45])) + int(yB / H / .02); yT = .6 * H   # (the walls' densest slice, then up to where the count falls off: the top of the walls)
    for k_ in range(pk, len(cnt)):
        if cnt[k_] < .6 * cnt[pk]: yT = k_ * .02 * H; break
    if OV.get('top') is not None: yT = float(OV['top']) * H
    log('box: bottom', round(yB / H, 3), 'top', round(yT / H, 3), '(of the height)')
    lsq = float(RC.get('legSquash', 1)); lth = float(RC.get('legThick', 1))
    if lsq != 1 or lth != 1:   # (legSquash, legThick: the picture's legs are long thin stilts - each leg's points below the box's bottom pulled up toward it (heights times legSquash, its line's lean kept so the feet splay) and fattened round the leg's own line at that height (legThick), eased in over a few hundredths of the height under the box)
        Yo = Y.copy(); dn = np.clip((yB - Yo) / H, 0, None); ez = ss(0, .05, dn); m_ = Yo < yB
        for qx in (False, True):
            for qz in (False, True):
                lm = m_ & ((X > 0) == qx) & ((Z > zm) == qz)
                if lm.sum() < 20: continue
                bins = np.minimum(19, (dn[lm] / (yB / H + 1e-6) * 20).astype(int)); cx_ = np.zeros(20); cz_ = np.zeros(20); ok = np.zeros(20, bool)
                for b_ in range(20):
                    mb = bins == b_
                    if mb.sum() >= 3: cx_[b_] = X[lm][mb].mean(); cz_[b_] = Z[lm][mb].mean(); ok[b_] = True
                kk = np.nonzero(ok)[0]; cx_ = np.interp(np.arange(20), kk, cx_[kk]); cz_ = np.interp(np.arange(20), kk, cz_[kk])
                ix = np.nonzero(lm)[0]; lx = cx_[bins]; lz = cz_[bins]; f_ = 1 + (lth - 1) * ez[ix]
                S[ix, 0] = lx + (X[ix] - lx) * f_; S[ix, 2] = lz + (Z[ix] - lz) * f_
        S[m_, 1] = yB - (yB - Yo[m_]) * (1 + (lsq - 1) * ez[m_])
        X, Y, Z = S[:, 0], S[:, 1], S[:, 2]
        log('legs: squashed', lsq, 'thickened', lth, 'height', round((Y.max() - Y.min()) / H, 3), 'of the old')
    # the lid: above the line through the gap between the lower teeth and the lid, found at the back and at the front (the emptiest
    # height over the walls' top in each quarter); the hinge at the back end of that line
    def gap(m):
        hh, ee = np.histogram(Y[m & (Y > yT - .02 * H) & (Y < yT + .22 * H)], bins=24, range=(yT - .02 * H, yT + .22 * H))
        k = next((j for j in range(len(hh)) if hh[j] >= 3), 0); return float(ee[k]) - .015 * H, hh.tolist()   # (just under the lid's lower edge, the first height the skin starts again)
    mid = np.abs(X) < .4 * W
    hb_ = None; yb = yT + .01 * H; yf, hf_ = gap(mid & (Z > zb1 - .1 * D))   # (the lid's back panel hangs down behind the walls' top: the hinge there)   # (the outer skins: the teeth and the tongue inside fill the gap)
    if OV.get('lidLine'): yb, yf = [float(v) * H for v in OV['lidLine']]
    log('lid: gap at the back', round(yb / H, 3), hb_, 'at the front', round(yf / H, 3), hf_)
    lineY = yb + (yf - yb) * np.clip((Z - zb0) / D, -.2, 1.2)
    lb = float(RC.get('lidBlend', .012)) * H
    wl = ss(lineY - lb, lineY + lb, Y) if lb > 0 else (Y > lineY).astype(float)   # (lidBlend 0: hard - the cut below parts lid and chest)
    hz = zb0; yT_h = yb
    L_ = wl > .5
    if L_.sum() > 30:
        Xl = S[L_] - S[L_].mean(0); e_, v_ = np.linalg.eigh(Xl.T @ Xl); nn = v_[:, 0]; nn = nn if nn[1] > 0 else -nn
        opn = float(np.degrees(np.arctan2(-nn[2], nn[1])))
    else: opn = 40.0
    if OV.get('open') is not None: opn = float(OV['open'])
    log('lid: points', int(L_.sum()), 'open', round(opn, 1), 'deg')
    # the legs
    bl = float(RC.get('blend', .03)) * H
    wg = ss(yB + bl * .3, yB - bl, Y)
    Wt = []
    for i in range(n):
        q = (2 if X[i] > 0 else 0) + (1 if Z[i] > zm else 0)
        ws = [(1, wl[i] * (1 - wg[i])), (2 + q, wg[i])]
        rest = max(0.0, 1 - sum(f for _, f in ws)); ws.append((0, rest))
        ws = [(b, f) for b, f in ws if f > .004]; sm = sum(f for _, f in ws) or 1; Wt.append(sorted([(b, f / sm) for b, f in ws], key=lambda x: -x[1])[:4])
    lead = np.array([w[0][0] for w in Wt])
    log('weights: body', int((lead == 0).sum()), 'lid', int((lead == 1).sum()), 'legs', [int((lead == b).sum()) for b in (2, 3, 4, 5)], 'of', n)
    # colours
    if RC.get('own', True): out = np.clip(np.asarray(col, float)[:, :3], 0, 1); src = np.ones(n, int); log('paint: the mesh\'s own')
    else: out, src = paint_proj(a, smp, S, col, {'cx': 0.0}, H * float(RC.get('mirrorL', .08)), NB)
    lab = np.array([0 if lead[i] == 1 else 5 + (lead[i] - 2) % 2 if lead[i] in (2, 3) else 7 + (lead[i] - 4) % 2 if lead[i] in (4, 5) else (2 if Y[i] > yT - .1 * H else 4 if Y[i] < yB + .1 * H else 3) for i in range(n)])
    colour_stats(out, lab, smp, a, 'proj')
    if RC.get('colourFix', False): out = colour_fix(out, lab, smp, a, src, NB)
    if RC.get('matFix'): out = mat_fix(out, smp, a)
    if RC.get('lidMirror'): out = lid_mirror(out, S, lead, NB, zb0, zb1, yb, yf, H)
    if not RC.get('own', True) and RC.get('ownLegs', True):   # (the thin legs: the picture's projection catches the background round them - their own paint)
        lg = lead >= 2; out[lg] = np.clip(np.asarray(col, float)[lg, :3], 0, 1); log('legs: own paint', int(lg.sum()))
    crow, chue = colour_stats(out, lab, smp, a, 'final')
    if RC.get('dumpCol'): np.savez(os.path.join(OUT, NAME + '_col.npz'), S=S / H, own=np.asarray(col, float)[:, :3], smp=smp, a=a, lead=lead, T=np.asarray(T), out=out, yB=yB / H, yT=yT / H, yb=yb / H, yf=yf / H)   # (the colours' inputs, for working out the per-material fix)
    # the cut: a triangle with points on both sides of the lid's line goes whole to the side of its middle; the points it shares with
    # the other side are copied with its side's weights (the lid opens on a gap, the inside drawn dark, not a curtain of skin)
    TT = [tuple(int(v) for v in tt) for tt in T]; isL = lambda i: Wt[i][0][0] == 1
    side = lambda w: [(1, 1.0)] if w else [(0, 1.0)]
    dupk = {}; S2 = []; W2 = []; O2 = []; T2 = []; nc = 0
    for tt in TT:
        f = [isL(i) for i in tt]
        if all(f) or not any(f): T2.append(tt); continue
        cy = float(np.mean(Y[list(tt)])); cz = float(np.mean(Z[list(tt)])); wl_ = cy > yb + (yf - yb) * min(1.2, max(-.2, (cz - zb0) / D)); nc += 1
        t2 = []
        for i in tt:
            if isL(i) == wl_: t2.append(i); continue
            key = (i, wl_)
            if key not in dupk: dupk[key] = n + len(S2); S2.append(S[i]); W2.append(side(wl_)); O2.append(out[i])
            t2.append(dupk[key])
        T2.append(tuple(t2))
    if S2: S = np.vstack([S, np.array(S2)]); out = np.vstack([out, np.array(O2)]); Wt = Wt + W2; lead = np.r_[lead, [w[0][0] for w in W2]]
    log('cut: triangles across the lid line', nc, 'points copied', len(S2))
    if RC.get('lidSnap') and S2:   # (RS-976: the cut ran along triangle edges, a saw of little teeth on the lid's lower edge and the chest's rim - a pale zigzag of light through it with the lid all but shut, a ragged flap on the rim with it wide: each cut point and its copy laid on the lid's line, moved up or down only, when it lies within lidSnap x height of it)
        bs = float(RC['lidSnap']) * H; ns = 0
        for (i, _), j in dupk.items():
            ly = yb + (yf - yb) * min(1.2, max(-.2, (float(S[i, 2]) - zb0) / D))
            if abs(float(S[i, 1]) - ly) < bs: S[i, 1] = ly; S[j, 1] = ly; ns += 1
        log('cut: points laid on the line', ns, 'of', len(dupk))
    np.savez(os.path.join(OUT, NAME + '_dbg.npz'), S=S / H, b=lead, c=out)
    # out: scaled so the height is 1, the box's middle over the origin, the floor at y 0
    y0 = float(S[:, 1].min()); K = 1.0 / (float(S[:, 1].max()) - y0)   # (the squashed legs: the feet on the floor again and the top at 1)
    Gp = lambda p: [round(float(p[0] * K), 5), round(float((p[1] - y0) * K), 5), round(float((p[2] - zm) * K), 5)]
    TT = T2; used = sorted({i for tt in TT for i in tt}); remap = {o: k for k, o in enumerate(used)}
    Pp = [Gp(S[i]) for i in used]; Wu = [Wt[i] for i in used]; Cu = [out[i] for i in used]; Tu = [tuple(remap[i] for i in tt) for tt in TT]
    Ku = [1 for i in used]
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
                j=e_(jb), w=e_(bytes(wb_)), k=e_(bytes(Ku)), ref=[[round(float(x), 4) for x in np.mean(Cu, 0)]], bones=BB)
    def hip(b):
        m = (lead == b) & (S[:, 1] > yB - .06 * H)
        if m.sum() < 5: m = lead == b
        p = S[m].mean(0) if m.sum() else np.array([0, yB, zm]); return [round(float(p[0] * K), 4), round(float((yB - y0) * K), 4), round(float((p[2] - zm) * K), 4)]
    rig = {'mimic': 1, 'H': 1.0, 'W': round(W * K, 4), 'D': round(D * K, 4), 'bot': round((yB - y0) * K, 4), 'top': round((yT - y0) * K, 4),
           'hinge': [0, round((yT_h - y0) * K, 4), round((hz - zm) * K, 4)], 'gapF': round((yf - y0) * K, 4), 'open': round(opn, 2), 'hips': [hip(b) for b in (2, 3, 4, 5)]}
    if crow:
        gs = {}
        for nm, r_ in crow.items():
            if r_.get('pic'): gs.setdefault(GRP[nm], []).append((r_['seen'], r_['pic']))
        rig['cref'] = {g: [round(sum(w_ * c[k] for w_, c in v) / sum(w_ for w_, _ in v) / 255, 3) for k in range(3)] for g, v in gs.items()}
        rig['chue'] = [round(x, 4) for x in chue[:2]]
    log('rig', json.dumps(rig)); log('verts', len(Pp), 'tris', len(Tu))
    json.dump({'skin': skin, 'rig': rig}, open(os.path.join(OUT, NAME + '.json'), 'w'), separators=(',', ':'))
    log('DONE')


try:
    main_m()
except Exception:
    log(traceback.format_exc()); log('FAILED')
