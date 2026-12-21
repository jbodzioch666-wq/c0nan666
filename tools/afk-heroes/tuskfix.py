"""Depthcrawl AFK heroes: a Half-Orc's tusks kept small. TRELLIS made the photo's short lower tusks (rising over the lip) into ivory
spikes standing 5-6 cm out in front of the mouth, pointing forward and down: close up they read as long fangs. The tusk points
(beside the mouth, in front of the lips) are pressed back toward the face, keeping `keep` of how far they stood out: a short nub
at each corner of the mouth. After texfix (it rewrites <name>_rig.json from <name>_rig_orig.json: run this after every texfix),
before pack.py.
python tuskfix.py outdir name [--y0 1.485] [--y1 1.55] [--x0 0.02] [--x1 0.07] [--keep 0.3] [--grow 0.05] [--zf Z] [--dry]
The face's front (zf) is the median depth of the lips (|x| < x0, y0 < y < y1, within 2.5 cm of the front-most point); points in the two boxes
(x0 < |x| < x1) more than 5 mm in front of zf, and the points joined to them by edges that also stand 5 mm out (down to grow
under y0: the tips), are moved to zf + keep (z - zf), their normals left. Works on <name>_rig.json in
place (the rig as it was kept as <name>_rig_tusk.json; re-runnable: a rig it wrote is marked, and it starts again from the
kept copy; after a texfix rerun it starts from texfix's new rig)."""
import os, json, argparse
import numpy as np
ap = argparse.ArgumentParser(); ap.add_argument('outd'); ap.add_argument('name')
ap.add_argument('--y0', type=float, default=1.485); ap.add_argument('--y1', type=float, default=1.55)
ap.add_argument('--x0', type=float, default=0.02); ap.add_argument('--x1', type=float, default=0.07)
ap.add_argument('--keep', type=float, default=0.3); ap.add_argument('--grow', type=float, default=0.05); ap.add_argument('--zf', type=float, default=None, help='the face front (m) given: the whole muzzle in the box pressed back (orcwork: 0.14 with --x0 0)'); ap.add_argument('--dry', action='store_true')
a = ap.parse_args()
rp = os.path.join(a.outd, a.name + '_rig.json'); src = os.path.join(a.outd, a.name + '_rig_tusk.json')
cur = json.load(open(rp))
# (a rig this wrote carries 'tuskfix': start again from the copy kept before it; texfix's rewrite has no mark and is the new start)
if cur.get('tuskfix') and os.path.exists(src): R = json.load(open(src))
else: R = cur; json.dump(cur, open(src, 'w'))
P = np.array(R['pos'])
band = (P[:, 1] > a.y0) & (P[:, 1] < a.y1)
if a.zf is not None: zf = a.zf; lips = np.zeros(len(P), bool)   # (given: a whole muzzle stood out, lips and all)
else:
    mid = band & (np.abs(P[:, 0]) < a.x0); lips = mid & (P[:, 2] > P[mid, 2].max() - 0.025)   # (the lips' front skin, not the back of the head)
    zf = float(np.median(P[lips, 2]))
seed = band & (np.abs(P[:, 0]) >= a.x0) & (np.abs(P[:, 0]) < a.x1) & (P[:, 2] > zf + 0.005)
# (the tusks point forward and down: their tips hang below the box - grown from it through the mesh's edges, to points that still
# stand in front of the face, down to `grow` under y0)
I = np.array(R['idx']).reshape(-1, 3); adj = [[] for _ in range(len(P))]
for t in I:
    for i in range(3): adj[t[i]] += [t[(i + 1) % 3], t[(i + 2) % 3]]
tusk = seed.copy(); fr = list(np.where(seed)[0])
while fr:
    v = fr.pop()
    for u in adj[v]:
        if not tusk[u] and P[u, 2] > zf + 0.005 and P[u, 1] > a.y0 - a.grow and P[u, 1] < a.y1 and abs(P[u, 0]) < a.x1 + 0.01: tusk[u] = True; fr.append(u)
print('face front z', round(zf, 3), 'from', int(lips.sum()), 'lip points; seed points', int(seed.sum()), 'tusk points', int(tusk.sum()), 'stood out up to', round(float((P[tusk, 2] - zf).max()) if tusk.any() else 0, 3))
P[tusk, 2] = zf + a.keep * (P[tusk, 2] - zf)
R['pos'] = [[round(float(v), 5) for v in p] for p in P]; R['tuskfix'] = True
if not a.dry: json.dump(R, open(rp, 'w'))
