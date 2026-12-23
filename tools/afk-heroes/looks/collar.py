"""python collar.py outdir name '{"dy": 0.035, "z": [1.40, 1.46], "x": 0.12, "y": [-0.01, 0.04]}' : before bust.py - the back of a collar moved out (m) where it would lie inside the neck of the head that comes: whole over z[1], nothing under z[0], from y[0] to y[1] (Blender's frame, + is behind).
`beard` [|x|, y, z]: what stands before y over z is the old face, whatever its colour: a grey beard went for steel and stayed (bust.py keepcol)."""
import sys, os, json
import numpy as np
outd, name = sys.argv[1:3]; o = json.loads(sys.argv[3]); j = lambda s: os.path.join(outd, name + s); f = lambda a, r: (lambda t: t * t * (3 - 2 * t))(np.clip((a - r[0]) / (r[1] - r[0]), 0, 1))
V = np.load(j('_V.npy')); w = f(V[:, 2], o['z']) * f(V[:, 1], o['y']) * (1 - f(np.abs(V[:, 0]), [o['x'], o['x'] + 0.05])); V[:, 1] += o['dy'] * w; np.save(j('_V.npy'), V); z = dict(np.load(j('_C.npz'))); z['V'] = V.astype(z['V'].dtype)
if 'beard' in o: b = (np.abs(V[:, 0]) < o['beard'][0]) & (V[:, 1] < o['beard'][1]) & (V[:, 2] > o['beard'][2]); C = z['C'].copy(); C[b, :3] = [.4, .16, .09]; z['C'] = C; print('beard', int(b.sum()))
np.savez(j('_C.npz'), **z); print('collar points', int((w > 0.5).sum()))
