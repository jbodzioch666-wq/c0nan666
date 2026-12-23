"""Blender: rig an image-to-3D insect (a beetle: the kalphite) as one skinned hide, three bones a leg (batch 15).

  blender-launcher.exe -b --factory-startup -P tools/mob3d/irig.py -- <name>      (or: python tools/mob3d/mob.py rig <name>)

The insect's mobs.json entry has "body": "bug"; its picture is the BUG recipe (six legs spread wide and apart, seen from straight above
or a high three-quarter). arig.py's steps (the frame, the thickness map, the leg pieces) are reused as they are, for six legs and a head.
Writes out/<name>.json ({skin, rig}) in the packed form of the other kits, with rig.bug = 1, and the log out/<name>_log.txt ending in DONE.

Bones (20): the carapace (body, 0: thorax, wing cases and abdomen, one rigid shell), the head (head, 1: with its feelers and jaws), and
for each of the six legs three: the femur from the hip to the knee, the tibia from the knee to the ankle, the foot from the ankle out
(2 + 3*i, i the leg: left front, right front, left middle, right middle, left hind, right hind - the old beetle's order, side -1 first).
m3dBugKit (pack.py) hangs them on a rig of its own: each leg on a hip turned along the leg, a joint at the knee and the ankle.

Steps (arig.py's, but):
  frame   - up is the least axis, its sign the side the shell domes up on (the legs leave the body low); rig.up overrides;
  head    - the narrowest section in the body's front third is the neck; in front of it the head (rig.headZ, a share of the length from
            the back, overrides);
  legs    - the six largest pieces reaching out from the body, feelers dropped (a piece whose tip lies within feelerAng degrees of
            straight ahead); kneeF and ankleF of each leg's length along the surface;
  weights - the body's points all the carapace's or the head's (ramped over neckBlend of the length), the legs' as arig.py;
  colour  - rig.paint 'own' keeps Pixal3D's own paint (the default, a top-down picture sees only the back), else arig.py's projection.
"""
import os, sys, math, json, heapq
HERE_ = os.path.dirname(os.path.abspath(__file__))
_as = open(os.path.join(HERE_, 'arig.py'), encoding='utf-8').read()
_acut = _as.rindex('\ntry:\n    main_s()')
exec(compile(_as[:_acut], os.path.join(HERE_, 'arig.py'), 'exec'), globals())
NL = int(RC.get('legs', 6))
SB = ['body', 'head'] + ['l%d%s' % (i, c) for i in range(NL) for c in 'abc']


def frame_i(P):
    S, fr = frame_s(P)
    if RC.get('up') is None:
        # the shell domes up: the body's top stands further above the legs' level than its belly hangs below it
        X, Y, Z = S[:, 0], S[:, 1], S[:, 2]; R = np.hypot(X - np.median(X), Z - np.median(Z)); far = R > np.percentile(R, 80); core = R < np.percentile(R, 25)
        yl = float(np.median(Y[far])); up_ = float(np.percentile(Y[core], 99) - yl); dn_ = float(yl - np.percentile(Y[core], 1))
        log('dome: above the legs', round(up_, 4), 'below', round(dn_, 4))
        if dn_ > up_ * 1.05:
            c, xa, up, fwd = fr; up = -up; xa = -xa   # (turned over about the long axis: forward kept, right-handed)
            Q = P - c; S = np.stack([Q @ xa, Q @ up, Q @ fwd], 1); fr = (c, xa, up, fwd); log('frame: turned over, up', np.round(up, 3).tolist())
    return S, fr


