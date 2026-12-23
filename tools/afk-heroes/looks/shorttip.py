"""python shorttip.py outdir name '[[side, x, y, z, long, by], ...]' : after stage3 - a fingertip (its end at x y z, metres) drawn in: the last `long` m of the finger pressed by the share `by`. hands3d.js follows a hand 0.28 m along
the skin from the wrist: the points of a longer finger's tip stay with the palm and a closed fist shows them as a spike. Check: node hdbg.js (work folder): every point of the tip has a label."""
import sys, os, json
import numpy as np
outd, name = sys.argv[1:3]; p = os.path.join(outd, name + '_rig.json'); R = json.load(open(p)); P = np.array(R['pos'], float).reshape(-1, 3); flat = not isinstance(R['pos'][0], list); J = R['joints']
for sd, x, y, z, long_, by in json.loads(sys.argv[3]):
    t = np.array([x, y, z]); near = np.linalg.norm(P - t, axis=1) < long_ * 1.6; c = P[near & (np.linalg.norm(P - t, axis=1) > long_)].mean(0); d = (t - c) / np.linalg.norm(t - c); s = (P - t) @ d + long_; m = near & (s > 0)
    P[m] -= (s[m] * by)[:, None] * d; print(name, 'tip', int(m.sum()), 'points, most moved', float((s[m] * by).max().round(4)))
R['pos'] = P.round(6).ravel().tolist() if flat else P.round(6).tolist(); json.dump(R, open(p, 'w'))
