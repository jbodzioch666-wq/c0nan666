"""Blender: rig an image-to-3D spider as one skinned hide, a bone for each leg segment (RS-967).

  blender-launcher.exe -b --factory-startup -P tools/mob3d/arig.py -- <name>      (or: python tools/mob3d/mob.py rig <name>)

The spider's mobs.json entry has "body": "spider"; its picture is the SPIDER recipe (eight legs spread wide and apart, seen from a high
three-quarter). rig.py's helpers (the mesh load, the projection) and qrig.py's colour helpers are used as they are. Writes out/<name>.json
({skin, rig}) in the packed form of the other kits, with rig.spider = 1, and the log out/<name>_log.txt ending in DONE.

Bones (26): the cephalothorax (body, 0), the abdomen (abd, 1), and for each of the eight legs three: the femur from the hip to the knee,
the tibia from the knee to the ankle, the metatarsus and foot from the ankle out (2 + 3*i, i the leg: left front, right front, left
second, ... - the old figure's order, side -1 first). m3dSpiderKit (pack.py) hangs them on a rig of its own and walks them.

Steps:
  frame   - the points' spread: the least axis up (the glTF's up side), the body's own long axis forward; the head the end away from the
            larger, taller abdomen (rig.headSign to override);
  body    - the column thickness over the ground plane: the body is thick, the legs thin. The body points, the waist (the narrowest
            section between the two parts), the cephalothorax and abdomen;
  legs    - the rest, cut into connected pieces along the surface: the eight largest reaching out from the body are the legs (pieces
            touching are split by their angle round the body); the palps and fangs and scraps go with the body. Each leg's distance
            from its hip along the surface; knee at kneeF, ankle at ankleF of its length;
  weights - each leg's three bones by that distance, ramped over legBlend of its length, the hip ramped into the body; the body and
            abdomen across the waist;
  colour  - the picture where it sees the spider, the far side its mirror image across the middle, the rest filled along the surface;
            each region brought to the picture's colours (colour_fix).
"""
import os, sys, math, json, heapq
HERE_ = os.path.dirname(os.path.abspath(__file__))
_qs = open(os.path.join(HERE_, 'qrig.py'), encoding='utf-8').read()
_qcut = _qs.rindex('\ntry:\n    main_q()')
exec(compile(_qs[:_qcut], os.path.join(HERE_, 'qrig.py'), 'exec'), globals())
SB = ['body', 'abd'] + ['l%d%s' % (i, c) for i in range(8) for c in 'abc']


def ss(e0, e1, x):
    q = np.clip((x - e0) / (e1 - e0), 0, 1); return q * q * (3 - 2 * q)


def frame_s(P):
    c = P.mean(0); Q = P - c; w, v = np.linalg.eigh(np.cov(Q.T)); ax = v[:, np.argsort(-w)]
    up = ax[:, 2] * (1 if ax[2, 2] >= 0 else -1)
    if RC.get('up'): up = np.array(RC['up'], float); up /= np.linalg.norm(up)
    Y = Q @ up
    # the body: the points high above the legs' plane, near the middle
    R = np.linalg.norm(Q - np.outer(Y, up), axis=1); core = (R < np.percentile(R, 35)) & (Y > np.percentile(Y, 40))
    B = Q[core] - np.outer(Q[core] @ up, up); w2, v2 = np.linalg.eigh(np.cov(B.T)); f = v2[:, np.argmax(w2)]; f -= (f @ up) * up; f /= np.linalg.norm(f)
    t = B @ f; hi_ = np.percentile(t, 90); lo_ = np.percentile(t, 10)
    # the abdomen the bigger, taller end of the body
    yb = Q[core] @ up; tF = np.ptp(yb[t > (hi_ + lo_) / 2]) * (t > (hi_ + lo_) / 2).sum(); tB = np.ptp(yb[t < (hi_ + lo_) / 2]) * (t < (hi_ + lo_) / 2).sum()
    sg = float(RC.get('headSign', -1 if tF > tB else 1)); fwd = f * sg
    xa = np.cross(up, fwd); xa /= np.linalg.norm(xa)
    S = np.stack([Q @ xa, Q @ up, Q @ fwd], 1)
    log('frame: up', np.round(up, 3).tolist(), 'fwd', np.round(fwd, 3).tolist(), 'ends', round(float(tF), 4), round(float(tB), 4))
    return S, (c, xa, up, fwd)


