"""Blender: rig an image-to-3D four-legged beast as one skinned body on Depthcrawl's beast rig (RS-962).

  blender-launcher.exe -b --factory-startup -P tools/mob3d/qrig.py -- <name>      (or: python tools/mob3d/mob.py rig <name>)

The beast's mobs.json entry has "body": "beast". rig.py's helpers (the mesh load, sections, the projection, bone heat with its voxel
fallback) are used as they are: its source is run here without its main(). Writes out/<name>.json ({skin, rig, joints}) in the same
packed form as the humanoid kits, with rig.beast = 1 and the beast's own joints, the log out/<name>_log.txt ending in DONE, and
check renders out/<name>_*.png.

The beast rig is the one the game's sculpted beasts are posed by (m3dQuad / m3dWolf, RS-277/377): the body (its pivot mid-spine), the
chest bending from there, the neck and head, four legs of three joints each and a paw (shoulder or hip, elbow or stifle, wrist or hock,
the paw from the fetlock to the toes), and a chain of tail joints. In the game the kit's bones hang from those same joints, so the
old figure's own gait, bite, pounce and death chain drive the skinned body (m3dBeastKit).

Steps:
  frame  - the mesh comes in the picture's camera frame (z up, the camera at -y). The body's long axis is found from the points' spread
           over the ground (the head at the end the picture puts on the left, or rig.headDir); the mesh is turned so the head looks
           down -y, as the humanoid kits face (the game's +z);
  colour - from the picture (rig.py's project, in the camera frame) where it sees the beast, the far side from its mirror image through
           the body's middle plane where that was seen, and Pixal3D's own paint (matched to the picture's colours) where neither was
           ("paint": "project" | "own" | "mix", default mix);
  legs   - horizontal sections: the four loops low down (the tail's tip dropped), each followed up until it joins the body and down to
           the ground; per leg, the toe the paw's front, the fetlock and wrist/hock by height (the hock the rearmost point of the hind
           leg's lower part), the elbow/stifle where the leg joins the body, the shoulder/hip joint above it inside the body;
  spine  - its pivot half-way between the shoulders and the hips, the neck's root over the shoulders, the head's joint at the neck's
           thinnest section, the nose the furthest point forward;
  tail   - geodesic distances from where the tail leaves the rump, the tip the furthest point clear of the legs and the body; up to
           four bones along its centre line;
  head   - turned to look straight ahead (a picture's head often turns toward the camera), with these weights;
  weights - bone heat (or a voxel copy's, see rig.py), smoothed over the surface but never across two legs or a leg and the tail;
           triangles bridging two legs are cut; crumbs dropped.
mobs.json 'over' can replace any joint: body, chest/mid, neck, head, nose, and per leg 'FL.sh', 'FR.el', 'HL.wr', ... (F front, H hind,
L the x<0 side, R x>0; sh shoulder or hip, el elbow or stifle, wr wrist or hock, ft fetlock, to toe), as [x, y, z] in the turned frame.
"""
import os, sys, math, json
HERE_ = os.path.dirname(os.path.abspath(__file__))
_src = open(os.path.join(HERE_, 'rig.py'), encoding='utf-8').read()
_cut = _src.rindex('\ntry:\n    main()')
exec(compile(_src[:_cut], os.path.join(HERE_, 'rig.py'), 'exec'), globals())   # (rig.py's helpers and globals: NAME, CFG, RC, OV, LOG, log, load, section, project, ...)
RC.setdefault('headDense', 1)   # (rig.py's denser head finds a person's neck: a beast's head is decimated with the rest)

LEGS = ('FL', 'FR', 'HL', 'HR')   # (the game's rig.legs order: front x<0, front x>0, hind x<0, hind x>0)
DCH = bool(RC.get('chain', False))   # (RS-965 the dragon: a neck chain (neckBones, 5), a jaw, a tail chain (tailBones, 8) and three bones a wing - see find_neck_chain, find_jaw, wing_bones_q)
NTAIL = int(RC.get('tailBones', 8 if DCH else 4))
NNECK = int(RC.get('neckBones', 5)) if DCH else 1
QB = ['body', 'chest', 'neck', 'head'] + ['%s.%s' % (L, b) for L in LEGS for b in ('up', 'low', 'meta', 'paw')] + ['tail%d' % i for i in range(NTAIL)]
TAILB = set(range(20, 20 + NTAIL))
LEGBN = {k: set(range(4 + 4 * k, 8 + 4 * k)) for k in range(4)}
QWING = bool(RC.get('wings', False))   # (RS-964: a winged beast, the manticore: two bones a wing after the 24, wa/wb left then right, found by wing_mask_q)
NW = 3 if DCH else 2   # (bones a wing: root to wrist and wrist to tip; the dragon's root to elbow, elbow to wrist, wrist to tip)
WB0 = len(QB)
if QWING: QB += ['w%s.%s' % (c, s_) for s_ in ('L', 'R') for c in 'abc'[:NW]]
WINGB = set(range(WB0, WB0 + 2 * NW))
NKB = []; JAWB = None   # (RS-965: the neck chain's bones after the first (neck1..), and the jaw)
if DCH:
    NKB = list(range(len(QB), len(QB) + NNECK - 1)); QB += ['neck%d' % i for i in range(1, NNECK)]; JAWB = len(QB); QB += ['jaw']
NECKS = {2} | set(NKB); HEADS = {3} | ({JAWB} if JAWB is not None else set())
BIPED = int(RC.get('legs', 4)) == 2   # (RS-969 the wyvern: two hind legs, its wings its forelimbs - FL/FR kept as tiny unweighted bones in the chest at the wing roots, so the bone order and the game's rig stay the four-legged one)
PEDS = ('HL', 'HR') if BIPED else LEGS
XM = XM0 = None   # (the wings' points, kept out of the legs', spine's and tail's search)


def thickness(me, P, H):
    """each point's thickness: how far a ray straight in along its normal runs before it leaves the body again (a wing's membrane a
    hair, a leg or the trunk a good part of H)"""
    from mathutils.bvhtree import BVHTree
    me.update(); bvh = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(p.vertices) for p in me.polygons]); out = np.full(len(P), .3 * H)
    for v in me.vertices:
        n = v.normal; o = V(P[v.index]) - n * (1e-4 * H); hit = bvh.ray_cast(o, -n, .3 * H)
        if hit[0] is not None: out[v.index] = hit[3]
    return out


def wing_mask_q(me, P, NB, H, zmin):
    """RS-964 the wings of a beast standing on four legs: thin sheets raised above its back and spread out to its sides. Seeds far out to
    either side above mid height (wingSeed x H from the middle: no leg, head or tail reaches so far), grown over the surface through thin
    points (thinner than wingThick x H: the membrane and its finger bones, not the body they rise from) above the belly. Returns the mask
    and each wing's side (-1 the x<cx wing, +1 the other)"""
    cx = float(np.median(P[:, 0])); th = thickness(me, P, H); ax = np.abs(P[:, 0] - cx)
    log('thickness percentiles 5/25/50/75', np.round(np.percentile(th, [5, 25, 50, 75]) / H, 4).tolist())
    sd = np.nonzero((ax > float(RC.get('wingSeed', .3)) * H) & (P[:, 2] > zmin + .45 * H))[0]
    if len(sd) < 30: log('wings: no seeds'); return np.zeros(len(P), bool), np.zeros(len(P))
    ok = (th < float(RC.get('wingThick', .06)) * H) & (P[:, 2] > zmin + float(RC.get('wingLow', .4)) * H)
    W = np.zeros(len(P), bool); W[sd] = True; st = list(sd)
    while st:
        i = st.pop()
        for j in NB[i]:
            if not W[j] and ok[j]: W[j] = True; st.append(j)
    side = np.sign(P[:, 0] - cx)
    log('wings: seeds', len(sd), 'points', int(W.sum()), 'left', int((W & (side < 0)).sum()), 'right', int((W & (side > 0)).sum()))
    return W, side


def wing_arm_grow(P, NB, W, cx, H):
    """RS-966 wingArm: the wing's arm (its leading edge, root to wrist) is thicker than wingThick, so the thin-sheet mask left it out and
    it went with the chest - the dragon's left wing kept its arm standing up over the back whatever the wing did. Grown into the mask:
    points above the body's own top there (the top of the points near the middle, per slab along the body, +wingArm x H) and out of the
    middle (wingArmX x H), joined to the mask"""
    wa, wx = float(RC.get('wingArm', 0)) * H, float(RC.get('wingArmX', .04)) * H
    ax = np.abs(P[:, 0] - cx); mid = (~W) & (ax < .06 * H); y = P[:, 1]; b = .03 * H
    y0 = y.min(); nb = int((y.max() - y0) / b) + 1; top = np.full(nb, np.inf); idx = ((y - y0) / b).astype(int)
    for k in range(nb):
        s = mid & (idx >= k - 1) & (idx <= k + 1)
        if s.sum() > 5: top[k] = np.percentile(P[s, 2], 97)
    ok = (~W) & (ax > wx) & (P[:, 2] > top[idx] + wa)
    G = W.copy(); st = list(np.nonzero(W)[0]); n0 = int(W.sum())
    while st:
        i = st.pop()
        for j in NB[i]:
            if not G[j] and ok[j]: G[j] = True; st.append(j)
    log('wing arm: grown by', int(G.sum()) - n0, 'points')
    return G


def wing_bones_q(P, W, side, H, cx):
    """each wing's root (where its sheet meets the back, a little in toward the spine and down into it), tip (its furthest point from the
    root) and wrist (the highest point of the wing between 30% and 70% of the way out: the top of its leading edge)"""
    out = {}
    for s_ in (-1, 1):
        ix = np.nonzero(W & (side == s_))[0]
        if len(ix) < 30: return None
        lo = ix[P[ix, 2] <= np.percentile(P[ix, 2], 4)] if not RC.get('wingRootNear') else ix[np.abs(P[ix, 0] - cx) <= np.percentile(np.abs(P[ix, 0] - cx), float(RC['wingRootNear']))]; r = P[lo].mean(0);   # (RS-969 wingRootNear: the root where the sheet comes nearest the spine - a wyvern's trailing edge reaches down its flank, and its lowest points lay behind the hips)
        r[0] = cx + s_ * float(RC.get('wingRootW', .06)) * H; r[2] -= float(RC.get('wingRootZ', .03)) * H   # (out from the spine either side: the two wings' roots met over the back, and the smoothing mixed them)
        tip = P[ix[np.argmax(np.linalg.norm(P[ix] - r, axis=1))]]; d = np.linalg.norm(P[ix] - r, axis=1) / max(1e-6, np.linalg.norm(tip - r))
        mid = ix[(d > .3) & (d < .7)]; e = P[mid[np.argmax(P[mid, 2])]] if len(mid) else (r + tip) / 2
        out[s_] = [r, e.copy(), tip.copy()]
        if DCH:   # (RS-965: the elbow, the top of the leading edge part way from the root to the wrist)
            de = np.linalg.norm(P[ix] - r, axis=1) / max(1e-6, np.linalg.norm(e - r)); b_ = ix[(de > float(RC.get('elbowA', .35))) & (de < float(RC.get('elbowB', .6)))]
            el = P[b_[np.argmax(P[b_, 2])]].copy() if len(b_) else (r + e) / 2
            out[s_] = [r, el, e.copy(), tip.copy()]
        log('wing', s_, 'root', np.round(r, 3).tolist(), 'wrist', np.round(e, 3).tolist(), 'tip', np.round(tip, 3).tolist(), 'span', round(float(np.linalg.norm(tip - r)) / H, 3), 'H')
    wm = RC.get('wingMirror')   # (RS-964 wingMirror: 'L' or 'R', the wing whose wrist is sound - the far wing is Pixal3D's guess, and the manticore's curled up over its mane: the other's wrist the nearest point of its own sheet to the mirror of this one's)
    if wm:
        a_ = -1 if wm == 'L' else 1; b_ = -a_; m_ = out[a_][1].copy(); m_[0] = 2 * cx - m_[0]; ix = np.nonzero(W & (side == b_))[0]
        for q_ in range(1, len(out[a_]) - 1):
            m_ = out[a_][q_].copy(); m_[0] = 2 * cx - m_[0]; out[b_][q_] = P[ix[np.argmin(np.linalg.norm(P[ix] - m_, axis=1))]].copy(); log('wing', b_, 'joint', q_, 'mirrored from', a_, np.round(out[b_][q_], 3).tolist())
    return out


def turn_frame(P):
    """The body's long axis over the ground and which end is the head; returns (c, R): canonical = (P - c) @ R.T, the head toward -y"""
    Rt = np.eye(3)
    if RC.get('groundFit'):   # (RS-968: a picture from a little above leaves the mesh tilted - a crocodile's paws and belly at four heights: the plane under its lowest points levelled first)
        Rt = ground_tilt(P); P = P @ Rt.T
    zmin = P[:, 2].min(); H = P[:, 2].max() - zmin
    up = P[(P[:, 2] > zmin + float(RC.get('axisZ', .3)) * H) & (P[:, 2] < zmin + float(RC.get('axisZhi', 9)) * H)]   # (RS-965 axisZhi: below the raised wings, which turned the dragon's long axis)
    c = np.array([np.median(up[:, 0]), np.median(up[:, 1]), zmin])
    X = up[:, :2] - c[:2]; ev, evec = np.linalg.eigh(X.T @ X); ax = evec[:, np.argmax(ev)]
    hd = RC.get('headDir')
    if hd is None:   # (the picture puts the head on its left: -x)
        ax = ax if ax[0] < 0 else -ax
    else: ax = ax * float(hd)
    a = math.atan2(ax[1], ax[0])   # (the head's direction in the camera frame)
    if RC.get('yaw') is not None: a += math.radians(float(RC['yaw']))
    t = -math.pi / 2 - a   # (turned onto -y)
    R = np.array([[math.cos(t), -math.sin(t), 0], [math.sin(t), math.cos(t), 0], [0, 0, 1]])
    log('frame: head direction in the picture', round(math.degrees(a), 1), 'deg; turned', round(math.degrees(t), 1))
    if RC.get('groundFit'): c = c @ Rt; R = R @ Rt
    return c, R


def ground_tilt(P):
    """RS-968 the plane under the body: the lowest point of each cell of a grid over the footprint, a plane fitted to them, the cells
    standing well above it (the tail held up, a raised head) dropped and fitted again; the turn that lays it level"""
    n = int(RC.get('groundGrid', 14)); lo, hi = P[:, :2].min(0), P[:, :2].max(0); ij = np.clip(((P[:, :2] - lo) / (hi - lo + 1e-9) * n).astype(int), 0, n - 1)
    key = ij[:, 0] * n + ij[:, 1]; Z = {}
    for k_, p in zip(key, P):
        if k_ not in Z or p[2] < Z[k_][2]: Z[k_] = p
    Q = np.array(list(Z.values())); H = P[:, 2].max() - P[:, 2].min(); keep = Q[:, 2] < np.percentile(Q[:, 2], 60)
    for _ in range(6):
        A = np.c_[Q[keep, 0], Q[keep, 1], np.ones(keep.sum())]; co, *_ = np.linalg.lstsq(A, Q[keep, 2], rcond=None)
        r = Q[:, 2] - (Q[:, 0] * co[0] + Q[:, 1] * co[1] + co[2]); keep = r < float(RC.get('groundTol', .04)) * H
    nz = np.array([-co[0], -co[1], 1.0]); nz /= np.linalg.norm(nz); ax = np.cross(nz, [0, 0, 1.0]); s_ = np.linalg.norm(ax); c_ = nz[2]
    if s_ < 1e-9: return np.eye(3)
    ax /= s_; K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); Rm = np.eye(3) + s_ * K + (1 - c_) * K @ K
    log('ground: plane tilt', round(math.degrees(math.atan2(s_, c_)), 1), 'deg from', int(keep.sum()), 'cells'); return Rm


def slab(P, y, dy, zlo=-1e9, xc=None, xw=None):
    m = (np.abs(P[:, 1] - y) < dy) & (P[:, 2] > zlo)
    if xc is not None: m &= np.abs(P[:, 0] - xc) < xw
    return P[m]


