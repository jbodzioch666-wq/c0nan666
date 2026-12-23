"""python finger.py outdir name '[["L", [tip x, y, z], [knuckle x, y, z], [dx, dy, dz], radius], ...]' : one finger turned a little about its knuckle, after stage3 (metres; the tip goes by d, the knuckle not at all).
For a hand whose five fingers are plain to see but which handcheck.js reads as one ("the fingers point every way": the index's line runs off into the thumb's web). `find L|R` in place of the json: tries small turns of the index until every start is read as five."""
import sys, os, json, subprocess, itertools, shutil
import numpy as np
outd, name, what = sys.argv[1:4]; p = os.path.join(outd, name + '_rig.json'); R = json.load(open(p)); P0 = np.array(R['pos'], float).reshape(-1, 3); flat = not isinstance(R['pos'][0], list)
def turn(P, tip, kn, d, r):
    tip, kn, d = [np.array(v, float) for v in (tip, kn, d)]; ax = tip - kn; L = np.linalg.norm(ax); u = (P - kn) @ ax / L ** 2; far = np.linalg.norm(P - kn - np.clip(u, 0, 1.1)[:, None] * ax, axis=1); s = np.clip(u, 0, 1); w = s * np.clip((r * 1.5 - far) / (r * .5), 0, 1); w[(u < 0) | (u > 1.35)] = 0
    return P + w[:, None] * d
def write(P, q): R['pos'] = P.round(5).ravel().tolist() if flat else P.round(5).tolist(); json.dump(R, open(q, 'w'))
if what == 'find':
    s = sys.argv[4]; tip, kn = json.loads(sys.argv[5]); r = float(sys.argv[6]) if len(sys.argv) > 6 else .016; sg = -1 if s == 'R' else 1; best = []
    for d in sorted(itertools.product((0, .006, .012, .018), (-.006, 0, .006), (-.006, 0, .006, .012, .018)), key=lambda v: np.linalg.norm(v)):
        d = [d[0] * sg, d[1], d[2]]; write(turn(P0, tip, kn, d, r), os.path.join(outd, name + '~' + s + '_rig.json')); o = subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'handcheck.js'), outd, name + '~' + s], capture_output=True, text=True).stdout.splitlines()
        n = sum(l.startswith('-1 false' if s == 'R' else '1 false') and l.split()[3] == 'true' for l in o); best.append((n, d)); print(n, d, flush=True) if n else None
        if n == 3: break
    os.remove(os.path.join(outd, name + '~' + s + '_rig.json')); print('best', max(best, key=lambda b: b[0]))
else:
    P = P0
    for s, tip, kn, d, r in json.loads(what): P = turn(P, tip, kn, d, r); print(name, s, 'finger points moved', int((np.abs(P - P0).max(1) > 1e-6).sum()), 'most', np.abs(P - P0).max().round(4))
    write(P, p)