def body_s(S):
    X, Y, Z = S[:, 0], S[:, 1], S[:, 2]
    D = max(np.ptp(X), np.ptp(Z)); cs = D / float(RC.get('cells', 48))
    gx = np.floor((X - X.min()) / cs).astype(int); gz = np.floor((Z - Z.min()) / cs).astype(int); nx, nz = gx.max() + 1, gz.max() + 1
    lo = np.full((nx, nz), np.inf); hi = np.full((nx, nz), -np.inf)
    np.minimum.at(lo, (gx, gz), Y); np.maximum.at(hi, (gx, gz), Y); TH = np.where(np.isfinite(lo), hi - lo, 0)
    def dil(m, it):
        for _ in range(it):
            q = m.copy(); q[1:] |= m[:-1]; q[:-1] |= m[1:]; q[:, 1:] |= m[:, :-1]; q[:, :-1] |= m[:, 1:]; m = q
        return m
    def ero(m, it): return ~dil(~m, it)
    tmax = np.percentile(TH[TH > 0], 99)
    m = TH > float(RC.get('thickF', .3)) * tmax
    m = ero(dil(m, 1), 1); op = int(RC.get('open', 1)); m = dil(ero(m, op), op)
    # the connected piece of the thick cells holding the most cells
    lab = -np.ones(m.shape, int); sizes = []
    for i0, j0 in zip(*np.nonzero(m)):
        if lab[i0, j0] >= 0: continue
        st = [(i0, j0)]; lab[i0, j0] = len(sizes); c = 0
        while st:
            i, j = st.pop(); c += 1
            for a_, b_ in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
                if 0 <= a_ < m.shape[0] and 0 <= b_ < m.shape[1] and m[a_, b_] and lab[a_, b_] < 0: lab[a_, b_] = len(sizes); st.append((a_, b_))
        sizes.append(c)
    if not sizes: raise RuntimeError('no body found')
    bm = dil(lab == int(np.argmax(sizes)), int(RC.get('grow', 1)))
    log('thick map', TH.shape, 'tmax', round(float(tmax), 4), 'cells', int(m.sum()), 'pieces', len(sizes), sorted(sizes)[-5:], 'extent', round(float(D), 4))
    try:
        im = np.clip(TH / tmax, 0, 1); im = np.stack([im, im, np.where(bm, 1.0, im)], 2); save_png((im[:, ::-1].transpose(1, 0, 2)[::-1] * 255).astype(np.uint8), os.path.join(OUT, NAME + '_thick.png'))
    except Exception as ex: log('thick png', ex)
    body = bm[gx, gz] & (Y > np.percentile(Y[bm[gx, gz]], 2))
    return body, cs