def find_legs(P, T):
    TZ = P[T][:, :, 2]; zmin, zmax = P[:, 2].min(), P[:, 2].max(); H = zmax - zmin
    ZS = zmin + H * np.arange(0.01, 0.75, 0.005); S = [section(P, T, TZ, z) for z in ZS]
    def legsAt(i):   # (the loops at a height that may be legs: not the body, not specks; loops of one leg - fur strands, an inner wall - taken as one, its biggest)
        L = sorted([q for q in S[i] if q.n >= 6 and .02 * H < q.per < float(RC.get('legPer', .6)) * H], key=lambda q: -q.per); out = []
        for q in L:
            if all(math.hypot(q.cx - o.cx, q.cy - o.cy) > float(RC.get('legSep', .06)) * H for o in out): out.append(q)
        return out
    def good(L):   # (two at the front and two behind, well apart)
        if len(L) not in (4, 5): return False
        yy = sorted(q.cy for q in L); return yy[2] - yy[1] > .12 * H
    cand = []
    lo_, hi_ = RC.get('legZ', [.1, .32])
    for i, z in enumerate(ZS):
        if not (zmin + lo_ * H <= z <= zmin + hi_ * H): continue
        if good(legsAt(i)): cand.append(i)
    if not cand: raise RuntimeError('no height with four legs: loops per height %s' % [len(legsAt(i)) for i in range(0, len(S), 6)])
    four = [i for i in cand if len(legsAt(i)) == 4]
    ir = (four or cand)[len(four or cand) // 2]; L0 = legsAt(ir)
    if len(L0) == 5:   # (the tail's tip among them: the smallest loop at the back)
        back = sorted(L0, key=lambda q: -q.cy)[:2]; L0.remove(min(back, key=lambda q: q.per))
    log('legs: reference height', round((ZS[ir] - zmin) / H, 3), 'H, loops', [(round(q.cx, 3), round(q.cy, 3), round(q.per / H, 3)) for q in L0])
    byy = sorted(L0, key=lambda q: q.cy); fr, hd = sorted(byy[:2], key=lambda q: q.cx), sorted(byy[2:], key=lambda q: q.cx)
    seeds = {'FL': fr[0], 'FR': fr[1], 'HL': hd[0], 'HR': hd[1]}
    paths = {}
    for k, q in seeds.items():
        per0 = q.per; up = [(ZS[ir], q)]; L = q; i = ir
        while i + 1 < len(ZS):
            i += 1; c = [x for x in S[i] if x.x0 - .01 * H < L.cx < x.x1 + .01 * H and x.y0 - .01 * H < L.cy < x.y1 + .01 * H]
            if not c: break
            x = min(c, key=lambda x: math.hypot(x.cx - L.cx, x.cy - L.cy))
            others = [paths[o][-1][1] if o in paths else seeds[o] for o in seeds if o != k]
            merged = x.per > float(RC.get('legJoin', 2.2)) * max(per0, np.median([p.per for _, p in up])) or any(x.x0 < o.cx < x.x1 and x.y0 < o.cy < x.y1 for o in others) or math.hypot(x.cx - L.cx, x.cy - L.cy) > .05 * H
            if merged: break
            up.append((ZS[i], x)); L = x
        dn = []; L = q; i = ir
        while i - 1 >= 0:
            i -= 1; c = [x for x in S[i] if x.x0 - .02 * H < L.cx < x.x1 + .02 * H and x.y0 - .02 * H < L.cy < x.y1 + .02 * H]
            if not c: break
            x = min(c, key=lambda x: math.hypot(x.cx - L.cx, x.cy - L.cy)); dn.append((ZS[i], x)); L = x
        paths[k] = dn[::-1] + up
        log('leg', k, 'from', round((paths[k][0][0] - zmin) / H, 3), 'to', round((paths[k][-1][0] - zmin) / H, 3), 'H')
    return paths, H, zmin


class _Q:
    def __init__(s, cx, cy, n): s.cx, s.cy, s.n = cx, cy, n


def find_legs_v(P, T):
    """The legs from the points: the paws' four blobs on the ground (k-means, seeded front and hind by the widest gap along the body,
    left and right within each), each traced up in thin slabs, the slab's points shared out to the nearest leg, until the leg
    thickens into the body (its slab holds legJoin times its usual count) or meets another"""
    zmin, zmax = P[:, 2].min(), P[:, 2].max(); H = zmax - zmin
    low = P[P[:, 2] < zmin + float(RC.get('pawZ', .07)) * H][:, :2]
    if BIPED: return find_legs_2(P, low, zmin, H)
    ys = np.sort(low[:, 1]); g = np.argmax(np.diff(ys[len(ys) // 8: -len(ys) // 8 or None])) + len(ys) // 8; ycut = (ys[g] + ys[g + 1]) / 2
    C = []
    for half in (low[low[:, 1] <= ycut], low[low[:, 1] > ycut]):
        xc = np.median(half[:, 0]); C += [half[half[:, 0] <= xc].mean(0), half[half[:, 0] > xc].mean(0)]
    C = np.array(C)
    for _ in range(20):
        lab = np.argmin(((low[:, None, :] - C[None]) ** 2).sum(2), 1); C = np.array([low[lab == k].mean(0) if (lab == k).any() else C[k] for k in range(4)])
    names = ['FL', 'FR', 'HL', 'HR'] if C[0, 1] < C[2, 1] else ['HL', 'HR', 'FL', 'FR']
    order = {}
    for a, b in ((0, 1), (2, 3)):
        l, r = (a, b) if C[a, 0] < C[b, 0] else (b, a); order[names[a][0] + 'L'] = l; order[names[a][0] + 'R'] = r
    log('legs (points): paws', {k: [round(float(x), 3) for x in C[i]] for k, i in order.items()}, 'gap at y', round(float(ycut), 3))
    cur = {k: C[i].copy() for k, i in order.items()}; paths = {k: [] for k in cur}; alive = {k: True for k in cur}; cnt = {k: [] for k in cur}; why = {}
    dz = .01 * H; R = float(RC.get('legR2', .1)) * H; z = zmin
    while z < zmin + .7 * H and any(alive.values()):
        sl = P[(P[:, 2] >= z) & (P[:, 2] < z + 2 * dz)][:, :2]
        ks = [k for k in cur if alive[k]]
        if len(sl):
            allk = list(cur); D = np.stack([np.hypot(sl[:, 0] - cur[k][0], sl[:, 1] - cur[k][1]) for k in allk], 1); nn = np.argmin(D, 1)
            for k in ks:
                i = allk.index(k); m = (nn == i) & (D[:, i] < R)
                if m.sum() < 3 and z < zmin + .3 * H: m = (nn == i) & (D[:, i] < 2 * R)   # (a long hind foot: the leg rises from its heel, well behind the paw's middle)
                if m.sum() < 3 and not paths[k] and z < zmin + .1 * H: continue   # (a hoof a little off the ground: up to it first)
                if m.sum() < 3: alive[k] = False; why[k] = 'few'; continue
                n = int(m.sum()); med = np.median(cnt[k]) if len(cnt[k]) >= 4 else None
                c = sl[m].mean(0); rad = float(np.hypot(sl[m][:, 0] - c[0], sl[m][:, 1] - c[1]).mean())
                if med is not None and z > zmin + .25 * H and n > float(RC.get('legJoin', 3)) * med: alive[k] = False; why[k] = 'thick'; continue
                if any(o != k and np.hypot(*(c - cur[o])) < .05 * H for o in cur): alive[k] = False; why[k] = 'meets ' + str([o for o in cur if o != k and np.hypot(*(c - cur[o])) < .05 * H]); continue
                if z > zmin + .15 * H:   # (the belly: the body's underside reached, between this leg and the other on its side)
                    mate = cur[('H' if k[0] == 'F' else 'F') + k[1]]; d = mate - c; d = d / max(1e-9, np.hypot(*d)); off = max(float(RC.get('bellyOff', .13)) * H, 1.7 * rad); q = c + d * off
                    if (np.hypot(sl[:, 0] - q[0], sl[:, 1] - q[1]) < .045 * H).sum() >= 3: alive[k] = False; why[k] = 'belly'; continue
                cur[k] = c; cnt[k].append(n); paths[k].append((z + dz, _Q(float(c[0]), float(c[1]), n)))
        z += dz
    for a, b in (('FL', 'FR'), ('HL', 'HR')):   # (a leg stopped well short of its mate's - fur hanging by it read as the belly - goes on up as its mate did, from its last centre)
        for k, o in ((a, b), (b, a)):
            ta, tb = paths[k][-1][0], paths[o][-1][0]
            if ta - zmin < .75 * (tb - zmin):
                q = paths[k][-1][1]; dx = q.cx - paths[o][[z for z, _ in paths[o]].index(min([z for z, _ in paths[o]], key=lambda z: abs(z - ta)))][1].cx
                for z, qq in paths[o]:
                    if z > ta: paths[k].append((z, _Q(qq.cx + dx, qq.cy, qq.n)))
                why[k] = (why.get(k) or '') + ', taken up as ' + o
    for k in paths: log('leg', k, 'from', round((paths[k][0][0] - zmin) / H, 3), 'to', round((paths[k][-1][0] - zmin) / H, 3), 'H', why.get(k))
    return paths, H, zmin


def find_legs_2(P, low, zmin, H):
    """RS-969 two legs (a wyvern): the paws' two blobs either side of the middle, each traced up in thin slabs as find_legs_v's are,
    until the leg thickens into the body (legJoin) or meets the other; no belly test (there is no leg in front to look toward)"""
    xc = float(np.median(low[:, 0])); C = np.array([low[low[:, 0] <= xc].mean(0), low[low[:, 0] > xc].mean(0)])
    for _ in range(20):
        lab = np.argmin(((low[:, None, :] - C[None]) ** 2).sum(2), 1); C = np.array([low[lab == k].mean(0) if (lab == k).any() else C[k] for k in range(2)])
    if C[0, 0] > C[1, 0]: C = C[::-1]
    log('legs (two): paws', np.round(C, 3).tolist())
    cur = {'HL': C[0].copy(), 'HR': C[1].copy()}; paths = {k: [] for k in cur}; alive = {k: True for k in cur}; cnt = {k: [] for k in cur}; why = {}
    dz = .01 * H; R = float(RC.get('legR2', .1)) * H; z = zmin
    while z < zmin + float(RC.get('legTop', .6)) * H and any(alive.values()):
        sl = P[(P[:, 2] >= z) & (P[:, 2] < z + 2 * dz)][:, :2]
        if len(sl):
            allk = list(cur); D = np.stack([np.hypot(sl[:, 0] - cur[k][0], sl[:, 1] - cur[k][1]) for k in allk], 1); nn = np.argmin(D, 1)
            for k in [k for k in cur if alive[k]]:
                i = allk.index(k); m = (nn == i) & (D[:, i] < R)
                if m.sum() < 3 and z < zmin + .3 * H: m = (nn == i) & (D[:, i] < 2 * R)
                if m.sum() < 3 and not paths[k] and z < zmin + .1 * H: continue
                if m.sum() < 3: alive[k] = False; why[k] = 'few'; continue
                n = int(m.sum()); med = np.median(cnt[k]) if len(cnt[k]) >= 4 else None; c = sl[m].mean(0)
                if med is not None and z > zmin + .2 * H and n > float(RC.get('legJoin', 3)) * med: alive[k] = False; why[k] = 'thick'; continue
                o = 'HR' if k == 'HL' else 'HL'
                if np.hypot(*(c - cur[o])) < float(RC.get('legMeet', .08)) * H: alive[k] = False; why[k] = 'meets'; continue
                cur[k] = c; cnt[k].append(n); paths[k].append((z + dz, _Q(float(c[0]), float(c[1]), n)))
        z += dz
    for k in paths: log('leg', k, 'from', round((paths[k][0][0] - zmin) / H, 3), 'to', round((paths[k][-1][0] - zmin) / H, 3), 'H', why.get(k))
    return paths, H, zmin


def fore_stubs(J, WB, H):
    """RS-969 a wyvern's FL/FR: no legs, only short bones hanging down inside the chest from each wing's root (find_spine reads the
    shoulders from them); weigh_q gives their weights to the chest"""
    for k, s_ in (('FL', -1), ('FR', 1)):
        r = np.array(WB[s_][0], float) if WB else J['HL.sh'] * 0 + np.array([J['cx'], J['HL.sh'][1] - .25 * H, J['HL.sh'][2] + .1 * H])
        r = r.copy(); r[0] = J['cx'] + s_ * .04 * H; r[2] -= float(RC.get('stubDown', .06)) * H
        for i, nm in enumerate(('sh', 'el', 'wr', 'ft', 'to')): J[k + '.' + nm] = r + np.array([0, -.004 * H * (i == 4), -.012 * H * i])


def leg_joints(P, k, path, H, zmin, J):
    zs = np.array([z for z, _ in path]); cx = np.array([q.cx for _, q in path]); cy = np.array([q.cy for _, q in path])
    ztop = zs[-1]; Lh = ztop - zmin; fore = k[0] == 'F'
    at = lambda z: np.array([np.interp(z, zs, cx), np.interp(z, zs, cy), z])
    ft = at(zmin + float(RC.get('fetH', .07)) * Lh)
    near = np.nonzero((P[:, 2] < zmin + .07 * Lh) & (np.hypot(P[:, 0] - ft[0], P[:, 1] - ft[1]) < float(RC.get('pawR', .12)) * H))[0]
    to = np.array([ft[0], P[near, 1].min() if len(near) else ft[1] - .05 * H, zmin + .025 * Lh])
    if fore:
        wr = at(zmin + float(RC.get('wristH', .24)) * Lh)
    else:
        sel = (zs > zmin + .15 * Lh) & (zs < zmin + .48 * Lh)
        if sel.sum() >= 2: j = np.argmax(np.where(sel, cy, -1e9)); wr = np.array([cx[j], cy[j], zs[j]])   # (the hock: the rearmost point of the lower leg)
        else: wr = at(zmin + .3 * Lh)
    el = at(ztop - .01 * H)
    sl = slab(P, el[1], .03 * H, el[2], el[0], .2 * H); top = sl[:, 2].max() if len(sl) else el[2] + .2 * H
    if fore:
        sh = np.array([el[0] * .75 + J['cx'] * .25, el[1] - float(RC.get('shFwd', .05)) * H, el[2] + float(RC.get('shUp', .42)) * (top - el[2])])
    else:
        el = el + np.array([0, -float(RC.get('stifleFwd', .02)) * H, 0])
        sh = np.array([el[0] * .7 + J['cx'] * .3, el[1] + float(RC.get('hipBack', .06)) * H, el[2] + float(RC.get('hipUp', .5)) * (top - el[2])])
    for nm, v in (('sh', sh), ('el', el), ('wr', wr), ('ft', ft), ('to', to)): J[k + '.' + nm] = v


def find_spine(P, J, H, zmin):
    hipC = (J['HL.sh'] + J['HR.sh']) / 2; shC = (J['FL.sh'] + J['FR.sh']) / 2; cx = J['cx']; zbel = min(J[k + '.el'][2] for k in LEGS)
    def trunk(y):
        s_ = slab(P, y, .025 * H, zbel - .02 * H, cx, .3 * H)
        return (s_[:, 2].min(), s_[:, 2].max()) if len(s_) > 5 else (zbel, zbel + .3 * H)
    my = (hipC[1] + shC[1]) / 2; b, t = trunk(my); J['mid'] = np.array([cx, my, (b + t) / 2])
    b, t = trunk(hipC[1]); J['pelvis'] = np.array([cx, hipC[1], (b + t) / 2 + .1 * (t - b)])
    up = P[P[:, 2] > zbel]; nose = up[np.argmin(up[:, 1])]; J['nose'] = nose.copy()
    ny = shC[1] - float(RC.get('neckFwd', .04)) * H; b, t = trunk(ny); J['neck'] = np.array([cx, ny, b + float(RC.get('neckUp', .62)) * (t - b)])
    best = None; L = J['neck'][1] - nose[1]
    for f in np.linspace(float(RC.get('headSearch', [.5, .85])[0]), float(RC.get('headSearch', [.5, .85])[1]), 26):
        y = nose[1] + f * L; s_ = slab(P, y, .012 * H, zbel - .1 * H, cx, .2 * H)
        if len(s_) < 6: continue
        th = s_[:, 2].max() - s_[:, 2].min()
        if best is None or th < best[0]: best = (th, y, (s_[:, 2].max() + s_[:, 2].min()) / 2)
    J['head'] = np.array([cx, best[1], best[2]]) if best else (J['neck'] * .5 + nose * .5)
    log('spine: mid', np.round(J['mid'], 4).tolist(), 'neck', np.round(J['neck'], 4).tolist(), 'head', np.round(J['head'], 4).tolist(), 'nose', np.round(nose, 4).tolist())


def find_tail_q(me, P, J, H, NB):
    import heapq
    from mathutils.bvhtree import BVHTree
    if not RC.get('tail', True): return None
    segs = [(J['pelvis'], J['mid']), (J['mid'], J['neck']), (J['neck'], J['head']), (J['head'], J['nose'])]
    for k in LEGS: segs += [(J[k + '.sh'], J[k + '.el']), (J[k + '.el'], J[k + '.wr']), (J[k + '.wr'], J[k + '.ft']), (J[k + '.ft'], J[k + '.to'])]
    dleg = np.min(np.stack([segd(P, a, b) for a, b in segs[4:]], 1), 1); dsp = np.min(np.stack([segd(P, a, b) for a, b in segs[:4]], 1), 1)
    bvh = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(p.vertices) for p in me.polygons])
    pel = J['pelvis']; zs = float(RC.get('tailZ', 0)) * H + pel[2]; o = V((pel[0], pel[1], zs))
    hit = bvh.ray_cast(o, V((0, 1, 0)), 2 * H)
    if hit[0] is None and RC.get('tailScan'):   # (RS-964 tailScan: try other heights and the tail's own side - the drake's tail leaves the hips low)
        for dz in np.linspace(-.25, .1, 15):
            for dx in (0, -.04, .04):
                o = V((pel[0] + dx * H, pel[1], pel[2] + dz * H)); hit = bvh.ray_cast(o, V((0, 1, 0)), 2 * H)
                if hit[0] is not None: zs = pel[2] + dz * H; break
            if hit[0] is not None: log('tail: ray hit at', round(dz, 3), 'H'); break
    if hit[0] is None: log('tail: no surface behind the hips', np.round(pel, 3).tolist(), 'zs', round(zs, 3), 'max y', round(float(P[:, 1].max()), 3)); return None
    seed = int(np.argmin(np.linalg.norm(P - np.array(hit[0][:]), axis=1))); n = len(P)
    g = np.full(n, np.inf); par = np.full(n, -1); g[seed] = 0; hq = [(0.0, seed)]
    while hq:
        d, i = heapq.heappop(hq)
        if d > g[i]: continue
        for j in NB[i]:
            nd = d + float(np.linalg.norm(P[i] - P[j]))
            if nd < g[j]: g[j] = nd; par[j] = i; heapq.heappush(hq, (nd, j))
    cand = np.nonzero((~XM if XM is not None else True) & (dleg > float(RC.get('tailClear', .06)) * H) & (dsp > float(RC.get('tailClearB', .12)) * H) & (P[:, 1] > pel[1]) & np.isfinite(g) & (g < float(RC.get('tailMax', 9)) * H) & (P[:, 2] > pel[2] - float(RC.get('tailDrop', 9)) * H))[0]
    if RC.get('tents'): cand = cand[P[cand, 2] < J['mid'][2] + float(RC.get('tentZ', .18)) * H]   # (not up a back tentacle)
    if RC.get('tailTop') is not None: cand = cand[P[cand, 2] < pel[2] + float(RC['tailTop']) * H]   # (RS-964 tailTop: not up a wing's trailing edge behind the hips)
    if not len(cand): log('tail: nothing clear of the body'); return None
    tip = int(cand[np.argmax(g[cand])])
    if g[tip] < float(RC.get('tailMin', .12)) * H: log('tail: too short', round(g[tip] / H, 3)); return None
    path = [tip]
    while path[-1] != seed: path.append(int(par[path[-1]]))
    path = path[::-1]; R = .04 * H; line = []
    for gd in np.arange(0, g[tip], .02 * H):
        k = path[int(np.argmin(np.abs(g[path] - gd)))]; near = np.nonzero((np.linalg.norm(P - P[k], axis=1) < R) & (np.abs(g - g[k]) < .02 * H))[0]
        line.append(P[near].mean(0) if len(near) else P[k])
    line.append(P[tip].copy())
    root = np.array([pel[0], (pel[1] + hit[0].y) / 2, zs])
    idx = np.linspace(0, len(line) - 1, NTAIL + 1).round().astype(int); pts = [root] + [line[i] for i in idx[1:]]
    log('tail: length', round(g[tip] / H, 3), 'H, bones', len(pts) - 1)
    return dict(root=root, pts=pts, g=g, seed=seed, tip=tip)


def weigh_q(mo, me, P, T, J, H, TA, NB):
    sc = bpy.context.scene
    arm = bpy.data.armatures.new('rig'); ao = bpy.data.objects.new('rig', arm); sc.collection.objects.link(ao)
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ao; ao.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); eb = arm.edit_bones
    def bone(n, h, t, par=None, con=False):
        b = eb.new(n); b.head = V(h); b.tail = V(t)
        if (b.tail - b.head).length < 1e-5: b.tail = b.head + V((0, 0, .01 * H))
        if par: b.parent = eb[par]; b.use_connect = con
    bone('body', J['pelvis'], J['mid']); bone('chest', J['mid'], J['neck'], 'body', True)
    if DCH:   # (RS-965: the neck chain, the head from its end, the jaw from its hinge)
        NK = J['NK']; bone('neck', NK[0], NK[1], 'chest', True)
        for i in range(1, NNECK): bone('neck%d' % i, NK[i], NK[i + 1], 'neck' if i == 1 else 'neck%d' % (i - 1), True)
        bone('head', NK[-1], J['nose'], 'neck%d' % (NNECK - 1) if NNECK > 1 else 'neck', True); bone('jaw', J['hinge'], J['chin'], 'head')
    else: bone('neck', J['neck'], J['head'], 'chest', True); bone('head', J['head'], J['nose'], 'neck', True)
    for k in LEGS:
        bone(k + '.up', J[k + '.sh'], J[k + '.el'], 'chest' if k[0] == 'F' else 'body'); bone(k + '.low', J[k + '.el'], J[k + '.wr'], k + '.up', True)
        bone(k + '.meta', J[k + '.wr'], J[k + '.ft'], k + '.low', True); bone(k + '.paw', J[k + '.ft'], J[k + '.to'], k + '.meta', True)
    nt = 0
    for s_, nm in ((-1, 'L'), (1, 'R')):
        if J.get('WB'):
            pts_ = J['WB'][s_]
            for q_ in range(NW): bone('w%s.%s' % ('abc'[q_], nm), pts_[q_], pts_[q_ + 1], 'chest' if q_ == 0 else 'w%s.%s' % ('abc'[q_ - 1], nm), q_ > 0)
    if TA:
        for i in range(len(TA['pts']) - 1): bone('tail%d' % i, TA['pts'][i], TA['pts'][i + 1], 'tail%d' % (i - 1) if i else 'body', i > 0); nt += 1
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT'); mo.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    names = [g.name for g in mo.vertex_groups]; n = len(P); Wd = [dict() for _ in range(n)]
    for v in me.vertices:
        for g in v.groups:
            if g.weight > 0 and names[g.group] in QB: b = QB.index(names[g.group]); Wd[v.index][b] = Wd[v.index].get(b, 0) + g.weight
    nz = sum(1 for w in Wd if not w); log('bone heat per bone', {QB[b]: round(sum(w.get(b, 0) for w in Wd)) for b in range(len(QB))}, 'unweighted', nz)
    if nz > .01 * n:   # (bone heat gave up: weigh a voxel copy, as rig.py does)
        from mathutils.kdtree import KDTree
        cp = mo.copy(); cp.data = mo.data.copy(); cp.parent = None; cp.matrix_world = mo.matrix_world.copy(); sc.collection.objects.link(cp)
        for m_ in list(cp.modifiers): cp.modifiers.remove(m_)
        cp.vertex_groups.clear(); bpy.ops.object.select_all(action='DESELECT'); cp.select_set(True); bpy.context.view_layer.objects.active = cp
        rm = cp.modifiers.new('r', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = float(RC.get('voxel', .006)) * H; bpy.ops.object.modifier_apply(modifier='r')
        if len(cp.data.polygons) > 60000: dm = cp.modifiers.new('d', 'DECIMATE'); dm.ratio = 60000 / len(cp.data.polygons); bpy.ops.object.modifier_apply(modifier='d')
        bm_ = bmesh.new(); bm_.from_mesh(cp.data); bmesh.ops.remove_doubles(bm_, verts=bm_.verts, dist=1e-4 * H); bmesh.ops.triangulate(bm_, faces=bm_.faces); bm_.verts.ensure_lookup_table()
        isl_ = {}; seen_ = set()
        for v0 in bm_.verts:
            if v0.index in seen_: continue
            st_ = [v0]; seen_.add(v0.index); grp_ = []
            while st_:
                v_ = st_.pop(); grp_.append(v_)
                for e_ in v_.link_edges:
                    o_ = e_.other_vert(v_)
                    if o_.index not in seen_: seen_.add(o_.index); st_.append(o_)
            isl_[v0.index] = grp_
        big_ = max(isl_.values(), key=len); bs_ = set(v.index for v in big_)
        bmesh.ops.delete(bm_, geom=[v for v in bm_.verts if v.index not in bs_], context='VERTS'); bm_.to_mesh(cp.data); bm_.free(); cp.data.update()
        SC_ = float(RC.get('heatScale', 10)); cp.scale = (SC_,) * 3; ao.scale = (SC_,) * 3; bpy.context.view_layer.update()
        bpy.ops.object.select_all(action='DESELECT'); cp.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
        bpy.ops.object.parent_set(type='ARMATURE_AUTO'); ao.scale = (1, 1, 1); bpy.context.view_layer.update()
        cn = [g.name for g in cp.vertex_groups]; cw = [dict() for _ in cp.data.vertices]
        for v in cp.data.vertices:
            for g in v.groups:
                if g.weight > 0 and cn[g.group] in QB: b = QB.index(cn[g.group]); cw[v.index][b] = cw[v.index].get(b, 0) + g.weight
        kd = KDTree(len(cp.data.vertices))
        for v in cp.data.vertices:
            if cw[v.index]: kd.insert(v.co, v.index)
        kd.balance(); Wd = []
        for p in P:
            d_ = {}; tw = 0
            for co, k, dist in kd.find_n(V(p), 4):
                f_ = 1 / max(1e-6, dist); tw += f_
                for b_, x in cw[k].items(): d_[b_] = d_.get(b_, 0) + x * f_
            Wd.append({b_: x / tw for b_, x in d_.items()} if tw else {})
        log('bone heat failed on', nz, 'vertices: weighed a voxel copy instead; still unweighted', sum(1 for w in Wd if not w)); bpy.data.objects.remove(cp)
    # the nearest bone for the rest
    sg = [(0, J['pelvis'], J['mid']), (1, J['mid'], J['neck']), (2, J['neck'], J['head']) if not DCH else (2, J['NK'][0], J['NK'][1]), (3, J['head'], J['nose'])]
    for li, k in enumerate(LEGS):
        for bi, (a, b) in enumerate((('sh', 'el'), ('el', 'wr'), ('wr', 'ft'), ('ft', 'to'))): sg.append((4 + 4 * li + bi, J[k + '.' + a], J[k + '.' + b]))
    if TA:
        for i in range(len(TA['pts']) - 1): sg.append((20 + i, TA['pts'][i], TA['pts'][i + 1]))
    if J.get('WB'):
        for k_, s_ in enumerate((-1, 1)):
            pts_ = J['WB'][s_]; sg += [(WB0 + NW * k_ + q_, pts_[q_], pts_[q_ + 1]) for q_ in range(NW)]
    if DCH:
        sg += [(NKB[i - 1], J['NK'][i], J['NK'][i + 1]) for i in range(1, NNECK)] + [(JAWB, J['hinge'], J['chin'])]
    DS = np.stack([segd(P, np.asarray(a), np.asarray(b)) for _, a, b in sg], 1)
    COL = {b: k for k, (b, _, _) in enumerate(sg)}
    zero = 0
    for i in range(n):
        if not Wd[i]: zero += 1; Wd[i] = {sg[int(np.argmin(DS[i]))][0]: 1.0}
    if BIPED:   # (RS-969: the fore stubs carry nothing; what heat gave them is the chest's)
        for i in range(n):
            if any(4 <= b < 12 for b in Wd[i]):
                d = {}
                for b, f in Wd[i].items(): tb = 1 if 4 <= b < 12 else b; d[tb] = d.get(tb, 0) + f
                Wd[i] = d
    # bone heat bleeds between touching parts: a leg's weights on the belly far from that leg, the tail's on the thighs, a leg's on the tail
    legd = {li: np.min(np.stack([DS[:, 4 + 4 * li + b] for b in range(4)], 1), 1) for li in range(4)}
    taild = np.min(DS[:, [COL[b] for b in sorted(TAILB) if b in COL]], 1) if TA else np.full(n, 1e9)
    LR = float(RC.get('legR', .09)) * H; nb_ = 0
    for i in range(n):
        w = Wd[i]; drop = set()
        for li in range(4):
            if any(b in LEGBN[li] for b in w) and legd[li][i] > LR and any(b not in LEGBN[li] for b in w): drop |= LEGBN[li]
            if TA and any(b in LEGBN[li] for b in w) and any(b in TAILB for b in w) and taild[i] < legd[li][i]: drop |= LEGBN[li]   # (a tail lying along a thigh: its points nearer the tail are the tail's)
        if TA and any(b in TAILB for b in w) and (taild[i] > float(RC.get('tailR', .06)) * H or min(legd[li][i] for li in range(4)) < taild[i] * .7): drop |= TAILB
        if drop:
            k_ = {b: f for b, f in w.items() if b not in drop}
            if k_: Wd[i] = k_; nb_ += 1
    log('bleed stripped from', nb_, 'points; unweighted filled', zero)
    if DCH: Wd = jaw_fix(Wd, P, J, H)
    if J.get('WB'): Wd = wing_fix(Wd, P, J, H, DS, sg, NB)
    TM = None
    if RC.get('tents'):   # (RS-964 tents: the displacer's back tentacles ride the trunk as part of the hide - points above the back, clear of the head, take only the body and chest)
        hd = np.minimum(segd(P, J['neck'], J['head']), segd(P, J['head'], J['nose']))
        TM = (P[:, 2] > J['mid'][2] + float(RC.get('tentZ', .18)) * H) & (hd > float(RC.get('tentHead', .15)) * H) & (P[:, 1] < J['pelvis'][1] + .05 * H)
        for i in np.nonzero(TM)[0]:
            d = {b: f for b, f in Wd[i].items() if b in (0, 1)}; Wd[i] = d or {1: 1.0}
        log('tentacles on the trunk:', int(TM.sum()), 'points')
    HM = None
    if RC.get('headCap'):   # (RS-964 headCap: ears and antler roots above the neck joint and in front of it are the head's - the elk's ears sat on the neck and tore as it reared)
        HM = (P[:, 2] > J['neck'][2]) & (P[:, 1] < J['neck'][1] + .02 * H) & (np.linalg.norm(P - J['head'], axis=1) < float(RC['headCap']) * H)
        for i in np.nonzero(HM)[0]: Wd[i] = {3: 1.0}
        log('head cap:', int(HM.sum()), 'points')
    W = []
    for w in Wd:
        top = sorted(w.items(), key=lambda q: -q[1])[:4]; tot = sum(f for _, f in top); W.append([(b, f / tot) for b, f in top if f / tot > .003])
    def side(w):   # 1-4 a leg, 5 the tail, 0 the rest
        for li in range(4):
            if sum(f for b, f in w if b in LEGBN[li]) > .5: return li + 1
        return 5 if RC.get('cutTail', False) and sum(f for b, f in w if b in TAILB) > .5 else 0
    APART = lambda q: len(q - {0}) > 1
    for it in range(int(RC.get('smooth', 6))):
        SD = [side(w) for w in W]; W2 = []
        for i, w in enumerate(W):
            nb = [j for j in NB[i] if not APART({SD[i], SD[j]})]
            if not nb: W2.append(w); continue
            d = {}
            for b, f in w: d[b] = d.get(b, 0) + .5 * f
            for j in nb:
                for b, f in W[j]: d[b] = d.get(b, 0) + .5 * f / len(nb)
            top = sorted(d.items(), key=lambda q: -q[1])[:4]; tot = sum(f for _, f in top); W2.append([(b, f / tot) for b, f in top if f / tot > .003])
        W = W2
    W3 = []; nx = 0   # (a point under two legs' bones - the chest between the forelegs, the belly between the hind - keeps only the leg it is more of; the rest goes to the trunk: one leg's swing then never pulls the other's skin)
    for w in W:
        lw = [sum(f for b, f in w if b in LEGBN[li]) for li in range(4)]; on = [li for li in range(4) if lw[li] > .02]
        if len(on) > 1:
            keep_ = max(on, key=lambda li: lw[li]); d = {}
            for b, f in w:
                if any(b in LEGBN[li] for li in on if li != keep_): tb = 1 if 4 <= b < 12 else 0; d[tb] = d.get(tb, 0) + f
                else: d[b] = d.get(b, 0) + f
            w = sorted(d.items(), key=lambda q: -q[1])[:4]; tt = sum(f for _, f in w); w = [(b, f / tt) for b, f in w]; nx += 1
        if RC.get('neckLeg', True):   # (RS-964: a point under the neck or head and a foreleg - the elk's dewlap - keeps the larger: the leg's swing tore it)
            NH = NECKS | HEADS; nw = sum(f for b, f in w if b in NH); lw2 = sum(f for b, f in w if 4 <= b < 20)
            if nw > .02 and lw2 > .02:
                d = {}
                for b, f in w:
                    tb = b if (b in NH) == (nw >= lw2) or not (b in NH or 4 <= b < 20) else 1
                    d[tb] = d.get(tb, 0) + f
                w = sorted(d.items(), key=lambda q: -q[1])[:4]; tt = sum(f for _, f in w); w = [(b, f / tt) for b, f in w]; nx += 1
        W3.append(w)
    W = W3; log('weights: two legs on one point', nx)
    if TM is not None:
        for i in np.nonzero(TM)[0]:
            d = [(b, f) for b, f in W[i] if b in (0, 1)]; t = sum(f for _, f in d); W[i] = [(b, f / t) for b, f in d] if t > 0 else [(1, 1.0)]
    if DCH:
        Wd2 = jaw_fix([dict(w) for w in W], P, J, H); W = []
        for w in Wd2: top = sorted(w.items(), key=lambda q: -q[1])[:4]; tt = sum(f for _, f in top); W.append([(b, f / tt) for b, f in top if f / tt > .003])
    if J.get('WB'):
        Wd2 = wing_fix([dict(w) for w in W], P, J, H, DS, sg, NB); W = []
        for w in Wd2: top = sorted(w.items(), key=lambda q: -q[1])[:4]; tt = sum(f for _, f in top); W.append([(b, f / tt) for b, f in top if f / tt > .003])
    SD = [side(w) for w in W]; n0 = len(T)
    keep = [t for t in T.tolist() if not APART({SD[i] for i in t})]
    par = list(range(n))
    def f(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for t in keep: a, b, c = f(t[0]), f(t[1]), f(t[2]); par[b] = a; par[f(c)] = a
    cnt = {}
    for t in keep: r = f(t[0]); cnt[r] = cnt.get(r, 0) + 1
    n1 = len(keep); keep = [t for t in keep if cnt[f(t[0])] >= int(RC.get('crumbs', 80))]
    log('cut', n0 - n1, 'of', n0, 'crumbs', n1 - len(keep), 'biggest pieces', sorted(cnt.values())[-4:])
    if RC.get('capCuts', True): keep = cap_holes(keep, P, SD)
    return W, keep


def shell_rigid(me, P, W, J, H, zmin, NB):
    """batch 15, the dragon turtle: its shell one rigid piece on the body bone. Bone heat spreads the dome over the chest, the tail's
    root and the legs' tops, so a stride or a tail swing bent the carapace. rig.shell {front, back, lo, top, grow, blend} in the game's
    units (H; z forward from the body's middle, heights from the ground): a point between front and back, above lo, is shell if a ray
    straight up from it leaves the body (the dome's top surface) or it stands above top; the mask grows over 'grow' rings above lo - .03
    (the rim's underside), and the weights blend into the body's over 'blend' rings"""
    from mathutils.bvhtree import BVHTree
    o = RC['shell']; y0 = J['mid'][1]; gz = -(P[:, 1] - y0) / H; hz = (P[:, 2] - zmin) / H
    inside = (gz < float(o.get('front', .3))) & (gz > float(o.get('back', -.7))) & (hz > float(o.get('lo', .33)))
    bvh = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(p.vertices) for p in me.polygons]); free = np.zeros(len(P), bool)
    for i in np.nonzero(inside)[0]:
        hit = bvh.ray_cast(V((P[i][0], P[i][1], P[i][2] + 2e-3 * H)), V((0, 0, 1)), 2 * H); free[i] = hit[0] is None
    lw = np.array([sum(wt for b, wt in w if 4 <= b < 20 or b in TAILB - {20}) for w in W])   # (a leg's top standing out past the rim stays the leg's, the tail's top past the back rim the tail's)
    S = inside & ((free & (lw < float(o.get('legW', .4)))) | (hz > float(o.get('top', .62))))
    low = (gz < float(o.get('front', .3))) & (gz > float(o.get('back', -.7))) & (hz > float(o.get('lo', .33)) - .03)
    for _ in range(int(o.get('grow', 3))):
        S2 = S.copy()
        for i in np.nonzero(S)[0]:
            for j in NB[i]:
                if low[j] and lw[j] < float(o.get('legW', .4)): S2[j] = True
        S = S2
    f = gsmooth(S[:, None].astype(float), NB, int(o.get('blend', 4)))[:, 0]; f = np.where(S, np.maximum(f, .85), f); f = np.clip((f - .15) / .7, 0, 1)
    out = []; c2b = bool(o.get('chest', True))   # (the chest's share goes to the body too: a shell has no bend at mid-back, and the death chain's chest bend tore it there)
    for i, w in enumerate(W):
        if c2b and any(b == 1 for b, _ in w):
            d = {}
            for b, wt in w: d[0 if b == 1 else b] = d.get(0 if b == 1 else b, 0) + wt
            w = sorted(d.items(), key=lambda q: -q[1])
        if f[i] <= 0: out.append(w); continue
        d = {b: wt * (1 - f[i]) for b, wt in w}; d[0] = d.get(0, 0) + f[i]
        top = sorted(d.items(), key=lambda q: -q[1])[:4]; tt = sum(wt for _, wt in top); out.append([(b, wt / tt) for b, wt in top if wt / tt > .003])
    log('shell: rigid on the body', int(S.sum()), 'points, blended', int(((f > 0) & ~S).sum()))
    return out


def wing_fix(Wd, P, J, H, DS, sg, NB):
    """a wing's points keep only that wing's two bones, coming in over wingBlend x H of the surface from where the sheet meets the body
    (the chest's share fading as they go: a seam from all body to all wing tore when the wing folded); points off the wings take none"""
    import heapq
    col_ = {b: k for k, (b, _, _) in enumerate(sg)}; cx = J['cx']; BL = float(RC.get('wingBlend', .1)) * H
    g = np.full(len(P), np.inf); hq = []
    for i in np.nonzero(~XM)[0]:
        if any(XM[j] for j in NB[i]): g[i] = 0; hq.append((0.0, int(i)))
    heapq.heapify(hq)
    while hq:
        d, i = heapq.heappop(hq)
        if d > g[i] or d > BL: continue
        for j in NB[i]:
            if not XM[j]: continue
            nd = d + float(np.linalg.norm(P[i] - P[j]))
            if nd < g[j]: g[j] = nd; heapq.heappush(hq, (nd, j))
    nfix = 0
    for i in range(len(P)):
        w = Wd[i]
        if XM[i]:
            s_ = 0 if P[i, 0] < cx else 1; own = tuple(WB0 + NW * s_ + q_ for q_ in range(NW))
            d = {b: f for b, f in w.items() if b in own}
            if not d: d = {min(own, key=lambda b: DS[i, col_[b]]): 1.0}
            t = min(1.0, g[i] / BL) if np.isfinite(g[i]) else 1.0; t = t * t * (3 - 2 * t); tot = sum(d.values())
            d = {b: f / tot * t for b, f in d.items()}
            if t < 1:   # (wingRoot, RS-965: that share of the blend goes to the wing's root bone, not the chest - a long sheet joined down the flank then moves with the wing's base as the wing folds, not torn between the chest and the fingers)
                wr = float(RC.get('wingRoot', 0)); d[1] = d.get(1, 0) + (1 - t) * (1 - wr)
                if wr: d[WB0 + NW * s_] = d.get(WB0 + NW * s_, 0) + (1 - t) * wr
            Wd[i] = d; nfix += 1
        elif any(b in WINGB for b in w):
            d = {b: f for b, f in w.items() if b not in WINGB}; Wd[i] = d or {1: 1.0}; nfix += 1
    log('wing weights fixed on', nfix, 'points')
    return Wd


def cap_holes(keep, P, SD):
    """the holes a cut leaves (the mesh came watertight: every open edge is a cut's) closed - each loop of open edges fanned from the
    point nearest its middle, turned the opposite way to the faces beside it, so no background shows through a leg or a tail"""
    nxt = {}; cnt = {}
    for t in keep:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): cnt[(a, b)] = cnt.get((a, b), 0) + 1
    for (a, b) in cnt:
        if (b, a) not in cnt: nxt.setdefault(b, []).append(a)   # (an open edge a->b of a face: the cap runs b->a)
    used = set(); add = []; loops = 0; skipped = 0
    for s0 in list(nxt):
        while nxt.get(s0):
            loop = [s0]; cur = s0; ok = False
            for _ in range(4000):
                if not nxt.get(cur): break
                nx = nxt[cur].pop()
                if nx == s0: ok = True; break
                loop.append(nx); cur = nx
            if not ok or len(loop) < 3: skipped += 1; continue
            if len(loop) > 400 or len({SD[i] for i in loop} - {0}) > 1: skipped += 1; continue   # (a loop round both a leg and the tail would tie them again)
            c = np.mean(P[loop], 0); k0 = int(np.argmin(((P[loop] - c) ** 2).sum(1))); L = loop[k0:] + loop[:k0]
            for i in range(1, len(L) - 1): add.append([L[0], L[i], L[i + 1]])
            loops += 1
    log('caps', loops, 'loops,', len(add), 'faces; skipped', skipped)
    return keep + add


