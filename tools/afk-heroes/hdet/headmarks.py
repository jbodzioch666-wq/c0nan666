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
z = np.load(head); V, own, C = z['V'], z['own'], z['C']; tr = cKDTree(V); d, i = tr.query(H); h = P['horn']; rb = own[:, 0] / np.maximum(own[:, 2], 1e-4)
z0 = np.interp(np.abs(H[:, 0]), *np.array(h['over']).T) + np.interp(H[:, 1], *np.array(h['back']).T); free = (d < 0.02) & (H[:, 2] > z0) & (np.abs(H[:, 0]) > h['x'])
R['free'] = free.astype(int).tolist(); json.dump(R, open(j('_rig.json'), 'w')); print('free points', int(free.sum()), 'of', len(X))
UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3); S = 2048; E = np.zeros((S, S), np.float32); col = np.asarray(Image.open(j('_col.png')).convert('RGB')).astype(np.float32) / 255; ex = P['eyes']; near = np.zeros(len(X), bool)
for x, z_, r in ex: near |= (np.hypot(H[:, 0] - x, H[:, 2] - z_) < r * 3.5) & (H[:, 1] < -0.1)
for t in I[near[I].any(1)]:
    p = UV[t] * [S, -S] + [0, S]; x0, y0 = np.maximum(np.floor(p.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int), S - 1); xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); (ax, ay), (bx, by), (cx, cy) = p; q = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(q) < 1e-9: continue
    a = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / q; b = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / q; c = 1 - a - b; m = (a >= -.01) & (b >= -.01) & (c >= -.01); h3 = a[..., None] * H[t[0]] + b[..., None] * H[t[1]] + c[..., None] * H[t[2]]; f = np.max([np.clip((r - np.hypot(h3[..., 0] - x, h3[..., 2] - z_)) / (0.25 * r), 0, 1) for x, z_, r in ex], 0); yy, xx = (ys[m] - .5).astype(int), (xs[m] - .5).astype(int); E[yy, xx] = np.maximum(E[yy, xx], f[m])
k = np.clip((col[..., 0] / np.maximum(col[..., 2], 0.02) - P['eye'][1]) / 0.6, 0, 1) * np.clip((col[..., 1] / np.maximum(col[..., 0], 0.02) - 0.62) / 0.15, 0, 1) * np.clip((col.max(2) - P['eye'][0]) / 0.15, 0, 1); E = E * k; print('eye texels', int((E > .5).sum())); Image.fromarray((np.clip(col * E[..., None], 0, 1) * 255).astype(np.uint8)).save(j('_eyes.png'))
