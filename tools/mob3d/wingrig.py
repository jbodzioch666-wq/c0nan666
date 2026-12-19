"""RS-977 the wings of a dragon kit rigged again, after qrig.py, as two sound mirror-image wings (the wyvern, the great wyrm).

  python tools/mob3d/wingrig.py <name> [--plot]        options: mobs.json <name>.wingrig {...}

Works on out/<name>.json in place (numpy and scipy only, no Blender, no re-rig: the mesh, its paint and every weight off the wings stay
as qrig.py left them). The first run keeps qrig's output as out/<name>_pre.json and every run starts from that copy, so it can be run
again with other options. Run it again after any re-rig of that kit.

Why (what qrig.py's wing steps got wrong on these two):
  - wing_mask_q grows from points far out to the sides through thin points: a wing held up over the back has no such points (the wyrm:
    one wing found, or with a lower wingSeed the thin-haired mane taken and the head pulled into spikes), and the arm and the sheet's
    thicker folds were left out, so half of a wing stayed with the chest and tore from the rest as rags when the wing bones turned;
  - wing_bones_q takes the furthest point for the tip and the highest between for the wrist: a wing whose wrist is carried forward
    and whose fingers sweep back past its root (both of these) gets a chain from the middle of the back straight up and out to a
    thumb claw on one side and to a finger tip on the other;
  - the far wing is Pixal3D's guess from a picture that shows its edge only: it comes in another pose than the near one.

What this does, in the game's frame (x across, y up, z forward, units of the height, the middle plane at x = 0):
  thickness  each point's thickness: the nearest point facing the other way straight in behind it (a k-d tree);
  seeds      wing seeds: thin points (thin) standing over the body's own top there (backUp over the top of its thick points, by slabs
             along z) outside the neck's and the tail's reach; body seeds: thick points (thick), points led by a neck, head, jaw, leg
             or tail bone inside that chain's reach (the mane: neckR x the neck-led points' median distance from the neck's line);
  labels     every other point by which seed is nearer over the surface (two Dijkstra runs, the wing's distances times bias): the cut
             falls in the shoulder, where the arm widens into the trunk, and never runs through hair; a wing is the biggest piece
             either side, by its middle's x; crumbs go back to the body;
  contacts   where a wing touches the body away from its root (the sheet resting on the back) the bridging triangles are cut: the
             wing's points on them stay with the body and the wing gets a free edge;
  mirror     the wing of side `from` ('R' x > 0, 'L') is kept. The other is taken off and its holes capped; the kept wing's mirror
             image through x = 0 is put there with a collar of the body round its root (collar rings), each collar point laid just
             under the skin of the far side (bury), so the root is sunk in the shoulder;
  frame      the root: the middle of the wing's edge on the body; the span axis from the root to the sheet's far end (the point
             furthest along the line from the root to the wing's middle); the wing's plane by its points' least spread, its
             upper face the one that looks up and in; two joints on the span at t1 and t2;
  weights    by place along the span: three bones (wa root to j1, wb j1 to j2, wc beyond), blended over tBlend - a bend there
             about the line across the span in the wing's plane is a sheet rolling, no stretch; the first rootBlend of surface
             distance from the edge blends into the body's weights (those of the nearest edge point);
  class      a wing point thinner than thin is membrane (class 3), unless class 0 (claws keep their paint).
The rig gets wings [[root, j1, j2, tip] left, right], wingN [the upper face's normal, left and right], wingC [the sheet's middle from
the root, left and right], wingL (root to tip) and wingRig 2: the game then hangs the wings from the old figure's own wing turn
(pack.py mobkWingFollow) instead of aiming each bone.
"""
import json, math, os, shutil, sys
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra, connected_components
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import kitio

HERE = kitio.HERE


def normals(P, T):
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, T[:, k], n)
    return N / np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]