def find_neck_chain(P, J, H, NB):
    """RS-965 the dragon's neck: a centre line from the nose back to the shoulders - geodesic distance from the muzzle's tip over the
    surface (the wings left out), each ring of points at one distance averaged (kept to rings near the line so far, not the far side
    of a wing or a leg at the same distance). The ring's size along it: the skull is its widest near the front, the head's joint the
    narrowest ring after it (headJ in H of the line to override it); the line stops where the rings swell into the chest (neckStop x
    the narrowest ring's size) or reaches the shoulders' neck root. NNECK links from the root to the head's joint, equal lengths"""
    import heapq
    ok = ~XM if XM is not None else np.ones(len(P), bool)
    cand = np.nonzero(ok)[0]; s0 = int(cand[np.argmin(np.linalg.norm(P[cand] - J['nose'], axis=1))])
    g = np.full(len(P), np.inf); g[s0] = 0; hq = [(0.0, s0)]
    while hq:
        d, i = heapq.heappop(hq)
        if d > g[i] or d > 1.6 * H: continue
        for j in NB[i]:
            if not ok[j]: continue
            nd = d + float(np.linalg.norm(P[i] - P[j]))
            if nd < g[j]: g[j] = nd; heapq.heappush(hq, (nd, j))
    st = .012 * H; C = []; R = []; D = []; prev = P[s0].copy(); root = J['neck']
    for d in np.arange(.01 * H, 1.5 * H, st):
        m = np.nonzero((np.abs(g - d) < st * .8) & (np.linalg.norm(P - prev, axis=1) < float(RC.get('neckRing', .2)) * H))[0]
        if len(m) < 6: continue
        c = P[m].mean(0); r = float(np.linalg.norm(P[m] - c, axis=1).mean()); C.append(c); R.append(r); D.append(d); prev = c
        if len(R) > 12 and r > float(RC.get('neckStop', 2.4)) * min(R[6:]): log('neck: rings swell at', round(d / H, 3), 'H'); break
        if np.linalg.norm(c - root) < .03 * H: log('neck: reached the root at', round(d / H, 3), 'H'); break
    C = np.array(C); R = np.array(R); D = np.array(D)
    log('neck: ring sizes (H) by distance', [(round(a / H, 3), round(b / H, 3)) for a, b in zip(D[::3], R[::3])])
    if RC.get('headJ') is not None: hj = int(np.argmin(np.abs(D - float(RC['headJ']) * H)))
    else:
        a0 = np.nonzero((D > .04 * H) & (D < float(RC.get('skullMax', .32)) * H))[0]; sk = int(a0[np.argmax(R[a0])])
        b0 = np.nonzero((D > D[sk]) & (D < D[sk] + float(RC.get('nape', .18)) * H))[0]; hj = int(b0[np.argmin(R[b0])]) if len(b0) else sk + 3
    headJ = C[hj]; line = C[hj:]
    if np.linalg.norm(line[-1] - root) > .05 * H:   # (stopped in the chest short of the root: the root as found by find_spine ends it)
        k_ = int(np.argmin(np.linalg.norm(line - root, axis=1))); line = np.vstack([line[:k_ + 1], root[None]])
    else: line = np.vstack([line[:-1], root[None]])
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]; L = seg[-1]
    NK = [np.array([np.interp(t, seg, line[:, k]) for k in range(3)]) for t in np.linspace(L, 0, NNECK + 1)]   # (root first)
    NK[0][0] = J['cx']
    for q in NK: q[0] = J['cx'] * .7 + q[0] * .3   # (on the middle plane, near enough)
    J['NK'] = NK; J['neck'] = NK[0]; J['head'] = NK[-1]
    log('neck: head joint at', round(D[hj] / H, 3), 'H from the nose, ring', round(R[hj] / H, 4), 'H; neck length', round(L / H, 3), 'H; links', [np.round(q, 3).tolist() for q in NK])
    return g


