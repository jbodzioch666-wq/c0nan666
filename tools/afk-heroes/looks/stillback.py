"""A stiff back and a level belt: heat weights let raised arms pull the middle of a mantle up (a hole over the cloth under it) and a belt bend into a V.
  python stillback.py outdir name 'json'      (after keephead.py put, before resize.py; at 1.75 m)
json: arms {x: [x0, x1], z: [z0, z1], y: [y0, y1]}: behind z0 (from z1 on fading in) and over y0..y1 the arms' share is taken off within x0 of the middle, whole again from x1; it goes to the breast
      front: the same before the body (its z of -z)
      belt [y0, y1, |x|, yl]: between yl and y1 the hips and the breast share by height alone, no arm in it: all hips under y0, all breast over y1
      collar [y0, factor, |x|, z]: a stiff collar behind z made so much lower over y0 (a hood pressed on it when the head tips back); fades out to |x|"""
import sys, os, json
import numpy as np
f = os.path.join(sys.argv[1], sys.argv[2] + '_rig.json'); O = json.loads(sys.argv[3]); R = json.load(open(f)); P = np.array(R['pos'], float).reshape(-1, 3); H = R['hosts']; n = len(P); shp = np.array(R['sw']).shape
si = np.array(R['si']).reshape(n, -1); sw = np.array(R['sw'], float).reshape(n, -1); W = np.zeros((n, len(H))); np.add.at(W, (np.arange(n)[:, None], si), sw); W /= W.sum(1, keepdims=True); st = lambda v, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
arm = [i for i, h in enumerate(H) if h[:2] in ('sh', 'el', 'ha')]; T = H.index('torsoIn'); B = H.index('hips'); x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
for key, sg in (('arms', 1), ('front', -1)):   # (front: the same before z0, the corner of a mail cape that stood out with the arm)
    if not O.get(key): continue
    q = O[key]; k = (1 - st(x, *q['x'])) * (1 - st(z * sg, *q['z'])) * st(y, q['y'][0], q['y'][0] + .06) * (1 - st(y, q['y'][1] - .06, q['y'][1])); d = W[:, arm] * k[:, None]; W[:, arm] -= d; W[:, T] += d.sum(1); print(key, 'off', int((d.sum(1) > .02).sum()))
if O.get('belt'):
    y0, y1, xm, yl = O['belt']; k = (1 - st(x, xm * .85, xm)) * (1 - st(y, y0, y1)) * (y > yl); d = W[:, arm] * k[:, None]; W[:, arm] -= d; W[:, T] += d.sum(1); m = (y > yl) & (y < y1) & (x < xm) & (W[:, arm].sum(1) < .3); s = W[m][:, [T, B]].sum(1); t = st(y[m], y0, y1); a = st(y[m], yl, yl + .04); W[m, T] = W[m, T] * (1 - a) + s * t * a; W[m, B] = W[m, B] * (1 - a) + s * (1 - t) * a; print('belt', int(m.sum()))
if O.get('collar'):
    y0, k, xm, zm = O['collar']; fr = np.array(R.get('free', np.zeros(n))) + (W[:, H.index('head')] > .02) + (W[:, H.index('neck')] > .5); m = (y > y0) & (z < zm) & (x < xm) & (fr == 0); g = (1 - k) * (1 - st(x[m], xm * .55, xm)) * (1 - st(z[m], zm - .06, zm)); P[m, 1] -= (y[m] - y0) * g; R['pos'] = P.reshape(np.array(R['pos']).shape).tolist(); print('collar', int(m.sum()), 'top', round(float(y[m].max()), 3) if m.any() else 0)
o = np.argsort(-W, 1)[:, :sw.shape[1]]; v = np.take_along_axis(W, o, 1); v /= v.sum(1, keepdims=True); R['si'] = o.reshape(shp).tolist(); R['sw'] = v.round(5).reshape(shp).tolist(); json.dump(R, open(f, 'w'))
