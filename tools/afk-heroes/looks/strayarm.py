"""python strayarm.py outdir name '{"reach": 0.13}' : after stage3 - what hangs beside a hand (a tasset, a strip of plate skirt, a pouch) and got a share of the hand's or forearm's weight goes back to the hips: it flew along with the fist as a dark wedge.
An arm's own skin is what can be reached along the surface from the hand's middle without leaving `reach` (m) round the line shoulder - elbow - wrist - fingertips; all else lower than a little over the wrist (`under`) loses its arm weights (not higher: the flare of a bracer at the elbow is the arm's own)."""
import sys, os, json
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
outd, name = sys.argv[1:3]; O = json.loads(sys.argv[3]) if len(sys.argv) > 3 else {}; p = os.path.join(outd, name + '_rig.json'); R = json.load(open(p)); P = np.array(R['pos'], float).reshape(-1, 3); I = np.array(R['idx']).reshape(-1, 3); H = R['hosts']; J = R['joints']
si, sw = np.array(R['si']).reshape(-1, 4), np.array(R['sw'], float).reshape(-1, 4); W = np.zeros((len(P), len(H))); [np.add.at(W, (np.arange(len(P)), si[:, k]), sw[:, k]) for k in range(4)]
at = np.unique(P.round(5), axis=0, return_inverse=True)[1].ravel(); T = at[I]; e = np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]; n = at.max() + 1; Q = np.zeros((n, 3)); Q[at] = P
for s, k in (('R', -1), ('L', 1)):
    a, b, c, h = [np.array(J[q + s], float) for q in ('sh', 'el', 'wr', 'hand')]; tip = h + (h - c) / np.linalg.norm(h - c) * .1
    def far(X, u, v): d = v - u; t = np.clip(((X - u) @ d) / (d @ d), 0, 1)[:, None]; return np.linalg.norm(X - u - d * t, axis=1)
    ok = np.minimum(np.minimum(far(Q, a, b), far(Q, b, c)), far(Q, c, tip)) < O.get('reach', .13); m = ok[e].all(1); lb = connected_components(coo_matrix((np.ones(m.sum()), (e[m, 0], e[m, 1])), shape=(n, n)), False)[1]
    cols = [H.index('hand%d' % k), H.index('el%d' % k)]; near = (np.linalg.norm(Q - h, axis=1) < .05) & ok; near[at[W[:, cols[0]] < .5]] = 0; main = np.bincount(lb[near]).argmax(); own = lb[at] == main
    lost = ~own & (P[:, 1] < O.get('under', c[1] + .3 * (b[1] - c[1]))) & (W[:, cols].sum(1) > .001); pc = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), False)[1]
    print(name, s, 'arm points', int(own.sum()), 'strays', int(lost.sum()), 'most', round(float(W[lost][:, cols].sum(1).max()) if lost.any() else 0, 2), 'heights', P[lost, 1].min().round(2) if lost.any() else '', P[lost, 1].max().round(2) if lost.any() else ''); W[lost, H.index('hips')] += W[lost][:, cols].sum(1); W[np.ix_(lost, cols)] = 0
o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w /= w.sum(1, keepdims=True)
fl = not isinstance(R['si'][0], list); R['si'] = o.ravel().tolist() if fl else o.tolist(); R['sw'] = w.round(4).ravel().tolist() if fl else w.round(4).tolist(); json.dump(R, open(p, 'w'))