def find_jaw(P, J, H):
    """RS-965 the jaw: in the head's frame (along the head joint to the nose, up, across) the mouth line in the middle band - with the
    mouth modelled open, the widest gap between the snout's upper and lower parts, else jawFrac of the way up from the chin; the hinge
    at the back end of the line (jawBack of the head's length from the joint), the chin the lowest front point. J['mouth'] keeps the
    line as (t, h) pairs for jaw_fix"""
    a = J['head']; b = J['nose']; u = (b - a) / np.linalg.norm(b - a); up = np.array([0, 0, 1.0]) - u[2] * u; up /= np.linalg.norm(up); sd = np.cross(u, up)
    Lh = float(np.linalg.norm(b - a)); Q = P - a; t = Q @ u / Lh; h = Q @ up / Lh; x = Q @ sd / Lh
    near = (t > 0) & (t < 1.08) & (np.abs(x) < .6) & (np.abs(h) < .8) & (np.linalg.norm(P - a, axis=1) < 1.2 * Lh)
    if XM is not None: near &= ~XM
    band = near & (np.abs(x) < float(RC.get('jawBand', .06)))
    rows = []
    for t0 in np.arange(float(RC.get('jawBack', .3)), .96, .04):
        m = band & (np.abs(t - t0) < .025); hs = np.sort(h[m])
        if len(hs) < 4: continue
        gaps = np.diff(hs); k = int(np.argmax(gaps)); lo, hi = hs[0], hs[-1]
        inner = (k > 0) and (k < len(gaps) - 1) and gaps[k] < .7 * (hi - lo)
        hm = (hs[k] + hs[k + 1]) / 2 if (inner and RC.get('jawGap', True)) else lo + float(RC.get('jawFrac', .42)) * (hi - lo)
        if RC.get('jawAbs') is not None: hm = lo + float(RC['jawAbs'])   # (RS-977: the mouth line a set height (of the head's length) over the chin - a horned head's top is no measure of where its mouth is: the wyvern's line by jawFrac ran through the eyes, the chin was the nose tip and the whole head hung on the jaw)
        rows.append((t0, hm, lo, hi, inner))
    if not rows: raise RuntimeError('jaw: no head sections')
    ts = np.array([r[0] for r in rows]); hm = np.array([r[1] for r in rows])
    if RC.get('jawRobust') and len(hm) >= 5:   # (RS-974: a row whose gap jumps (a tooth, a nostril) is an outlier - the crocodile's line ran +0.25 at one row and the cut zigzagged into flaps; a running median first, then a straight line through the rest, blended)
        md = np.array([np.median(np.pad(hm, 2, mode='edge')[i:i + 5]) for i in range(len(hm))]); ok = np.abs(hm - md) < float(RC.get('jawTol', .03)); hm = np.where(ok, hm, md)
        cf = np.polyfit(ts, hm, 1); hm = hm * (1 - float(RC.get('jawStraight', .5))) + np.polyval(cf, ts) * float(RC.get('jawStraight', .5))
    if len(hm) >= 5: hm = np.convolve(np.pad(hm, 2, mode='edge'), np.ones(5) / 5, mode='valid')
    tb = float(RC.get('jawBack', .3)); hb = float(np.interp(tb, ts, hm))
    J['hinge'] = a + u * (tb * Lh) + up * (hb * Lh); J['hinge'][0] = J['cx']
    front = near & (t > .8) & (h < np.interp(t, ts, hm)); ch = P[np.nonzero(front)[0]]
    J['chin'] = ch[np.argmax(ch @ u)].copy() if len(ch) else b - up * (.15 * Lh); J['chin'][0] = J['cx']
    J['mouth'] = (ts, hm, a, u, up, sd, Lh)
    log('jaw: rows (t, mouth, lo, hi, gap)', [(round(r[0], 2), round(r[1], 3), round(r[2], 3), round(r[3], 3), r[4]) for r in rows], 'hinge', np.round(J['hinge'], 4).tolist(), 'chin', np.round(J['chin'], 4).tolist())


def jaw_fix(Wd, P, J, H):
    """RS-965 the jaw's weights: a head point (the head's bone leads it) in front of the hinge and under the mouth line is the jaw's,
    blended over jawSoft of the head's length either side of the line and faded in over the first part behind the mouth's corner"""
    ts, hm, a, u, up, sd, Lh = J['mouth']; Q = P - a; t = Q @ u / Lh; h = Q @ up / Lh; x = Q @ sd / Lh
    tb = float(RC.get('jawBack', .3)); sw = float(RC.get('jawSoft', .025)); n_ = 0
    for i in range(len(P)):
        w = Wd[i]; hw = sum(f for b, f in w.items() if b in HEADS)
        if hw < .5 or t[i] < tb - .12 or t[i] > 1.15 or abs(x[i]) > .7: continue
        line = float(np.interp(t[i], ts, hm)); k = min(1.0, max(0.0, (line - h[i]) / (2 * sw) + .5)); k *= min(1.0, max(0.0, (t[i] - (tb - .1)) / .14))
        if k <= 0: continue
        d = {b: f for b, f in w.items() if b not in HEADS}; d[3] = hw * (1 - k); d[JAWB] = hw * k; Wd[i] = {b: f for b, f in d.items() if f > 1e-4}; n_ += 1
    log('jaw: weights on', n_, 'points')
    return Wd


