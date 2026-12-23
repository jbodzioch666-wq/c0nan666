"""Depthcrawl AFK: the Stalker's cloak out of two painted models (paintglb.py): the mantle with the cloth and the raised hood from the user's own cloak, the lowered hood from FLUX's picture
of that hood thrown back. python cloakart.py cut cloak_p.glb hoodb_p.glb outdir   -> <outdir>/stalker_{cloak,hood_up,hood_down}_hi.npz for low.py (Blender's frame, metres, the origin at the neck joint)
  another class's or shape's own (looks/stalker.sh): a fifth argument, its prefix (stalker), a sixth, json: {S, O, y [mantle from, to], line (hood over it), hS, hO (the lowered hood's), hx (the raised hood no wider than this near its foot), bk (how much further out the lowered hood's own cloth begins behind, below), el [half width, y, height] (its outline from behind, below y), all 1 (a cloak of one cloth: all between those heights is the stiff mantle)}
python cloakart.py pack outdir name "description" [col] [nrm] [hem, m from the neck: a cloak of one cloth cut there in front; -9: not cut, its normals mended only]   -> afk/art/heroes/<name>.js: packgear.py's file with `w`, how stiff each point is (255 the leather mantle .. 0 the loose cloth)."""
import sys, os, json, base64, subprocess
import numpy as np
from scipy.spatial import cKDTree
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def hemmed(p, y0, wide=1.75):
    """(pack's `hem`: a cloak of one cloth has no edge where its mantle ends before the chest, and the cloth drawn open behind the arms tore it to rags: cut there along the height y0, the two sides parted; behind it stays one)"""
    R = json.load(open(p + '_lo.json')); K = ('pos', 'nrm', 'uv'); A = {k: [list(q) for q in R[k]] for k in K}; ix = np.array(R['idx']).reshape(-1, 3); P = np.array(R['pos']); fr = np.abs(np.arctan2(P[:, 0], P[:, 2] - 0.02)) < wide; out = []; new = {}
    def mid(i, j, up):
        q = (min(i, j), max(i, j), up)
        if q not in new:
            t = (y0 - P[i, 1]) / (P[j, 1] - P[i, 1]); new[q] = len(A['pos'])
            for k in K: v = (1 - t) * np.array(A[k][i]) + t * np.array(A[k][j]); v = v / (np.linalg.norm(v) or 1) if k == 'nrm' else v; A[k].append(v.tolist())
            A['pos'][-1][1] = y0 + (1e-5 if up else -1e-5)
        return new[q]
    for t in ix:
        up = P[t, 1] > y0
        if up.all() or not up.any() or not fr[t].any(): out.append(list(t)); continue
        for side in (True, False):
            poly = []
            for m in range(3):
                i, j = t[m], t[(m + 1) % 3]
                if up[m] == side: poly.append(int(i))
                if up[m] != up[(m + 1) % 3]: poly.append(mid(i, j, side))
            out += [[poly[0], poly[m], poly[m + 1]] for m in range(1, len(poly) - 1)]
    R.update({k: A[k] for k in K}); R['idx'] = [int(i) for t in out for i in t]; json.dump(R, open(p + '_lo.json', 'w')); print('hem cut at', y0, 'points', len(P), len(A['pos']))
