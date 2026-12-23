"""Depthcrawl AFK heroes: a part of its own (a baked gear piece: gear.py's _lo.json and maps, finished) joined to a kept head (keephead.py cut), so that body.sh lays its texels in the atlas and packs it with the body; it hangs on one bone.
python headplus.py head.npz out.npz gdir/piece '{"rot": [["Y", 20], ...] degrees one after another, "scale": k, "at": [x, y, z], "bone": "torsoIn", "dense": 0.8 texels a metre against the head's, "tone": 1, "drop": expression of x y z (the piece's own frame): triangles left out}'"""
import sys, json
import numpy as np
from PIL import Image
H = dict(np.load(sys.argv[1])); g = sys.argv[3]; O = json.loads(sys.argv[4]); R = json.load(open(g + '_lo.json')); P, N, U, I = np.array(R['pos'], float), np.array(R['nrm'], float), np.array(R['uv'], float), np.array(R['idx']).reshape(-1, 3)
P -= (P.min(0) + P.max(0)) / 2
if O.get('drop'): v = P[I].mean(1); I = I[~eval(O['drop'], {'np': np, 'x': v[:, 0], 'y': v[:, 1], 'z': v[:, 2]})]; u = np.unique(I); m = np.zeros(len(P), int); m[u] = np.arange(len(u)); P, N, U, I = P[u], N[u], U[u], m[I]
M = np.eye(3)
for ax, dg in O.get('rot', []): c, s = np.cos(np.radians(dg)), np.sin(np.radians(dg)); i = 'XYZ'.index(ax); j, k = (i + 1) % 3, (i + 2) % 3; m = np.eye(3); m[j, j] = m[k, k] = c; m[j, k], m[k, j] = -s, s; M = m @ M
P = P @ M.T * O.get('scale', 1) + O['at']; N = N @ M.T; N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
e1, e2 = P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]; d1, d2 = U[I[:, 1]] - U[I[:, 0]], U[I[:, 2]] - U[I[:, 0]]; dt = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; dt = np.where(np.abs(dt) < 1e-12, 1e-12, dt)[:, None]; tn, bn = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / dt, (e2 * d1[:, :1] - e1 * d2[:, :1]) / dt
T, B = np.zeros_like(P), np.zeros_like(P); [(np.add.at(T, I[:, q], tn), np.add.at(B, I[:, q], bn)) for q in range(3)]; T -= N * (T * N).sum(1)[:, None]; T /= np.maximum(np.linalg.norm(T, axis=1), 1e-9)[:, None]; sg = np.sign((np.cross(N, T) * B).sum(1) + 1e-9)
ar3 = lambda X, F: np.linalg.norm(np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]]), axis=1).sum(); ar2 = lambda X, F: (lambda a, b: np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum())(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]])
k = min(1.0, O.get('dense', .8) * np.sqrt(ar2(H['uv'], H['idx']) / ar3(H['pos'], H['idx']) * ar3(P, I) / ar2(U, I))); S = 2048
def canvas(a, f, tone=1):
    s = S if a.shape[0] >= 2048 else a.shape[0] if a.shape[0] > 8 else 1024; C = np.zeros((2 * s, 2 * s, 3), np.uint8); C[...] = (255, 185, 0) if a.shape[0] <= 8 else (0, 0, 0)
    if a.shape[0] > 8: C[s:, :s] = np.asarray(Image.fromarray(a).resize((s, s), Image.LANCZOS))   # (the head: below left, v 0 .. 0.5)
    n = int(round(s * k)); im = np.asarray(Image.open(f).convert('RGB').resize((n, n), Image.LANCZOS)).astype(float); C[s - n:s, s:s + n] = np.clip(im * tone, 0, 255); return C
out = dict(H); out['col'] = canvas(H['col'], g + '_col.png', O.get('tone', 1)); out['tnrm'] = canvas(H['tnrm'], g + '_nrm.png'); out['tmr'] = canvas(H['tmr'], g + '_mr.png'); q = out['tmr'].shape[0] // 2; out['tmr'][:q, q:, 2] = 0; out['tmr'][:q, q:, 0] = 255   # (bone is no metal)
kk = int(round(S * k)) / S; uv = np.r_[H['uv'] * .5, U * .5 * kk + [.5, .5]]; n0 = len(H['pos']); b = [str(x) for x in H['hosts']].index(O.get('bone', 'torsoIn')); n = len(P)
for a, x in (('pos', P), ('nrm', N), ('tan', np.c_[T, sg]), ('si', np.tile([b, 0, 0, 0], (n, 1))), ('sw', np.tile([1., 0, 0, 0], (n, 1))), ('free', np.zeros(n, int))): out[a] = np.r_[H[a], x]
out['uv'] = uv; out['idx'] = np.r_[H['idx'], I + n0]; np.savez_compressed(sys.argv[2], **out); print('part', n, 'points', len(I), 'triangles, box', P.min(0).round(3), P.max(0).round(3), 'texels x', round(k, 2))