def mouth_cut(Q, W, out, kc, keep, P=None, J=None):
    """RS-968 mouthCut: each triangle of the head goes to the jaw or the head by its points' jaw weight; a point both share is copied,
    the copy all the jaw's (the head's share moved to it), the point itself all the head's - so the jaw opens on a gap (the hide's
    inside drawn dark), not a curtain of skin stretched between the lips"""
    jw = np.array([sum(f for b, f in w if b == JAWB) for w in W]); hw = np.array([sum(f for b, f in w if b in HEADS) for w in W])
    kp = [tuple(t) for t in keep]; tj = [np.mean([jw[i] for i in t]) > float(RC.get('mouthK', .5)) and min(hw[i] for i in t) > .5 for t in kp]
    if P is not None and J is not None and 'mouth' in J:   # (by the mouth's line itself, not the weights: a triangle in front of the hinge under the line is the jaw's - a clean lip, not a saw)
        ts, hm, a, u, up, sd, Lh = J['mouth']; tb = float(RC.get('jawBack', .3)) + float(RC.get('cutBack', 0))
        def side(t):
            c = P[list(t)].mean(0) - a; tt = c @ u / Lh; hh = c @ up / Lh
            return tt > tb and tt < 1.2 and abs(c @ sd / Lh) < .7 and hh < float(np.interp(tt, ts, hm)) and min(hw[i] for i in t) > .5
        tj = [side(t) for t in kp]
    inJ = set(i for t, j in zip(kp, tj) if j for i in t); inH = set(i for t, j in zip(kp, tj) if not j for i in t)
    dup = sorted(i for i in inJ & inH if hw[i] > .5); D = {i: len(Q) + k for k, i in enumerate(dup)}
    if not dup: log('mouth cut: nothing to cut'); return Q, W, out, kc, keep
    toJ = lambda w: sorted([(b, f) for b, f in w if b not in HEADS] + [(JAWB, sum(f for b, f in w if b in HEADS))], key=lambda x: -x[1])
    toH = lambda w: sorted([(b, f) for b, f in w if b not in HEADS] + [(3, sum(f for b, f in w if b in HEADS))], key=lambda x: -x[1])
    W = list(W); W2 = [toJ(W[i]) for i in dup]
    for i in dup: W[i] = toH(W[i])
    for i in inJ - inH: W[i] = toJ(W[i])   # (the jaw's own side whole: no half-weighted lip left behind)
    if RC.get('lipSnapQ'):   # (RS-974: and the head's own side all the head's - a point only head triangles hold kept jawSoft's share of the jaw and was dragged down with it, the crocodile's upper lip hanging in shards when it opened)
        nh_ = 0
        for i in inH - inJ:
            if any(b == JAWB and f > 0 for b, f in W[i]): W[i] = toH(W[i]); nh_ += 1
        log('mouth cut: head-side points freed of the jaw', nh_)
    keep2 = [tuple(D.get(i, i) for i in t) if j else t for t, j in zip(kp, tj)]
    if RC.get('lipSnapQ') and P is not None and J is not None and 'mouth' in J:   # (RS-974: as frig.py's lipSnap - the cut runs along triangle edges, a saw of little teeth and flaps when the jaw opens: each copied point laid on the mouth's line, moved along the head's up only, and only when it lies within lipBand of the line)
        ts, hm, a, u, up, sd, Lh = J['mouth']; Q = Q.copy(); nsn = 0; LB = float(RC.get('lipBand', .06))
        for i in dup:
            c = P[i] - a; tt = c @ u / Lh; hh = c @ up / Lh; dh = float(np.interp(tt, ts, hm)) - hh
            if abs(dh) < LB: Q[i] = Q[i] + up * (dh * Lh); nsn += 1
        log('mouth cut: lips snapped to the line', nsn, 'of', len(dup))
    Q = np.vstack([Q, Q[dup]]); out = np.vstack([out, out[dup]]); kc = np.concatenate([np.asarray(kc), np.asarray(kc)[dup]])
    log('mouth cut: points copied', len(dup), 'triangles to the jaw', int(sum(tj))); return Q, W + W2, out, kc, keep2


def neck_stretch(Q, W, J, H, SK, EYES):
    """RS-965 neckStretch: the neck made longer along its own line - each link f times as long, the head and jaw carried out to the
    new end; a point moves by its bones' share of how far their joints moved, along each neck bone by where it lies on it (no steps
    between links), so the neck's sections keep their shape and the chest's points stay where they were"""
    f = float(RC['neckStretch']); NK = [np.array(q, float) for q in J['NK']]; N2 = [NK[0].copy()]
    for i in range(NNECK): N2.append(N2[-1] + f * (NK[i + 1] - NK[i]))
    Dj = [b - a for a, b in zip(NK, N2)]; nb = [2] + NKB; Q2 = Q.copy()
    for i, w in enumerate(W):
        d = np.zeros(3)
        for b, x in w:
            if b in HEADS: d += x * Dj[-1]
            elif b in nb:
                k = nb.index(b); a_, b_ = NK[k], NK[k + 1]; ab = b_ - a_; t = float(np.clip((Q[i] - a_) @ ab / max(1e-12, ab @ ab), 0, 1)); d += x * (Dj[k] * (1 - t) + Dj[k + 1] * t)
        Q2[i] = Q[i] + d
    for k in ('head', 'nose', 'hinge', 'chin'): J[k] = J[k] + Dj[-1]
    J['NK'] = N2; J['head'] = N2[-1]
    if SK is not None: SK = SK + Dj[-1]
    if EYES: EYES = [e + Dj[-1] for e in EYES]
    log('neck stretched', f, 'x: the head moved', np.round(Dj[-1] / H, 3).tolist(), 'H')
    return Q2, SK, EYES


def drake_class(P, out, W, J, H):
    """RS-965 a dragon's paint classes for the game's recolour: 1 the scales, 2 the pale belly plates, 3 the wing membranes, 0 kept as
    painted - horns, claws, teeth, eyes (pale or dark small parts on the head, the paws and in the mouth)"""
    L = out @ LUM; mx = out.max(1); sat = (mx - out.min(1)) / np.maximum(1e-4, mx)
    lead = np.array([w[0][0] if w else 0 for w in W]); k = np.ones(len(P), int)
    if XM is not None: k[XM0 if XM0 is not None else XM] = 3
    pale = (sat < float(RC.get('bellySat', .42))) & (L > float(RC.get('bellyL', .42)))
    body = ~np.isin(lead, list(HEADS | WINGB)) & ~np.isin(lead, [4 + 4 * li + 3 for li in range(4)])
    k[pale & body & (k != 3)] = 2
    hd = np.isin(lead, list(HEADS)); medh = np.median(L[hd]) if hd.any() else .3
    k[hd & pale & (P[:, 2] > J['head'][2] + .01 * H)] = 0   # (horns, brow spikes)
    import colorsys
    hue = np.array([colorsys.rgb_to_hsv(*c)[0] * 360 for c in out]); hh = RC.get('hornHue', [15, 75])
    hn = np.isin(lead, list(HEADS | NECKS)) & (np.linalg.norm(P - J['head'], axis=1) < float(RC.get('hornR', .3)) * H)
    hm = hn & (hue > hh[0]) & (hue < hh[1]) & (sat > .1) & (P[:, 2] > J['head'][2] + .02 * H); k[hm] = 0   # (horns of horn's own tan, not the scales' hue, above the head's joint: led by the head or the neck's top, as they sweep back over it)
    log('drake horns by hue', int(hm.sum()), 'of', int(hn.sum()), 'near the head; hue there', np.round(np.percentile(hue[hn], [10, 50, 90]), 0).tolist() if hn.any() else None, 'tan z', np.round(np.percentile(P[hn & (hue > hh[0]) & (hue < hh[1]), 2], [5, 50, 95]), 3).tolist() if (hn & (hue > hh[0]) & (hue < hh[1])).any() else None, 'head z', round(float(J['head'][2]), 3), 'sat', np.round(np.percentile(sat[hn & (hue > hh[0]) & (hue < hh[1])], [10, 50, 90]), 2).tolist() if (hn & (hue > hh[0]) & (hue < hh[1])).any() else None)
    k[hd & pale & np.isin(lead, [JAWB] if JAWB is not None else [])] = 0   # (teeth)
    k[hd & (L < .45 * medh)] = 0   # (eyes, nostrils)
    paw = np.isin(lead, [4 + 4 * li + 3 for li in range(4)]); k[paw & ((L < .5 * np.median(L[paw])) | pale)] = 0   # (claws)
    log('drake classes: scales', int((k == 1).sum()), 'belly', int((k == 2).sum()), 'membrane', int((k == 3).sum()), 'kept', int((k == 0).sum()))
    return k


def straighten_head(P, W, J, H):
    """The head turned to look along the body: about the vertical through the head's joint by its own turn, the neck half of it"""
    d = J['nose'] - J['head']; yaw = math.atan2(d[0], -d[1]); yaw = float(RC.get('headYaw', math.degrees(yaw))) * math.pi / 180
    pit = float(RC.get('headPitch', 0)) * math.pi / 180
    if abs(yaw) < math.radians(2) and not pit: log('head: straight already', round(math.degrees(yaw), 1)); return P, J
    Rz = lambda a: np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
    Rx = lambda a: np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    fh = np.array([sum(f for b, f in w if b == 3) for w in W]); fn = np.array([sum(f for b, f in w if b == 2) for w in W])
    Q = P.copy(); piv = J['neck']
    for k_, f_ in ((1.0, fh), (.5, fn)):
        R = Rz(yaw * k_) @ Rx(pit * k_); m = f_ > 0
        Q[m] += f_[m, None] * ((P[m] - piv) @ R.T + piv - P[m])
    R = Rz(yaw) @ Rx(pit)
    for k in ('head', 'nose'): J[k] = (J[k] - piv) @ R.T + piv
    log('head: turned straight by', round(math.degrees(yaw), 1), 'deg, pitched', round(math.degrees(pit), 1))
    return Q, J


def project_q(me, P0, col):
    """rig.py's project in the camera frame (the mesh not yet turned): the picture's colours where it sees the beast, and how squarely (QA)"""
    n = len(P0)
    own = RC.get('paint', 'proj') == 'own'
    if (own and not (RC.get('headProj') or RC.get('faceTex'))) or not os.path.exists(os.path.join(HERE, 'img', CFG.get('img', NAME + '.png'))): log('paint: own'); return col.copy(), np.zeros(n)
    zt = P0[:, 2].max() + 1; Jp = {'neck': V((0, 0, zt)), 'crown': V((0, 0, zt + .1)), 'pelvis': V((0, 0, 0))}
    RC.setdefault('face', False); RC.setdefault('symBack', False); RC.setdefault('headFit', False); RC.setdefault('faceFit', False); RC['backMirror'] = 0
    global QA, QS; QA = None; QS = None
    out = project(me, P0, col, Jp)
    if own: log('paint: own (the picture projected for the head only)'); return col.copy(), (QA if QA is not None else np.zeros(n))   # (RS-967 headProj, faceTex)
    return out, (QA if QA is not None else np.zeros(n))


def paint_q(out, a, Pc, col, Jc, H, NB):
    """Colours: the picture where it sees the beast, its mirror image through the body's middle for the far side, Pixal3D's own paint
    (matched to the picture's colours) where neither"""
    mode = RC.get('paint', 'proj'); n = len(Pc)
    if mode not in ('mix', 'proj') or not (a > .5).any(): return out
    from mathutils.kdtree import KDTree
    seen = np.nonzero(a > .5)[0]; kd = KDTree(len(seen))
    for t, i in enumerate(seen): kd.insert(V(Pc[i]), t)
    kd.balance(); cx = Jc['cx']; MR = float(RC.get('mirrorR', .03)) * H
    res = out.copy(); fill = np.zeros(n); mir = 0
    # Pixal3D's own paint matched to the picture's: each channel's mean and spread over the points the picture sees
    mc, sc_ = col[seen].mean(0), col[seen].std(0) + 1e-3; mo_, so_ = out[seen].mean(0), out[seen].std(0)
    own = np.clip((col - mc) / sc_ * so_ + mo_, 0, 1)
    for i in range(n):
        if a[i] > .5: continue
        q, t, d = kd.find(V((2 * cx - Pc[i, 0], Pc[i, 1], Pc[i, 2])))
        w = 0 if t is None else max(0., 1 - d / MR)
        src = out[seen[t]] if t is not None else own[i]
        c = w * src + (1 - w) * own[i]; fa = a[i] / .5
        res[i] = fa * out[i] + (1 - fa) * c; fill[i] = 1 - fa
        if w > .5: mir += 1
    L = col @ LUM; Ls = gsmooth(L[:, None], NB, 10)[:, 0]; r = np.clip(L / np.maximum(1e-3, Ls), .6, 1.5)   # (Pixal3D's fine light and dark kept on the mirrored side too)
    res = np.clip(res * (r ** (.4 * fill))[:, None], 0, 1)
    log('paint: mix - seen', len(seen), 'mirrored', mir, 'own', int((fill > 0).sum()) - mir)
    return res


def paint_proj(a, smp, Pc, col, Jc, H, NB):
    """RS-962 the 'proj' route: the picture where it sees the beast; the far side the picture's colour at the mirror point through the
    body's middle plane (animals are near symmetric: the nearest seen point within mirrorR); what neither reaches - the top of the back,
    the belly, inside the legs - filled along the surface from its nearest coloured neighbours, not from Pixal3D's paint, which ran to
    purples and greens; Pixal3D's fine light and dark kept lightly"""
    from mathutils.kdtree import KDTree
    n = len(Pc); seen = np.nonzero(a > .5)[0]; src = np.full(n, 3)
    if len(seen) < 50: log('paint: proj - too little seen'); return col.copy(), src
    kd = KDTree(len(seen))
    for t, i in enumerate(seen): kd.insert(V(Pc[i]), t)
    kd.balance(); cx = Jc['cx']; MR = float(RC.get('mirrorR', .06)) * H
    C = np.zeros((n, 3)); known = np.zeros(n, bool); C[seen] = smp[seen]; known[seen] = True; src[seen] = 0
    for i in np.nonzero(~known)[0]:
        q, t, d = kd.find(V((2 * cx - Pc[i, 0], Pc[i, 1], Pc[i, 2])))
        if t is not None and d < MR: C[i] = smp[seen[t]]; known[i] = True; src[i] = 1
    for it in range(800):
        new = []
        for i in np.nonzero(~known)[0]:
            kk = [j for j in NB[i] if known[j]]
            if kk: new.append((i, C[kk].mean(0)))
        if not new: break
        for i, c in new: C[i] = c; known[i] = True; src[i] = 2
    C[~known] = np.median(smp[seen], 0)
    fl = (src > 0).astype(float)[:, None]; Cs = gsmooth(C, NB, 4); C = C * (1 - .7 * fl) + Cs * .7 * fl   # (the mirrored and filled points smoothed a little: no seams of single points)
    L = col @ LUM; Ls = gsmooth(L[:, None], NB, 10)[:, 0]; r = np.clip(L / np.maximum(1e-3, Ls), .7, 1.35)
    C = np.clip(C * (r ** (.15 + .3 * fl[:, 0]))[:, None], 0, 1)
    log('paint: proj - seen', len(seen), 'mirrored', int((src == 1).sum()), 'filled', int((src == 2).sum()))
    return C, src


RGN = ['head', 'neck', 'back', 'flank', 'belly', 'FL', 'FR', 'HL', 'HR', 'tail', 'wing']
GRP = {'head': 'head', 'neck': 'neck', 'back': 'torso', 'flank': 'torso', 'belly': 'torso', 'FL': 'legs', 'FR': 'legs', 'HL': 'legs', 'HR': 'legs', 'tail': 'tail', 'wing': 'wing'}


def regions(W, NRM):
    """each point's region by its leading bone, the body's split by which way it faces: back, flank, belly"""
    lab = np.zeros(len(W), int)
    for i, w in enumerate(W):
        b = w[0][0] if w else 0
        if b in HEADS: lab[i] = 0
        elif b in NECKS: lab[i] = 1
        elif 4 <= b < 20: lab[i] = 5 + (b - 4) // 4
        elif b in WINGB: lab[i] = 10
        elif b in TAILB: lab[i] = 9
        else: lab[i] = 2 if NRM[i, 2] > .5 else 4 if NRM[i, 2] < -.4 else 3
    return lab


def hues(C):
    """the share of points of a purple and of a green hue (saturated enough to show), which a brown, grey or black coat never has"""
    mx, mn = C.max(1), C.min(1); sat = (mx - mn) / np.maximum(1e-4, mx); r, g, b = C[:, 0], C[:, 1], C[:, 2]
    h = np.where(mx == r, 60 * (((g - b) / np.maximum(1e-4, mx - mn)) % 6), np.where(mx == g, 60 * ((b - r) / np.maximum(1e-4, mx - mn) + 2), 60 * ((r - g) / np.maximum(1e-4, mx - mn) + 4)))
    ok = (sat > .18) & (mx > .08)
    return float(((h > 255) & (h < 335) & ok).mean()), float(((h > 75) & (h < 165) & ok).mean())


def colour_stats(C, lab, smp, a, tag):
    """per region: the picture's colour over the points it sees there against the kit's over all its points (both sides, the back, the
    belly), mean and spread per channel in 0-255; and the purple and green shares"""
    seen = a > .5; rows = {}
    for k, nm in enumerate(RGN):
        m = lab == k; ms = m & seen
        if m.sum() < 10: continue
        rows[nm] = dict(pic=(np.round(smp[ms].mean(0) * 255).astype(int).tolist() if ms.sum() >= 10 else None), pics=(np.round(smp[ms].std(0) * 255).astype(int).tolist() if ms.sum() >= 10 else None),
                        kit=np.round(C[m].mean(0) * 255).astype(int).tolist(), kits=np.round(C[m].std(0) * 255).astype(int).tolist(), seen=int(ms.sum()), n=int(m.sum()))
        if rows[nm]['pic']: rows[nm]['d'] = int(np.abs(np.array(rows[nm]['pic']) - np.array(rows[nm]['kit'])).max())
    pp, pg = hues(smp[seen]); kp, kg = hues(C)
    log('colour', tag, json.dumps(rows), 'purple/green picture', round(pp, 4), round(pg, 4), 'kit', round(kp, 4), round(kg, 4))
    return rows, (pp, pg, kp, kg)


