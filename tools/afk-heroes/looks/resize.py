"""python resize.py head.npz out.npz k     a finished head (keephead.py / gnomehead.py) k times as large, points and joints: the short bodies are built at a man's 1.75 m, for which the tools' numbers (cells, picture sizes, reaches) are made
python resize.py outdir/k name k        the finished figure's <name>_rig.json brought to its own height, just before pack.py --height; twice is not twice as small (the box tells)"""
import sys, json, os
import numpy as np
k = float(sys.argv[3])
if sys.argv[1].endswith('.npz'):
    z = dict(np.load(sys.argv[1])); J = json.loads(str(z['joints']))
    for q in ('pos', 'bpos'): z[q] = z[q] * k
    z['joints'] = json.dumps({a: [x * k for x in v] for a, v in J.items()}); np.savez_compressed(sys.argv[2], **z); print('head', z['pos'].min(0).round(3), z['pos'].max(0).round(3))
else:
    p = os.path.join(sys.argv[1], sys.argv[2] + '_rig.json'); R = json.load(open(p)); P = np.array(R['pos'])
    if k > 1 or P[:, 1].max() > 1.4: R['pos'] = (P * k).round(5).tolist(); R['joints'] = {a: [x * k for x in v] for a, v in R['joints'].items()}; json.dump(R, open(p, 'w'))
    print('height now', np.array(R['pos'])[:, 1].max().round(3))
