"""python roundtip.py outdir name '[["L", [x, y, z] middle of the last joint, [x, y, z] tip, reach], ...]' : a thumb's or finger's end built anew (after strayarm.py cut a strip off it, or an end the model left flat, pointed or hollow).
What of the hand lies past the middle, within `reach` of the line, goes; from the ring that is left four rings and a point close it as half an egg. Texels: the ring's own, drawn on to the tip."""
import sys, os, json
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
outd, name = sys.argv[1:3]; p = os.path.join(outd, name + '_rig.json'); R = json.load(open(p)); KEY = {'pos': 3, 'nrm': 3, 'tan': 4, 'uv': 2, 'si': 4, 'sw': 4}; A = {k: np.array(R[k], float).reshape(-1, n) for k, n in KEY.items()}; I = np.array(R['idx']).reshape(-1, 3)
for s, c, tip, reach in json.loads(sys.argv[3]):
    P = A['pos']; c, tip = np.array(c, float), np.array(tip, float); a = tip - c; a /= np.linalg.norm(a); h = R['hosts'].index('hand' + ('-1' if s == 'R' else '1')); hand = (A['sw'] * (A['si'] == h)).sum(1) > .5
    d = P - c; t = d @ a; far = np.linalg.norm(d - t[:, None] * a, axis=1); go = (hand & (t > 0) & (far < reach))[I].any(1); at = np.unique(P.round(5), axis=0, return_inverse=True)[1].ravel(); keep = I[~go]
    # crumbs left of the end: only what still hangs on the hand's middle stays
    T = at[keep]; e = np.r_[T[:, [0, 1]], T[:, [1, 2]]]; lb = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(at.max() + 1,) * 2), False)[1]; near = hand & (np.abs(t) < .03) & (far < reach); main = np.bincount(lb[at[hand]]).argmax(); crumb = near[keep].all(1) & (lb[at[keep[:, 0]]] != main); keep = keep[~crumb]
    T = at[keep]; e = np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]; v = np.r_[keep[:, [0, 1]], keep[:, [1, 2]], keep[:, [2, 0]]]; key = {}
    for q, w in zip(map(tuple, e), v): key[q] = w
    op = {q: w for q, w in key.items() if (q[1], q[0]) not in key}; gone = set(at[I[go]].ravel()); nx = {q[0]: (q[1], w) for q, w in op.items() if q[0] in gone and q[1] in gone}; best = []
    for st in list(nx):
        lp, q = [], st
        while q in nx and len(lp) < 400: lp.append(nx[q][1]); q = nx[q][0]
        ids = [at[w[0]] for w in lp]; lp = lp[:ids.index(ids[0], 1)] if ids.count(ids[0]) > 1 else lp
        if len(lp) > len(best): best = lp
    ring = np.array(best); m = len(ring); two = np.r_[ring[:, 0], ring[:, 1]]; q0 = P[two]; ce = P[ring[:, 0]].mean(0); Ln = (tip - ce) @ a; dd = q0 - ce; tt = dd @ a; rad = dd - tt[:, None] * a; n0 = len(P); new = {k: [] for k in KEY}; F = []; prev0, prev1 = ring[:, 0], ring[:, 1]
    for i, f in enumerate((.3, .56, .77, .92)):
        si_, co = np.sin(f * np.pi / 2), np.cos(f * np.pi / 2) ** .65; X = ce + (tt * (1 - si_) + Ln * si_)[:, None] * a + rad * co + (tip - ce - Ln * a) * si_
        for k in KEY: new[k].append(X if k == 'pos' else A[k][two])   # (each side of the ring keeps its own two points: their texels may lie far from the next one's)
        cur = n0 + 2 * i * m + np.arange(m); nxt = cur + m; F += [np.c_[prev1, prev0, cur], np.c_[prev1, cur, nxt]]; prev0, prev1 = cur, nxt
    for k in KEY: new[k].append(np.repeat(tip[None], m, 0) if k == 'pos' else A[k][ring[:, 0]])
    F.append(np.c_[prev1, prev0, n0 + 8 * m + np.arange(m)]); A = {k: np.r_[A[k], np.concatenate(new[k])] for k in KEY}; F = np.concatenate(F); P = A['pos']; fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); vn = np.zeros((len(P), 3)); wl = np.unique(P.round(6), axis=0, return_inverse=True)[1].ravel(); [np.add.at(vn, wl[F[:, j]], fn) for j in range(3)]; vn = vn[wl]
    w = np.arange(n0, len(P)); A['nrm'][w] = vn[w] / np.maximum(np.linalg.norm(vn[w], axis=1), 1e-12)[:, None]; I = np.r_[keep, F]; out = ((P[w] - ce) * A['nrm'][w]).sum(1).mean() > 0; print(name, s, 'new end: faces gone', int(go.sum() + crumb.sum()), 'ring', m, 'length', round(float(Ln), 3), 'open edges', len(op), 'outward', bool(out))
u = np.unique(I); re_ = np.full(len(A['pos']), -1); re_[u] = np.arange(len(u)); I = re_[I]; A = {k: v[u] for k, v in A.items()}
for k in KEY: v = A[k].astype(int) if k == 'si' else A[k].round(5); R[k] = v.tolist() if isinstance(R[k][0], list) else v.ravel().tolist()
R['idx'] = I.tolist() if isinstance(R['idx'][0], list) else I.ravel().tolist(); json.dump(R, open(p, 'w'))
