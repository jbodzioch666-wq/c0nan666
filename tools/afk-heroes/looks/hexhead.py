"""python hexhead.py hex.js h/hexhead.npz : the Tiefling's finished head (horns, ears, hair, bare neck, glowing eyes) out of the present Hexbinder's file, for keephead.py put: it is a mesh of its own in there, so it is told by what hangs together and ends over the breast."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
import keephead as k
R = k.load(sys.argv[1]); P, I = R['pos'], R['idx']; T = k.weld(P)[I]; n = T.max() + 1; e = np.r_[T[:, :2], T[:, 1:], T[:, [2, 0]]]; lb = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), False)[1][T[:, 0]]
lo = np.full(lb.max() + 1, 9.); np.minimum.at(lo, lb, P[I][:, :, 1].min(1)); K = lo[lb] > 1.38; print('triangles', int(K.sum()))
u = np.unique(I[K]); r_ = np.full(len(P), -1); r_[u] = np.arange(len(u)); H = {a: R[a][u] for a in ('pos', 'nrm', 'tan', 'uv', 'si', 'sw', 'free')}; H['idx'] = r_[I[K]]; D = dict(R); D['idx'] = I[~K]; X = dict(H); X['tex'] = R['tex']
ar = lambda i: (lambda p, q: np.abs(p[:, 0] * q[:, 1] - p[:, 1] * q[:, 0]).sum() / 2)(R['uv'][i[:, 1]] - R['uv'][i[:, 0]], R['uv'][i[:, 2]] - R['uv'][i[:, 0]]); print('share', ar(I[K]).round(3), ar(I[~K]).round(3))
Image.fromarray(np.concatenate([np.concatenate([k.shade(q, y, 1.55, .62, 640) for y in (0, .8, 1.57, np.pi)], 1) for q in (X, D)])).save(os.path.splitext(sys.argv[2])[0] + '.jpg', quality=92)
np.savez_compressed(sys.argv[2], **H, hosts=R['hosts'], joints=json.dumps(R['joints']), col=R['tex']['col'], tnrm=R['tex']['nrm'], tmr=R['tex'].get('mr', np.zeros((4, 4, 3), np.uint8)), teyes=R['tex']['eyes'], bpos=P, bidx=I[~K])
