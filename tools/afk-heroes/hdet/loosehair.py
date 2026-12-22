"""Depthcrawl AFK heroes: long hair a helm or hat tucks in but is not measured by (after photobake.py, before pack.py; the Dwarf: his hair behind made the head twice as deep and the helm sat on it).
python loosehair.py outdir name    -> <name>_rig.json `free`: 2 for each point of the hair joined by bust.py (1: neither tucked nor measured, headmarks.py)."""
import sys, os, json
import numpy as np
from scipy.spatial import cKDTree
j = lambda s: os.path.join(sys.argv[1], sys.argv[2] + s); R = json.load(open(j('_rig.json'))); X = np.array(R['pos']); X = np.stack([X[:, 0], -X[:, 2], X[:, 1]], 1); V = np.load(j('_V.npy')); p = np.load(j('_C.npz'))['part'] > 0.5
f = cKDTree(V[p]).query(X)[0] < cKDTree(V[~p]).query(X)[0]; R['free'] = (f * 2).astype(int).tolist(); json.dump(R, open(j('_rig.json'), 'w')); print('loose hair points', int(f.sum()), 'of', len(f))
