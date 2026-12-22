"""Depthcrawl AFK heroes: the back of one head model behind the front of another (art round 3, the Tiefling: TRELLIS from the three-quarter picture made his face,
ears and horns, from the back picture his bun and hanging hair).
python headgraft.py front.npz back.glb out.npz json     front.npz: headpaint.py's (bent to its pictures); json: s, d [x, y, z] (the back model, height 1, scaled and moved), cut y (behind it the
back model's hair), over (how far the two overlap), top z (over it nothing changes: the horns), hair [greatest brightness, greatest red / blue] (what of the back model is hair)."""
import sys, os, json
import numpy as np
H_ = os.path.dirname(os.path.abspath(__file__)); src = open(os.path.join(H_, 'headpaint.py')).read(); fr, bk, out, P = sys.argv[1], sys.argv[2], sys.argv[3], json.loads(sys.argv[4])
g = {'np': np, 'os': os}; exec('import json, struct\n' + src[src.index('def glb'):src.index("if P['glb']")], g); A = np.load(fr); Va, Fa, Ca = A['V'].astype(float), A['F'], A['own']; Vb, Cb, Fb = g['glb'](bk, P.get('yaw', 0)); Vb[:, 2] -= Vb[:, 2].min(); Vb = Vb * P['s'] + np.array(P['d'])
def comps(F, n): from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; e = np.r_[F[:, :2], F[:, 1:]]; return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), False)[1]
def take(V, C, F, keep, least): F = F[keep[F].all(1)]; l = comps(F, len(V)); c = np.bincount(l[F[:, 0]], minlength=l.max() + 1); F = F[c[l[F[:, 0]]] > least]; u = np.unique(F); r = np.full(len(V), -1); r[u] = np.arange(len(u)); return V[u], C[u], r[F], u
rb = Cb[:, 0] / np.maximum(Cb[:, 2], 1e-4); hair = (Cb.max(1) < P['hair'][0]) & (rb < P['hair'][1]); lo = P.get('low', 0)
ka = ~((Va[:, 1] > P['cut'] + P['over']) & (Va[:, 2] < P['top'])); kb = (Vb[:, 1] > P['cut']) & hair & (Vb[:, 2] < P['top'] + 0.03) & (Vb[:, 2] > lo)
Va, Ca, Fa, ua = take(Va, Ca, Fa, ka, 3000); Vb, Cb, Fb, _ = take(Vb, Cb, Fb, kb, 400); print('front', len(Va), 'back', len(Vb)); np.savez(out, V=np.r_[Va, Vb].astype(np.float32), C=np.r_[Ca, Cb].astype(np.float32), F=np.r_[Fa, Fb + len(Va)], back=np.r_[np.zeros(len(Va)), np.ones(len(Vb))].astype(np.float32))
