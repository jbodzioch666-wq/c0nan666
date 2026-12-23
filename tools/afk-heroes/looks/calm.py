"""python calm.py outdir name '{"box": [[x0, y0, z0, x1, y1, z1, limit, times], ...]}' : spikes and torn shards of the finished low model drawn in: in a box, a point more than `limit` metres from the middle of its neighbours goes there, so many times over (`move` [[x', y', z'] expressions of x y z, ...] first: a collar's back pressed lower; points at one place move together; the atlas stays; `loose` n: pieces of fewer than n triangles that hang on nothing are left out).
Run by body.sh weigh when there is a calm_<body>.json (from stage 3's own _rig_s3.json, so it can be run again)."""
import sys, os, json
import numpy as np
from scipy.sparse import coo_matrix
o, n = sys.argv[1:3]; O = json.loads(sys.argv[3]); f = os.path.join(o, n + '_rig.json'); R = json.load(open(f)); P = np.array(R['pos'], float); I = np.array(R['idx']).reshape(-1, 3)
U, at = np.unique(P.round(5), axis=0, return_inverse=True); at = at.ravel(); T = at[I]; e = np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]; e = np.r_[e, e[:, ::-1]]; A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(U), len(U))).tocsr(); A.data[:] = 1; d = np.maximum(np.asarray(A.sum(1)).ravel(), 1); V = U.copy()
for ex in O.get('move', []): v = {'np': np, 'x': V[:, 0], 'y': V[:, 1], 'z': V[:, 2]}; V = np.stack([np.broadcast_to(eval(q, v), len(V)) for q in ex], 1); print(n, 'moved', int((np.abs(V - U).max(1) > 1e-6).sum()))
for x0, y0, z0, x1, y1, z1, lim, times in O.get('box', []):
    m = np.all((V > [x0, y0, z0]) & (V < [x1, y1, z1]), 1)
    for _ in range(int(times)): M = (A @ V) / d[:, None]; q = m & (np.linalg.norm(M - V, axis=1) > lim); V[q] = M[q]
    print(n, 'calmed', int((np.linalg.norm(V - U, axis=1) > 1e-6).sum()), 'most', round(float(np.linalg.norm(V - U, axis=1).max()), 4))
if O.get('loose'):
    from scipy.sparse.csgraph import connected_components
    lb = connected_components(A, directed=False)[1]; keep = np.bincount(lb[T[:, 0]])[lb[T[:, 0]]] >= O['loose']; R['idx'] = I[keep].ravel().tolist(); print(n, 'loose triangles out', int((~keep).sum()))
mv = np.linalg.norm(V - U, axis=1) > 1e-6; near = mv | (np.asarray(A @ mv.astype(float)).ravel() > 0); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); N = np.zeros_like(V); [np.add.at(N, T[:, i], fn) for i in range(3)]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
nr = np.array(R['nrm'], float); k = near[at]; nr[k] = N[at[k]]; R['nrm'] = nr.round(4).tolist(); R['pos'] = V[at].round(5).tolist(); json.dump(R, open(f, 'w'))