def despike(Q, keep, W, C, H, extra=None):
    """(RS-975) Pixal3D's whiskers and fur spikes - thin tubes standing off the skin, painted pale by the picture's white whiskers (the rat's
    muzzle; with denseHead each is a fine tube of ordinary triangles, so neither a spike's tip angle nor sliver triangles find it) - taken
    back into the skin: a point led by one of despikeBones whose neighbourhood (despikeRing rings) lies along a line (its spread's first
    axis this much more than its second, 1 - l2/l1 > despikeLin) is a whisker's; each whisker point collapses onto its root (the nearest
    point that is not, along the surface) and takes its colour; the triangles left with no area are dropped. Gives Q, C, keep"""
    lin_t = float(RC.get('despikeLin', .9)); ring = int(RC.get('despikeRing', 6)); bones = set(RC.get('despikeBones', [3]))
    I = np.array(keep, int); Q = np.array(Q, float); C = np.array(C, float); N_ = len(Q)
    lead = np.array([w[0][0] if w else 0 for w in W]); ok = np.isin(lead, list(bones))
    nb = [[] for _ in range(N_)]
    for a_, b_ in ((0, 1), (1, 2), (2, 0)):
        for x, y in zip(I[:, a_], I[:, b_]): nb[x].append(y); nb[y].append(x)
    nb = [list(set(v)) for v in nb]; wh = np.zeros(N_, bool)
    for i in np.nonzero(ok)[0]:
        if not nb[i]: continue
        seen = {i}; fr = [i]
        for _ in range(ring):
            nx = []
            for u in fr:
                for w in nb[u]:
                    if w not in seen: seen.add(w); nx.append(w)
            fr = nx
        X = Q[list(seen)]; X = X - X.mean(0); ev = np.sort(np.linalg.eigvalsh(X.T @ X / len(X)))[::-1]
        if (ev[0] - ev[1]) / max(1e-12, ev[0]) > lin_t: wh[i] = True
    nx_ = 0
    if extra is not None: nx_ = int((extra[:N_] & ~wh[:len(extra)]).sum()); wh[:len(extra)] |= extra[:N_]   # (deflap's thin flaps, collapsed the same way)
    root = np.full(N_, -1); fr = [i for i in range(N_) if not wh[i] and any(wh[j] for j in nb[i])]
    for i in fr: root[i] = i
    while fr:   # (breadth first from the skin into each whisker: every whisker point takes the root it is reached from)
        nx = []
        for u in fr:
            for w in nb[u]:
                if wh[w] and root[w] < 0: root[w] = root[u]; nx.append(w)
        fr = nx
    m = wh & (root >= 0); Q[m] = Q[root[m]]; C[m] = C[root[m]]
    ar = 0.5 * np.linalg.norm(np.cross(Q[I[:, 1]] - Q[I[:, 0]], Q[I[:, 2]] - Q[I[:, 0]]), axis=1); kp = ~(ar < (1e-5 * H) ** 2) | ~wh[I].any(1)
    log('despike:', int(wh.sum()), 'whisker points (flaps', nx_, ') onto', len(set(root[m].tolist())), 'roots,', int((~kp).sum()), 'triangles dropped; lead bones', sorted(bones), 'linearity >', lin_t, 'over', ring, 'rings')
    return Q, C, [tuple(t) for t in I[kp].tolist()]


def face_w(Pc, J, H):
    """(RS-975) how much each point is the face's (0 to 1): within headOwnFace[1] H of the line from the nose to the head joint and no further
    back along it than headOwnFace[0] H, eased over headOwnFaceSoft H; None without headOwnFace"""
    if not RC.get('headOwnFace') or 'nose' not in J or 'head' not in J: return None, None, None
    fb_, fr_ = [float(x) for x in RC['headOwnFace']]; sf_ = float(RC.get('headOwnFaceSoft', .02)); n_ = np.array(J['nose'], float); ax_ = np.array(J['head'], float) - n_; ax_ /= max(1e-6, np.linalg.norm(ax_))
    d_ = Pc - n_; t_ = d_ @ ax_; r_ = np.linalg.norm(d_ - t_[:, None] * ax_[None, :], axis=1)
    return np.clip((fb_ * H - t_) / (sf_ * H), 0, 1) * np.clip((fr_ * H - r_) / (sf_ * H), 0, 1), t_, r_


def colour_fix(C, lab, smp, a, src, NB):
    """each region's colours not seen by the picture brought to the picture's own over that region (mean and spread per channel), the
    change smoothed over the surface so no seam shows at a region's edge; a region the picture barely sees takes its group's"""
    seen = a > .5; n = len(C); D = np.zeros((n, 3))
    for k, nm in enumerate(RGN):
        m = lab == k
        if m.sum() < 10: continue
        ms = m & seen
        if ms.sum() < 25:
            g = [j for j, o in enumerate(RGN) if GRP[o] == GRP[nm]]; ms = np.isin(lab, g) & seen
        if ms.sum() < 25: ms = seen & np.isin(lab, [2, 3, 4])
        mp, sp = smp[ms].mean(0), smp[ms].std(0) + 1e-3; mk, sk = C[m].mean(0), C[m].std(0) + 1e-3
        g_ = np.clip(sp / sk, .6, 1.6); D[m] = (C[m] - mk) * g_ + mp - C[m]
    D = gsmooth(D, NB, 6); w = (src > 0).astype(float)[:, None]
    return np.clip(C + D * w, 0, 1)


def level_head(P, W, J, H, C, a):
    """the head set straight and level on its neck by its own axis: the muzzle's tip from the skull's middle (the points the head bone
    leads), the ears' pair for its roll; turned (the neck's points half as far) so the muzzle points along the body, pitched headPitchT
    degrees down, the ears level. Gives the turned points, the joints, the skull's middle and the eyes (the darkest small patch on the
    seen side of the face, mirrored across the head)"""
    import mathutils
    fh = np.array([sum(f for b, f in w if b in HEADS) for w in W]); fn = np.array([sum(f for b, f in w if b == 2) for w in W])
    if DCH:   # (RS-965: the jaw turns with the head, the neck chain by how far up it each bone is - the root a little, the top nearly all)
        fr = {2: 1 / (NNECK + 1)}; fr.update({b: (i + 2) / (NNECK + 1) for i, b in enumerate(NKB)}); fn = np.array([sum(f * fr[b] for b, f in w if b in fr) for w in W])
    hv = fh > .7
    if hv.sum() < 30: log('head: too few head points'); return P, J, None, None
    hi_ = np.nonzero(hv)[0]; t0 = -(P[hi_, 1]); tq = np.percentile(t0, [12, 50, 94])
    sk = P[hi_[t0 <= tq[1]]].mean(0)   # (the skull's middle: the back half of the head)
    tipP = P[hi_[t0 >= tq[2]]]; tip = tipP.mean(0); tip[0] = (tipP[:, 0].min() + tipP[:, 0].max()) / 2   # (the muzzle's tip: the foremost 6% of the head, centred between its sides)
    bk = P[hi_[t0 <= tq[0]]]; sk[0] = (bk[:, 0].min() + bk[:, 0].max()) / 2
    J['nose'] = tip.copy(); d = tip - sk; f = d / np.linalg.norm(d)
    # the head's own middle plane, by its symmetry: the plane (through the head's centroid) that mirrors the head's points onto
    # themselves best, searched over yaw and roll; a mane, jowls or a snout bent down don't fool it as the ears and the muzzle's
    # tip did. The head is turned so that plane is the body's; its pitch (a boar's snout down, a wolf's level) is left as it is
    from mathutils.kdtree import KDTree
    hs = np.nonzero(fh > .5)[0]
    if len(hs) > 1500: hs = hs[np.linspace(0, len(hs) - 1, 1500).astype(int)]
    Hp = P[hs]; cen = Hp.mean(0); kd = KDTree(len(Hp))
    for t_, p_ in enumerate(Hp): kd.insert(V(p_), t_)
    kd.balance()
    def nrm(ya, ro):
        ya, ro = math.radians(ya), math.radians(ro)
        return np.array([math.cos(ya) * math.cos(ro), math.sin(ya) * math.cos(ro), math.sin(ro)])
    def score(ya, ro):
        n_ = nrm(ya, ro); M = Hp - 2 * ((Hp - cen) @ n_)[:, None] * n_[None]
        return float(np.mean([kd.find(V(m))[2] for m in M]))
    best = (score(0, 0), 0.0, 0.0); s0 = best[0]
    for ya in range(-36, 37, 4):
        for ro in range(-36, 37, 4):
            sc_ = score(ya, ro)
            if sc_ < best[0]: best = (sc_, float(ya), float(ro))
    for stp in (2, 1, .5):
        _, y0, r0 = best
        for ya in (y0 - stp, y0, y0 + stp):
            for ro in (r0 - stp, r0, r0 + stp):
                sc_ = score(ya, ro)
                if sc_ < best[0]: best = (sc_, ya, ro)
    if best[0] > .85 * s0: best = (s0, 0.0, 0.0)   # (a plane barely better than the head's own as it stands: no turn on so weak a sign)
    _, yaw, roll = best; n_ = nrm(yaw, roll)
    q = mathutils.Vector(n_.tolist()).rotation_difference(mathutils.Vector((1, 0, 0))); Rm_ = np.array(q.to_matrix()); ang = math.degrees(q.angle)
    f2 = Rm_ @ f; pit = math.degrees(math.asin(max(-1, min(1, f2[2])))); ft = f2 * np.array([0, 1, 1]); ft /= np.linalg.norm(ft)
    log('head: symmetry plane yaw', yaw, 'roll', roll, 'mirror error', round(s0 / H, 4), '->', round(best[0] / H, 4), 'H; muzzle yaw', round(math.degrees(math.atan2(f[0], -f[1])), 1), '-> turned', round(ang, 1), 'deg, pitch left at', round(pit, 1))
    Q = P.copy(); piv = J['head'].copy()
    if ang > 1.5 and not RC.get('noLevel'):
        if DCH:   # (each point by its own share: the head and jaw whole, the neck by its place on the chain)
            ff = np.minimum(1, fh + fn); m = ff > 0
            for i in np.nonzero(m)[0]:
                Rk = np.array(mathutils.Quaternion().slerp(q, float(ff[i])).to_matrix()); Q[i] = (P[i] - piv) @ Rk.T + piv
            for k in ('hinge', 'chin'): J[k] = (J[k] - piv) @ Rm_.T + piv
        else:
            for k_, f_ in ((1.0, fh), (.5, fn)):
                Rk = np.array(mathutils.Quaternion().slerp(q, k_).to_matrix()); m = f_ > 0
                Q[m] += f_[m, None] * ((P[m] - piv) @ Rk.T + piv - P[m])
        for k in ('nose',): J[k] = (J[k] - piv) @ Rm_.T + piv
        sk = (sk - piv) @ Rm_.T + piv
    cq = (cen - piv) @ Rm_.T + piv if ang > 1.5 and not RC.get('noLevel') else cen   # (the head's middle plane, x = cq[0] once turned: the muzzle's tip and the skull's middle on it, the tip taken from a band along that plane so a tusk or a whisker off to one side is not the tip)
    band = np.nonzero(hv & (np.abs(Q[:, 0] - cq[0]) < .035 * H))[0]
    if len(band) > 20:
        tb = -Q[band, 1]; fr = band[tb >= np.percentile(tb, 96)]; tip = Q[fr].mean(0); tip[0] = cq[0]; J['nose'] = tip
        sk = np.array([cq[0], sk[1], sk[2]])
    eyes = None
    hvq = hv; t = ((Q - sk) @ ft) / max(1e-6, np.linalg.norm(J['nose'] - sk)); L = C @ LUM
    tipQ = J['nose']; axz = sk[2] + t * (tipQ[2] - sk[2])
    cand = hvq & (t > .12) & (t < .6) & (Q[:, 2] > axz)   # (above the line from the skull to the muzzle's tip, between them: the nose and lips are not eyes)
    if cand.sum() > 30:
        sx = 1 if (a[hv] > .5).any() and Q[hv & (a > .5), 0].mean() > sk[0] else -1
        cs = cand & ((Q[:, 0] - sk[0]) * sx > .25 * np.abs(Q[hvq, 0] - sk[0]).max())
        if cs.sum() > 10:
            ix = np.nonzero(cs)[0]; dk = ix[L[ix] <= np.percentile(L[ix], 4)]
            log('eyes: side', sx, 'cands', len(ix), 'dark', round(float(L[dk].mean()), 3), 'median', round(float(np.median(L[hvq])), 3))
            if len(dk) >= 3 and L[dk].mean() < .55 * np.median(L[hvq]):
                e1 = Q[dk].mean(0); e2 = np.array([2 * sk[0] - e1[0], e1[1], e1[2]]); eyes = [e1, e2]
                log('eyes: at', np.round(e1, 3).tolist(), 'darkness', round(float(L[dk].mean() / np.median(L[hvq])), 2))
    if eyes is None and cand.sum() > 8:   # (no dark eye on the picture's side - an amber or pale eye: where a beast's eyes sit, a third of the way to the muzzle, up and out on the head's side)
        ix = np.nonzero(cand & (np.abs(t - .35) < .08))[0]
        if len(ix) < 4: ix = np.nonzero(cand)[0]
        if len(ix) > 3:
            zz = Q[ix, 2]; sel = ix[zz >= np.percentile(zz, 40)]; xs = np.abs(Q[sel, 0] - sk[0]); e = Q[sel[np.argmax(xs)]].copy(); e[2] = Q[sel, 2].mean()
            eyes = [e, np.array([2 * sk[0] - e[0], e[1], e[2]])]; log('eyes: by the head\'s shape at', np.round(e, 3).tolist())
    if eyes is None: log('eyes: not found', int(cand.sum()))
    return Q, J, sk, eyes


def skin_class(P, col, J, H):
    """1 the coat (mobSkin and mobTint's full share), 0 the eyes, nose, lips, pads and claws: the darkest and the palest small bits"""
    L = col @ LUM; k = np.ones(len(P), int)
    hd = P[:, 1] < J['head'][1]; ft = P[:, 2] < P[:, 2].min() + .05 * H
    for m in (hd, ft):
        if m.sum() > 20: med = np.median(L[m]); k[m & (L < .45 * med)] = 0
    return k


def ss(e0, e1, x):
    q = np.clip((x - e0) / (e1 - e0), 0, 1); return q * q * (3 - 2 * q)


def save_png(A, fp):   # (Blender's Python has no PIL: through a Blender image, rows bottom up)
    hh, ww = A.shape[:2]; im = bpy.data.images.new('qtex', ww, hh, alpha=False); im.colorspace_settings.name = 'sRGB'
    rgba = np.concatenate([A[::-1].astype(np.float32) / 255, np.ones((hh, ww, 1), np.float32)], 2)
    im.pixels.foreach_set(rgba.ravel()); im.filepath_raw = fp; im.file_format = 'PNG'; im.save()


