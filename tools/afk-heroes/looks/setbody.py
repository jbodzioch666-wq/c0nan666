"""Depthcrawl AFK heroes: a model brought to the size and place of the class's present body before its finished head goes on (TRELLIS and stage 1 make every figure 1.75 m from sole to crown: a bald man comes out larger than the same man with a bun).
python setbody.py outdir name '{"scale": 0.97, "by": [0, -0.055]}'   about the ground; flat [[x0, z0, x1, z1, y, factor] ...]: an animal's head on a plaque, which stands out as far as a real one, laid flatter over the depth y;  low [z, factor]: what stands over z (a fur collar) drawn down;  by: metres across and in depth (Blender's frame, the front is -y). After body.sh `model`, once more from <name>_V.npy.prebust's first copy each time."""
import sys, os, json, shutil
import numpy as np
o, n = sys.argv[1:3]; O = json.loads(sys.argv[3]); p = lambda s: os.path.join(o, n + s)
for s in ('_V.npy', '_C.npz'):
    if not os.path.exists(p(s + '.asmade')) or os.path.getmtime(p('_s1.log')) > os.path.getmtime(p(s + '.asmade')): shutil.copy(p(s + '.prebust'), p(s + '.asmade'))
V = np.load(p('_V.npy.asmade')).astype(np.float64) * O['scale'] + [O['by'][0], O['by'][1], 0]
for x0, z0, x1, z1, y, f in O.get('flat', []): m = (V[:, 0] > x0) & (V[:, 0] < x1) & (V[:, 2] > z0) & (V[:, 2] < z1) & (V[:, 1] < y); V[m, 1] = y + (V[m, 1] - y) * f; print('flat', int(m.sum()))
if 'low' in O: z_, f = O['low']; m = V[:, 2] > z_; V[m, 2] = z_ + (V[m, 2] - z_) * f
f = open(p('_V.npy.prebust'), 'wb'); np.save(f, V.astype(np.float32)); f.close()
c = dict(np.load(open(p('_C.npz.asmade'), 'rb'))); c['V'] = V.astype(c['V'].dtype); f = open(p('_C.npz.prebust'), 'wb'); np.savez(f, **c); f.close(); print(n, 'set', V.min(0).round(3), V.max(0).round(3))
