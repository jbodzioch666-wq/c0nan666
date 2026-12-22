"""Depthcrawl AFK heroes: what the game must know of a head beyond its shape (art round 3; after photobake.py, before pack.py).
python headmarks.py outdir name head.npz json   json: s, d [x, y, z] (headout.py's placing: body metres = head x s + d), horn {"L", "rb", "z"}, eyes [[x, z, r] ...] (in the head's own units), eye [least brightness, red / blue]
Adds to <name>_rig.json `free`: the points a helm or a hat leaves alone (horns: hair and ears are tucked under the shell, body3d.js tuckHead), and writes
<name>_eyes.png, black but for the irises (body3d.js adds it as a faint glow, no light)."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
outd, name, head = sys.argv[1:4]; P = json.loads(sys.argv[4]); j = lambda s: os.path.join(outd, name + s); R = json.load(open(j('_rig.json'))); X = np.array(R['pos']); X = np.stack([X[:, 0], -X[:, 2], X[:, 1]], 1); H = (X - np.array(P['d'])) / P['s']
z = np.load(head); V, own, C = z['V'], z['own'], z['C']; tr = cKDTree(V); d, i = tr.query(H); h = P.get('horn'); rb = own[:, 0] / np.maximum(own[:, 2], 1e-4)
free = np.zeros(len(H), bool)
if h: z0 = np.interp(np.abs(H[:, 0]), *np.array(h['over']).T) + np.interp(H[:, 1], *np.array(h['back']).T); free = (d < 0.02) & (H[:, 2] > z0) & (np.abs(H[:, 0]) > h['x'])
q = P.get('calm')
if q:   # (the face's shading from the painted model's own even surface, not from the low mesh's facets nor the baked relief: [|x|, y most, z0, z1, share of the relief taken away]; pores from the picture stay in the colour)
    F_ = z['F']; Nh = np.zeros_like(V, dtype=np.float64); f_ = np.cross(V[F_[:, 1]] - V[F_[:, 0]], V[F_[:, 2]] - V[F_[:, 0]]); [np.add.at(Nh, F_[:, k_], f_) for k_ in range(3)]
    for _ in range(3): a_ = np.zeros_like(Nh); [np.add.at(a_, F_[:, k_], Nh[F_[:, (k_ + 1) % 3]]) for k_ in range(3)]; Nh = Nh + a_ / 3
    Nh /= np.maximum(np.linalg.norm(Nh, axis=1), 1e-12)[:, None]; sm = lambda t: (lambda t: t * t * (3 - 2 * t))(np.clip(t, 0, 1)); hair_ = (own.max(1) < 0.3) & (rb < 1.8)
    def region(H_): d_, i_ = tr.query(H_, k=8, workers=-1); hd = hair_[i_].mean(1) * ~((np.abs(H_[:, 0]) < 0.155) & (H_[:, 2] < 0.6) & (H_[:, 1] < -0.09)); return sm((q[0] - np.abs(H_[:, 0])) / 0.03) * sm((q[1] - H_[:, 1]) / 0.04) * sm((H_[:, 2] - q[2]) / 0.02) * sm((q[3] - H_[:, 2]) / 0.03) * (1 - sm(hd * 2)), Nh[i_[:, :4]].sum(1)
    kv, nh = region(H)
    if 'neck' in P:   # ([y of the neck's axis, foremost y, z0, z1]: a neck shaded as the round column it is: the shelf where solid.py's column meets the model's own neck caught the light as a line across the throat)
        yc, yf, z0, z1 = P['neck']; d_, i_ = tr.query(H, k=8, workers=-1); k2 = sm((H[:, 1] - yf) / 0.03) * sm((H[:, 2] - z0) / 0.01) * sm((z1 - H[:, 2]) / 0.02) * (((own[i_, 0] > 1.9 * own[i_, 2]) & (own[i_].max(2) > 0.12)).mean(1) > 0.5) * (d_[:, 0] < 0.01); r2 = np.stack([H[:, 0], H[:, 1] - yc, np.full(len(H), 0.0)], 1); r2 /= np.maximum(np.linalg.norm(r2, axis=1), 1e-9)[:, None]; r2[:, 2] = 0.12; nh = nh / np.maximum(np.linalg.norm(nh, axis=1), 1e-9)[:, None] * (1 - k2[:, None]) + r2 * k2[:, None]; kv = np.maximum(kv, k2); print('neck points', int((k2 > 0.5).sum()))
    nr = np.array(R['nrm']); nh = np.stack([nh[:, 0], nh[:, 2], -nh[:, 1]], 1); nh /= np.maximum(np.linalg.norm(nh, axis=1), 1e-9)[:, None]; nr = nr * (1 - kv[:, None]) + nh * kv[:, None]; nr = np.nan_to_num(nr); nr[np.linalg.norm(nr, axis=1) < 1e-6] = (0, 0, 1); nr /= np.linalg.norm(nr, axis=1)[:, None]; R['nrm'] = nr.round(5).tolist()
    UV_ = np.array(R['uv']); I_ = np.array(R['idx']).reshape(-1, 3); nm = np.asarray(Image.open(j('_nrm.png')).convert('RGB')).astype(np.float32) / 127.5 - 1; S_ = nm.shape[0]; K_ = np.zeros((S_, S_), np.float32)
    for t in I_[kv[I_].max(1) > 0.01]:
        p = UV_[t] * [S_, -S_] + [0, S_]; x0, y0 = np.maximum(np.floor(p.min(0) - 1).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0) + 1).astype(int), S_ - 1); xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); (ax, ay), (bx, by), (cx, cy) = p; g_ = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(g_) < 1e-9: continue
        a = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / g_; b = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / g_; c = 1 - a - b; e_ = -1.5 / max(abs(g_), 1) ** 0.5; m = (a >= e_) & (b >= e_) & (c >= e_); yy, xx = (ys[m] - .5).astype(int), (xs[m] - .5).astype(int); K_[yy, xx] = np.maximum(K_[yy, xx], np.clip(a[m] * kv[t[0]] + b[m] * kv[t[1]] + c[m] * kv[t[2]], 0, 1))
    K_ = K_[..., None] * q[4]; nm = nm * (1 - K_) + np.array([0, 0, 1.0]) * K_; nm /= np.maximum(np.linalg.norm(nm, axis=2, keepdims=True), 1e-6); Image.fromarray(((nm + 1) * 127.5).astype(np.uint8)).save(j('_nrm.png')); print('calm points', int((kv > 0.5).sum()))
R['free'] = free.astype(int).tolist(); json.dump(R, open(j('_rig.json'), 'w')); print('free points', int(free.sum()), 'of', len(X))
if 'eyes' not in P: sys.exit()
UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3); S = 2048; E = np.zeros((S, S), np.float32); col = np.asarray(Image.open(j('_col.png')).convert('RGB')).astype(np.float32) / 255; ex = P['eyes']; near = np.zeros(len(X), bool)
for x, z_, r in ex: near |= (np.hypot(H[:, 0] - x, H[:, 2] - z_) < r * 3.5) & (H[:, 1] < -0.1)
for t in I[near[I].any(1)]:
    p = UV[t] * [S, -S] + [0, S]; x0, y0 = np.maximum(np.floor(p.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int), S - 1); xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); (ax, ay), (bx, by), (cx, cy) = p; q = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(q) < 1e-9: continue
    a = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / q; b = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / q; c = 1 - a - b; m = (a >= -.01) & (b >= -.01) & (c >= -.01); h3 = a[..., None] * H[t[0]] + b[..., None] * H[t[1]] + c[..., None] * H[t[2]]; f = np.max([np.clip((r - np.hypot(h3[..., 0] - x, h3[..., 2] - z_)) / (0.25 * r), 0, 1) for x, z_, r in ex], 0); yy, xx = (ys[m] - .5).astype(int), (xs[m] - .5).astype(int); E[yy, xx] = np.maximum(E[yy, xx], f[m])
k = np.clip((col[..., 0] / np.maximum(col[..., 2], 0.02) - P['eye'][1]) / 0.6, 0, 1) * np.clip((col[..., 1] / np.maximum(col[..., 0], 0.02) - 0.62) / 0.15, 0, 1) * np.clip((col.max(2) - P['eye'][0]) / 0.15, 0, 1); E = E * k; print('eye texels', int((E > .5).sum())); Image.fromarray((np.clip(col * E[..., None], 0, 1) * 255).astype(np.uint8)).save(j('_eyes.png'))
