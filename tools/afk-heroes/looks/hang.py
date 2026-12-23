"""python hang.py outdir name '{"y": [0.34, 0.60], "far": [0.062, 0.085], "red": [0.42, 0.2, 0.2], "thigh": 0.3}' : after stage3 - the cloth that hangs behind the legs lower than the plates over it (its points: where the TRELLIS model is
that colour, between those heights, further than `far` from the middle of thigh and shin) rides the hips and a share of both thighs, the nearer one more: heat weights stuck it to the shins and a stride tore it. Points in one place get one weight."""
import sys, os, json
import numpy as np
from scipy.spatial import cKDTree
outd, name = sys.argv[1:3]; o = json.loads(sys.argv[3]); j = lambda s: os.path.join(outd, name + s); R = json.load(open(j('_rig.json'))); P = np.array(R['pos']); H = [h if isinstance(h, str) else h.get('host', h.get('name')) for h in R['hosts']]; J = {k: np.array(v) for k, v in R['joints'].items()}
z = np.load(j('_C.npz')); V = np.load(j('_V.npy')); V = np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1); c = z['C'][:, :3]; c = c / np.maximum(c.sum(1, keepdims=True), 1e-4); r0, g0, b0 = o['red']; red = (c[:, 0] > r0) & (c[:, 1] < g0) & (c[:, 2] > b0)
sc = red[cKDTree(V).query(P, k=9)[1]].mean(1); is_ = sc > .5; s = lambda a, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((a - lo) / (hi - lo), 0, 1))
def seg(a, b): t = np.clip(((P - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); return np.linalg.norm(P - a - t[:, None] * (b - a), axis=1)
d = np.minimum.reduce([seg(J['hip' + q], J['knee' + q]) for q in 'RL'] + [seg(J['knee' + q], J['ankle' + q]) for q in 'RL']); kz = .5 * (J['kneeR'][2] + J['kneeL'][2])
w = is_ * s(d, *o['far']) * (P[:, 1] > o['y'][0]) * (1 - s(P[:, 1], o['y'][1], o['y'][1] + .03)) * (1 - s(P[:, 2], kz + .02, kz + .05)); SI, SW = np.array(R['si']).reshape(-1, 4), np.array(R['sw'], float).reshape(-1, 4); full = SW.sum(1).max(); W = np.zeros((len(P), len(H))); np.add.at(W, (np.arange(len(P))[:, None].repeat(4, 1), SI), SW / SW.sum(1, keepdims=True))
T = np.zeros_like(W); th = o.get('thigh', .3); left = s(P[:, 0], -.12, .12); T[:, H.index('hips')] = 1 - th; T[:, H.index('hip1')] = th * left; T[:, H.index('hip-1')] = th * (1 - left)
idx = np.array(R['idx']).reshape(-1, 3); n = len(P); _, at = np.unique(P.round(5), axis=0, return_inverse=True); at = at.ravel(); e = at[np.r_[idx[:, [0, 1]], idx[:, [1, 2]], idx[:, [2, 0]]]]; m = at.max() + 1; q = np.zeros(m); np.maximum.at(q, at, w)
for _ in range(o.get('smooth', 3)): a_ = np.zeros(m); c_ = np.zeros(m); np.add.at(a_, e[:, 0], q[e[:, 1]]); np.add.at(a_, e[:, 1], q[e[:, 0]]); np.add.at(c_, e[:, 0], 1); np.add.at(c_, e[:, 1], 1); q = np.maximum(.4 * q + .6 * a_ / np.maximum(c_, 1), q * (q > .95))
w = q[at] * np.clip(sc / .3, 0, 1); w0 = w; w = w[:, None]; W = W * (1 - w) + T * w; top = np.argsort(-W, 1)[:, :4]; sw = np.take_along_axis(W, top, 1); sw /= sw.sum(1, keepdims=True); integer = all(isinstance(x, int) for x in np.array(R['sw'], dtype=object).ravel()[:40])
sw = np.round(sw * full).astype(int) if integer else sw.round(5)
if integer: sw[:, 0] += int(full) - sw.sum(1)
cut = (np.ptp(w0[idx], axis=1) > .6) & (sc[idx].min(1) < .3); R['idx'] = (idx[~cut].ravel() if not isinstance(R['idx'][0], list) else idx[~cut]).tolist(); print('seam triangles let go', int(cut.sum()))   # (what tied the cloth to greave and knee)
flat = not isinstance(R['si'][0], list); R['si'] = (top.ravel() if flat else top).tolist(); R['sw'] = (sw.ravel() if flat else sw).tolist(); json.dump(R, open(j('_rig.json'), 'w')); print('hanging points', int((w > .5).sum()), 'whole weight', full, 'integer', integer)
