"""Rig an image-to-3D arachnid or crab (a scorpion, a spider, a crab) as one skinned hide: a body (and a spider's abdomen), eight legs
of three bones each, two pincers (an arm, a hand, a moving finger) and a scorpion's tail of six links (RS-983). Plain Python (numpy,
scipy, trimesh, PIL); Blender only reads the mesh out and thins it (flipdump.py), fliprig.py's helpers are used as they are.

  python tools/mob3d/arachrig.py <name> [--redump] [--plot]         (or: python tools/mob3d/mob.py rig <name>, "body": "arachnid")

The picture is the creature seen from straight above with every limb laid out flat, wide apart and clear of the others and of the
body (mob.py's SCORPION, TARANTULA and CRAB recipes), its head to the top of the picture. arig.py (RS-967, the first spider trial, kept
because irig.py runs its steps for the kalphite) read the body from a thickness map and failed on thick hairy legs; here the limbs
are told from the body by how NARROW they are seen from above, which is what makes a limb a limb:

  frame    - up is the mesh's least axis (it lies flat), on the camera's side; forward the picture's top; then the body's own mirror
             plane, fitted on the thick points (fliprig.fit_plane), is x = 0;
  straight - the middle of the body and tail, followed down the ridge of the top view's distance map, is sheared onto x = 0
             (`straight`, on);
  mirror   - the mesh is cut on x = 0 and the side `mirror` (L: x > 0, the creature's left; R; or false for none) kept and mirrored,
             so both sides wear the cleaner side's legs;
  top map  - the solid seen from above as a mask, and its distance map: the body is where the mask is wide (over `coreF` of the
             widest half-width, on the middle line), grown back out to its outline; the tail (`tail`) the strip behind `tailAt` of
             the middle line; what is left falls into pieces - each a limb. Per side, front to back by where they join the body:
             the pincer (`claws`), then the legs (`legs`, 4); the shortest pieces over that count (a spider's palps) stay on the body;
  limbs    - each limb's points by their piece, kept to its largest part over the surface; the distance from the ring where it
             joins the body, over the surface, is the place along it. A leg's knee and ankle are the two sharpest bends of its
             middle line (`kneeR`, `ankleR`, or `kneeF`, `ankleF` when it runs straight); weights by the place along it, eased
             into the body over `rootBlend` inside the ring and `rootBlendOut` outside;
  pincers  - the two fingers are the limb's two far ends (the furthest point from the root, and the furthest from that one beyond
             `fingerG` of the length); the crotch between them the lowest place on the way from one tip to the other. The moving
             finger (`finger`: outer, inner, upper, lower) turns on a hinge at its base about the line square to both fingers; the
             arm has an elbow at its sharpest bend;
  tail     - `tailBones` (6) links of even length, the last (`telF` of the tail) the sting's bulb; hat weights between two links;
  abdomen  - a spider's (`abd`): behind the waist, the narrowest place of the middle line;
  paint    - the mesh's own colours; pale background that bled onto limb tips filled from their neighbours (`whiteFix`); brought to
             the picture's dark and pale by one gain and offset a channel (`level`).

Writes out/<name>.json ({skin, rig}) with rig.arach = 1 (read by m3dArachKit), out/<name>_log.txt ending in DONE and, with --plot,
out/<name>_ar_*.png (the top map by piece, the bones, the paint).

Bones: body, abd, l0a l0b l0c .. l7a l7b l7c (the game's leg order: front to back, the right side (x < 0, the game's s = -1) before
the left), c0a c0b c0f, c1a c1b c1f (arm, hand, moving finger; x < 0 first), t0 .. t5.
"""
import os, sys, json, math, base64, struct, traceback
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out')
sys.path.insert(0, HERE)
import fliprig as FR
ss = FR.ss


