"""Blender: rig an image-to-3D shark (or other fish) as one skinned hide on a short spine chain and a jaw (RS-969).

  blender-launcher.exe -b --factory-startup -P tools/mob3d/fishrig.py -- <name>      (or: python tools/mob3d/mob.py rig <name>)

The mobs.json entry has "body": "fish"; its picture is the fish swimming level in strict profile, the head on the left (the FISH
recipe). rig.py's helpers (the mesh load, the projection) and qrig.py's (turn_frame, paint_proj, colour_stats, colour_fix) are used as
they are. Writes out/<name>.json ({skin, rig}) in the packed form of the other kits, with rig.fish = 1, the log out/<name>_log.txt
ending in DONE and out/<name>_dbg.npz (dbgplot.py).

The game's old shark (m3dFish) is a body that bobs and lunges, its front swaying a little and its tail swinging side to side at one
joint. The kit is a chain of nBones (default 7) spine bones from the snout to the tail fin (sp0 the head end), each the child of the one
before it in the game, and a jaw: m3dFishKit lays the chain along the old body and swims it in a wave running down it (the tail's
swing the most), the old figure's bob, lunge and pitch moving the whole.

Steps:
  frame   - qrig's turn_frame (the head the picture's left; groundFit levels a tilted mesh), then x across, y up, z forward; autoYaw lays
            a three-quarter body straight (the line from the tail stock's middle to the snout's), level pitches it (the line through
            the body's middle sections, fins left out by a median, laid level);
  spine   - the joints at even steps along the length from the snout (sp0's joint 0.08 L behind the snout, the last on the tail
            stock); each point's weights a hat between its two nearest joints by its place along the length (the fins with the body
            beside them), eased by `blend`; the tail fin all the last bone's;
  jaw     - the mouth's line from the snout's underside back to its corner: over.mouth [[z, y], [z, y]] (fractions: z of the length from
            the tail, y of the height), straight between; a triangle in front of the corner and under the line (down to jawDepth) is
            the jaw's; the points the two sides share are copied and laid on the line (the jaw opens on a gap, not a curtain of skin);
  colour  - the picture where it sees the fish, the far side its mirror across the middle, the rest (the belly, the top) filled along
            the surface; each region (head, back, flank, belly, tail) brought to the picture's own colours (colour_fix); or `own`.
"""
import os, sys, math, json
HERE_ = os.path.dirname(os.path.abspath(__file__))
_qs = open(os.path.join(HERE_, 'qrig.py'), encoding='utf-8').read()
_qcut = _qs.rindex('\ntry:\n    main_q()')
exec(compile(_qs[:_qcut], os.path.join(HERE_, 'qrig.py'), 'exec'), globals())


def ss(e0, e1, x):
    q = np.clip((x - e0) / (e1 - e0), 0, 1); return q * q * (3 - 2 * q)


def side_proj(S, T, NB, n):
    """the picture is a strict profile, head left: its figure's box (pixels darker than bgCut or coloured) laid on the fish's length
    and height; each point takes the picture's colour where it lands if nothing of the fish lies between it and its own side (a ray
    out along +x or -x: the far side is the near side's mirror, a fish being near symmetric); the rest filled along the surface"""
    from mathutils.bvhtree import BVHTree
    im = bpy.data.images.load(os.path.join(HERE, 'img', CFG.get('img', NAME + '.png'))); w, h = im.size
    px = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1, :, :3]; m = (px.min(2) < float(RC.get('bgCut', .95))) | (px.max(2) - px.min(2) > .1)
    mb = (px.min(2) < float(RC.get('boxCut', .9))) | (px.max(2) - px.min(2) > .1); ys, xs = np.nonzero(mb);   # (the box by a darker cut: a faint shadow under the fish stays out of it)
    c0, c1 = np.percentile(xs, [.05, 99.95]); r0, r1 = np.percentile(ys, [.05, 99.95])
    zl, zh = float(S[:, 2].min()), float(S[:, 2].max()); yl, yh = float(S[:, 1].min()), float(S[:, 1].max())
    cc = c0 + (zh - S[:, 2]) / (zh - zl) * (c1 - c0); rr = r1 - (S[:, 1] - yl) / (yh - yl) * (r1 - r0)
    cc = np.clip(np.round(cc).astype(int), 0, w - 1); rr = np.clip(np.round(rr).astype(int), 0, h - 1)
    bvh = BVHTree.FromPolygons([tuple(map(float, p)) for p in S], [tuple(int(v) for v in t) for t in T])
    ext = float(np.ptp(S[:, 1])); src = np.full(n, 3); C = np.zeros((n, 3)); known = np.zeros(n, bool)
    for i in range(n):
        if not m[rr[i], cc[i]]: continue
        d = V((1.0 if S[i, 0] >= 0 else -1.0, 0, 0)); o = V(tuple(map(float, S[i]))) + d * (ext * .004)
        hit = bvh.ray_cast(o, d, ext * 3)
        if hit[0] is not None: continue
        C[i] = px[rr[i], cc[i]]; known[i] = True; src[i] = 0
    seen = known.copy()
    for it in range(800):
        new = []
        for i in np.nonzero(~known)[0]:
            kk = [j for j in NB[i] if known[j]]
            if kk: new.append((i, C[kk].mean(0)))
        if not new: break
        for i, c in new: C[i] = c; known[i] = True; src[i] = 2
    C[~known] = np.median(C[seen], 0)
    fl = (src > 0).astype(float)[:, None]; Cs = gsmooth(C, NB, 3); C = C * (1 - .7 * fl) + Cs * .7 * fl
    log('paint: side - figure box', int(c0), int(c1), int(r0), int(r1), 'seen', int(seen.sum()), 'filled', int((src == 2).sum()))
    return C, src, seen.astype(float), C.copy()