def main_s():
    mo, me, P0, T, col = load()
    NB = neighbours(me); n = len(P0)
    proj, a = project_q(me, P0, col); smp = QS if QS is not None else proj
    S, fr = frame_s(P0)
    body, cs = body_s(S)
    X, Y, Z = S[:, 0], S[:, 1], S[:, 2]
    # the body's middle across and the waist along it
    cx = float(np.median(X[body])); S[:, 0] -= cx; X = S[:, 0]
    zb = Z[body]; zlo, zhi = np.percentile(zb, [1, 99.5]); L = zhi - zlo
    bins = np.linspace(zlo, zhi, 50); wid = np.array([np.ptp(X[body & (np.abs(Z - z) < L / 50)]) if (body & (np.abs(Z - z) < L / 50)).sum() > 4 else 0 for z in bins])
    k = np.nonzero((bins > zlo + .25 * L) & (bins < zlo + .75 * L))[0]
    wz = float(bins[k[np.argmin(wid[k])]]) if len(k) else zlo + .5 * L
    if RC.get('waistZ') is not None: wz = zlo + float(RC['waistZ']) * L
    ceph = body & (Z > wz); abd = body & (Z <= wz)
    cc = S[ceph].mean(0); ac = S[abd].mean(0)
    log('body', int(body.sum()), 'ceph', int(ceph.sum()), 'abd', int(abd.sum()), 'L', round(float(L), 4), 'waist', round(float(wz), 4))
    # the legs: the rest beyond a ring round the body, in connected pieces (legs touching at their roots come apart there); the ring's
    # points then go to the leg they join along the surface
    rb = float(np.percentile(np.hypot(X[body] - cc[0], Z[body] - cc[2]), 95)); rr = np.hypot(X - cc[0], Z - cc[2])
    rest = ~body; outer_ = rest & (rr > rb * float(RC.get('ringF', 1.3))); comp = -np.ones(n, int); pieces = []
    for i in np.nonzero(outer_)[0]:
        if comp[i] >= 0: continue
        st = [i]; comp[i] = len(pieces); mem = []
        while st:
            j = st.pop(); mem.append(j)
            for q in NB[j]:
                if outer_[q] and comp[q] < 0: comp[q] = len(pieces); st.append(q)
        pieces.append(mem)
    reach = lambda m: float(rr[m].max())
    big = [k_ for k_, p in enumerate(pieces) if len(p) > 40 and reach(p) > rb * float(RC.get('legReach', 1.8))]
    log('all pieces (size, reach/rb)', sorted([(len(p), round(reach(p) / rb, 2)) for p in pieces if len(p) > 10])[::-1][:16])
    log('pieces', len(pieces), 'reaching', len(big), sorted([len(pieces[k_]) for k_ in big])[::-1][:12])
    own = -np.ones(n, int)
    for t_, k_ in enumerate(big): own[pieces[k_]] = t_
    fr_ = [i for i in range(n) if own[i] >= 0]
    while fr_:
        nx_ = []
        for j in fr_:
            for q in NB[j]:
                if rest[q] and own[q] < 0: own[q] = own[j]; nx_.append(q)
        fr_ = nx_
    cand = [np.nonzero(own == t_)[0] for t_ in range(len(big))]
    cand.sort(key=lambda p: -len(p))
    legs = []
    for p in cand:
        ang = np.arctan2(X[p] - cc[0], Z[p] - cc[2]); far = rr[p]
        outer = p[far > .55 * far.max()]
        ao = np.arctan2(X[outer] - cc[0], Z[outer] - cc[2]); h, e = np.histogram(ao, bins=72, range=(-np.pi, np.pi)); occ = h > 2
        runs = []; i0 = None
        for t in range(72 * 2):
            o = occ[t % 72]
            if o and i0 is None: i0 = t
            if not o and i0 is not None: runs.append((i0, t)); i0 = None
            if t >= 72 and i0 is None: break
        runs = [r for r in runs if r[0] < 72] or [(0, 72)]
        if len(runs) <= 1: legs.append(p); continue
        cen = np.array([((r[0] + r[1]) / 2 % 72) / 72 * 2 * np.pi - np.pi for r in runs])
        d = np.abs(((ang[:, None] - cen[None, :]) + np.pi) % (2 * np.pi) - np.pi); ka = np.argmin(d, 1)
        for r in range(len(runs)): legs.append(p[ka == r])
    try:   # (a debug map from above: the body grey, each found piece its own colour)
        R_ = 400; im = np.zeros((R_, R_, 3)); D_ = max(np.ptp(X), np.ptp(Z)) * 1.05; ux = ((X - X.min()) / D_ * R_).astype(int).clip(0, R_ - 1); uz = ((Z.max() - Z) / D_ * R_).astype(int).clip(0, R_ - 1)
        im[uz[body], ux[body]] = .4; pal = np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1], [1, .5, 0], [.5, 0, 1], [.5, 1, .5], [1, 1, 1]])
        for t_, p in enumerate(legs): im[uz[p], ux[p]] = pal[t_ % len(pal)]
        save_png((im * 255).astype(np.uint8), os.path.join(OUT, NAME + '_legs.png'))
    except Exception as ex: log('legs png', ex)
    legs = [p for p in legs if len(p) > 40 and reach(p) > rb * float(RC.get('legReach', 1.8))]
    legs.sort(key=lambda p: -len(p)); legs = legs[:8]
    if len(legs) < 8: raise RuntimeError('found %d legs' % len(legs))
    # order: by side (x < 0 first, the old s = -1), front to back by the hip's angle
    info = []
    for p in legs:
        dist = np.hypot(X[p] - cc[0], Z[p] - cc[2]); hipi = p[np.argsort(dist)[:max(5, len(p) // 40)]]
        hp = S[hipi].mean(0); tipv = p[np.argmax(dist)]
        info.append(dict(p=p, hip=hp, tip=S[tipv].copy(), s=-1 if np.mean(X[p]) < 0 else 1, ang=math.atan2(abs(np.mean(X[p][dist > .7 * dist.max()]) - cc[0]), np.mean(Z[p][dist > .7 * dist.max()]) - cc[2])))
    sides = {s: sorted([q for q in info if q['s'] == s], key=lambda q: q['ang']) for s in (-1, 1)}
    if len(sides[-1]) != 4 or len(sides[1]) != 4: raise RuntimeError('legs per side %d / %d' % (len(sides[-1]), len(sides[1])))
    order = [sides[s][i] for i in range(4) for s in (-1, 1)]
    # each leg's distance from its hip along the surface
    Wt = [None] * n; LJ = []
    kf, af, bl = float(RC.get('kneeF', .34)), float(RC.get('ankleF', .68)), float(RC.get('legBlend', .07))
    for li, q in enumerate(order):
        p = q['p']; inset = set(p.tolist()); dd = {}
        dist = np.hypot(X[p] - cc[0], Z[p] - cc[2]); h0 = p[np.argsort(dist)[:max(5, len(p) // 40)]]
        pq = [(0.0, int(j)) for j in h0]
        for _, j in pq: dd[j] = 0.0
        heapq.heapify(pq)
        while pq:
            d0, j = heapq.heappop(pq)
            if d0 > dd.get(j, 1e9): continue
            for o in NB[j]:
                if o in inset:
                    nd = d0 + float(np.linalg.norm(S[o] - S[j]))
                    if nd < dd.get(o, 1e9): dd[o] = nd; heapq.heappush(pq, (nd, o))
        dl = np.array([dd.get(int(j), 0.0) for j in p]); Lg = float(np.percentile(dl, 99.5)); t = np.clip(dl / max(1e-6, Lg), 0, 1)
        jp = lambda f: S[p[np.abs(t - f) < .03]].mean(0) if (np.abs(t - f) < .03).sum() > 2 else S[p[np.argmin(np.abs(t - f))]]
        knee, ankle = jp(kf), jp(af); tip = S[p[np.argmax(t)]]
        b0 = 2 + 3 * li
        for j, tt in zip(p, t):
            wa = 1 - ss(kf - bl, kf + bl, tt); wc = ss(af - bl, af + bl, tt); wb = 1 - wa - wc
            wbody = 1 - ss(0, .1, tt)
            ws = [(0, wbody), (b0, wa * (1 - wbody)), (b0 + 1, wb * (1 - wbody)), (b0 + 2, wc * (1 - wbody))]
            Wt[j] = ws
        LJ.append(dict(hip=q['hip'], knee=knee, ankle=ankle, tip=tip, L=Lg))
        log('leg', li, 's', q['s'], 'len', round(Lg, 4), 'hip', np.round(q['hip'], 3).tolist(), 'knee', np.round(knee, 3).tolist(), 'tip', np.round(tip, 3).tolist())
    # the body and abdomen across the waist; scraps (palps, fangs, specks) with the body
    BL = float(RC.get('waistBlend', .05)) * L
    for i in range(n):
        if Wt[i] is None:
            fa = float(ss(wz + BL, wz - BL, Z[i])); Wt[i] = [(0, 1 - fa), (1, fa)]
    Wt = [sorted([(b, f / (sum(f_ for _, f_ in w if f_ > .004) or 1)) for b, f in w if f > .004], key=lambda x: -x[1])[:4] or [(0, 1.0)] for w in Wt]
    # colours
    out, src = paint_proj(a, smp, S, col, {'cx': 0.0}, L * 2, NB)
    me.update(); NRM0 = np.array([v.normal[:] for v in me.vertices]); NY = NRM0 @ fr[2]
    lab = np.array([9 if w[0][0] == 1 else (5 if w[0][0] >= 2 else (2 if NY[i] > .3 else 4 if NY[i] < -.3 else 3)) for i, w in enumerate(Wt)])
    colour_stats(out, lab, smp, a, 'proj')
    if RC.get('colourFix', True): out = colour_fix(out, lab, smp, a, src, NB)
    crow, chue = colour_stats(out, lab, smp, a, 'final')
    # out: scaled so the body's length (cephalothorax and abdomen) is 1, the cephalothorax's middle on the floor's plane at the origin
    floor = float(np.percentile(Y, .5)); K = 1.0 / L
    G = lambda p: [round(float(p[0] * K), 5), round(float((p[1] - floor) * K), 5), round(float((p[2] - cc[2]) * K), 5)]
    keep = [tuple(int(v) for v in tt) for tt in T]
    used = sorted({i for tt in keep for i in tt}); remap = {o: k for k, o in enumerate(used)}
    Pp = [G(S[i]) for i in used]; Wu = [Wt[i] for i in used]; Cu = [out[i] for i in used]; Tu = [tuple(remap[i] for i in tt) for tt in keep]
    Ku = [3 if Wt[i][0][0] == 0 and Z[i] > np.percentile(Z[ceph], 85) else 1 for i in used]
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
                j=e_(jb), w=e_(bytes(wb_)), k=e_(bytes(Ku)), ref=[[round(float(x), 4) for x in np.mean(Cu, 0)]], bones=SB)
    nose = S[ceph][np.argmax(S[ceph][:, 2])]
    rig = {'spider': 1, 'len': 1.0, 'top': round(float((Y.max() - floor) * K), 4), 'body': G(cc), 'abd': G(np.array([0, ac[1], wz])), 'abdC': G(ac), 'nose': G(nose),
           'reach': round(float(max(np.hypot(*(np.array(l['tip'])[[0, 2]] - cc[[0, 2]])) for l in LJ) * K), 4),
           'legs': [[G(l['hip']), G(l['knee']), G(l['ankle']), G(l['tip'])] for l in LJ]}
    if crow:
        gs = {}
        for nm, r_ in crow.items():
            if r_.get('pic'): gs.setdefault(GRP[nm], []).append((r_['seen'], r_['pic']))
        rig['cref'] = {g: [round(sum(w_ * c[k] for w_, c in v) / sum(w_ for w_, _ in v) / 255, 3) for k in range(3)] for g, v in gs.items()}
        rig['chue'] = [round(x, 4) for x in chue[:2]]
    log('rig', json.dumps(rig)); log('verts', len(Pp), 'tris', len(Tu))
    json.dump({'skin': skin, 'rig': rig}, open(os.path.join(OUT, NAME + '.json'), 'w'), separators=(',', ':'))
    log('DONE')


def save_png(A, fp):
    hh, ww = A.shape[:2]; im = bpy.data.images.new('atex', ww, hh, alpha=False)
    rgba = np.concatenate([A[::-1].astype(np.float32) / 255, np.ones((hh, ww, 1), np.float32)], 2)
    im.pixels.foreach_set(rgba.ravel()); im.filepath_raw = fp; im.file_format = 'PNG'; im.save()


try:
    main_s()
except Exception:
    log(traceback.format_exc()); log('FAILED')