def face_tex_q(Q, W, J, H, a, NB):
    """RS-967 a beast's face texture (rig.faceTex): the picture where it saw the head squarely (texA), the head's weight fading it out
    down the neck; the far side of the head takes the picture's place of the seen point at its mirror across the head's middle (the
    levelled head's plane, x = the nose's), so a profile picture gives both eyes, the disc and the beak crisp. The crop is the square
    round every place used."""
    from mathutils.kdtree import KDTree
    hw = np.array([sum(wt for b, wt in w if b in HEADS) for w in W]); hw = gsmooth(hw[:, None], NB, 2)[:, 0]
    body = bool(RC.get('bodyTex'))   # (batch 15: the whole hide textured from the picture - a hyena's crisp spots, which vertex colours smear - the far side by its mirror through the body's middle)
    if body: hw = np.ones(len(Q))
    t0, t1 = RC.get('texA', [.45, .8]); wt = ss(t0, t1, a) * ss(.25, .6, hw); wt = gsmooth(wt[:, None], NB, 2)[:, 0]; wt[a < .2] = 0; wt[hw < .1] = 0
    seen = np.nonzero(wt > .5)[0]
    if len(seen) < 30: log('face tex: too little of the head seen', len(seen)); return None
    fu_, fv_, w_ = QU.copy(), QV.copy(), wt.copy(); xm = float(J['cx'] if body else J['nose'][0]); MR = float(RC.get('faceMirrorR', .04)) * H
    kd = KDTree(len(seen))
    for k, i in enumerate(seen): kd.insert(V(Q[i]), k)
    kd.balance(); nm = 0
    for i in np.nonzero((hw > .1) & (wt < .5))[0]:
        m_ = Q[i].copy(); m_[0] = 2 * xm - m_[0]; co, k, d = kd.find(V(m_))
        if k is not None and d < MR:
            j = seen[k]; ww = wt[j] * ss(.25, .6, hw[i]) * (1 - d / MR)
            if ww > w_[i]: fu_[i], fv_[i], w_[i] = QU[j], QV[j], ww; nm += 1
    h, w = QPX.shape[:2]
    if body:   # (batch 15: no texture where the picture shows its white background - at the outline a point's place lands a pixel off the animal, and drew white flecks on its cheek and legs)
        bgT = float(RC.get('texBg', .86)); rr = int(RC.get('texBgR', 4)); bad = 0
        for i in np.nonzero(w_ > .02)[0]:
            x_, y_ = int(round(fu_[i])), int(round(fv_[i])); P_ = QPX[max(0, y_ - rr):min(h, y_ + rr + 1), max(0, x_ - rr):min(w, x_ + rr + 1)]
            if P_.size == 0 or (P_.min(2) > bgT).any(): w_[i] = 0; bad += 1
        w_ = np.minimum(w_, gsmooth(w_[:, None], NB, 2)[:, 0] * 1.3); log('body tex: off the background', bad)
    sel = w_ > .02
    u0, u1 = np.percentile(fu_[sel], [0, 100]); v0, v1 = np.percentile(fv_[sel], [0, 100]); Sx = int(round(max(u1 - u0, v1 - v0) * 1.04 + 4))
    x0, y0 = int(round((u0 + u1) / 2 - Sx / 2)), int(round((v0 + v1) / 2 - Sx / 2)); crop = np.ones((Sx, Sx, 3), np.float32)
    xa, ya, xb, yb = max(0, x0), max(0, y0), min(w, x0 + Sx), min(h, y0 + Sx); crop[ya - y0:yb - y0, xa - x0:xb - x0] = QPX[ya:yb, xa:xb]
    fu = np.clip((fu_ - x0 + .5) / Sx, 0, 1); fv = np.clip(1 - (fv_ - y0 + .5) / Sx, 0, 1); fu[~sel] = 0; fv[~sel] = 0
    log('face tex: crop', Sx, 'px at', (x0, y0), 'seen', len(seen), 'mirrored', nm, 'textured', int(sel.sum()))
    return dict(crop=crop, fu=fu, fv=fv, w=w_)


