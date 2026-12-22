"""Depthcrawl AFK heroes: a painted head (headpaint.py) trimmed at the neck, scaled and set on a body's place, as a .glb for bust.py ("at": {"s": 1, "d": [its own middle]}, printed).
python headout.py head.npz out.glb json     json: s (metres a head unit), chin [z in the head, z on the body], lobe [y, y] (the ear lobe, fore and aft), x (added), neck [x, y, r] (under z0 only the
neck's column stays, and hair), z0, z1 (nothing under), hair [brightness, red / blue], cloth (a point as pale as this all over is the shirt: gone)
Prints the mean skin colour too (Lab at its own lightness), for the body's hands."""
import sys, os, json, struct
import numpy as np
H_ = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H_); from lab import lab, l2s
z = np.load(sys.argv[1]); P = json.loads(sys.argv[3]); V, C, F, own = z['V'].astype(float), z['C'].astype(float), z['F'], z['own']; rb = own[:, 0] / np.maximum(own[:, 2], 1e-4); hair = (own.max(1) < P['hair'][0]) & (rb < P['hair'][1])
nx, ny, nr = P['neck']; keep = (V[:, 2] > P['z0']) | (hair & (V[:, 2] > P.get('zh', 0))) | ((np.hypot(V[:, 0] - nx, V[:, 1] - ny) < nr) & (V[:, 2] > P['z1'])); keep |= (V[:, 1] < -0.05) & (np.abs(V[:, 0]) < 0.15)   # (the chin and a beard hang under z0, before the neck: cut there they were open underneath, and the lit inside of the far side showed as a bright line)
keep &= ~((own.min(1) > P['cloth']) & (V[:, 2] < P['z0'] + 0.03))
F = F[keep[F].all(1)]
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
e = np.r_[F[:, :2], F[:, 1:]]; l = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V), len(V))), False)[1]; c = np.bincount(l[F[:, 0]], minlength=l.max() + 1); F = F[c[l[F[:, 0]]] > P.get('least', 500)]; u = np.unique(F); r = np.full(len(V), -1); r[u] = np.arange(len(u)); F = r[F]
X = V[u] * P['s'] + np.array([P.get('x', 0), P['lobe'][1] - P['lobe'][0] * P['s'], P['chin'][1] - P['chin'][0] * P['s']]); col = np.clip(C[u], 0, 1)
sk = (V[:, 1] < -0.02) & (V[:, 2] > P['chin'][0] + 0.02) & (V[:, 2] < P['chin'][0] + 0.25) & (rb > 2.2) & (np.abs(V[:, 0]) > 0.06); L = lab(l2s(C[sk])); print('skin Lab', np.median(L, 0).round(1), 'spread', L[:, 0].std().round(1))
pos = np.stack([X[:, 0], X[:, 2], -X[:, 1]], 1).astype(np.float32); cc = np.c_[col, np.ones(len(col))].astype(np.float32); ix = F.astype(np.uint32).ravel(); b = [pos.tobytes(), cc.tobytes(), ix.tobytes()]; o = [0, len(b[0]), len(b[0]) + len(b[1])]; J = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0}], 'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'COLOR_0': 1}, 'indices': 2}]}],
     'buffers': [{'byteLength': sum(map(len, b))}], 'bufferViews': [{'buffer': 0, 'byteOffset': o[i], 'byteLength': len(b[i])} for i in range(3)], 'accessors': [{'bufferView': 0, 'componentType': 5126, 'count': len(pos), 'type': 'VEC3', 'min': pos.min(0).tolist(), 'max': pos.max(0).tolist()}, {'bufferView': 1, 'componentType': 5126, 'count': len(pos), 'type': 'VEC4'}, {'bufferView': 2, 'componentType': 5125, 'count': len(ix), 'type': 'SCALAR'}]}
j = json.dumps(J).encode(); j += b' ' * (-len(j) % 4); d = b''.join(b); open(sys.argv[2], 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(d)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(d), 0x004E4942) + d)
m = (X.min(0) + X.max(0)) / 2; print('points', len(X), 'triangles', len(F), 'box', X.min(0).round(3), X.max(0).round(3)); print('AT ' + json.dumps({'s': 1, 'd': m.round(5).tolist()}))
