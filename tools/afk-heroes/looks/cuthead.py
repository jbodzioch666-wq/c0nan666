"""python cuthead.py body.js head.npz '{"low": [[z, y], ...]}' : keephead.py's `cut` for a head that is a piece of its own in the body file (joined on by bust.py): the connected piece the highest point belongs to, kept exactly; `low` (the file's frame, z the
front): what of it lies under this line goes (the closed underside of the bust). The same npz for keephead.py put; head.jpg beside it."""
import sys, os, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from keephead import load, shade, weld
from PIL import Image
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
R = load(sys.argv[1]); O = json.loads(sys.argv[3]) if len(sys.argv) > 3 else {}; P, I = R['pos'], R['idx']; at = weld(P); T = at[I]; e = np.r_[T[:, [0, 1]], T[:, [1, 2]]]; n = at.max() + 1; lb = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), False)[1][T[:, 0]]
K = lb == lb[P[I].mean(1)[:, 1].argmax()]; F = K.copy()
if 'low' in O: c = P[I].mean(1); f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); f /= np.maximum(np.linalg.norm(f, axis=1), 1e-12)[:, None]; q = np.array(O['low']); K &= c[:, 1] > np.interp(c[:, 2], q[:, 0], q[:, 1])
u = np.unique(I[K]); r = np.full(len(P), -1); r[u] = np.arange(len(u)); H = {k: R[k][u] for k in ('pos', 'nrm', 'tan', 'uv', 'si', 'sw', 'free')}; H['idx'] = r[I[K]]; D = {**R, 'idx': I[~F]}
Image.fromarray(np.concatenate([shade({**H, 'tex': R['tex']}, y, 1.62, .6, 700) for y in (0, .7, 1.57, np.pi)], 1)).save(os.path.splitext(sys.argv[2])[0] + '.jpg', quality=90); print('head', len(H['idx']), 'of', int(F.sum()), H['pos'].min(0).round(3), H['pos'].max(0).round(3))
np.savez_compressed(sys.argv[2], **H, hosts=R['hosts'], joints=json.dumps(R['joints']), col=R['tex']['col'], tnrm=R['tex']['nrm'], tmr=R['tex'].get('mr', np.zeros((4, 4, 3), np.uint8)), bpos=P, bidx=I[~F])