def main_q():
    global QA
    mo, me, P0, T, col = load()
    NB = neighbours(me)
    proj, a = project_q(me, P0, col); smp = QS if QS is not None else proj
    c, R = turn_frame(P0); Pc = (P0 - c) @ R.T
    for i, v in enumerate(me.vertices): v.co = V(Pc[i])
    me.update()
    global XM; WB = None
    if QWING:
        z0_ = Pc[:, 2].min(); H0_ = Pc[:, 2].max() - z0_; XM, wside = wing_mask_q(me, Pc, NB, H0_, z0_)
    Pb = Pc[~XM] if XM is not None else Pc
    paths, H, zmin = find_legs(Pc, T) if RC.get('legLoops') else find_legs_v(Pb, T)
    J = {'cx': float(np.median(Pb[Pb[:, 2] > zmin + .4 * H, 0]))}
    if QWING or RC.get('cxLegs'): J['cx'] = float(np.mean([paths[k][min(len(paths[k]) - 1, 3)][1].cx for k in PEDS])); log('cx from the paws', round(J['cx'], 4))   # (RS-964: a mane and a wing guessed shorter on the far side skew the median)
    for k in PEDS: leg_joints(Pb, k, paths[k], H, zmin, J)
    if BIPED:   # (RS-969: the wings first, their roots are the shoulders)
        if XM is not None: WB = wing_bones_q(Pc, XM, np.sign(Pc[:, 0] - J['cx']), H, J['cx'])
        fore_stubs(J, WB, H)
    find_spine(Pb, J, H, zmin)
    if XM is not None and not BIPED: WB = wing_bones_q(Pc, XM, np.sign(Pc[:, 0] - J['cx']), H, J['cx'])
    global XM0; XM0 = XM
    if XM is not None and float(RC.get('wingArm', 0)): XM = wing_arm_grow(Pc, NB, XM, J['cx'], H)   # (RS-966: the arm weighed with its wing; its paint class stays the sheet's, XM0)
    if DCH: find_neck_chain(Pc, J, H, NB)
    for k, v in OV.items():   # (overrides: a joint as [x, y, z], or {x: .., y: .., z: ..} changing only those)
        if isinstance(v, dict): J[k] = np.array([v.get(a, J[k][i]) for i, a in enumerate('xyz')])
        else: J[k] = np.array(v, float)
    for k in sorted(J): log('  J', k, np.round(J[k], 4).tolist() if not isinstance(J[k], (float, dict)) else J[k] if isinstance(J[k], float) else '')
    if DCH:
        for k in ('NK0', 'NK1', 'NK2', 'NK3', 'NK4', 'NK5'):
            if k in OV: J['NK'][int(k[2])] = np.array(OV[k], float)
        J['neck'] = J['NK'][0]; J['head'] = J['NK'][-1]; find_jaw(Pc, J, H)
        for k in ('hinge', 'chin'):
            if k in OV: J[k] = np.array(OV[k], float)
    route = RC.get('paint', 'proj')
    if route == 'proj' and QS is not None: out, src = paint_proj(a, smp, Pc, col, J, H, NB)
    else: out = paint_q(proj, a if route != 'own' else np.zeros(len(a)), Pc, col, J, H, NB); src = (a <= .5).astype(int)
    TA = find_tail_q(me, Pc, J, H, NB)
    if WB: J['WB'] = WB
    W, keep = weigh_q(mo, me, Pc, T, J, H, TA, NB)
    if RC.get('shell'): W = shell_rigid(me, Pc, W, J, H, zmin, NB)
    if RC.get('legMatch'):   # (batch 15: a leg the picture never saw, painted by Pixal3D's guess - the dragon turtle's far hind thigh came out bright green - takes its partner leg's colours: each channel's mean and spread)
        lead = np.array([max(w, key=lambda q: q[1])[0] if w else 0 for w in W]); PT = {'FL': 'FR', 'FR': 'FL', 'HL': 'HR', 'HR': 'HL'}
        for lg in RC['legMatch']:
            li, pi = LEGS.index(lg), LEGS.index(PT[lg]); m = np.isin(lead, list(LEGBN[li])); mp = np.isin(lead, list(LEGBN[pi]))
            if m.sum() < 20 or mp.sum() < 20: continue
            mu, sd, mu2, sd2 = out[m].mean(0), out[m].std(0) + 1e-3, out[mp].mean(0), out[mp].std(0)
            L0 = out[m] @ LUM; L0 = (L0 - L0.mean()) / (L0.std() + 1e-3)   # (its own light and dark kept, the hue the partner's)
            out[m] = np.clip(mu2 + L0[:, None] * (sd2 @ LUM) * (mu2 / max(1e-3, float(mu2 @ LUM))) , 0, 1)
            log('legMatch', lg, 'from', PT[lg], np.round(mu * 255).tolist(), '->', np.round(out[m].mean(0) * 255).tolist(), int(m.sum()), 'points')
    me.update(); NRM = np.array([v.normal[:] for v in me.vertices]); lab = regions(W, NRM)
    if QS is not None:
        if route == 'proj':
            colour_stats(paint_q(proj, a, Pc, col, J, H, NB), lab, smp, a, 'before (mix route)')
            colour_stats(out, lab, smp, a, 'proj')
            labc = lab
            if RC.get('headOwnRuff'):   # (RS-975: the head's points off the face (face_w) are fixed with the neck's: with denseHead the head region's seen points are nearly all face, and the ruff the picture can't see (its front, the far side) took the face's pale mean - the lion's mane came out pale; cref keeps the old regions)
                FWc = face_w(Pc, J, H)[0]
                if FWc is not None: labc = lab.copy(); rf_ = (labc == 0) & (FWc < .5); labc[rf_] = 1; log('headOwnRuff:', int(rf_.sum()), 'head points fixed with the neck')
            if RC.get('colourFix', True): out = colour_fix(out, labc, smp, a, src, NB)
        crow, chue = colour_stats(out, lab, smp, a, 'final')
    else: crow, chue = {}, (0, 0, 0, 0)
    if RC.get('headProj') and QS is not None:   # (RS-967: the head from the picture - projection, mirror and fill - over a body that keeps its own paint; blended by the head's weight)
        hp_, hs_ = paint_proj(a, smp, Pc, col, J, H, NB)
        hw = np.array([sum(wt for b, wt in w if b in HEADS) for w in W]); hw = np.clip(gsmooth(hw[:, None], NB, 3)[:, 0] * float(RC.get('headProjK', 1.3)), 0, 1)
        out = out * (1 - hw[:, None]) + hp_ * hw[:, None]; log('head paint: the picture over', int((hw > .5).sum()), 'points')
        colour_stats(out, lab, smp, a, 'head painted')
    if float(RC.get('headOwn', 0)) > 0 and QS is not None:   # (RS-974: the head in the mesh's own paint - with denseHead it keeps the eyes, the nose and the pale muzzle that projection smeared or lost - brought to the picture's head colours, each channel's mean and spread over the head points the picture sees; blended in by the head's weight, smoothed, the neck at headOwnNeck of it)
        HO = float(RC['headOwn']); hw = np.array([sum(wt for b, wt in w if b in HEADS) + float(RC.get('headOwnNeck', .35)) * sum(wt for b, wt in w if b in NECKS) for w in W])
        hm = hw > .5; FW, t_, r_ = face_w(Pc, J, H)
        if FW is not None:   # (RS-975: only the face takes the mesh's own paint - a lion's ruff round it keeps the projection's golden-to-black mane (RS-974 had painted the whole head bone's region, ruff and all, in the face's pale tan), see face_w
            log('headOwnFace: head points t', np.round(np.percentile(t_[hm] / H, [5, 25, 50, 75, 95]), 3).tolist(), 'r', np.round(np.percentile(r_[hm] / H, [5, 25, 50, 75, 95]), 3).tolist(), 'face', int((FW[hm] > .5).sum()), 'of', int(hm.sum()))
        ms = hm & (a > .5) & (FW > .5 if FW is not None and RC.get('headOwnFaceRef') else True)   # (the face matched to the picture's whole head, as RS-974's, unless headOwnFaceRef: to the picture's face alone - the lion's came out dull and dark that way)
        if ms.sum() < 25: ms = hm
        mp, sp = smp[ms].mean(0) if (a > .5)[hm].sum() >= 25 else out[hm].mean(0), (smp[ms].std(0) if (a > .5)[hm].sum() >= 25 else out[hm].std(0)) + 1e-3
        mo, so = col[hm].mean(0), col[hm].std(0) + 1e-3; g_ = np.clip(sp / so, .6, float(RC.get('headOwnGain', 1.0)))
        own_h = np.clip((col - mo) * g_ + mp, 0, 1)
        if float(RC.get('headOwnLift', 0)) > 0:   # (the bear: Pixal3D painted each eye socket as a dark blob a third of the face wide, a panda's mask; points of the head darker than the picture's headOwnLift quantile there are lifted toward it, softly, except at the muzzle's tip - the nose stays black)
            Lh = own_h @ LUM; fl = float(np.percentile(smp[ms] @ LUM, 100 * float(RC['headOwnLift']))); hi_ = np.nonzero(hm)[0]; ytip = Pc[hi_, 1].min()
            mz = Pc[:, 1] < ytip + float(RC.get('headOwnTip', .07)) * H; lo = (Lh < fl) & ~mz & hm
            k_ = np.ones(len(Lh)); k_[lo] = (fl * (np.maximum(Lh[lo], 1e-3) / fl) ** .35) / np.maximum(Lh[lo], 1e-3); k_ = gsmooth(k_[:, None], NB, 2)[:, 0]
            own_h = np.clip(own_h * k_[:, None], 0, 1); log('headOwnLift: floor', round(fl * 255), 'lifted', int(lo.sum()), 'muzzle kept', int((mz & hm).sum()))
        mx_, mn_ = own_h.max(1), own_h.min(1); sat_ = (mx_ - mn_) / np.maximum(1e-4, mx_); r_, g_c, b_ = own_h[:, 0], own_h[:, 1], own_h[:, 2]; dd_ = np.maximum(1e-4, mx_ - mn_)
        hue_ = np.where(mx_ == r_, 60 * (((g_c - b_) / dd_) % 6), np.where(mx_ == g_c, 60 * ((b_ - r_) / dd_ + 2), 60 * ((r_ - g_c) / dd_ + 4)))
        pp_, pg_ = hues(smp[ms]); odd = hm & (sat_ > .12) & (((hue_ > 75) & (hue_ < 165) & (pg_ < .01)) | ((hue_ > 255) & (hue_ < 335) & (pp_ < .01)))
        if odd.any():   # (green and purple Pixal3D put in ear hollows and eye sockets, where the picture's head has none: greyed at their own brightness)
            Lo = (own_h @ LUM)[:, None]; own_h[odd] = Lo[odd] * (mp / max(1e-3, float(mp @ LUM)))[None, :]; log('headOwn: greyed', int(odd.sum()), 'green or purple points')
        hw = np.clip(gsmooth(hw[:, None], NB, 3)[:, 0] * 1.25, 0, 1) * HO
        if FW is not None: hw = hw * gsmooth(FW[:, None], NB, 2)[:, 0]
        out = out * (1 - hw[:, None]) + own_h * hw[:, None]; log('headOwn', HO, 'points', int((hw > .5).sum()), 'own mean', np.round(mo * 255).tolist(), '-> picture', np.round(mp * 255).tolist(), 'gain', np.round(g_, 2).tolist())
        colour_stats(out, lab, smp, a, 'head own')
    if RC.get('hueClean') and QS is not None:   # (RS-975: Pixal3D's own paint puts yellow and teal in a bear's ears and purple in the folds of its neck that the picture's head and neck never show (headOwn greys only green and purple, and only on the head): over the head, neck and chest, a point saturated past hueCleanSat whose hue's 20-degree bin holds less than hueCleanShare of the picture's seen points there takes the picture's mean colour there at its own brightness, eased over two rings)
        ld_ = np.array([w[0][0] if w else 0 for w in W]); rg_ = np.isin(ld_, list(HEADS | NECKS | {1})); sn_ = rg_ & (a > .5)
        def hue_(c_):
            mx_, mn_ = c_.max(1), c_.min(1); dd_ = np.maximum(1e-4, mx_ - mn_); r_, g_, b_ = c_[:, 0], c_[:, 1], c_[:, 2]
            return np.where(mx_ == r_, 60 * (((g_ - b_) / dd_) % 6), np.where(mx_ == g_, 60 * ((b_ - r_) / dd_ + 2), 60 * ((r_ - g_) / dd_ + 4))), (mx_ - mn_) / np.maximum(1e-4, mx_)
        if sn_.sum() > 50:
            hp_, sp2 = hue_(smp[sn_]); sh_ = np.bincount((hp_[sp2 > .1] // 20).astype(int) % 18, minlength=18) / max(1, int((sp2 > .1).sum()))
            hk_, sk2 = hue_(out); odd2 = rg_ & (sk2 > float(RC.get('hueCleanSat', .18))) & (sh_[(hk_ // 20).astype(int) % 18] < float(RC.get('hueCleanShare', .01)))
            mp2 = smp[sn_].mean(0); Lo2 = np.minimum((out @ LUM)[:, None], float(np.percentile(smp[sn_] @ LUM, 85)));   # (no brighter than the picture's 85th: a pale teal ear went white)
            gc = np.clip(Lo2 * (mp2 / max(1e-3, float(mp2 @ LUM)))[None, :], 0, 1)
            f2 = np.clip(gsmooth(odd2.astype(float)[:, None], NB, 2)[:, 0] * 2, 0, 1)[:, None] * rg_[:, None]; out = out * (1 - f2) + gc * f2
            log('hueClean:', int(odd2.sum()), 'points in hues the picture has under', RC.get('hueCleanShare', .01), 'of: bins', [int(i) * 20 for i in np.nonzero(sh_ < float(RC.get('hueCleanShare', .01)))[0]])
    if float(RC.get('maneTone', 0)) > 0 and QS is not None and QU is not None and QPX is not None:   # (RS-975, the lion: the mane - the head's points off the face (face_w) and the neck's - matched, each channel's mean and spread, to the picture's mane by its pixels, not by the points that sample it: the points crowd the pale cheek ruff and the face's edge (the dense head), so the kit's mane came out cream [202,173,135] where the picture's is gold over near-black (the ruff by the ear [223,173,96], the neck's mane [46,39,29]); each point keeps its own light and dark)
        k_ = float(RC['maneTone']); FWm = face_w(Pc, J, H)[0]; FWm = np.zeros(len(Pc)) if FWm is None else FWm
        hn = np.array([sum(wt for b, wt in w if b in HEADS or b in NECKS) for w in W]); mw = np.clip(gsmooth((hn * (1 - FWm))[:, None], NB, 3)[:, 0] * 1.2, 0, 1)
        h_, w_ = QPX.shape[:2]; dil = int(RC.get('maneDil', 7)); sa = a > .5
        def pmask(sel):
            m_ = np.zeros((h_, w_), bool); u_ = np.clip(np.round(QU[sel]).astype(int), 0, w_ - 1); v_ = np.clip(np.round(QV[sel]).astype(int), 0, h_ - 1); m_[v_, u_] = True
            o_ = m_.copy()
            for dy in range(-dil, dil + 1):
                for dx in range(-dil, dil + 1):
                    if dx * dx + dy * dy <= dil * dil: o_ |= np.roll(np.roll(m_, dy, 0), dx, 1)
            return o_
        pm = pmask(sa & (mw > .5)) & ~pmask(sa & (FWm > .5)) & ~(QPX.min(2) > .9)
        if pm.sum() > 200 and (mw > .5).sum() > 50:
            px_ = QPX[pm]; mp_, sp_ = px_.mean(0), px_.std(0) + 1e-3; mm = mw > .5; mk_, sk_ = out[mm].mean(0), out[mm].std(0) + 1e-3; g2 = np.clip(sp_ / sk_, .6, 1.6)
            new_ = np.clip((out - mk_) * g2 + mp_, 0, 1)
            if RC.get('maneRank', True):   # (by rank: each mane point the picture's mane colour at its own luminance rank among the mane's points - the picture's mane has a long near-black tail (its neck) that a mean and spread miss; the kit's darkest points (the back of the mane, the neck) take it; a window of the sorted pixels averaged; the point's fine light and dark against its neighbours kept)
                pl = px_ @ LUM; ps = px_[np.argsort(pl)]; ps = ps[:max(10, int(len(ps) * float(RC.get('maneTop', .95))))]; wn = max(1, len(ps) // 200); cs = np.cumsum(np.vstack([np.zeros((1, 3)), ps]), 0)
                mi = np.nonzero(mm)[0]; Lk = out[mi] @ LUM; rk = np.argsort(np.argsort(Lk)) / max(1, len(mi) - 1); ix = np.clip((rk * (len(ps) - 1)).astype(int), 0, len(ps) - 1)
                lo_ = np.clip(ix - wn, 0, len(ps)); hi_ = np.clip(ix + wn + 1, 0, len(ps)); tg = (cs[hi_] - cs[lo_]) / (hi_ - lo_)[:, None]
                Ls_ = gsmooth((out @ LUM)[:, None], NB, 4)[:, 0]; dt_ = np.clip((out @ LUM)[mi] / np.maximum(1e-3, Ls_[mi]), .75, 1.33) ** .5
                new_ = out.copy(); new_[mi] = np.clip(tg * dt_[:, None], 0, 1)
                rest = (mw > 0) & ~mm; new_[rest] = np.clip((out[rest] - mk_) * g2 + mp_, 0, 1)   # (the mane's soft edge by the mean and spread)
            ch = lambda c_: np.linalg.norm(c_ - (c_ @ LUM)[:, None], axis=1); cp_, ck_ = float(ch(px_).mean()), float(ch(new_[mm]).mean()); sg = float(np.clip(cp_ / max(1e-4, ck_), 1, float(RC.get('maneSatMax', 1.8))))   # (and its chroma: points that sample the picture's gold and black and the cream between average to a greyer cream than any of them)
            Ln = (new_ @ LUM)[:, None]; new_ = np.clip(Ln + (new_ - Ln) * sg, 0, 1)
            ww = (mw * k_)[:, None]; out = out * (1 - ww) + new_ * ww; log('maneTone chroma', round(ck_ * 255, 1), '-> picture', round(cp_ * 255, 1), 'gain', round(sg, 2))
            log('maneTone', k_, 'pixels', int(pm.sum()), 'points', int(mm.sum()), 'kit', np.round(mk_ * 255).tolist(), '-> picture', np.round(mp_ * 255).tolist(), 'spread', np.round(sk_ * 255).tolist(), '->', np.round(sp_ * 255).tolist())
            colour_stats(out, lab, smp, a, 'mane tone')
    if RC.get('levelHead', True): Q, J, SK, EYES = level_head(Pc, W, J, H, out, a)
    else: (Q, J), SK, EYES = straighten_head(Pc, W, J, H), None, None
    if DCH and float(RC.get('neckStretch', 1)) != 1: Q, SK, EYES = neck_stretch(Q, W, J, H, SK, EYES)
    K = 1.0 / H; GZ = zmin; cx = J['cx']; y0 = J['mid'][1]
    G = lambda p: [round(float((p[0] - cx) * K), 4), round(float((p[2] - GZ) * K), 4), round(float(-(p[1] - y0) * K), 4)]
    kc = drake_class(Q, out, W, J, H) if DCH else skin_class(Pc, out, J, H)   # (a dragon's by its turned and stretched points: its joints are those)
    FTq = face_tex_q(Q, W, J, H, a, NB) if (RC.get('faceTex') and QU is not None) else None
    try:   # (RS-967: where the head is, in the loaded mesh's own frame, for denseHead on the next rig)
        hw_ = np.array([sum(wt for b, wt in w if b in HEADS) for w in W]); hm = hw_ > .5
        if hm.sum() > 20: hc_ = P0[hm].mean(0); hr_ = float(np.percentile(np.linalg.norm(P0[hm] - hc_, axis=1), 97)) * 1.15; json.dump({'c': [round(float(x), 5) for x in hc_], 'r': round(hr_, 5)}, open(os.path.join(OUT, NAME + '_head.json'), 'w')); log('head sphere', np.round(hc_, 4).tolist(), round(hr_, 4))
    except Exception as ex: log('head sphere', ex)
    if RC.get('headless'):   # (batch 13, the hydra's body: the head, the jaw and the neck past its root taken off and the hole capped - the game grows its own necks from the shoulders)
        drop = set(HEADS) | set(NKB[int(RC.get('headlessKeep', 0)):]); hv = np.array([sum(wt for b, wt in w if b in drop) for w in W]) > float(RC.get('headlessW', .5))
        n0 = len(keep); keep = [t for t in keep if not any(hv[i] for i in t)]
        for i in np.nonzero(~hv)[0]:   # (what is left of the dropped bones' shares goes to the neck's root)
            w = W[i]; mv = sum(wt for b, wt in w if b in drop)
            if mv > 0: W[i] = [(b, wt) for b, wt in w if b not in drop] + [(2, mv)]
        keep = cap_holes(keep, Q, [0] * len(Q)); log('headless: dropped', n0 - len([t for t in keep]), 'net faces,', int(hv.sum()), 'points')
    if DCH and JAWB is not None and RC.get('mouthCut'):   # (RS-968: the mouth cut along the lips, as srig.py's - a crocodile's picture has its jaws shut, and opening them stretched a curtain of skin)
        Q, W, out, kc, keep = mouth_cut(Q, W, out, kc, keep, Pc, J)
    if RC.get('despike'):
        FL = None
        if RC.get('deflap'):   # (RS-975: flaps - a thin sheet of fur hanging off the throat or chest, painted pale: the wolf's crescent under its chin - by thickness, on deflapBones below the head joint, never the ears; collapsed with the first stage)
            th_ = thickness(me, Pc, H); ld_ = np.array([w[0][0] if w else 0 for w in W[:len(Pc)]]); FL = (th_ < float(RC['deflap']) * H) & np.isin(ld_, RC.get('deflapBones', [1, 2])) & (Pc[:, 2] < J['head'][2]); log('deflap:', int(FL.sum()), 'points thinner than', RC['deflap'], 'H')
        for st_ in RC.get('despikeStages', [[int(RC.get('despikeRing', 6)), float(RC.get('despikeLin', .9))]]): RC['despikeRing'], RC['despikeLin'] = st_; Q, out, keep = despike(Q, keep, W, out, H, FL); FL = None   # (stages: a wide ring for the long whiskers, a tight one for the stubs left at their roots)
    used = sorted({i for t in keep for i in t}); remap = {o: k for k, o in enumerate(used)}
    Pp = [G(Q[i]) for i in used]; Wu = [W[i] for i in used]; Cu = [out[i] for i in used]; Ku = [int(kc[i]) for i in used]; Tu = [tuple(remap[i] for i in t) for t in keep]
    lo = [min(p[k] for p in Pp) for k in range(3)]; hi = [max(p[k] for p in Pp) for k in range(3)]
    assert len(Pp) < 65536
    e_ = lambda b: base64.b64encode(b).decode()
    jb = bytes(x for w in Wu for x in ([b for b, _ in w] + [0] * (4 - len(w))))
    wb = bytearray()
    for w in Wu:
        q = [int(round(f * 255)) for _, f in w]; q[0] += 255 - sum(q); wb += bytes([max(0, min(255, x)) for x in q] + [0] * (4 - len(w)))
    skin = dict(lo=[round(x, 5) for x in lo], hi=[round(x, 5) for x in hi],
                p=e_(b''.join(struct.pack('<3H', *[int(round((p[k] - lo[k]) / (hi[k] - lo[k] or 1) * 65535)) for k in range(3)]) for p in Pp)),
                c=e_(bytes(max(0, min(255, int(round(x * 255)))) for c in Cu for x in c)), i=e_(b''.join(struct.pack('<3H', *t) for t in Tu)),
                j=e_(jb), w=e_(bytes(wb)), k=e_(bytes(Ku)), ref=[[round(float(x), 4) for x in np.mean([c for c, k in zip(Cu, Ku) if k == 1] or [[.5, .5, .5]], 0)]], bones=QB)
    if FTq is not None:   # (RS-967: the head's picture texture, as the people's face texture: coordinates, weights and the crop)
        q16 = lambda x: int(round(float(np.clip(x, 0, 1)) * 65535))
        skin['fu'] = e_(b''.join(struct.pack('<2H', q16(FTq['fu'][i]), q16(FTq['fv'][i])) for i in used)); skin['fw'] = e_(bytes(int(round(float(np.clip(FTq['w'][i], 0, 1)) * 255)) for i in used))
        save_png(np.clip(FTq['crop'] * 255, 0, 255).astype(np.uint8), os.path.join(OUT, NAME + '_facetex.png'))
    rig = {'beast': 1, 'H': round(hi[1] - lo[1], 4), 'L': round(hi[2] - lo[2], 4), 'mid': G(J['mid']), 'neck': G(J['neck']), 'head': G(J['head']), 'nose': G(J['nose']),
           'legs': [[G(J[k + '.' + j]) for j in ('sh', 'el', 'wr', 'ft', 'to')] for k in LEGS]}
    if TA: rig['tail'] = [G(p) for p in TA['pts']]
    if J.get('WB'): rig['wings'] = [[G(p) for p in J['WB'][s_]] for s_ in (-1, 1)]   # (RS-964: [left, right], each root, wrist, tip; RS-965 the dragon's root, elbow, wrist, tip)
    if DCH: rig['dragon'] = 1; rig['neckJ'] = [G(p) for p in J['NK']]; rig['jaw'] = [G(J['hinge']), G(J['chin'])]   # (RS-965: the neck chain's joints from the root, the jaw's hinge and chin)
    if J.get('WB') and RC.get('wingFold'): rig['wingFold'] = RC['wingFold']   # (the rest fold, mobkBeastWings' F)
    if BIPED: rig['biped'] = 1   # (RS-969: legs 0 and 1 are stubs in the chest; the game hangs only the hind legs)
    if XM is not None: rig['Hb'] = round(max(p[1] for p, o in zip(Pp, used) if o >= len(XM) or not XM[o]) - lo[1], 4)   # (RS-964: the height without the wings - what the kit is sized by, as the old figures' heights leave theirs out)
    if SK is not None: rig['skull'] = G(SK)
    if EYES: rig['eyes'] = [G(e) for e in EYES]
    vd = R @ np.array([0, -1.0, 0]); rig['view'] = [round(float(vd[0]), 4), round(float(vd[2]), 4), round(float(-vd[1]), 4)]   # (where the picture's camera stood, as a direction from the beast in the game's frame)
    if crow:   # (the picture's own colour per region group, sRGB 0-1, and its purple and green shares: the test holds the kit to them)
        gs = {}
        for nm, r_ in crow.items():
            if r_.get('pic'): gs.setdefault(GRP[nm], []).append((r_['seen'], r_['pic']))
        rig['cref'] = {g: [round(sum(w * c[k] for w, c in v) / sum(w for w, _ in v) / 255, 3) for k in range(3)] for g, v in gs.items()}
        rig['chue'] = [round(x, 4) for x in chue[:2]]
    if FTq is not None: rig['fk'] = CFG.get('kit', NAME)
    log('rig', json.dumps(rig)); log('verts', len(Pp), 'tris', len(Tu))
    joints = {k: G(v) for k, v in J.items() if not isinstance(v, (float, dict, list, tuple))}
    json.dump({'skin': skin, 'rig': rig, 'joints': joints}, open(os.path.join(OUT, NAME + '.json'), 'w'), separators=(',', ':'))
    if SHOTS: shots_q(me, Pc, Q, W, out, kc, J, H, TA)
    log('DONE')


def shots_q(me, P, Q, W, col, KC, J, H, TA):
    sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    def mk(name, pts, attr):
        m = bpy.data.meshes.new(name); m.from_pydata([tuple(p) for p in pts], [], [tuple(t.vertices) for t in me.loop_triangles]); m.update()
        ob = bpy.data.objects.new(name, m); sc.collection.objects.link(ob)
        for an, cs in attr.items():
            a_ = m.color_attributes.new(an, 'FLOAT_COLOR', 'POINT')
            for i, c in enumerate(cs): a_.data[i].color = (c[0], c[1], c[2], 1)
        return ob
    pal = [colorsys.hsv_to_rgb((i * .37) % 1, .75, .95) for i in range(len(QB))]
    wcol = [tuple(sum(pal[b][x] * f for b, f in w) for x in range(3)) for w in W]
    lin = lambda c: [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
    vc = [lin(c) for c in col.tolist()]
    rest = mk('rest', Q, {'col': vc, 'wt': wcol, 'kc': [(.9, .15, .1) if k == 1 else (.2, .2, .9) for k in KC]})
    mat = bpy.data.materials.new('vc'); mat.use_nodes = True; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']; bs.inputs['Roughness'].default_value = .8
    an = nt.nodes.new('ShaderNodeAttribute'); nt.links.new(an.outputs['Color'], bs.inputs['Base Color']); rest.data.materials.append(mat)
    jm = bpy.data.materials.new('j'); jm.use_nodes = True; jb = jm.node_tree.nodes['Principled BSDF']; jb.inputs['Base Color'].default_value = (1, 0, 0, 1); jb.inputs['Emission Color'].default_value = (1, 0, 0, 1); jb.inputs['Emission Strength'].default_value = 3
    balls = []
    pts = [v for k, v in J.items() if not isinstance(v, (float, dict, list, tuple))] + (list(J['NK']) if DCH else []) + (list(TA['pts']) if TA else []) + ([p for s_ in (-1, 1) for p in J['WB'][s_]] if J.get('WB') else [])
    for p in pts:
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.012 * H, location=tuple(p)); b = bpy.context.active_object; b.data.materials.append(jm); balls.append(b)
    sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x = 560; sc.render.resolution_y = 420
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs['Color'].default_value = (.5, .5, .5, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 2.5; sun.rotation_euler = (math.radians(50), 0, math.radians(-30)); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'
    lo = Q.min(0); hi = Q.max(0); mid = V(((lo + hi) / 2).tolist()); cam.data.ortho_scale = float(max(hi - lo)) * 1.15; sc.render.resolution_x = sc.render.resolution_y = 520
    sc.render.film_transparent = True
    for vn, attr, loc, rot, show in (('jl', 'col', (-3, 0, 0), (90, 0, -90), 1), ('jt', 'col', (0, 0, 3), (0, 0, 0), 1), ('wl', 'wt', (-3, 0, 0), (90, 0, -90), 0), ('wr', 'wt', (3, 0, 0), (90, 0, 90), 0),
                                     ('cl', 'col', (-3, 0, 0), (90, 0, -90), 0), ('cr', 'col', (3, 0, 0), (90, 0, 90), 0), ('cf', 'col', (0, -3, 0), (90, 0, 0), 0), ('ct', 'col', (0, 0, 3), (0, 0, 0), 0), ('cb', 'col', (0, 0, -3), (180, 0, 0), 0), ('kl', 'kc', (-3, 0, 0), (90, 0, -90), 0)):
        an.attribute_name = attr
        for b in balls: b.hide_render = not show
        cam.location = mid + V(loc) * float(max(hi - lo)); cam.rotation_euler = tuple(math.radians(x) for x in rot)
        sc.render.filepath = os.path.join(OUT, NAME + '_' + vn + '.png'); bpy.ops.render.render(write_still=True)
        if show:
            rest.hide_render = True; sc.render.filepath = os.path.join(OUT, NAME + '_' + vn + '_j.png'); bpy.ops.render.render(write_still=True); rest.hide_render = False


QS = None
QU = QV = QPX = None   # (RS-967: each point's place on the picture, and the picture, for the head's texture)
QA = None   # (project's own visibility weights, a, tell the picture's side from the far one: kept in QA)
_psrc = _src[_src.index('def project('):_src.index('def find_joints(')]
_old = "    out = a[:, None] * smp + (1 - a[:, None]) * back\n"
assert _psrc.count(_old) == 1
exec(compile(_psrc.replace(_old, "    global QA, QS, QU, QV, QPX; QA = a.copy(); QS = smp.copy(); QU = U.copy(); QV = Vv.copy(); QPX = px\n" + _old), os.path.join(HERE_, 'rig.py'), 'exec'), globals())

try:
    main_q()
except Exception:
    traceback.print_exc(); log('FAILED')
