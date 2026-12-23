"""python coathang.py outdir name '{"y": [0.3, 0.86], "fade": 0.06, "thigh": 0.15, "lining": 1}' : after stage3 - a long open coat over trousers and boots rides the hips and a little of the nearer thigh, not the shins it hangs by
(heat weights stuck it to them: a stride drew the cloth out and the boot came through). Which points are coat is read from the finished materials: _mask.png red or green (the main leather, its trim), with `lining` also the plum
of _col.png. (Along the skin, a little spread: x: how far out, the hands are beyond.) Run by body.sh weigh when there is a coathang_<body>.json; it needs the masks, so after `paint` run `weigh mat` once more."""
import sys, os, json
import numpy as np
from PIL import Image
outd, name = sys.argv[1:3]; o = json.loads(sys.argv[3]); j = lambda s: os.path.join(outd, name + s)
if not os.path.exists(j('_mask.png')): print(name, 'coathang: no _mask.png yet (paint first, then weigh mat)'); sys.exit()
R = json.load(open(j('_rig.json'))); P = np.array(R['pos']); H = R['hosts']; I = np.array(R['idx']).reshape(-1, 3); UV = np.array(R['uv'])
def smp(f, uv): a = np.array(Image.open(j(f)).convert('RGB'), float) / 255; s = a.shape[0]; return a[((1 - uv[:, 1]) * s).astype(int).clip(0, s - 1), (uv[:, 0] * s).astype(int).clip(0, s - 1)]
# (each triangle votes from inside: a point on the atlas's edge reads the wrong side)
B = np.array([[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4]], float); B /= B.sum(1, keepdims=True); v = np.zeros(len(I))
for b in B:
    uv = np.einsum('k,tkd->td', b, UV[I]); m = smp('_mask.png', uv); c = smp('_col.png', uv); v += (m[:, 0] > .4) | (m[:, 1] > .4) | (bool(o.get('lining')) & (c[:, 0] > 1.35 * c[:, 1]) & (c[:, 2] > 1.12 * c[:, 1]))
v /= len(B); A = np.linalg.norm(np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]), axis=1)
U, at = np.unique(P.round(5), axis=0, return_inverse=True); at = at.ravel(); T = at[I]; s_, w_ = np.zeros(len(U)), np.zeros(len(U))
for k in range(3): np.add.at(s_, T[:, k], v * A); np.add.at(w_, T[:, k], A)
q = s_ / np.maximum(w_, 1e-12)
for _ in range(3):   # (along the skin, so that a boot beside the cloth stays a boot)
    s2, w2 = q * .5, np.full(len(U), .5)
    for a, b in ((0, 1), (1, 2), (2, 0)): np.add.at(s2, T[:, a], q[T[:, b]]); np.add.at(w2, T[:, a], 1); np.add.at(s2, T[:, b], q[T[:, a]]); np.add.at(w2, T[:, b], 1)
    q = s2 / w2
sm = lambda a, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((a - lo) / (hi - lo), 0, 1))
y0, y1 = o['y']; w = (sm(q, .35, .65) * (U[:, 1] > y0) * (1 - sm(U[:, 1], y1 - o.get('fade', .06), y1)) * (np.abs(U[:, 0]) < o.get('x', .4)))[at]
SI, SW = np.array(R['si']).reshape(-1, 4), np.array(R['sw'], float).reshape(-1, 4); full = SW.sum(1).max(); W = np.zeros((len(P), len(H))); np.add.at(W, (np.arange(len(P))[:, None].repeat(4, 1), SI), SW / SW.sum(1, keepdims=True))
t_ = np.zeros_like(W); th = o.get('thigh', .15); lf = sm(P[:, 0], -.12, .12); t_[:, H.index('hips')] = 1 - th; t_[:, H.index('hip1')] = th * lf; t_[:, H.index('hip-1')] = th * (1 - lf)
W = W * (1 - w[:, None]) + t_ * w[:, None]; ix = np.argsort(-W, 1)[:, :4]; ww = np.take_along_axis(W, ix, 1); ww /= ww.sum(1, keepdims=True)
R['si'] = ix.tolist(); R['sw'] = (ww * full).round(5).tolist() if full <= 1.5 else np.round(ww * full).astype(int).tolist(); json.dump(R, open(j('_rig.json'), 'w')); print(name, 'coat on the hips', int((w > .5).sum()), 'points')