def main(NAME, args):
    import scipy.sparse as sp, scipy.sparse.csgraph as cg
    from scipy import ndimage as nd
    CFG = json.load(open(os.path.join(HERE, 'mobs.json')))[NAME]; RC = CFG.get('arach', {})
    LOG = open(os.path.join(OUT, NAME + '_log.txt'), 'w')
    def log(*a):
        t = ' '.join(str(x) for x in a); print(t); LOG.write(t + '\n'); LOG.flush()
    PLOT = '--plot' in args; fp = lambda k: os.path.join(OUT, NAME + '_ar_' + k + '.png')
    raw = os.path.join(OUT, NAME + '_raw.npz')
    if '--redump' in args or not os.path.exists(raw): log(FR.dump(NAME))
    d = np.load(raw); P0, T, C = d['P'], d['T'], d['C'][:, :3].copy(); log('mesh: points', len(P0), 'triangles', len(T))
    CELLS = int(RC.get('vox', 200))
    # ---- frame
    c0 = P0.mean(0); w_, v_ = np.linalg.eigh(np.cov((P0 - c0).T)); up = v_[:, 0]
    if up @ np.array(RC.get('cam', [0, -1, 0]), float) < 0: up = -up
    if RC.get('up'): up = np.array(RC['up'], float); up /= np.linalg.norm(up)
    f0 = np.array(RC.get('headDir', [0, 0, 1]), float); f0 -= (f0 @ up) * up; f0 /= np.linalg.norm(f0); left = np.cross(up, f0)
    V0 = FR.solid(P0, T, CELLS); r0 = FR.radius(P0, T, V0, .25 * float(np.ptp(P0, 0).max())); rm0 = float(V0[3].max())
    n, dd, err = FR.fit_plane(P0[r0 > float(RC.get('planeR', .35)) * rm0], left)
    if n @ left < 0: n, dd = -n, -dd
    xg = n; yg = up - (up @ xg) * xg; yg /= np.linalg.norm(yg); zg = np.cross(xg, yg)
    S = np.stack([P0 @ xg - dd, P0 @ yg, P0 @ zg], 1)
    log('frame: up', np.round(yg, 3).tolist(), 'forward', np.round(zg, 3).tolist(), 'mirror plane fit', round(err, 5), 'turned from the picture\'s', round(math.degrees(math.acos(min(1, abs(float(n @ left))))), 2), 'deg')

    def topmap(S, T):
        G, org, pitch, DT = FR.solid(S, T, CELLS); M2 = G.any(axis=1); D2 = nd.distance_transform_edt(M2) * pitch
        return G, org, pitch, M2, D2

    def ridge(M2, D2, org, pitch):
        """the middle line of the body and tail: from the widest place, row by row along z, the ridge of the distance map"""
        nx, nz = M2.shape; ix0 = int(round((0 - org[0]) / pitch)); band = slice(max(0, ix0 - 3), ix0 + 4)
        iz0 = int(np.argmax(D2[band].max(0))); cx = np.full(nz, np.nan); cx[iz0] = band.start + int(np.argmax(D2[band, iz0])); hw = np.zeros(nz); hw[iz0] = D2[int(cx[iz0]), iz0]
        for st in (1, -1):
            iz = iz0 + st
            while 0 <= iz < nz:
                pc = int(cx[iz - st]); win = max(2, int(.5 * hw[iz - st] / pitch)); a, b = max(0, pc - win), min(nx, pc + win + 1)
                if not M2[a:b, iz].any(): break
                k = a + int(np.argmax(D2[a:b, iz])); cx[iz] = k; hw[iz] = D2[k, iz]; iz += st
        return cx, hw, iz0, ix0

    G, org, pitch, M2, D2 = topmap(S, T)
    if RC.get('levelBody', True):   # (the body's own line laid level: the picture's camera is never quite overhead, and legs hanging down or pincers held up tip the least axis)
        cx, hw, iz0, ix0 = ridge(M2, D2, org, pitch); ok = np.isfinite(cx); zz = org[2] + np.arange(len(cx)) * pitch; a_, b_ = [float(x) for x in RC.get('levelR', [.25, .95])]
        run = np.nonzero(ok)[0]; za, zb = zz[int(run[0] + a_ * (len(run) - 1))], zz[int(run[0] + b_ * (len(run) - 1))]; ys = []; zs = []
        for z in np.linspace(za, zb, 30):
            m = (np.abs(S[:, 2] - z) < 1.5 * pitch) & (np.abs(S[:, 0]) < .6 * float(np.interp(z, zz, np.where(ok, hw, 0))))
            if m.sum() > 6: ys.append((S[m, 1].max() + S[m, 1].min()) / 2); zs.append(z)
        th = math.atan(float(np.polyfit(zs, ys, 1)[0])) + math.radians(float(RC.get('pitch', 0))); ct, st_ = math.cos(th), math.sin(th)
        S = np.stack([S[:, 0], S[:, 1] * ct - S[:, 2] * st_, S[:, 1] * st_ + S[:, 2] * ct], 1); log('level: the body\'s line pitched', round(math.degrees(th), 1), 'deg, laid level')
        G, org, pitch, M2, D2 = topmap(S, T)
    if RC.get('straight', True):
        cx, hw, iz0, ix0 = ridge(M2, D2, org, pitch); ok = np.isfinite(cx); zz = org[2] + np.arange(len(cx)) * pitch
        cxs = nd.gaussian_filter1d(np.interp(np.arange(len(cx)), np.nonzero(ok)[0], cx[ok]), float(RC.get('straightSm', 5))); off = np.interp(S[:, 2], zz, org[0] + cxs * pitch)
        hwz = np.maximum(np.interp(S[:, 2], zz, nd.gaussian_filter1d(np.where(ok, hw, 0), 3)), 3 * pitch); fall = 1 - ss(2.0, 4.0, np.abs(S[:, 0] - off) / hwz)
        S[:, 0] -= off * fall; log('straight: the middle line off the plane by', np.round(np.percentile(off[fall > .5], [1, 50, 99]), 4).tolist())
    MIRR = RC.get('mirror', 'L'); MIR = None
    if MIRR:
        n0 = len(S); S, T, C, MIR, nc = FR.cut_mirror(S, T, C, 1 if MIRR == 'L' else -1); log('mirror: side', MIRR, 'points', n0, '->', len(S), 'triangles', len(T), 'pieces at the cut', nc)
    n = len(S)
    # ---- the top map: body, tail, limbs
    G, org, pitch, M2, D2 = topmap(S, T); nx, nz = M2.shape
    cx, hw, iz0, ix0 = ridge(M2, D2, org, pitch); run = np.nonzero(np.isfinite(cx))[0]; zlo_i, zhi_i = int(run.min()), int(run.max())
    W = float(hw.max()); zc = lambda i: org[2] + i * pitch; xc = lambda i: org[0] + i * pitch
    log('top map', M2.shape, 'cell', round(pitch, 5), 'body half-width', round(W, 4), 'middle line from z', round(zc(zlo_i), 3), 'to', round(zc(zhi_i), 3))
    XI, ZI = np.meshgrid(np.arange(nx), np.arange(nz), indexing='ij')
    tailM = np.zeros_like(M2); izt = zlo_i
    if RC.get('tail'):
        izt = int(round(zhi_i - float(RC.get('tailAt', .58)) * (zhi_i - zlo_i)))
        hws = nd.gaussian_filter1d(hw, 2); cand = M2 & (ZI < izt) & (np.abs(XI - ix0) * pitch <= hws[None, :] * float(RC.get('tailX', 1.4)) + 1.5 * pitch)
        lab, nl = nd.label(cand, structure=np.ones((3, 3))); k = lab[ix0, izt - 1] or lab[int(cx[izt - 1]), izt - 1]; tailM = lab == k
        log('tail: root at z', round(zc(izt), 4), 'half-width there', round(float(hw[izt]), 4), 'cells', int(tailM.sum()))
    coreF = float(RC.get('coreF', .5)); core = D2 > coreF * W; lab, nl = nd.label(core, structure=np.ones((3, 3)))
    onax = np.unique(lab[max(0, ix0 - 2):ix0 + 3, zlo_i:zhi_i + 1]); onax = onax[onax > 0]; core = np.isin(lab, onax)
    B2 = (nd.distance_transform_edt(~core) * pitch < coreF * W * float(RC.get('coreGrow', 1.2))) & M2
    axis = M2 & (ZI >= zlo_i) & (ZI <= zhi_i) & (np.abs(XI - ix0) * pitch <= nd.gaussian_filter1d(hw, 2)[None, :] * float(RC.get('axisX', 1.2)) + pitch)
    B2 |= axis; B2 &= ~tailM
    if RC.get('tail'): B2 &= ~(ZI < izt)   # (nothing of the body behind the tail's root)
    LM = M2 & ~B2 & ~tailM; lab, nl = nd.label(LM, structure=np.ones((3, 3))); Bd = nd.binary_dilation(B2, structure=np.ones((3, 3)))
    if RC.get('split', True):   # (limbs that touch at their roots come out as one piece: a piece with more than one far end is cut into one part an end)
        lab, nl, nsp = split_pieces(lab, nl, Bd, float(RC.get('splitMin', .8)) * W / pitch)
        if nsp: log('split:', nsp, 'pieces cut at their ends')
    bcx, bcz = ix0, 0.5 * (zhi_i + max(izt, zlo_i)); pieces = []
    for k in range(1, nl + 1):
        m = lab == k; at = m & Bd; ar = int(m.sum())
        if ar < 6 or not at.any(): continue
        ax_, az_ = np.nonzero(at); px, pz = np.nonzero(m); a0 = np.array([ax_.mean(), az_.mean()]); ln = float(np.hypot(px - a0[0], pz - a0[1]).max()) * pitch
        far = int(np.argmax(np.hypot(px - a0[0], pz - a0[1])))
        pieces.append(dict(k=k, area=ar, at=a0, len=ln, s=1 if px.mean() > ix0 else -1, tip=(px[far], pz[far]), cross=bool((px < ix0 - 1).any() and (px > ix0 + 1).any())))
    log('pieces (side, joins at z, length/W, cells):', [(p['s'], round(zc(p['at'][1]), 3), round(p['len'] / W, 2), p['area']) for p in sorted(pieces, key=lambda p: (p['s'], -p['at'][1]))])
    NLEG = int(RC.get('legs', 4)); NCL = 1 if RC.get('claws') else 0; want = NLEG + NCL; minLen = float(RC.get('minLen', .6)) * W; limbs = {}
    for s_ in (-1, 1):
        ps = [p for p in pieces if p['s'] == s_ and not p['cross'] and p['len'] > minLen]
        if RC.get('leave') is not None:   # (pieces left on the body whatever their length, counted from the front: a tarantula's leg-like feelers)
            ps.sort(key=lambda p: -p['at'][1]); lv = [ps[i] for i in RC['leave'] if i < len(ps)]; ps = [p for p in ps if all(p is not q for q in lv)]; log('side', s_, 'left on the body by name:', [(round(zc(p['at'][1]), 3), round(p['len'] / W, 2)) for p in lv])
        ps.sort(key=lambda p: -p['len']); drop = ps[want:]; ps = sorted(ps[:want], key=lambda p: -p['at'][1])
        if drop: log('side', s_, 'left on the body:', [(round(zc(p['at'][1]), 3), round(p['len'] / W, 2)) for p in drop])
        if len(ps) < want:
            _topplot(fp('0top'), M2, B2, tailM, lab, pieces); raise RuntimeError('side %d: %d limbs found, %d wanted (see %s)' % (s_, len(ps), want, fp('0top')))
        if RC.get('order'): ps = [ps[i] for i in RC['order']]
        limbs[s_] = ps
    if PLOT: _topplot(fp('0top'), M2, B2, tailM, lab, pieces, [p['k'] for s_ in limbs for p in limbs[s_]])
    # ---- each point's piece
    ix = np.clip(np.round((S[:, 0] - org[0]) / pitch).astype(int), 0, nx - 1); iz = np.clip(np.round((S[:, 2] - org[2]) / pitch).astype(int), 0, nz - 1)
    E = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); E = np.unique(np.sort(E, 1), axis=0); el = np.linalg.norm(S[E[:, 0]] - S[E[:, 1]], axis=1)
    Ag = sp.coo_matrix((np.concatenate([el, el]), (np.concatenate([E[:, 0], E[:, 1]]), np.concatenate([E[:, 1], E[:, 0]]))), shape=(n, n)).tocsr()
    An = sp.coo_matrix((np.ones(2 * len(E)), (np.concatenate([E[:, 0], E[:, 1]]), np.concatenate([E[:, 1], E[:, 0]]))), shape=(n, n)).tocsr(); deg = np.maximum(1, np.asarray(An.sum(1)).ravel())
    pl = lab[ix, iz]; isTail = tailM[ix, iz]

    def region(mask):
        """the largest part of a set of points joined over the surface"""
        idx = np.nonzero(mask)[0]
        if not len(idx): return idx
        nc_, lb = cg.connected_components(An[idx][:, idx], directed=False); return idx[lb == int(np.argmax(np.bincount(lb)))]

    def geo(reg, src):
        loc = -np.ones(n, int); loc[reg] = np.arange(len(reg)); g = cg.dijkstra(Ag[reg][:, reg], directed=False, indices=loc[src], min_only=True); g[~np.isfinite(g)] = 0; return g

    BB = ['body', 'abd'] + ['l%d%s' % (i, c) for i in range(8) for c in 'abc'] + ['c%d%s' % (i, c) for i in range(2) for c in 'abf'] + ['t%d' % i for i in range(6)]
    bi = {b_: i for i, b_ in enumerate(BB)}; Wt = np.zeros((n, len(BB))); Wt[:, 0] = 1; LAB = np.zeros(n, int)
    # a spider's abdomen: behind the waist
    rig = {}
    if RC.get('abd'):
        a_, b_ = [float(x) for x in RC.get('waistR', [.3, .7])]; i0, i1 = int(zlo_i + a_ * (zhi_i - zlo_i)), int(zlo_i + b_ * (zhi_i - zlo_i)); hs = nd.gaussian_filter1d(hw, 1.5)
        iw = i0 + int(np.argmin(hs[i0:i1 + 1])); zw = zc(iw) if RC.get('waistZ') is None else zc(zlo_i + float(RC['waistZ']) * (zhi_i - zlo_i)); BL = float(RC.get('waistBlend', .12)) * W
        fa = ss(zw + BL, zw - BL, S[:, 2]); Wt[:, 0] = 1 - fa; Wt[:, 1] = fa
        sl = np.abs(S[:, 2] - zw) < 2 * pitch; rig['waist'] = [0.0, float(np.median(S[sl, 1])) if sl.any() else 0.0, float(zw)]
        log('abdomen: waist at z', round(zw, 4), 'half-width', round(float(hs[iw]), 4), 'of', round(W, 4))
    LEGS = [None] * 8; CLAWS = [None] * 2; RB = float(RC.get('rootBlend', .08)); RBo = float(RC.get('rootBlendOut', .05)); Nv = FR.vnormals(S, T)
    kf, af, bl = float(RC.get('kneeF', .36)), float(RC.get('ankleF', .68)), float(RC.get('legBlend', .06))

    def line(reg, g, Lg, nb=40):
        t = g / Lg; cen = []
        for k in range(nb):
            m = (t >= k / nb) & (t <= (k + 1.2) / nb); cen.append(S[reg[m]].mean(0) if m.sum() > 2 else (cen[-1] if cen else S[reg].mean(0)))
        cen = np.array(cen)
        for _ in range(2): cen = np.vstack([cen[:1], (cen[:-2] + 2 * cen[1:-1] + cen[2:]) / 4, cen[-1:]])
        return cen

    def bends(cen, w=4):
        nb = len(cen); out = np.zeros(nb)
        for k in range(w, nb - w):
            a = cen[k] - cen[k - w]; b = cen[k + w] - cen[k]; out[k] = math.acos(max(-1, min(1, float(a @ b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-12))))
        return out

    def root_blend(reg, ring, g, Lg, ba):
        """a limb's share: all of it past rootBlend of its length, half at the ring, eased out over the body; gives the share"""
        go = cg.dijkstra(Ag, directed=False, indices=ring, min_only=True, limit=RBo * Lg * 1.01); wf = np.zeros(n); inr = np.zeros(n, bool); inr[reg] = True
        out_ = np.isfinite(go) & ~inr & (LAB == 0) & ~isTail; wf[out_] = .5 - .5 * ss(0, RBo * Lg, go[out_]); wf[reg] = .5 + .5 * ss(0, RB * Lg, g)
        return wf

    REG = {}
    for s_ in (-1, 1):
        for q, p in enumerate(limbs[s_]): REG[(s_, q)] = region(pl == p['k']); LAB[REG[(s_, q)]] = 2 + (0 if s_ < 0 else 1) + 2 * q
    for s_ in (-1, 1):
        for q, p in enumerate(limbs[s_]):
            reg = REG[(s_, q)]
            inR = np.zeros(n, bool); inR[reg] = True; nbr_out = np.asarray((An @ (~inR).astype(float))).ravel() > 0; ring = reg[nbr_out[reg]]
            # (the ring where it joins the body: its rim points nearest the body's middle - a piece can touch the map's edge elsewhere)
            g = geo(reg, ring); Lg = float(np.percentile(g, 99.8)); tipi = int(reg[int(np.argmax(g))]); t = np.clip(g / Lg, 0, 1); cen = line(reg, g, Lg); bd = bends(cen); nb_ = len(cen)
            isClaw = NCL and q == 0
            if not isClaw:
                li = 2 * (q - NCL) + (1 if s_ > 0 else 0); kr = RC.get('kneeR', [.2, .5]); ar_ = RC.get('ankleR', [.52, .86])
                k0, k1 = int(kr[0] * nb_), int(kr[1] * nb_); kk = k0 + int(np.argmax(bd[k0:k1])); tk = (kk + .5) / nb_ if bd[kk] > float(RC.get('bendMin', .2)) else kf
                a0_, a1_ = max(int(ar_[0] * nb_), int((tk + .14) * nb_)), int(ar_[1] * nb_); ka = a0_ + int(np.argmax(bd[a0_:a1_])) if a1_ > a0_ else a0_; ta = (ka + .5) / nb_ if a1_ > a0_ and bd[ka] > float(RC.get('bendMin', .2)) else max(af, tk + .2)
                ov = (CFG.get('over', {}).get('legs') or {}).get(str(li)); tk, ta = (ov if ov else (tk, ta))
                at_ = lambda f: cen[min(nb_ - 1, int(f * nb_))]
                wa = 1 - ss(tk - bl, tk + bl, t); wc = ss(ta - bl, ta + bl, t); wb = 1 - wa - wc; wf = root_blend(reg, ring, g, Lg, 0)
                Wt *= (1 - wf)[:, None]; b0 = bi['l%da' % li]; Wt[reg, b0] += wf[reg] * wa; Wt[reg, b0 + 1] += wf[reg] * wb; Wt[reg, b0 + 2] += wf[reg] * wc
                out_ = np.nonzero((wf > 0) & (LAB == 0))[0]; Wt[out_, b0] += wf[out_]
                LEGS[li] = dict(hip=at_(RB * .5), knee=at_(tk), ankle=at_(ta), tip=S[tipi].copy(), L=Lg, r=float(np.median(np.linalg.norm(S[reg[(t > .1) & (t < .3)]] - at_(.2), axis=1))))
                log('leg', li, 'side', s_, 'points', len(reg), 'length', round(Lg, 4), 'knee at', round(tk, 3), '(bend %.2f)' % bd[kk], 'ankle at', round(ta, 3), 'thickness', round(LEGS[li]['r'], 4), 'hip', np.round(LEGS[li]['hip'], 3).tolist(), 'tip', np.round(S[tipi], 3).tolist())
            else:
                ci = 0 if s_ < 0 else 1; d1 = geo(reg, np.array([tipi])); fg = float(RC.get('fingerG', .72)); cand = t > fg
                sub = An[reg][:, reg]; gm = g.copy()
                for _ in range(int(RC.get('tipRings', 4))): gm = _nmax(sub, gm)   # (a point no lower than any within a few rings: an end)
                ends = cand & (g >= gm - 1e-9) & (d1 > float(RC.get('fingerMin', .14)) * Lg); two = bool(ends.any()); b0 = bi['c%da' % ci]; d12 = 0.0
                if two: tip2 = int(reg[np.nonzero(ends)[0][int(np.argmax(g[ends]))]]); d12 = float(d1[int(np.nonzero(reg == tip2)[0][0])]); d2 = geo(reg, np.array([tip2]))
                e0, e1 = [int(x * nb_) for x in RC.get('elbowR', [.12, .5])]; ke = e0 + int(np.argmax(bd[e0:e1])); te = (ke + .5) / nb_ if RC.get('elbowT') is None else float(RC['elbowT'])
                elbow = cen[min(nb_ - 1, int(te * nb_))]; root = cen[0]
                wa = 1 - ss(te - bl, te + bl, t); wb = 1 - wa; wfi = np.zeros(len(reg)); cl = dict(r=root, e=elbow, tip=S[tipi].copy(), L=Lg)
                if two:
                    onp = np.nonzero(d1 + d2 < d12 * 1.04)[0]; fk = onp[int(np.argmin(g[onp]))]; len1, len2 = float(d1[fk]), float(d2[fk]); crotch = S[reg[fk]]
                    f1 = (d1 < len1) & (d1 < d2); f2 = (d2 < len2) & (d2 <= d1); c1, c2 = S[reg[f1]].mean(0), S[reg[f2]].mean(0); how = RC.get('finger', 'outer')
                    key = (lambda c: abs(c[0])) if how in ('outer', 'inner') else (lambda c: c[1]); first = key(c1) > key(c2)
                    if how in ('inner', 'lower'): first = not first
                    fm, dm, lm, tm, tf = (f1, d1, len1, S[tipi], S[tip2]) if first else (f2, d2, len2, S[tip2], S[tipi])
                    fb = float(RC.get('fingerBlend', .12)) * lm; wfi = np.where(fm | (dm < lm + fb), ss(lm + fb, lm - fb, dm), 0.0) * (dm < np.where(first, d2, d1) + fb)
                    # the hinge: at the moving finger's base, on its outer edge away from the fixed finger - it swings out from there
                    hb = S[reg[fm & (dm > lm * .75)]]; h0 = hb.mean(0) if len(hb) > 3 else crotch; awayF = h0 - S[reg[~fm & (t > fg)]].mean(0) if (~fm & (t > fg)).any() else h0 - crotch
                    hp = h0 + awayF / (np.linalg.norm(awayF) + 1e-9) * float(RC.get('hingeOut', .0)) * lm
                    ax = np.cross(tm - hp, tf - hp); ax /= (np.linalg.norm(ax) + 1e-12)
                    if np.cross(ax, tm - hp) @ (tm - tf) < 0: ax = -ax   # (a turn about it by a positive angle opens the claw)
                    cl.update(h=hp, n=ax, tm=tm.copy(), tf=tf.copy(), crotch=crotch.copy(), fl=lm)
                    log('pincer', ci, 'fingers', round(len1, 4), round(len2, 4), 'apart at the tips', round(float(np.linalg.norm(tm - tf)), 4), 'moving the', how, 'points', int((wfi > .5).sum()), 'hinge', np.round(hp, 3).tolist(), 'axis', np.round(ax, 3).tolist())
                else: log('pincer', ci, 'one finger only: tips', round(d12, 4), 'apart over the surface (closed claw)')
                wf = root_blend(reg, ring, g, Lg, 0); Wt *= (1 - wf)[:, None]
                Wt[reg, b0] += wf[reg] * wa * (1 - wfi); Wt[reg, b0 + 1] += wf[reg] * wb * (1 - wfi); Wt[reg, b0 + 2] += wf[reg] * wfi
                out_ = np.nonzero((wf > 0) & (LAB == 0))[0]; Wt[out_, b0] += wf[out_]
                CLAWS[ci] = cl; log('pincer', ci, 'side', s_, 'points', len(reg), 'length', round(Lg, 4), 'elbow at', round(te, 3), 'root', np.round(root, 3).tolist(), 'tip', np.round(S[tipi], 3).tolist())
    for _ in range(int(RC.get('smooth', 2))): Wt = .5 * Wt + .5 * (An @ Wt) / deg[:, None]   # (the limbs' weights smoothed over the surface; before the tail's, which are even along its length already - smoothed, the slivers along the mirror cut took their far neighbours' and tore)
    # ---- the tail: links of even length behind its root
    TJ = []
    if RC.get('tail'):
        NT = 6; zt = zc(izt); zend = float(S[isTail & (LAB == 0), 2].min()); Lt = zt - zend; telF = float(RC.get('telF', .16)); tb = float(RC.get('tailBlend', .5))
        js = np.concatenate([np.arange(NT - 1) * (1 - telF) / (NT - 1), [1 - telF]]) if RC.get('tailJ') is None else np.array(RC['tailJ'], float)   # (each link's start, as a share of the tail)
        sT = (zt - S[:, 2]) / Lt; near = (LAB == 0) & (np.abs(S[:, 0]) < float(hw[izt]) * 1.6 + 2 * pitch); tailV = ((LAB == 0) & (sT > .5 * (js[1] - js[0]))) | (near & (isTail | (sT > -.5 * (js[1] - js[0])))); ln_ = np.diff(np.concatenate([js, [1.0]]))   # (behind the first joint's blend every body point is the tail's, however wide: a point left on the body there tore from its neighbours as the tail curled)
        wT = np.zeros((n, NT)); k = np.clip(np.searchsorted(js, sT, side='right') - 1, 0, NT - 1)
        for i in np.nonzero(tailV)[0]:
            b0 = int(k[i]); w = {b0: 1.0}
            for j in (b0, b0 + 1):   # (the joints at this link's two ends)
                if j > NT - 1: continue
                h = tb * .5 * min(ln_[j], ln_[j - 1] if j > 0 else ln_[0]) * (float(RC.get('tailRoot', 1.6)) if j == 0 else 1)
                if abs(sT[i] - js[j]) < h:
                    u = float(ss(js[j] - h, js[j] + h, sT[i])); w = {j - 1: 1 - u, j: u}; break
            if sT[i] <= js[0] - tb * .5 * ln_[0] * float(RC.get('tailRoot', 1.6)): w = {}   # (ahead of the root's blend: the body's alone)
            for b_, f in w.items():
                if b_ >= 0: wT[i, b_] += f
        tot = wT.sum(1); Wt *= (1 - tot)[:, None]; Wt[:, bi['t0']:bi['t0'] + NT] += wT
        for j in list(js) + [1.0]:
            sl = tailV & (np.abs(sT - j) < .03); TJ.append(np.array([0.0, float((S[sl, 1].max() + S[sl, 1].min()) / 2) if sl.sum() > 3 else (TJ[-1][1] if TJ else 0.0), zt - j * Lt]))
        log('tail: length', round(Lt, 4), 'links start at', np.round(js, 3).tolist(), 'points', int((tot > .5).sum()))
    Wt /= Wt.sum(1)[:, None]
    # ---- paint
    C = np.clip(C, 0, 1)
    if RC.get('whiteFix', True):
        v = C.min(1); sat = (C.max(1) - C.min(1)) / np.maximum(1e-3, C.max(1)); bad = (v > float(RC.get('whiteV', .5))) & (sat < float(RC.get('whiteS', .3))) & ((LAB >= 2) | isTail if RC.get('whiteAll') is None else np.ones(n, bool))
        bad = np.asarray(An @ bad.astype(float)).ravel() + bad > 0; nb0 = int(bad.sum()); Cf = C.copy(); todo = bad.copy()
        for _ in range(60):
            if not todo.any(): break
            good = (~todo).astype(float); cnt = np.asarray(An @ good).ravel(); acc = An @ (Cf * good[:, None]); fill = todo & (cnt > 0); Cf[fill] = acc[fill] / cnt[fill, None]; todo &= ~fill
        C = Cf; log('paint: pale background on the limbs filled at', nb0, 'points')
    if RC.get('level', True):
        from PIL import Image
        im = np.asarray(Image.open(os.path.join(HERE, 'img', CFG['img'])).convert('RGB')).astype(float) / 255; fgm = im.min(2) < .9; px_ = im[fgm]; lp = px_ @ [.2126, .7152, .0722]
        band = lambda v, l, a, b: v[(l >= np.percentile(l, a)) & (l <= np.percentile(l, b))].mean(0)
        seen = Nv[:, 1] > .3; lm_ = C @ [.2126, .7152, .0722]; p0, p1 = band(px_, lp, 20, 50), band(px_, lp, 78, 90); m0, m1 = band(C[seen], lm_[seen], 20, 50), band(C[seen], lm_[seen], 78, 90)
        ga = np.clip((p1 - p0) / np.maximum(1e-3, m1 - m0), .6, float(RC.get('levelMax', 1.6))); gb = p0 - ga * m0; LV = float(RC.get('levelK', 1.0)); C = np.clip(C * (1 - LV) + (C * ga + gb) * LV, 0, 1)
        log('level: the mesh\'s dark', np.round(m0 * 255).tolist(), 'pale', np.round(m1 * 255).tolist(), '-> the picture\'s', np.round(p0 * 255).tolist(), np.round(p1 * 255).tolist(), 'gain', np.round(ga, 2).tolist())
        rig['cref'] = {'dark': [round(float(x), 3) for x in p0], 'pale': [round(float(x), 3) for x in p1], 'mean': [round(float(x), 3) for x in px_.mean(0)]}
    C = np.clip(C * float(RC.get('gain', 1.0)), 0, 1)
    # ---- out: the body's length (nose to the tail's root) is 1, its middle over the origin, the lowest point on the floor
    znose = zc(zhi_i); zback = zc(izt) if RC.get('tail') else zc(zlo_i); Lb = znose - zback; K_ = 1 / Lb; zm = (znose + zback) / 2; y0 = float(S[:, 1].min())
    Gp = lambda p: [round(float(p[0] * K_), 5), round(float((p[1] - y0) * K_), 5), round(float((p[2] - zm) * K_), 5)]
    Gv = lambda v: [round(float(x), 4) for x in v]
    bodyV = (LAB == 0) & ~isTail & (Wt[:, 0] + Wt[:, 1] > .9)
    Wt4 = []
    for i in range(n):
        o = np.argsort(-Wt[i])[:4]; w = Wt[i, o]; kq = w > .004; o = o[kq]; w = w[kq] / w[kq].sum(); Wt4.append(list(zip(o.tolist(), w.tolist())))
    Pp = [Gp(p) for p in S]; lo = [min(p[k] for p in Pp) for k in range(3)]; hi = [max(p[k] for p in Pp) for k in range(3)]; assert n < 65536
    e_ = lambda b: base64.b64encode(b).decode()
    jbb = bytes(x for w_ in Wt4 for x in ([b for b, _ in w_] + [0] * (4 - len(w_)))); wb_ = bytearray()
    for w_ in Wt4:
        q = [int(round(f * 255)) for _, f in w_]; q[0] += 255 - sum(q); wb_ += bytes([max(0, min(255, x)) for x in q] + [0] * (4 - len(w_)))
    Kc = np.where(Nv[:, 1] < -.25, 2, 1)   # (2 the underside, 1 the back)
    skin = dict(lo=[round(x, 5) for x in lo], hi=[round(x, 5) for x in hi],
                p=e_(b''.join(struct.pack('<3H', *[int(round((p[k] - lo[k]) / (hi[k] - lo[k] or 1) * 65535)) for k in range(3)]) for p in Pp)),
                c=e_(bytes(max(0, min(255, int(round(x * 255)))) for c in C for x in c)), i=e_(b''.join(struct.pack('<3H', *[int(v) for v in tt]) for tt in T)),
                j=e_(jbb), w=e_(bytes(wb_)), k=e_(bytes(Kc.astype(np.uint8).tolist())), ref=[[round(float(x), 4) for x in C.mean(0)]], bones=BB)

    def top_at(x, z, r=None):
        m = np.hypot(S[:, 0] - x, S[:, 2] - z) < (r or 2.5 * pitch); return float(S[m, 1].max()) if m.any() else float(np.median(S[bodyV, 1]))

    eyes = []
    for ev in RC.get('eyes', []):   # ([across as a share of the body's half-width, back from the nose as a share of the body's length, its size (1)]: set on the top of the hide)
        x = ev[0] * W; z = znose - ev[1] * Lb; eyes.append(Gp(np.array([x, top_at(x, z, 1.5 * pitch), z])) + [float(ev[2]) if len(ev) > 2 else 1.0])
    rig.update({'arach': 1, 'kind': RC.get('kind', 'spider'), 'len': 1.0, 'L': round(float(np.ptp(S[:, 2])) * K_, 4), 'W': round(float(np.ptp(S[:, 0])) * K_, 4), 'hw': round(W * K_, 4),
                'top': round((float(S[bodyV, 1].max()) - y0) * K_, 4), 'belly': round((float(np.percentile(S[bodyV, 1], 1)) - y0) * K_, 4), 'nose': Gp(np.array([0, top_at(0, znose - 2 * pitch), znose])),
                'mid': Gp(np.array([0, float(np.median(S[bodyV, 1])), zm])), 'bones': BB,
                'legs': [[Gp(l['hip']), Gp(l['knee']), Gp(l['ankle']), Gp(l['tip'])] for l in LEGS], 'legR': [round(l['r'] * K_, 4) for l in LEGS]})
    if 'waist' in rig:   # (the abdomen's middle and half-sizes, for what the game sets on it - the frost spider's ice)
        am = (LAB == 0) & (S[:, 2] < rig['waist'][2]) & (np.abs(S[:, 0]) < W * 1.2)
        if am.sum() > 20: a0_, a1_ = S[am].min(0), S[am].max(0); rig['ab'] = {'c': Gp((a0_ + a1_) / 2), 'r': [round(float(x) * K_, 4) for x in (a1_ - a0_) / 2]}
        rig['waist'] = Gp(np.array(rig['waist']))
    if eyes: rig['eyes'] = eyes
    if NCL: rig['claws'] = [dict({'r': Gp(c['r']), 'e': Gp(c['e']), 'tip': Gp(c['tip'])}, **({'h': Gp(c['h']), 'n': Gv(c['n']), 'tm': Gp(c['tm']), 'tf': Gp(c['tf']), 'fl': round(c['fl'] * K_, 4)} if 'h' in c else {})) for c in CLAWS]
    if TJ: rig['tail'] = [Gp(p) for p in TJ]
    log('rig', json.dumps(rig)); log('points', n, 'triangles', len(T), 'bones', len(BB))
    json.dump({'skin': skin, 'rig': rig}, open(os.path.join(OUT, NAME + '.json'), 'w'), separators=(',', ':'))
    if PLOT:
        lead = np.array([w_[0][0] for w_ in Wt4]); cb = FR.PAL[1 + lead % 10]; Cs = np.clip(C * 1.25, 0, 1)
        jm = [(p, (255, 255, 255)) for l in LEGS for p in (l['hip'], l['knee'], l['ankle'], l['tip'])] + [(p, (255, 255, 0)) for p in TJ]
        for c in CLAWS:
            if c: jm += [(c[k_], (255, 0, 0)) for k_ in ('r', 'e', 'h', 'tm', 'tf') if k_ in c]
        FR.rsheet(fp('1bones'), S, T, cb, ('top', 'side', 'front', 'below'), px=640, marks=jm)
        FR.rsheet(fp('2paint'), S, T, Cs, ('top', 'side', 'front', 'below'), px=640)
    log('DONE')