def thickness(P, N, rmax=.14):
    tr = cKDTree(P); th = np.full(len(P), rmax)
    for i, nb in enumerate(tr.query_ball_point(P, rmax)):
        nb = np.array(nb); d = P[i] - P[nb]; al = d @ N[i]; lat = np.linalg.norm(d - al[:, None] * N[i], axis=1)
        ok = (N[nb] @ N[i] < -.3) & (al > 1e-4) & (lat < .5 * al + .008)
        if ok.any(): th[i] = al[ok].min()
    return th


def seg_dist(P, A):
    """each point's distance to a line of points A"""
    A = np.asarray(A, float); best = np.full(len(P), 1e9)
    for a, b in zip(A[:-1], A[1:]):
        ab = b - a; t = np.clip((P - a) @ ab / max(1e-12, ab @ ab), 0, 1); best = np.minimum(best, np.linalg.norm(P - (a + t[:, None] * ab), axis=1))
    return best


def graph(n, T, P):
    E = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [0, 2]]]); E = np.unique(np.sort(E, 1), axis=0); w = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1)
    return coo_matrix((np.r_[w, w], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(n, n)).tocsr(), E


def comps(n, T, mask):
    """connected pieces of the masked points, over triangles wholly inside the mask"""
    t = T[mask[T].all(1)]; E = np.vstack([t[:, [0, 1]], t[:, [1, 2]]])
    g = coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(n, n)); k, lab = connected_components(g, directed=False); lab = lab.copy(); lab[~mask] = -1
    return lab


def loops(T):
    """the open edges of a triangle list, as loops of points"""
    cnt = {}
    for a, b, c in T:
        for e in ((a, b), (b, c), (c, a)): cnt[e] = cnt.get(e, 0) + 1
    nxt = {a: b for (a, b) in cnt if (b, a) not in cnt}; out = []
    while nxt:
        a0, b = nxt.popitem(); L = [a0]
        while b != a0 and b in nxt: L.append(b); b = nxt.pop(b)
        out.append(L)
    return out


def sm(x):
    x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)


