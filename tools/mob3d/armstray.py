"""RS-991 a kit's trunk and cloak freed of the arms' and the chest's stray shares: after calfback.py, in place, once a re-rig.

  python tools/mob3d/armstray.py <name> [--hip .6] [--w0 .46 --w1 .56] [--c0 .6 --c1 .72]

In the A-pose the hands hang beside the hip plates, and the smoothed weights gave the death knight's left tasset to the left hand (a piece of 27 points led by it,
more with a share) and the plates and the tabard below the waist to the chest; its cloak below the shoulders followed the upper arms, and even its right side
the left hand. Standing, nothing shows; lying dead, an arm flung out drew them into flat blades. Here:
- an arm is the points led by its bones that hang together with the most of them; every other point below --hip that is not cloak (a cloak is red: r > 1.6 b) keeps no share
  of an arm, and of the chest only what lies above the waist (none below --w0, all of it over --w1); the rest goes to its hips and thighs as it had them, a point with
  none taking the mean of those round it. The side plates' lower halves go with the thigh under them (--thigh .8), which came through them in the stance.
- a cloak point behind the back (z < -.05) keeps nothing of a forearm or a hand, and of an upper arm none below --c0, all of it over --c1; the rest goes to the chest.
  Below the cape bone's pivot it is the cape's by height alone (full --drop further down): cape.py also asked how far back it lay, and the cloak's flanks, folded forward, stayed
  with the body while the cloth a finger away fell.
The arms' own points (hands too) are not touched. Mesh, paint, point order unchanged."""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import kitio

SIDES, BACK, LOWER, TRUNK = ((6, 7, 8), (12, 13, 14)), -.05, (0, 3, 4, 5, 9, 10, 11), (0, 3, 9)


def main(a):
    opt = lambda k, d: float(a[a.index(k) + 1]) if k in a else d
    K = kitio.load(a[0]); n = len(K.P); y, z = K.P[:, 1], K.P[:, 2]; ramp = lambda k0, d0, k1, d1: (lambda t: t * t * (3 - 2 * t))(np.clip((y - opt(k0, d0)) / (opt(k1, d1) - opt(k0, d0)), 0, 1))
    W = np.zeros((n, 32)); np.add.at(W, (np.repeat(np.arange(n), 4), K.J.ravel()), K.W.ravel() / 255.0); was = W.copy(); lead = W.argmax(1)
    NB = kitio.neighbours(n, K.T); red = K.C[:, 0] > 1.6 * np.maximum(K.C[:, 2], 1); own = np.zeros(n, bool)
    for s in SIDES:   # the arm itself: the greatest piece its bones lead
        left = set(np.nonzero(np.isin(lead, s) & ~red)[0].tolist()); best = []
        while left:
            c = [left.pop()]
            for v in c:
                for q in NB[v]:
                    if q in left: left.remove(q); c.append(int(q))
            if len(c) > len(best): best = c
        own[best] = True
    arms = [b for s in SIDES for b in s]
    plate = np.nonzero(~red & ~own & (y < opt('--hip', .6)) & ~np.isin(lead, (4, 5, 10, 11)) & (W[:, 15] < .02))[0]; low = []; f = ramp('--w0', .46, '--w1', .56)
    for i in plate:
        W[i, arms] = 0; c = W[i, 1]; W[i, 1] = c * f[i]; s = W[i, list(LOWER)].sum()
        if s + W[i, 1] < .15: low.append(i); continue
        if s > 1e-3 and s + W[i, 1] < 1: W[i, list(LOWER)] *= (1 - W[i, 1]) / s
        W[i] /= W[i].sum()
    todo = set(low); nb = {i: [q for q in NB[i] if not own[q] and not red[q]] or list(NB[i]) for i in low}
    for i in low: W[i] = 0; W[i, 0] = 1
    for _ in range(3000):
        d = 0
        for i in low: w = W[nb[i]].mean(0); d = max(d, abs(w - W[i]).max()); W[i] = w
        if d < 1e-5: break
    sm = lambda t: (lambda q: q * q * (3 - 2 * q))(np.clip(t, 0, 1)); x = K.P[:, 0]; side = opt('--thigh', .8) * sm((.5 - y) / .1) * sm((abs(x) - .05) / .04)
    for i in plate[(y[plate] > .36) & (abs(x[plate]) < .155)]:   # (not the cloak's own dark tatters lower down and further out: the hips lead them, which the game reads as the cloak's)
        b = 3 if x[i] < 0 else 9; more = min(max(0, side[i] - W[i, b]), W[i, 0]); W[i, b] += more; W[i, 0] -= more
    g = ramp('--c0', .6, '--c1', .72)
    for i in np.nonzero(red & (z < BACK) & (W[:, arms].sum(1) > 0))[0]:
        s0 = W[i, arms].sum(); W[i, [7, 8, 13, 14]] = 0; W[i, [6, 12]] *= g[i]; W[i, 1] += s0 - W[i, arms].sum()
    B, top = 15, K.rig['cape'][1] + K.rig['hipY']; h = np.clip((top - y) / opt('--drop', .12), 0, 1); h = h * h * (3 - 2 * h)
    for i in np.nonzero(red & (z < BACK) & (y < top))[0]:
        o = W[i].copy(); o[B] = 0; o[1] += o[list(LOWER)].sum(); o[list(LOWER)] = 0; W[i] = o / o.sum() * (1 - h[i]) if o.sum() > 1e-6 else 0; W[i, B] = h[i] if o.sum() > 1e-6 else 1
    ch = np.nonzero(abs(W - was).max(1) > .004)[0]; grow = 0
    for i in ch:
        o = np.argsort(-W[i])[:4]; w = np.round(W[i, o] / W[i, o].sum() * 255).astype(int); w[0] += 255 - w.sum(); K.J[i] = np.where(w > 0, o, 0); K.W[i] = w
    assert not own[ch].any()
    kitio.save(K); print(a[0], 'arms', own.sum(), 'points untouched;', len(ch), 'changed (cloak', red[ch].sum(), '), spread from the points round them', len(low))


if __name__ == '__main__': main(sys.argv[1:])