def _nmax(A, v):
    """each point's greatest value among itself and its neighbours (A a 0/1 adjacency, csr)"""
    out = v.copy(); r, c = A.nonzero(); np.maximum.at(out, r, v[c]); return out


def split_pieces(lab, nl, Bd, minc):
    """Each piece of the top map with more than one far end, cut into one part an end. The ends: the cell farthest (through the piece)
    from where it joins the body, then the cell farthest from the body and from the earlier ends' ways to the body, while that is
    over minc cells. A cell goes to the end whose way to the body it lies nearest to (the detour through it the least)."""
    import scipy.sparse as sp, scipy.sparse.csgraph as cg
    from scipy import ndimage as nd
    out = lab.copy(); nn = nl; cut = 0
    for k in range(1, nl + 1):
        m = lab == k; at = m & Bd
        if m.sum() < 12 or not at.any(): continue
        cells = np.argwhere(m); idx = -np.ones(m.shape, int); idx[m] = np.arange(len(cells)); r_, c_, w_ = [], [], []
        for dx, dz, w in ((1, 0, 1.0), (0, 1, 1.0), (1, 1, 1.4142), (1, -1, 1.4142)):
            a = cells; bx, bz = a[:, 0] + dx, a[:, 1] + dz; ok = (bx >= 0) & (bx < m.shape[0]) & (bz >= 0) & (bz < m.shape[1]); j = np.where(ok, idx[np.clip(bx, 0, m.shape[0] - 1), np.clip(bz, 0, m.shape[1] - 1)], -1); ok &= j >= 0
            r_.append(np.nonzero(ok)[0]); c_.append(j[ok]); w_.append(np.full(int(ok.sum()), w))
        A = sp.coo_matrix((np.concatenate(w_), (np.concatenate(r_), np.concatenate(c_))), shape=(len(cells), len(cells))).tocsr(); A = A + A.T
        src = idx[at]; d0 = cg.dijkstra(A, indices=src, min_only=True); d0[~np.isfinite(d0)] = 0
        tips = []; dts = []; srcs = list(src)   # (an end: the cell farthest from the body and from the ways of the ends before it to the body)
        while len(tips) < 6:
            q = cg.dijkstra(A, indices=srcs, min_only=True); q[~np.isfinite(q)] = 0; t = int(np.argmax(q))
            if tips and q[t] < minc: break
            tips.append(t); dt = cg.dijkstra(A, indices=t); dt[~np.isfinite(dt)] = 0; dts.append(dt); srcs += np.nonzero(dt + d0 - d0[t] < 1.6)[0].tolist()
        if len(tips) < 2: continue
        det = np.stack([dts[i] + d0 - d0[tips[i]] + 1e-3 * dts[i] for i in range(len(tips))]); own = np.argmin(det, axis=0); cut += 1
        for i in range(1, len(tips)):
            nn += 1; sel = cells[own == i]; out[sel[:, 0], sel[:, 1]] = nn
        for i in range(len(tips)):   # (a part cut off from the body by another's root keeps nothing loose: any island of it goes back to the part beside it)
            lb = k if i == 0 else nn - (len(tips) - 1 - i); mm = out == lb; l2, n2 = nd.label(mm, structure=np.ones((3, 3)))
            if n2 > 1:
                big = 1 + int(np.argmax(nd.sum(mm, l2, range(1, n2 + 1))))
                for q in range(1, n2 + 1):
                    if q == big: continue
                    isl = l2 == q; nb = nd.binary_dilation(isl, structure=np.ones((3, 3))) & ~isl & (out > 0) & m; out[isl] = np.bincount(out[nb]).argmax() if nb.any() else lb
    return out, nn, cut


def _topplot(fpn, M2, B2, tailM, lab, pieces, used=()):
    from PIL import Image, ImageDraw
    im = np.zeros(M2.shape + (3,), np.uint8); im[M2] = (60, 60, 60); im[B2] = (150, 150, 150); im[tailM] = (200, 200, 80)
    for p in pieces: im[lab == p['k']] = (FR.PAL[1 + p['k'] % 10] * (255 if p['k'] in used or not used else 110)).astype(np.uint8)
    img = Image.fromarray(im.transpose(1, 0, 2)[::-1]).resize((M2.shape[0] * 3, M2.shape[1] * 3), Image.NEAREST); img.save(fpn)


if __name__ == '__main__':
    a = sys.argv[1:]; nm = [x for x in a if not x.startswith('--')][0]
    try: main(nm, a)
    except Exception: print(traceback.format_exc()); open(os.path.join(OUT, nm + '_log.txt'), 'a').write(traceback.format_exc() + '\nFAILED\n'); sys.exit(1)