def main(a):
    name = a[0]; f = os.path.join(HERE, 'out', name + '.json'); pre = os.path.join(HERE, 'out', name + '_pre.json')
    if not os.path.exists(pre) or json.load(open(f))['rig'].get('wingRig') != 2: shutil.copy(f, pre)
    O = dict(json.load(open(os.path.join(HERE, 'mobs.json')))[name].get('wingrig', {})); o = lambda k, d: O.get(k, d)
    K = kitio.load(name, pre); P, T = K.P.copy(), K.T.copy(); n = len(P); B = K.bones; R = K.rig; lg = []
    def log(*x): s = ' '.join(str(q) for q in x); print(s); lg.append(s)
    N = normals(P, T); th = thickness(P, N); lead = kitio.lead(K)
    if o('reframe', True):   # (the trunk's own mirror plane: qrig's middle is the paws' and its long axis the whole figure's - a turned head, a curled tail and a far wing held another way skew both; found by trying planes x = c turned yaw about the upright on the thick points of the body and chest, the best the one whose mirror image lies nearest the surface)
        from scipy.optimize import minimize
        core = np.isin(lead, [B.index('body'), B.index('chest')]) & (th >= .08); Q = P[core]; tr0 = cKDTree(P)
        def cost(v):
            nn = np.array([np.cos(v[1]), 0, np.sin(v[1])]); M = Q - 2 * ((Q - np.array([v[0], 0, 0])) @ nn)[:, None] * nn; return float(np.minimum(tr0.query(M)[0], .06).mean())
        best = min(((cost([c, ya]), c, ya) for c in np.linspace(-.12, .12, 13) for ya in np.linspace(-.3, .3, 13)), key=lambda q: q[0])
        r_ = minimize(cost, best[1:], method='Nelder-Mead', options={'xatol': 1e-3, 'fatol': 1e-6}); c0, ya = float(r_.x[0]), float(r_.x[1])
        log('mirror plane: x', round(c0, 4), 'yaw', round(math.degrees(ya), 2), 'deg, mean distance', round(float(r_.fun), 4), 'was', round(cost([0, 0]), 4), 'core points', int(core.sum()))
        ca, sa = math.cos(ya), math.sin(ya); RM = np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]])   # (the plane's normal [cos, 0, sin] turned onto x)
        fx = lambda p: (RM @ (np.asarray(p, float) - np.array([c0, 0, 0]))).tolist(); fd = lambda p: (RM @ np.asarray(p, float)).tolist()
        P = (P - np.array([c0, 0, 0])) @ RM.T; N = N @ RM.T
        def walk(v, f):
            if isinstance(v, list) and len(v) == 3 and all(isinstance(x, (int, float)) for x in v): return [round(float(x), 4) for x in f(v)]
            if isinstance(v, list): return [walk(x, f) for x in v]
            return v
        for k_ in ('mid', 'neck', 'head', 'nose', 'legs', 'tail', 'neckJ', 'jaw', 'skull', 'eyes'):
            if k_ in R: R[k_] = walk(R[k_], fx)
        if 'view' in R: R['view'] = walk(R['view'], fd)
        K.d['joints'] = {k_: walk(v, fx) for k_, v in K.d.get('joints', {}).items()}
    G, E = graph(n, T, P)
    bi = lambda pat: {i for i, b in enumerate(B) if b.startswith(pat)}
    NECK, TAIL, LEG, WING = bi('neck') | bi('head') | bi('jaw'), bi('tail'), bi('FL') | bi('FR') | bi('HL') | bi('HR'), bi('wa') | bi('wb') | bi('wc')
    ldN, ldT, ldL = np.isin(lead, list(NECK)), np.isin(lead, list(TAIL)), np.isin(lead, list(LEG))
    # the neck's and the tail's reach
    nline = np.array(R['neckJ'] + [R['nose']]); dn = seg_dist(P, nline); tline = np.array(R.get('tail') or [R['mid'], R['mid']]); dt = seg_dist(P, tline)
    nr = float(np.median(dn[ldN])) * float(o('neckR', 2.2)) if ldN.sum() > 20 else .1; trr = float(np.median(dt[ldT])) * float(o('tailR', 2.5)) if ldT.sum() > 20 else .05
    if o('neckRabs', None) is not None: nr = float(o('neckRabs', 0))
    if o('tailRabs', None) is not None: trr = float(o('tailRabs', 0))
    log('neck reach', round(nr, 3), 'tail reach', round(trr, 3), 'thickness 5/25/50/75', np.round(np.percentile(th, [5, 25, 50, 75]), 4).tolist())
    # the body's own top by slabs along z (its thick points)
    thick = th >= float(o('thick', .1)); zs = P[:, 2]; b = .04; z0 = zs.min(); nb = int((zs.max() - z0) / b) + 1; top = np.full(nb, np.nan); idx = ((zs - z0) / b).astype(int)
    for k in range(nb):
        s = thick & (np.abs(idx - k) <= 1) & ~ldN & ~ldT & (np.abs(P[:, 0]) < float(o('topX', .1)))   # (near the middle: a wing point with nothing behind it reads as thick)
        if s.sum() > 8: top[k] = np.percentile(P[s, 1], 95)
    ok = ~np.isnan(top); top = np.interp(np.arange(nb), np.nonzero(ok)[0], top[ok])
    thin = th < float(o('thin', .022)); up = P[:, 1] > top[idx] + float(o('backUp', .03))
    zlo, zhi = o('seedZ', [-9, 9])
    ws = thin & up & (dn > nr) & (dt > trr) & ~ldL & (zs > zlo) & (zs < zhi)
    Pmir = P.copy(); Pmir[:, 0] *= -1; dm = cKDTree(P).query(Pmir)[0]; sym = dm < float(o('symTol', .03))   # (the trunk is its own mirror image; a wing, and the arm it stands on, is not - the two come in different poses)
    log('mirror distance 25/50/75/90', np.round(np.percentile(dm, [25, 50, 75, 90]), 4).tolist(), 'of the thick low points', np.round(np.percentile(dm[thick & ~up], [50, 75, 90]), 4).tolist())
    bs = (sym & (th >= float(o('symThick', .05))) & ~(up & (np.abs(P[:, 0]) > float(o('topX', .1))))) | (ldN & (dn < nr)) | (ldT & (dt < trr)) | ldL | (thick & (dn < nr))
    bs &= ~ws
    log('seeds: wing', int(ws.sum()), 'body', int(bs.sum()), 'of', n)
    dW = dijkstra(G, indices=np.nonzero(ws)[0], min_only=True); dB = dijkstra(G, indices=np.nonzero(bs)[0], min_only=True)
    wing = (dW * float(o('bias', .6)) < dB) & ~bs
    lab = comps(n, T, wing); side = np.zeros(n, int); kept = {}
    for s_ in (-1, 1):
        best = None
        for c in np.unique(lab[lab >= 0]):
            m = lab == c
            if np.sign(P[m, 0].mean()) == s_ and (best is None or m.sum() > best.sum()): best = m
        if best is None: sys.exit('no wing on side %d' % s_)
        kept[s_] = best; side[best] = s_; log('wing', s_, 'points', int(best.sum()), 'middle', np.round(P[best].mean(0), 3).tolist())
    src = 1 if o('from', 'R') == 'R' else -1; Wm = kept[src]; Wo = kept[-src]
    # the root: the wing's edge on the body - the biggest ring of wing-to-body edges; other contacts are cut a ring in
    def contacts(Wm):
        st = T[Wm[T].any(1) & ~Wm[T].all(1)]; bv = np.zeros(n, bool); bv[st[Wm[st]]] = True   # (wing points on bridging triangles)
        lb = comps(n, np.vstack([T[Wm[T].all(1)], st]), bv); return st, bv, lb
    for it in range(4):
        st, bv, lb = contacts(Wm); cs = [c for c in np.unique(lb[lb >= 0])]
        # pieces of the wing's rim joined through bridging triangles: cluster the rim points by nearness
        rim = np.nonzero(bv)[0]; tr = cKDTree(P[rim]); pr = tr.query_pairs(float(o('rimJoin', .05)), output_type='ndarray')
        k_, rl = connected_components(coo_matrix((np.ones(len(pr)), (pr[:, 0], pr[:, 1])), shape=(len(rim), len(rim))), directed=False)
        sz = np.bincount(rl); main_ = int(np.argmax(sz)); extra = rim[rl != main_]
        log('rim pieces', sz.tolist(), 'main', main_)
        if not len(extra): break
        Wm = Wm.copy(); Wm[extra] = False   # (those points stay the body's; the triangles from them into the wing are cut below)
    rimv = rim[rl == main_]; root = P[rimv].mean(0)
    if o('rootDir', None):   # (rootDir [x, y, z] (x for the right wing, mirrored for the left), rootTop: a wing that lies along the back touches it all the way; its root is the end of that seam the way rootDir points - the great wyrm's shoulder, behind the mane - the mean of the rootTop share of the rim's points furthest that way. The rest of the seam is cut free (rootR))
        rd = np.array(o('rootDir', None), float); rd[0] *= src; pr_ = P[rimv] @ rd; root = P[rimv[pr_ >= np.quantile(pr_, 1 - float(o('rootTop', .3)))]].mean(0); log('root by direction', np.round(root, 3).tolist())
    cutT = np.zeros(len(T), bool)
    if True:   # (the triangles bridging the wing and the body away from the root)
        rm = np.zeros(n, bool); rm[rimv] = True; near = np.zeros(n, bool); near[cKDTree(P).query_ball_point(root, float(o('rootR', .16)))] = True
        strad = Wm[T].any(1) & ~Wm[T].all(1); far = strad & ~near[T].any(1); cutT = far; log('contact triangles cut', int(far.sum()), 'root', np.round(root, 3).tolist(), 'rim points', len(rimv))
    # the kept wing's frame
    wi = np.nonzero(Wm)[0]; cen = P[wi].mean(0); u0 = (cen - root) / np.linalg.norm(cen - root); tip = P[wi[np.argmax((P[wi] - root) @ u0)]]
    if o('tipFar', False): tip = P[wi[np.argmax(np.linalg.norm(P[wi] - root, axis=1))]]
    span = tip - root; L = float(np.linalg.norm(span)); sdir = span / L
    X = P[wi] - cen; ev, evec = np.linalg.eigh(X.T @ X); nrm = evec[:, 0]; nrm -= (nrm @ sdir) * sdir; nrm /= np.linalg.norm(nrm)
    if nrm @ np.array([-.7 * src, .7, 0]) < 0: nrm = -nrm
    cdir = np.cross(nrm, sdir)
    t = (P - root) @ sdir / L; t1, t2, tb = float(o('t1', .36)), float(o('t2', .66)), float(o('tBlend', .1))
    j1, j2 = root + sdir * (t1 * L), root + sdir * (t2 * L)
    log('wing frame: root', np.round(root, 3).tolist(), 'tip', np.round(tip, 3).tolist(), 'L', round(L, 3), 'span', np.round(sdir, 3).tolist(), 'normal', np.round(nrm, 3).tolist(), 'spread', np.round(np.sqrt(ev / len(wi)), 3).tolist())
    # weights
    Wf = np.zeros((n, len(B)));
    for c in range(4): np.add.at(Wf, (np.arange(n), K.J[:, c]), K.W[:, c] / 255.0)
    Wf[:, sorted(WING)] = 0; s0 = Wf.sum(1); Wf[s0 < 1e-6, B.index('chest')] = 1; Wf /= Wf.sum(1)[:, None]   # (no wing weight anywhere off the wings; a point that was all wing goes to the chest)
    sfx = 'R' if src > 0 else 'L'; ba, bb, bc = B.index('wa.' + sfx), B.index('wb.' + sfx), B.index('wc.' + sfx)
    f1, f2 = sm((t - (t1 - tb)) / (2 * tb)), sm((t - (t2 - tb)) / (2 * tb))
    # surface distance from the root's rim, inside the wing, and the nearest rim point's body weights
    sub = Wm.copy(); sub[rimv] = True; Es = E[sub[E].all(1)]; w_ = np.linalg.norm(P[Es[:, 0]] - P[Es[:, 1]], axis=1)
    Gs = coo_matrix((np.r_[w_, w_], (np.r_[Es[:, 0], Es[:, 1]], np.r_[Es[:, 1], Es[:, 0]])), shape=(n, n)).tocsr()
    # the body's ring round the root: body points on the root's bridging triangles
    st = T[Wm[T].any(1) & ~Wm[T].all(1) & ~cutT]; ring0 = np.unique(st[~Wm[st]]); log('body ring round the root', len(ring0))
    dR, pred, srcs = dijkstra(G, indices=ring0, min_only=True, return_predecessors=True)
    rb = float(o('rootBlend', .07)); fr = sm(dR / rb)
    bw = Wf[srcs.clip(0)]   # (each point's nearest body ring point's weights)
    for i in wi:
        w = np.zeros(len(B)); w[ba] = 1 - f1[i]; w[bb] = f1[i] * (1 - f2[i]); w[bc] = f1[i] * f2[i]
        Wf[i] = fr[i] * w + (1 - fr[i]) * bw[i]
    kk = K.K.copy(); memb = Wm & (th < float(o('thin', .022)) * 1.6) & (kk != 0); kk[Wm & (kk == 3)] = 1; kk[memb] = 3
    col = K.C.copy()
    # ---- the other wing off, its holes capped ----
    keepT = ~(Wo[T].any(1)) & ~cutT; T2 = T[keepT]
    newP, newW, newC, newK = [P], [Wf], [col], [kk]; base = n; capT = []
    for Lp in loops(T2):
        Lp = np.array(Lp)
        if len(Lp) < 3 or not (np.isin(Lp, np.unique(T[Wo[T].any(1)])).any() or np.isin(Lp, np.unique(T[cutT])).any()): continue   # (only the holes these cuts made)
        if Wm[Lp].any(): continue   # (the kept wing's free edge where a contact was cut: left open, a sheet's edge)
        c = P[Lp].mean(0); nn = N[Lp].mean(0); nn /= max(1e-9, np.linalg.norm(nn)); c = c - nn * float(o('capIn', .01))
        newP.append(c[None]); newW.append(Wf[Lp].mean(0)[None]); newC.append(col[Lp].mean(0)[None]); newK.append(np.array([kk[Lp[0]]])); ci = base; base += 1
        for q in range(len(Lp)): capT.append((Lp[(q + 1) % len(Lp)], Lp[q], ci))
    log('other wing off:', int((~keepT).sum()), 'triangles; caps', len(capT))
    P2 = np.vstack(newP); W2 = np.vstack(newW); C2 = np.vstack(newC); K2 = np.concatenate(newK); T2 = np.vstack([T2] + ([np.array(capT)] if capT else []))
    # ---- the mirror image ----
    rings = int(o('collar', 2)); cm = np.zeros(n, bool); cm[ring0] = True; NBm = kitio.neighbours(n, T[~cutT]); fr_ = list(ring0); ringOf = np.full(n, -1); ringOf[ring0] = 0
    for r_ in range(1, rings + 1):
        nx = []
        for i in fr_:
            for j in NBm[i]:
                if not Wm[j] and ringOf[j] < 0: ringOf[j] = r_; nx.append(j)
        fr_ = nx
    take = Wm | (ringOf >= 0); tt = T[take[T].all(1) & Wm[T].any(1) | (take[T].all(1) & (ringOf[T] >= 0).all(1))]; tt = tt[~np.isin(np.arange(len(T)), np.nonzero(cutT)[0])[take[T].all(1) & Wm[T].any(1) | (take[T].all(1) & (ringOf[T] >= 0).all(1))]]
    ids = np.unique(tt); mp = {int(i): base + k for k, i in enumerate(ids)}
    Pm = P[ids].copy(); Pm[:, 0] *= -1; Nm = N[ids].copy(); Nm[:, 0] *= -1
    swap = np.arange(len(B))
    for i, bn in enumerate(B):
        for x, y in (('.L', '.R'), ('.R', '.L')):
            if bn.endswith(x) and bn[:-2] + y in B: swap[i] = B.index(bn[:-2] + y)
        for x, y in (('FL', 'FR'), ('FR', 'FL'), ('HL', 'HR'), ('HR', 'HL')):
            if bn.startswith(x + '.'): swap[i] = B.index(y + bn[2:])
    Wmr = np.zeros((len(ids), len(B))); Wmr[:, swap] = Wf[ids]
    # the collar laid under the far side's skin, with that skin's own weights
    body2 = np.unique(T2[:len(T2) - len(capT)]) if True else None; btr = cKDTree(P2[body2]); N2 = normals(P2, T2)
    col_ = ringOf[ids] >= 0; d_, q_ = btr.query(Pm[col_]); qv = body2[q_]
    depth = float(o('bury', .012)) * (1 + ringOf[ids][col_])
    Pm[col_] = P2[qv] - N2[qv] * depth[:, None]; Wmr[col_] = W2[qv]
    # the wing points next to the collar ease toward it, so the root does not jump
    log('mirror: points', len(ids), 'triangles', len(tt), 'collar', int(col_.sum()), 'collar moved (median)', round(float(np.median(d_)), 4))
    Tm = np.array([[mp[int(a_)], mp[int(c_)], mp[int(b_)]] for a_, b_, c_ in tt])
    P3 = np.vstack([P2, Pm]); W3 = np.vstack([W2, Wmr]); C3 = np.vstack([C2, col[ids]]); K3 = np.concatenate([K2, kk[ids]]); T3 = np.vstack([T2, Tm])
    used = np.unique(T3); rm_ = np.full(len(P3), -1); rm_[used] = np.arange(len(used)); P3, W3, C3, K3, T3 = P3[used], W3[used], C3[used], K3[used], rm_[T3]
    assert len(P3) < 65536, len(P3)
    if o('neckKeep', None):   # (neckKeep [r0, r1]: a neck link holds only what lies round the neck's own line - whole within r0 of it, nothing past r1, the rest the chest's. Bone heat gave the upright wyvern's breast, a hand under the neck, to the links by the head and it tore from the chest when the neck moved)
        r0_, r1_ = o('neckKeep', None); nk_ = sorted(i for i in NECK if B[i].startswith('neck')); dk = seg_dist(P3, np.array(R['neckJ'])); fk = np.clip((r1_ - dk) / max(1e-6, r1_ - r0_), 0, 1)
        mv_ = W3[:, nk_] * (1 - fk)[:, None]; W3[:, nk_] -= mv_; W3[:, B.index('chest')] += mv_.sum(1); log('neckKeep: points eased to the chest', int((mv_.sum(1) > .2).sum()))
    # four bones a point
    J4 = np.zeros((len(P3), 4), int); W4 = np.zeros((len(P3), 4), int)
    for i in range(len(P3)):
        ix = np.argsort(-W3[i])[:4]; w = W3[i, ix]; w = w / w.sum(); q = np.round(w * 255).astype(int); q[0] += 255 - q.sum(); J4[i] = ix; W4[i] = q
        J4[i, q == 0] = 0
    K.P, K.T, K.J, K.W, K.C, K.K = P3, T3, J4, W4, C3, K3
    g = lambda p: [round(float(x), 4) for x in p]; mir = lambda p: [-p[0], p[1], p[2]]
    wr = [g(root), g(j1), g(j2), g(tip)]; wl = [mir(p) for p in wr]; nr_ = g(nrm); cen_ = g(cen - root)
    R['wings'] = [wl, wr] if src > 0 else [wr, wl]; R['wingN'] = [mir(nr_), nr_] if src > 0 else [nr_, mir(nr_)]; R['wingC'] = [mir(cen_), cen_] if src > 0 else [cen_, mir(cen_)]
    R['wingL'] = round(L, 4); R['wingRig'] = 2
    wm3 = np.isin(J4, sorted(WING)) & (W4 > 127); wany = wm3.any(1)
    if o('stretch', None):   # (stretch {z: [[z0, z1, f], ...], y: [[y0, y1, f], ...], wing: s}: the body made longer or lower by slabs - every point's z (and y) run through a map that grows f times as fast inside a slab; the joints with it. A wing is not sheared: it rides on its root and grows s times (the points by its root eased between the two). The great wyrm's picture came out a maned lion a length and a half long; the old figure is a long low serpent two and a half)
        S_ = o('stretch', None)
        def mk(segs):
            segs = sorted(segs or []); xs = sorted(set([-9.0, 0.0, 9.0] + [q[0] for q in segs] + [q[1] for q in segs])); fac = lambda x: next((q[2] for q in segs if q[0] <= x < q[1]), 1.0)
            ys = [0.0]
            for a_, b_ in zip(xs[:-1], xs[1:]): ys.append(ys[-1] + (b_ - a_) * fac((a_ + b_) / 2))
            ys = np.array(ys); ys -= np.interp(0.0, xs, ys); return lambda v: np.interp(v, xs, ys)
        Zm, Ym = mk(S_.get('z')), mk(S_.get('y')); bm = lambda p: [float(p[0]), float(Ym(p[1])), float(Zm(p[2]))]
        ws_ = float(S_.get('wing', 1)); wsum = W3[:, sorted(WING)].sum(1); Pb = np.c_[P3[:, 0], Ym(P3[:, 1]), Zm(P3[:, 2])]
        for sgn, wr_ in ((1, R['wings'][1]), (-1, R['wings'][0])):
            r0 = np.array(wr_[0]); r1 = np.array(bm(r0)); m_ = (wsum > 0) & (P3[:, 0] * sgn > 0); Pw = r1 + ws_ * (P3[m_] - r0); Pb[m_] = Pb[m_] * (1 - wsum[m_, None]) + Pw * wsum[m_, None]
        P3 = Pb
        for k_ in ('mid', 'neck', 'head', 'nose', 'legs', 'tail', 'neckJ', 'jaw', 'skull', 'eyes'):
            if k_ in R: R[k_] = walk(R[k_], bm)
        K.d['joints'] = {k_: walk(v, bm) for k_, v in K.d.get('joints', {}).items()}
        for i_ in (0, 1): r0 = np.array(R['wings'][i_][0]); r1 = np.array(bm(r0)); R['wings'][i_] = [g(r1 + ws_ * (np.array(q) - r0)) for q in R['wings'][i_]]
        R['wingL'] = round(R['wingL'] * ws_, 4); K.P = P3; log('stretched: length', round(float(np.ptp(P3[:, 2])), 3), 'height', round(float(np.ptp(P3[:, 1])), 3))
    R['Hb'] = round(float(P3[~wany, 1].max() - P3[:, 1].min()), 4); R['H'] = round(float(P3[:, 1].max() - P3[:, 1].min()), 4); R['L'] = round(float(P3[:, 2].max() - P3[:, 2].min()), 4)
    kitio.save(K, f); log('written', f, 'points', len(P3), 'triangles', len(T3), 'Hb', R['Hb'], 'H', R['H'])
    np.save(os.path.join(HERE, 'out', name + '_wmask.npy'), np.r_[ws.astype(np.uint8) + 2 * bs.astype(np.uint8) + 4 * Wm.astype(np.uint8) + 8 * Wo.astype(np.uint8)])
    open(os.path.join(HERE, 'out', name + '_wing_log.txt'), 'w').write('\n'.join(lg) + '\n')
    if '--plot' in a:
        import wdbg; wdbg.draw(kitio.load(name), os.path.join(HERE, 'out', name + '_wdbg.png'), sorted(WING))
        Kp = kitio.load(name, pre); Kp.J = np.zeros((n, 4), int); Kp.W = np.zeros((n, 4), int); Kp.W[:, 0] = 255; Kp.J[:, 0] = np.where(ws, 1, 0) + np.where(bs, 2, 0) + np.where(Wm & ~ws, 3, 0) + np.where(Wo & ~ws, 4, 0); Kp.bones = ['none', 'wing seed', 'body seed', 'kept wing', 'other wing']; Kp.rig = dict(Kp.rig); Kp.rig['wings'] = [wr]
        PL = [(70, 70, 70), (255, 60, 60), (40, 60, 200), (255, 220, 40), (60, 220, 90)]; wdbg.draw(Kp, os.path.join(HERE, 'out', name + '_wseed.png'), None, pal=PL); wdbg.draw(Kp, os.path.join(HERE, 'out', name + '_wseed_r.png'), None, zoom=[.0 if src > 0 else -9, 9 if src > 0 else 0, -9, 9, -9, 9], pal=PL); print(os.path.join(HERE, 'out', name + '_wdbg.png'))


if __name__ == '__main__':
    main(sys.argv[1:] or sys.exit(__doc__))