def main_fish():
    mo, me, P0, T, col = load()
    NB = neighbours(me); n = len(P0)
    proj, a = project_q(me, P0, col); smp = proj
    c, R = turn_frame(P0); C = (P0 - c) @ R.T
    S = np.stack([C[:, 0], C[:, 2], -C[:, 1]], 1)   # (x across, y up, z forward)
    if RC.get('autoYaw', True):
        for _ in range(2):
            zl, zh = np.percentile(S[:, 2], [1, 99]); Lq = zh - zl; fr = S[:, 2] > zh - .1 * Lq; rr = (S[:, 2] > zl + .2 * Lq) & (S[:, 2] < zl + .3 * Lq)
            dx = float(np.median(S[fr, 0]) - np.median(S[rr, 0])); dz = float(np.median(S[fr, 2]) - np.median(S[rr, 2])); t = math.atan2(dx, dz)
            Ry = np.array([[math.cos(t), 0, -math.sin(t)], [0, 1, 0], [math.sin(t), 0, math.cos(t)]]); S = S @ Ry.T; log('yaw: turned', round(math.degrees(t), 1), 'deg')
    if RC.get('level', True):   # (the body's middle line by sections, its slope laid level)
        zl, zh = np.percentile(S[:, 2], [1, 99]); Lq = zh - zl; zs, ys = [], []
        for f in np.linspace(.2, .85, 14):
            m = np.abs(S[:, 2] - (zl + f * Lq)) < .02 * Lq
            if m.sum() > 20: zs.append(zl + f * Lq); ys.append(float(np.median(S[m, 1])))
        k = np.polyfit(zs, ys, 1)[0]; t = -math.atan(k) * float(RC.get('levelK', 1.0)); t += math.radians(float(RC.get('pitch', 0)))
        Rx = np.array([[1, 0, 0], [0, math.cos(t), -math.sin(t)], [0, math.sin(t), math.cos(t)]]); S = S @ Rx.T; log('level: pitched', round(math.degrees(t), 1), 'deg')
    cx = float(np.median(S[:, 0])); S[:, 0] -= cx
    S[:, 1] -= S[:, 1].min(); H = float(S[:, 1].max()); z0 = float(S[:, 2].min()); Lz = float(S[:, 2].max()) - z0
    X, Y, Z = S[:, 0], S[:, 1], S[:, 2]; zf = (Z - z0) / Lz; yf = Y / H; xf = X / H
    log('frame: height', round(H, 4), 'length', round(Lz, 4), 'width', round(float(np.ptp(X)), 4))
    # the spine: joints from the snout back (sp0 the head's), each point a hat between its two nearest by its place along
    NBn = int(RC.get('nBones', 7)); j0, j1 = float(RC.get('head', .92)), float(RC.get('stock', .14))
    JZ = np.linspace(j0, j1, NBn)   # (fractions of the length from the tail's tip)
    tailF = float(RC.get('tailFin', .1))   # (behind this the tail fin: the last bone's alone)
    bl = float(RC.get('blend', 1.0))
    Wsp = np.zeros((n, NBn))
    for i in range(n):
        f = zf[i]
        if f >= JZ[0]: Wsp[i, 0] = 1; continue
        if f <= JZ[-1] or f < tailF: Wsp[i, -1] = 1; continue
        k = int(np.searchsorted(-JZ, -f)) - 1; k = max(0, min(NBn - 2, k)); u = (JZ[k] - f) / (JZ[k] - JZ[k + 1]); u = float(ss(.5 - .5 * bl, .5 + .5 * bl, u))
        Wsp[i, k] = 1 - u; Wsp[i, k + 1] = u
    JAW = NBn
    BB = ['sp%d' % i for i in range(NBn)] + ['jaw']
    # the mouth's line and the jaw
    M = OV.get('mouth', [[.99, .36], [.86, .3]]); (zn, yn), (zc, yc) = M
    line = lambda z: yn + (yc - yn) * np.clip((zn - z) / max(1e-6, zn - zc), 0, 1.5)
    hw = float(RC.get('headX', .5)); dep = float(RC.get('jawDepth', .16)); jb = float(RC.get('jawBlend', .03))
    rz = ss(zc - .01, zc + .03, zf)
    under = yf < line(zf)
    wj = rz * under * ss(line(zf) - dep - jb, line(zf) - dep + jb, yf) * (np.abs(xf) < hw)
    Wt = []
    for i in range(n):
        ws = [(b, Wsp[i, b] * (1 - wj[i])) for b in range(NBn)] + [(JAW, wj[i])]
        ws = [(b, f) for b, f in ws if f > .004]; sm = sum(f for _, f in ws) or 1; Wt.append(sorted([(b, f / sm) for b, f in ws], key=lambda x: -x[1])[:4])
    log('weights: jaw', int((wj > .5).sum()), 'of', n, 'joints at', np.round(JZ, 3).tolist())
    TT = [tuple(int(v) for v in tt) for tt in T]; jawT = []
    for tt in TT:
        cz = float(np.mean(zf[list(tt)])); cy = float(np.mean(yf[list(tt)])); cxx = float(np.mean(np.abs(xf[list(tt)])))
        jawT.append(cz > zc + .005 and cxx < hw and cy < float(line(cz)) and cy > float(line(cz)) - dep - 2 * jb)
    inJ = set(i for t, j in zip(TT, jawT) if j for i in t); inH = set(i for t, j in zip(TT, jawT) if not j for i in t)
    dup = sorted(i for i in inJ & inH if abs(float(yf[i]) - float(line(zf[i]))) < float(RC.get('lipBand', .04)) and abs(float(xf[i])) < hw * .95); D = {i: n + k for k, i in enumerate(dup)}
    hd = lambda w: sorted([(b, f) for b, f in w if b != JAW] + [(0, sum(f for b, f in w if b == JAW))], key=lambda x: -x[1])
    jd = lambda w, k: sorted([(JAW, k)] + [(b, f * (1 - k)) for b, f in w if b != JAW], key=lambda x: -x[1])
    W2 = []
    for i in dup:
        k = float(rz[i]); W2.append([x for x in jd(Wt[i], k) if x[1] > .004]); Wt[i] = hd(Wt[i])
    for i in inJ - inH: Wt[i] = [x for x in jd(Wt[i], max(float(rz[i]), dict(Wt[i]).get(JAW, 0))) if x[1] > .004]
    T2 = [tuple(D.get(i, i) for i in t) if j else t for t, j in zip(TT, jawT)]
    if RC.get('lipSnap', True) and dup:
        for i in dup: S[i, 1] = float(line(zf[i])) * H
    log('mouth cut: points copied', len(dup), 'triangles to the jaw', int(sum(jawT)))
    # colours
    if RC.get('own'): out = np.clip(np.asarray(col, float)[:, :3], 0, 1); src = np.ones(n, int); log('paint: the mesh\'s own')
    elif RC.get('sideProj', True): out, src, a, smp = side_proj(S, T, NB, n)
    else: out, src = paint_proj(a, smp, S, col, {'cx': 0.0}, H * float(RC.get('mirrorL', .08)), NB)
    me.update(); NRM0 = np.array([v.normal[:] for v in me.vertices]); NY = (NRM0 @ R.T)[:, 2]
    lab = np.array([0 if (w[0][0] == JAW or zf[i] > .82) else 9 if zf[i] < .22 else (2 if NY[i] > .35 else 4 if NY[i] < -.35 else 3) for i, w in enumerate(Wt)])
    if RC.get('own') and RC.get('ownLevel', True):   # (Pixal3D's own paint keeps its countershading but runs dark: one level map a x + b, fitted from the regions' means to the picture's (the side projection's), on every channel alike so no hue comes in)
        sc, ss_, sa, sp_ = side_proj(S, T, NB, n); xs_, ys_ = [], []
        for k in (0, 2, 3, 4, 9):
            mk = (lab == k) & (sa > .5)
            if mk.sum() > 50: xs_.append(float(out[mk].mean())); ys_.append(float(sc[mk].mean()))
        if len(xs_) >= 2:
            A_, B_ = np.polyfit(xs_, ys_, 1); A_ = float(np.clip(A_, .6, 1.8)); out = np.clip(out * A_ + B_, 0, 1); log('own level: a', round(A_, 3), 'b', round(float(B_), 3), 'from', np.round(xs_, 3).tolist(), 'to', np.round(ys_, 3).tolist())
        smp, a = sc, sa
    colour_stats(out, lab, smp, a, 'proj')
    if RC.get('colourFix', not RC.get('sideProj', True)): out = colour_fix(out, lab, smp, a, src, NB)
    if RC.get('belly'):   # (the countershading made crisp: points facing down and below the flank's line take the belly's colour)
        bc = np.array(RC['belly'], float) / 255; m = (NY < -.2) | (yf < float(RC.get('bellyY', .3)))
        k_ = ss(-.05, -.5, NY) * (m.astype(float)); out = out * (1 - k_[:, None]) + bc[None] * k_[:, None]
    crow, chue = colour_stats(out, lab, smp, a, 'final')
    Sx = np.vstack([S, S[dup]]); out = np.vstack([out, out[dup]]); Wt = Wt + W2
    np.savez(os.path.join(OUT, NAME + '_dbg.npz'), S=Sx / H, b=np.array([w[0][0] for w in Wt]), c=out)
    K = 1.0 / H; zm = z0 + Lz / 2
    Gp = lambda p: [round(float(p[0] * K), 5), round(float(p[1] * K), 5), round(float((p[2] - zm) * K), 5)]
    keep = T2; used = sorted({i for tt in keep for i in tt}); remap = {o: k for k, o in enumerate(used)}
    Pp = [Gp(Sx[i]) for i in used]; Wu = [Wt[i] for i in used]; Cu = [out[i] for i in used]; Tu = [tuple(remap[i] for i in tt) for tt in keep]
    Ku = [3 if Wt[i][0][0] == JAW else 1 for i in used]
    lo = [min(p[k] for p in Pp) for k in range(3)]; hi = [max(p[k] for p in Pp) for k in range(3)]
    assert len(Pp) < 65536
    e_ = lambda b: base64.b64encode(b).decode()
    jbb = bytes(x for w_ in Wu for x in ([b for b, _ in w_] + [0] * (4 - len(w_))))
    wb_ = bytearray()
    for w_ in Wu:
        q = [int(round(f * 255)) for _, f in w_]; q[0] += 255 - sum(q); wb_ += bytes([max(0, min(255, x)) for x in q] + [0] * (4 - len(w_)))
    skin = dict(lo=[round(x, 5) for x in lo], hi=[round(x, 5) for x in hi],
                p=e_(b''.join(struct.pack('<3H', *[int(round((p[k] - lo[k]) / (hi[k] - lo[k] or 1) * 65535)) for k in range(3)]) for p in Pp)),
                c=e_(bytes(max(0, min(255, int(round(x * 255)))) for c in Cu for x in c)), i=e_(b''.join(struct.pack('<3H', *tt) for tt in Tu)),
                j=e_(jbb), w=e_(bytes(wb_)), k=e_(bytes(Ku)), ref=[[round(float(x), 4) for x in np.mean(Cu, 0)]], bones=BB)
    zat = lambda f: round(float((z0 + f * Lz - zm) * K), 4)
    def midY(f):   # (the body's middle height at a place along it)
        m = np.abs(zf - f) < .02
        return round(float(np.median(Y[m])) * K, 4) if m.sum() > 5 else .5
    rig = {'fish': 1, 'H': 1.0, 'L': round(Lz * K, 4), 'W': round(float(np.ptp(X)) * K, 4),
           'spine': [[0, midY(f), zat(f)] for f in JZ], 'hinge': [0, round(float(yc), 4), zat(zc)], 'nose': [0, round(float(yn), 4), zat(zn)]}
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
    main_fish()
except Exception:
    log(traceback.format_exc()); log('FAILED')
