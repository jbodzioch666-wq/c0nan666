"""RS-991 the calves a cloak took: after cape.py, the backs of a caped kit's lower legs given back to the legs.

  python tools/mob3d/calfback.py <name> [--y .3] [--bone 15] [--min 1000]

cape.py moves what lies well behind the legs to the cape's bone by place alone. The death knight's greaves reach as far back as that
(the back of each calf and heel, z -.092 to -.13; the cloak itself hangs from -.13 back), so their back plates went with the cloak: the
cloth carried them off and the shins stood open behind. The skin knows better: faces led by the cape's bone fall into pieces that
do not touch, one great one (the cloak) and small ones (each calf). A piece of fewer than --min faces, all of it below --y, is the leg's: its
points, and every point round it below --y that is not the cloak's, lose the cape's bone; the share is made up from the leg's own bones, spread over the piece from
the points round it (the mean of the neighbours, run until still), so the back of the calf bends with the front. The mesh and its paint stay as they are. In place, like
cape.py: run it again after it."""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import kitio


def main(a):
    opt = lambda k, d: float(a[a.index(k) + 1]) if k in a else d
    K = kitio.load(a[0]); n = len(K.P); y1, B, least = opt('--y', .3), int(opt('--bone', 15)), int(opt('--min', 1000))
    W = np.zeros((n, 32)); np.add.at(W, (np.repeat(np.arange(n), 4), K.J.ravel()), K.W.ravel() / 255.0)
    clk = W[:, B] * 255 >= 63.5   # (the game's own line, mobkCapeGrid: from 64 up a point goes to the cloak whole)
    par = np.arange(n)

    def find(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    full = K.T[clk[K.T].all(1)]
    for t in full: r = [find(i) for i in t]; par[r[1]] = r[0]; par[find(r[2])] = find(r[0])
    root = np.array([find(i) for i in range(n)]); size = np.bincount(root[full[:, 0]], minlength=n)
    cloak = clk & (size[root] >= least); leg = ~cloak & (K.P[:, 1] < y1); take = leg & (W[:, B] > 0); lost = leg & clk
    assert (K.P[clk & ~cloak][:, 1] < y1).all(), 'a small piece above --y'
    W[take, B] = 0; s = W.sum(1); some = take & ~lost; W[some] /= s[some][:, None]
    NB = kitio.neighbours(n, K.T); L = np.nonzero(lost)[0]; W[L] = 0; nb = [np.array([j for j in NB[i] if not cloak[j]]) for i in L]
    assert all(len(x) for x in nb)
    for _ in range(4000):
        d = 0
        for i, x in zip(L, nb): w = W[x].mean(0); d = max(d, abs(w - W[i]).max()); W[i] = w
        if d < 1e-5: break
    W[L] /= W[L].sum(1)[:, None]
    for i in np.nonzero(take)[0]:
        o = np.argsort(-W[i])[:4]; w = np.round(W[i, o] / W[i, o].sum() * 255).astype(int); w[0] += 255 - w.sum(); K.J[i] = np.where(w > 0, o, 0); K.W[i] = w
    kitio.save(K); print(a[0], 'cloak', cloak.sum(), 'points; back to the legs', lost.sum(), 'and a share of', some.sum(), 'more;', _ + 1, 'rounds')


if __name__ == '__main__': main(sys.argv[1:])