def main_i():
    mo, me, P0, T, col = load()
    NB = neighbours(me); n = len(P0)
    own = RC.get('paint', 'own') == 'own'
    if own: smp, a = col.copy(), np.zeros(n)
    else:
        proj, a = project_q(me, P0, col); smp = QS if QS is not None else proj
    S, fr = frame_i(P0)
    body, cs = body_s(S)
    # the body's own long axis over the ground (the spread legs can lead arig.py's frame astray), its head the narrower end
    B2 = S[body][:, [0, 2]]; m2 = B2.mean(0); w2, v2 = np.linalg.eigh(np.cov((B2 - m2).T)); f2 = v2[:, np.argmax(w2)]
    tt = (B2 - m2) @ f2; ww = (B2 - m2) @ np.array([-f2[1], f2[0]]); e0, e1 = np.percentile(tt, [3, 97])
    wA = np.ptp(ww[tt > e1 - .25 * (e1 - e0)]); wB = np.ptp(ww[tt < e0 + .25 * (e1 - e0)])
    if wA > wB: f2 = -f2
    if RC.get('headFlip'): f2 = -f2
    ang = math.atan2(f2[0], f2[1]); ca, sa = math.cos(ang), math.sin(ang)
    S = np.stack([S[:, 0] * ca - S[:, 2] * sa, S[:, 1], S[:, 0] * sa + S[:, 2] * ca], 1)
    c0, xa, up, fwd = fr; fwd2 = sa * xa + ca * fwd; xa2 = ca * xa - sa * fwd; fr = (c0, xa2, up, fwd2)
    log('body axis turned', round(math.degrees(ang), 1), 'deg; end widths', round(float(wA), 4), round(float(wB), 4))
    X, Y, Z = S[:, 0], S[:, 1], S[:, 2]
    cx = float(np.median(X[body])); S[:, 0] -= cx; X = S[:, 0]
    zb = Z[body]; zlo, zhi = np.percentile(zb, [.5, 99.8]); L = zhi - zlo
    # the neck: the narrowest section across the body in its front third
    bins = np.linspace(zlo, zhi, 60); wid = np.array([np.ptp(X[body & (np.abs(Z - z) < L / 60)]) if (body & (np.abs(Z - z) < L / 60)).sum() > 4 else 0 for z in bins])
    k = np.nonzero((bins > zlo + .62 * L) & (bins < zlo + .93 * L))[0]
    hz = float(bins[k[np.argmin(wid[k])]]) if len(k) else zlo + .82 * L
    if RC.get('headZ') is not None: hz = zlo + float(RC['headZ']) * L
    head = body & (Z > hz); cc = S[body].mean(0)
    log('body', int(body.sum()), 'head', int(head.sum()), 'L', round(float(L), 4), 'neck at', round(float((hz - zlo) / L), 3), 'widths', np.round(wid[::6] / L, 2).tolist())
    # the legs: the pieces beyond a ring round the body (arig.py), the feelers dropped
    rb = float(np.percentile(np.hypot(X[body] - cc[0], Z[body] - cc[2]), 95)); rr = np.hypot(X - cc[0], Z - cc[2])
    rest = ~body; outer_ = rest & (rr > rb * float(RC.get('ringF', 1.15))); comp = -np.ones(n, int); pieces = []
    for i in np.nonzero(outer_)[0]:
        if comp[i] >= 0: continue
        st = [i]; comp[i] = len(pieces); mem = []
        while st:
            j = st.pop(); mem.append(j)
            for q in NB[j]:
                if outer_[q] and comp[q] < 0: comp[q] = len(pieces); st.append(q)
        pieces.append(mem)
    reach = lambda m: float(rr[m].max())
    fa = math.radians(float(RC.get('feelerAng', 22)))
    def feeler(p):
        t = p[int(np.argmax(rr[p]))]; return Z[t] > hz and abs(math.atan2(X[t], Z[t] - cc[2])) < fa
    log('all pieces (size, reach/rb)', sorted([(len(p), round(reach(p) / rb, 2)) for p in pieces if len(p) > 10])[::-1][:14])
    big = [k_ for k_, p in enumerate(pieces) if len(p) > 30 and reach(p) > rb * float(RC.get('legReach', 1.5))]
    log('pieces (size, reach/rb, feeler)', sorted([(len(pieces[k_]), round(reach(pieces[k_]) / rb, 2), feeler(np.array(pieces[k_]))) for k_ in big])[::-1][:12])
    big = [k_ for k_ in big if not feeler(np.array(pieces[k_]))]
    own_ = -np.ones(n, int)
    for t_, k_ in enumerate(big): own_[pieces[k_]] = t_
    fr_ = [i for i in range(n) if own_[i] >= 0]
    while fr_:   # (the ring's points go to the leg they join along the surface - but not into the head's feelers)
        nx_ = []
        for j in fr_:
            for q in NB[j]:
                if rest[q] and own_[q] < 0 and not (Z[q] > hz and rr[q] > rb * .9 and abs(math.atan2(X[q], Z[q] - cc[2])) < fa * 1.5): own_[q] = own_[j]; nx_.append(q)
        fr_ = nx_
    legs = [np.nonzero(own_ == t_)[0] for t_ in range(len(big))]
    legs = [p for p in legs if len(p) > 30]; legs.sort(key=lambda p: -len(p)); legs = legs[:NL]
    try:
        R_ = 400; im = np.zeros((R_, R_, 3)); D_ = max(np.ptp(X), np.ptp(Z)) * 1.05; ux = ((X - X.min()) / D_ * R_).astype(int).clip(0, R_ - 1); uz = ((Z.max() - Z) / D_ * R_).astype(int).clip(0, R_ - 1)
        im[uz, ux] = .15; im[uz[body], ux[body]] = .4; im[uz[head], ux[head]] = .7; pal = np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1], [1, .5, 0], [.5, 0, 1]])
        for t_, p in enumerate(legs): im[uz[p], ux[p]] = pal[t_ % len(pal)]
        save_png((im * 255).astype(np.uint8), os.path.join(OUT, NAME + '_legs.png'))
    except Exception as ex: log('legs png', ex)
    if len(legs) < NL: raise RuntimeError('found %d legs' % len(legs))
    info = []
    for p in legs:
        dist = np.hypot(X[p] - cc[0], Z[p] - cc[2]); hp = S[p[np.argsort(dist)[:max(5, len(p) // 40)]]].mean(0)
        info.append(dict(p=p, hip=hp, s=-1 if np.mean(X[p]) < 0 else 1, ang=math.atan2(abs(np.mean(X[p][dist > .7 * dist.max()])), np.mean(Z[p][dist > .7 * dist.max()]) - cc[2])))
    sides = {s: sorted([q for q in info if q['s'] == s], key=lambda q: q['ang']) for s in (-1, 1)}
    if len(sides[-1]) != NL // 2 or len(sides[1]) != NL // 2: raise RuntimeError('legs per side %d / %d' % (len(sides[-1]), len(sides[1])))
    order = [sides[s][i] for i in range(NL // 2) for s in (-1, 1)]
    Wt = [None] * n; LJ = []
    kf, af, bl = float(RC.get('kneeF', .38)), float(RC.get('ankleF', .74)), float(RC.get('legBlend', .05))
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
        hip = S[p[t < .04]].mean(0) if (t < .04).sum() > 2 else q['hip']
        b0 = 2 + 3 * li
        for j, tt in zip(p, t):
            wa = 1 - ss(kf - bl, kf + bl, tt); wc = ss(af - bl, af + bl, tt); wb = 1 - wa - wc
            wbody = 1 - ss(0, float(RC.get('rootBlend', .08)), tt)
            Wt[j] = [(0, wbody), (b0, wa * (1 - wbody)), (b0 + 1, wb * (1 - wbody)), (b0 + 2, wc * (1 - wbody))]
        LJ.append(dict(hip=hip, knee=knee, ankle=ankle, tip=tip, L=Lg))
        log('leg', li, 's', q['s'], 'len', round(Lg, 4), 'hip', np.round(hip, 3).tolist(), 'knee', np.round(knee, 3).tolist(), 'ankle', np.round(ankle, 3).tolist(), 'tip', np.round(tip, 3).tolist())
    # the shell and the head across the neck (the feelers and scraps with whichever they lie by)
    BL = float(RC.get('neckBlend', .025)) * L
    for i in range(n):
        if Wt[i] is None:
            f_ = float(ss(hz - BL, hz + BL, Z[i])); Wt[i] = [(0, 1 - f_), (1, f_)]
    Wt = [sorted([(b, f / (sum(f_ for _, f_ in w if f_ > .004) or 1)) for b, f in w if f > .004], key=lambda x: -x[1])[:4] or [(0, 1.0)] for w in Wt]
    if own: out = col.copy(); log('paint: own')
    else:
        out, src = paint_proj(a, smp, S, col, {'cx': 0.0}, L * 2, NB)
    me.update(); NRM0 = np.array([v.normal[:] for v in me.vertices]); NY = NRM0 @ fr[2]
    lab = np.array([0 if w[0][0] == 1 else (5 if w[0][0] >= 2 else (2 if NY[i] > .3 else 4 if NY[i] < -.3 else 3)) for i, w in enumerate(Wt)])
    crow, chue = colour_stats(out, lab, smp, a, 'final')
    floor = float(np.percentile(Y, .3)); K = 1.0 / L
    G = lambda p: [round(float(p[0] * K), 5), round(float((p[1] - floor) * K), 5), round(float((p[2] - cc[2]) * K), 5)]
    keep = [tuple(int(v) for v in tt) for tt in T]
    used = sorted({i for tt in keep for i in tt}); remap = {o: k for k, o in enumerate(used)}
    Pp = [G(S[i]) for i in used]; Wu = [Wt[i] for i in used]; Cu = [out[i] for i in used]; Tu = [tuple(remap[i] for i in tt) for tt in keep]
    Ku = [3 if Wt[i][0][0] == 1 else 1 for i in used]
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
    hb = body & ~head; yb = Y[hb]
    neck = np.array([0.0, float(np.percentile(Y[body & (np.abs(Z - hz) < L * .03)], 50)) if (body & (np.abs(Z - hz) < L * .03)).sum() > 4 else float(np.median(yb)), hz])
    nose = S[head][np.argmax(S[head][:, 2])] if head.any() else S[body][np.argmax(Z[body])]
    belly = float(np.percentile(Y[hb], 2)); top = float(np.percentile(Y[hb], 99.5))
    rig = {'bug': 1, 'len': 1.0, 'top': round(float((top - floor) * K), 4), 'belly': round(float((belly - floor) * K), 4), 'body': G(cc), 'neck': G(neck), 'nose': G(nose),
           'reach': round(float(max(np.hypot(*(np.array(l['tip'])[[0, 2]] - cc[[0, 2]])) for l in LJ) * K), 4),
           'legs': [[G(l['hip']), G(l['knee']), G(l['ankle']), G(l['tip'])] for l in LJ]}
    if crow:
        rig['cref'] = {nm: [round(c / 255, 3) for c in r_['kit']] for nm, r_ in crow.items()}
    log('rig', json.dumps(rig)); log('verts', len(Pp), 'tris', len(Tu))
    json.dump({'skin': skin, 'rig': rig}, open(os.path.join(OUT, NAME + '.json'), 'w'), separators=(',', ':'))
    log('DONE')


try:
    main_i()
except Exception:
    log(traceback.format_exc()); log('FAILED')