def mended(p):
    """(pack with a `hem`, -9 for none: thin cloth made small shares a point between its outside and its inside, or over a sharp fold: a corner whose normal stands off its own face takes a point of its own with that face's, or it drew as a dark notch)"""
    R = json.load(open(p + '_lo.json')); K = [k for k in ('pos', 'nrm', 'uv', 'tan') if k in R]; A = {k: [list(q) for q in R[k]] for k in K}; I = np.array(R['idx']).reshape(-1, 3); P, N = np.array(R['pos']), np.array(R['nrm']); f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); a = np.linalg.norm(f, axis=1); f /= np.maximum(a, 1e-12)[:, None]
    _, g = np.unique(P.round(5), axis=0, return_inverse=True); g = g.ravel(); of = [[] for _ in range(g.max() + 1)]; n0 = len(P); new = {}
    for t, tri in enumerate(I):
        for v in tri: of[g[v]].append(t)
    d = (N[I] * f[:, None]).sum(2); J = I.copy()
    for t, c in zip(*np.nonzero((d < .45) & (a[:, None] > 1e-9))):
        near = [q for q in of[g[I[t, c]]] if f[q] @ f[t] > .6]; n = (f[near] * a[near][:, None]).sum(0); n /= np.linalg.norm(n) or 1; key = (int(I[t, c]),) + tuple((n * 8).round().astype(int))
        if key not in new:
            new[key] = len(A['pos'])
            for k in K: A[k].append(n.tolist() if k == 'nrm' else list(R[k][I[t, c]]))
        J[t, c] = new[key]
    R.update(A); R['idx'] = J.ravel().tolist(); json.dump(R, open(p + '_lo.json', 'w')); print('corners mended', len(new), 'of', n0)
if sys.argv[1] == 'cut':
    PRE = sys.argv[5] if len(sys.argv) > 5 else 'stalker'; OP = json.loads(sys.argv[6]) if len(sys.argv) > 6 else {}
    from paintglb import read, srgb
    def load(f): _, V, C, F, _ = read(f); V = V - (V.min(0) + V.max(0)) / 2; return V / np.ptp(V[:, 1]), C[:, :3], F
    def seen(V, F, cell=0.0022, n=70):
        i = np.arange(n) + .5; ph = np.arccos(1 - 2 * i / n); th = np.pi * (1 + 5 ** .5) * i; D = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1); T = V[F]; pts = np.concatenate([V, T.mean(1), (T[:, 0] + T[:, 1]) / 2, (T[:, 1] + T[:, 2]) / 2, (T[:, 0] + T[:, 2]) / 2]).astype(np.float32); vis = np.zeros(len(V), int)
        for d in D: u = np.cross([0, 1.0, 0] if abs(d[1]) < .9 else [1.0, 0, 0], d); u /= np.linalg.norm(u); v = np.cross(d, u); a, b, c = pts @ u, pts @ v, pts @ d; W = int(np.ptp(a) / cell) + 2; zb = np.full(W * (int(np.ptp(b) / cell) + 2), -9., np.float32); ix = ((b - b.min()) / cell).astype(int) * W + ((a - a.min()) / cell).astype(int); np.maximum.at(zb, ix, c); vis += V @ d > zb[ix[:len(V)]] - 0.004
        k = vis > 1; e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
        for _ in range(3): k[e[k[e].any(1)].ravel()] = True
        return k
    def cut(V, C, F, k, *r): f = F[k[F].all(1)]; u, i = np.unique(f, return_inverse=True); return (V[u], C[u], i.reshape(-1, 3)) + tuple(q[u] for q in r)
    def big(V, C, F, *r):
        from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
        lb = connected_components(coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(len(V),) * 2), False)[1]; s = np.bincount(lb); return cut(V, C, F, s[lb] > 0.01 * s.max(), *r)
    def out(name, V, C, F, w, s, o): P = (V - o) * s; np.savez(os.path.join(sys.argv[4], name + '_hi.npz'), n=1, V0=np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).astype(np.float32), F0=F.astype(np.int32), C0=C.astype(np.float32), w=w.astype(np.float32)); print(name, len(V), 'faces', len(F), 'box', P.min(0).round(3), P.max(0).round(3))
    V, C, F = load(sys.argv[2]); s = srgb(C); green = s[:, 1] > s[:, 0] * 0.96; e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); g = green.astype(float); cnt = np.bincount(e.ravel(), minlength=len(V))
    for _ in range(25): a = np.zeros(len(V)); np.add.at(a, e[:, 0], g[e[:, 1]]); np.add.at(a, e[:, 1], g[e[:, 0]]); g = .5 * g + .5 * a / np.maximum(cnt, 1)
    lea = ((g < 0.5) | bool(OP.get('all'))) & (V[:, 1] > OP.get('y', [0.13, 0.312])[0]) & (V[:, 1] < OP.get('y', [0.13, 0.312])[1]); line = OP.get('line', 0.292) + 0.0 * V[:, 0]; hood = ~lea & (V[:, 1] > line); hood &= ~((np.abs(V[:, 0]) > OP.get('hx', 9)) & (V[:, 1] < line + 0.03)); k = seen(V, F); w = np.where(lea, 1.0, 0.96 * smooth(V[:, 1], 0.2, 0.25)); S, O = OP.get('S', 1.41), np.array(OP.get('O', [0, 0.262, -0.008]))
    out(PRE + '_cloak', *big(*cut(V, C, F, k & ~(~lea & (V[:, 1] > line + 0.012)), w)), S, O); out(PRE + '_hood_up', *big(*cut(V, C, F, hood, np.ones(len(V)))), S, O)
    V, C, F = load(sys.argv[3]); x, y, z = V.T; yc = np.interp(z, [-.15, -.12, -.10, -.08, -.05, 0, .05, .1, .2], [.06, .2, .28, .33, .358, .388, .378, .35, .37]); bk = np.interp(y, [.0, .05, .2, .35], [-.109, -.107, -.1, -.088]) - OP.get('bk', 0) * np.clip((0.27 - y) / 0.12, 0, 1); k = ((y > yc) & (z > -0.1)) | ((z < bk - 0.012) & (y > 0.03)); k &= ~((np.abs(x) > .19) & (z > -.02) & (y < .37)); el = OP.get('el'); k &= ((y > el[1]) | ((x / el[0]) ** 2 + ((y - el[1]) / el[2]) ** 2 < 1)) if el else True; out(PRE + '_hood_down', *big(*cut(V, C, F, k, np.ones(len(V)))), OP.get('hS', 0.7), np.array(OP.get('hO', [0, 0.40, 0.035])))
