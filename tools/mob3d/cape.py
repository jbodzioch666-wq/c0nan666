"""RS-976 a kit's cape on a bone of its own, so the game can lay it down when the figure dies.

  python tools/mob3d/cape.py <name> [--y0 .5] [--y1 .42] [--z0 -.05] [--z1 -.09] [--lz0 -.11] [--lz1 -.13] [--bone 15]

Works on a rigged kit (out/<name>.json, written by rig.py) in place - no re-rig, so the mesh, its paint and every other weight stay
as they are. In the game's frame (x right, y up, z forward, the pelvis at rig.hipY): a point led by the hips or the chest (bones 0, 1)
that lies below y0 and behind z0 is the cape's (led by a thigh or shin (3, 4, 9, 10) too, behind lz0: the hem behind the calves); its share of those two bones moves to `bone` (15, x.R: a people's kit has no use for
it) by how far below y0 (full at y1) and how far behind z0 (full at z1). rig.cape is the bone's pivot from the pelvis: the cape's top
middle (its points' mean x, y0, their mean z at that height). The game (mobKit) hangs bone 15 from the hips there, so standing the
kit moves exactly as before; dead, mobkCapeFlat turns the cape's sheet to lie on the floor (see pack.py).
The death knight (RS-971 capeFix) is the one kit made this way; run it again after any re-rig of that kit.
"""
import base64, json, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))


def opt(a, k, d):
    return float(a[a.index(k) + 1]) if k in a else d


def main(a):
    name = a[0]; f = os.path.join(HERE, 'out', name + '.json'); d = json.load(open(f)); S = d['skin']; R = d['rig']
    y0, y1, z0, z1, B = opt(a, '--y0', .5), opt(a, '--y1', .42), opt(a, '--z0', -.05), opt(a, '--z1', -.09), int(opt(a, '--bone', 15))
    q = np.frombuffer(base64.b64decode(S['p']), dtype='<u2').reshape(-1, 3).astype(float) / 65535
    P = np.array(S['lo']) + q * (np.array(S['hi']) - np.array(S['lo']))
    J = np.frombuffer(base64.b64decode(S['j']), dtype=np.uint8).reshape(-1, 4).copy()
    W = np.frombuffer(base64.b64decode(S['w']), dtype=np.uint8).reshape(-1, 4).astype(int)
    assert not ((J == B) & (W > 0)).any(), 'bone %d is in use' % B
    sm = lambda x: x * x * (3 - 2 * x)
    f_ = sm(np.clip((y0 - P[:, 1]) / (y0 - y1), 0, 1)) * sm(np.clip((z0 - P[:, 2]) / (z0 - z1), 0, 1))
    lz0, lz1 = opt(a, '--lz0', -.11), opt(a, '--lz1', -.13)   # (the hem behind the calves: bone heat gave some of it to the thighs and shins (3, 4, 9, 10); well behind the legs their share goes too)
    fl = f_ * sm(np.clip((lz0 - P[:, 2]) / (lz0 - lz1), 0, 1)); LEGS = (3, 4, 9, 10)
    n = 0
    for i in np.nonzero(f_ > 0)[0]:
        tb = [(c, int(J[i, c]), int(W[i, c])) for c in range(4) if W[i, c] > 0 and (J[i, c] in (0, 1) or (J[i, c] in LEGS and fl[i] > 0))]
        if any(b in LEGS for _, b, _ in tb): f_[i] = min(f_[i], fl[i]) if not any(b in (0, 1) for _, b, _ in tb) else f_[i]
        mv = int(round(sum(w for _, _, w in tb) * f_[i]))
        if mv <= 0: continue
        left = mv
        for c, b, w in tb:
            t = min(w, left); W[i, c] -= t; left -= t
        free = [c for c in range(4) if W[i, c] == 0]
        c = free[0] if free else int(np.argmin(W[i])); J[i, c] = B; W[i, c] += mv
        W[i, int(np.argmax(W[i]))] += 255 - W[i].sum(); n += 1   # (each point's weights still sum to 255)
    W = np.clip(W, 0, 255).astype(np.uint8)
    band = (np.abs(P[:, 1] - y0) < .03) & (P[:, 2] < z0)
    pv = [float(P[f_ > .5, 0].mean()) if (f_ > .5).any() else 0.0, y0 - R['hipY'], float(P[band, 2].mean()) if band.any() else z0]
    S['j'] = base64.b64encode(J.tobytes()).decode(); S['w'] = base64.b64encode(W.tobytes()).decode(); R['cape'] = [round(x, 4) for x in pv]
    json.dump(d, open(f, 'w'), separators=(',', ':'))
    print(name, 'cape: points', n, 'of', len(P), 'full', int((f_ > .99).sum()), 'pivot', R['cape'])


if __name__ == '__main__':
    main(sys.argv[1:] or sys.exit(__doc__))
