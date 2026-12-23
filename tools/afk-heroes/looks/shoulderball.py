"""Depthcrawl AFK heroes: a ball of cloth in each shoulder joint, unseen while the arm hangs, that closes the gap under a stiff shoulder plate when it goes up (the model has no cloth under the plates).
python shoulderball.py outdir name 'json'   (after keephead.py put, before pack.py)   json: r radius (m), in: how far toward the middle of the joint, up, at [x, y, z]: from the triangle of the cloth nearest here the ball has its colour"""
import sys, os, json, numpy as np
f = os.path.join(sys.argv[1], sys.argv[2] + '_rig.json'); O = json.loads(sys.argv[3]); R = json.load(open(f)); sh = {k: np.array(R[k]).shape for k in ('pos', 'nrm', 'uv', 'idx', 'si', 'sw')}; P = np.array(R['pos'], float).reshape(-1, 3); N = np.array(R['nrm'], float).reshape(-1, 3); U = np.array(R['uv'], float).reshape(-1, 2); I = np.array(R['idx']).reshape(-1, 3); n = len(P); SI = np.array(R['si']).reshape(n, -1); SW = np.array(R['sw'], float).reshape(n, -1)
c = P[I].mean(1); A = U[I]; e1, e2 = A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]; ar = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]); d = np.linalg.norm(c - np.array(O['at']), axis=1); q = np.where(d < .05)[0]; t = q[np.argmax(ar[q])]; T = A[t]; extra = {k: np.array(v) for k, v in R.items() if isinstance(v, list) and len(np.ravel(v)) == n and k not in sh}
for s, j in ((-1, 'shR'), (1, 'shL')):
    J = np.array(R['joints'][j]); J = J + [-s * O.get('in', .01), O.get('up', 0), 0]; na, nb = 14, 9; v = []; uv = []
    for b in range(nb):
        for a in range(na + 1):
            p, h = np.pi * b / (nb - 1), 2 * np.pi * a / na; e = np.array([np.sin(p) * np.cos(h), np.cos(p), np.sin(p) * np.sin(h)]); v.append(e); k = np.array([.34 + .25 * e[0], .33 + .2 * e[1]]); uv.append(T[0] * (1 - k.sum()) + T[1] * k[0] + T[2] * k[1])
    v = np.array(v); m = len(P); W = na + 1; tr = [(m + b * W + a, m + b * W + a + 1, m + (b + 1) * W + a) for b in range(nb - 1) for a in range(na)] + [(m + b * W + a + 1, m + (b + 1) * W + a + 1, m + (b + 1) * W + a) for b in range(nb - 1) for a in range(na)]
    p = J + v * O['r'] * np.array(O.get('shape', [1, 1, 1])); tr = np.array(tr); g = np.cross(p[tr[:, 1] - m] - p[tr[:, 0] - m], p[tr[:, 2] - m] - p[tr[:, 0] - m]); tr = tr[np.linalg.norm(g, axis=1) > 1e-9]; g = np.cross(p[tr[:, 1] - m] - p[tr[:, 0] - m], p[tr[:, 2] - m] - p[tr[:, 0] - m]); k = (g * (p[tr[:, 0] - m] - J)).sum(1) < 0; tr[k] = tr[k][:, ::-1]
    P = np.r_[P, p]; N = np.r_[N, v]; U = np.r_[U, uv]; I = np.r_[I, tr]; x = np.zeros((len(v), SI.shape[1]), int); x[:, 0] = R['hosts'].index('torsoIn'); y = np.zeros((len(v), SW.shape[1])); y[:, 0] = 1; SI = np.r_[SI, x]; SW = np.r_[SW, y]
z = len(P) - n
if 'tan' in R: tn = np.array(R['tan']); R['tan'] = np.r_[tn.reshape(-1, 4), np.tile([1., 0, 0, 1], (z, 1))].reshape((-1, 4) if tn.ndim > 1 else -1).tolist()
for k, v in extra.items(): R[k] = np.r_[np.ravel(v), np.zeros(z, np.ravel(v).dtype)].tolist()
for k, v in (('pos', P), ('nrm', N), ('uv', U), ('idx', I), ('si', SI), ('sw', SW)): R[k] = (v.ravel() if len(sh[k]) == 1 else v).tolist()
json.dump(R, open(f, 'w')); print('shoulder balls', z, 'points')