else:
    outd, name, desc = sys.argv[2:5]; col, nrm = (sys.argv[5:7] + ['1024', '1024'])[:2]; hem = float(sys.argv[7]) if len(sys.argv) > 7 else None; hem is not None and (hemmed(os.path.join(outd, name), hem), mended(os.path.join(outd, name)))
    subprocess.check_call([sys.executable, os.path.join(H, '..', 'packgear.py'), outd, name, desc, '--col', col, '--nrm', nrm]); f = os.path.join(H, '..', '..', '..', 'afk', 'art', 'heroes', name + '.js'); R = json.load(open(os.path.join(outd, name + '_lo.json'))); P = np.array(R['pos']); Z = np.load(os.path.join(outd, name + '_hi.npz')); Q = np.stack([Z['V0'][:, 0], Z['V0'][:, 2], -Z['V0'][:, 1]], 1); w = Z['w'][cKDTree(Q).query(P, k=4)[1]]; w = np.round(255 * np.where(np.median(w, 1) > 0.98, 1.0, np.minimum(w.mean(1), 0.96))).astype(np.uint8)   # (255: leather; cloth never over 245)
    if hem is not None and hem > -5: fr = np.abs(np.arctan2(P[:, 0], P[:, 2] - 0.02)) < 1.75; w = np.where(fr & (P[:, 1] > hem), 255, np.where(fr, np.minimum(w, 245), w)).astype(np.uint8)
    s = open(f).read(); a = '"tex":'; assert s.count(a) == 1; s = s.replace(a, '"w":"%s",' % base64.b64encode(w.tobytes()).decode() + a); open(f, 'w', newline='\n').write(s); print('stiff', round(float((w > 200).mean()), 2), os.path.getsize(f))
