"""Depthcrawl AFK - tools/afk-motion/blades.py (used by blows.py): the way of a weapon in both hands, or of a blade in each, drawn by hand over a recorded body.
Recipe (a guard with `two` or `twin`; a take with `path`, `offpath`):
  guard  two   [x, y, z, dx, dy, dz, spread]  the middle between the fists from the middle of the shoulders (metres, the chest's frame), the haft's way from the
               butt to the head (the fight's frame), how far the right fist is above the left (metres)
         twin  { r: [x, y, z, dx, dy, dz], l: [...] }  each fist from its own shoulder (chest's frame) and its blade's way (fight's frame)
         edge, offedge  the leading edges;  le, re  the elbows' sides (chest's frame)
         long  how far the head or point is from the right fist
  take   path  [row, ...]  the places the weapon goes through (rows as the guard's); the guard itself is the first and the last, unsaid. A smooth curve is laid through them
         go    [[t, s], ...]  where on that curve it is when: 0 the guard, 1 the first row, ... (one speed over the whole blow, however the rows lie)
         edges [[t, share, x, y, z], ...] the edge given, that share of it;  offpath, offgo, offedges the same for the left hand's blade
         relb, lelb  [[t, x, y, z], ...] the elbows' sides moved (chest's frame)
Channels made: rh re bq lh le as blows.py's (le: chest's frame here), sl the spread, oq the left blade's turn."""
import numpy as np
from glbanim import qmul, qconj, qrot, qnorm

def curve(K, S):
    """Catmull-Rom through the rows at 0, 1, 2 ..., the ends coming to rest"""
    K = np.asarray(K, float); n = len(K); M = np.zeros_like(K); M[1:-1] = (K[2:] - K[:-2]) / 2; i = np.clip(np.floor(S).astype(int), 0, n - 2); u = (S - i)[:, None]; u2, u3 = u * u, u ** 3
    return (2 * u3 - 3 * u2 + 1) * K[i] + (u3 - 2 * u2 + u) * M[i] + (3 * u2 - 2 * u3) * K[i + 1] + (u3 - u2) * M[i + 1]

def rows(G, side=None): return list(G['two']) if 'two' in G else list(G['twin'][side])

def way(K, go, T, sg, B):
    K = [list(k) for k in K]
    for k in K: k[3:6] = list(B.unit(np.array(k[3:6], float)))
    S = B.track(go, T, 1)[:, 0]; o = B.bell(curve(K, np.clip(S, 0, len(K) - 1)), sg); return o[:, :3], B.unit(o[:, 3:6]), (o[:, 6] if o.shape[1] > 6 else None)

def lead(Y, fist, E, given, T, long, B, k=1.0):
    """the edge turned to lead where the head is fast; elsewhere as given"""
    if given: D = B.track(given, T, 4); E = B.unit(E * (1 - D[:, :1]) + B.unit(D[:, 1:]) * D[:, :1])
    tip = fist + Y * long; v = np.gradient(tip, T, axis=0); sp = np.linalg.norm(v, axis=1); ve = v - Y * np.sum(v * Y, -1, keepdims=True); w = B.smooth((np.linalg.norm(ve, axis=1) - 2.5) / 4)[:, None] * k
    E = B.unit(E - Y * np.sum(E * Y, -1, keepdims=True)); m = B.unit(ve); w = w * B.smooth((np.sum(m * E, 1) - 0.1) / 0.6)[:, None]; E = B.bell(E * (1 - w) + m * w, 0.02); return B.unit(E - Y * np.sum(E * Y, -1, keepdims=True)), tip, sp

def guard(G, base, gcq, sho, B):
    one = lambda v: np.array([v], float); mid = (sho['l'] + sho['r']) / 2; ic = qconj(gcq)
    if 'two' in G:
        r = one(G['two']); Y = B.unit(r[:, 3:6]); half = qrot(ic, Y) * r[:, 6:7] / 2; base['rh'] = r[:, :3] + mid - sho['r'] + half; base['lh'] = r[:, :3] + mid - sho['l'] - half; base['sl'] = r[:, 6:7]
    else:
        r = one(G['twin']['r']); l = one(G['twin']['l']); Y = B.unit(r[:, 3:6]); base['rh'] = r[:, :3]; base['lh'] = l[:, :3]; Yl = B.unit(l[:, 3:6]); base['oq'] = B.basis(Yl, one(G['offedge']))
    base['bq'] = B.basis(Y, one(G['edge'])); base['sn'] = one([0, 0, 1.0])

def take(tk, G, T, ch, cq, base, SR, sho, B):
    """ch: the body made already. SR: the right shoulder's way. -> the fist's and tip's ways and the tip's speed"""
    n = len(T); one = np.ones((n, 1)); sg = tk.get('psm', 0.02); mid = (sho['l'] + sho['r']) / 2; long = G.get('long', 0.95); ic = qconj(cq); two = 'two' in G; g = rows(G, 'r')
    P, Y, sl = way([g] + tk.get('path', []) + [g], tk.get('go', [[T[0], 0], [T[-1], 0]]) if tk.get('path') else [[T[0], 0], [T[-1], 1]], T, sg, B)
    if two: half = qrot(ic, Y) * sl[:, None] / 2; ch['rh'] = P + mid - sho['r'] + half; ch['lh'] = P + mid - sho['l'] - half; ch['sl'] = sl[:, None]
    else: ch['rh'] = P
    ch['re'] = B.unit(base['re'] + B.track(tk.get('relb'), T, 3)); ch['le'] = B.unit(base['le'] + B.track(tk.get('lelb'), T, 3)); ch['sn'] = np.repeat(base['sn'], n, 0)
    fist = SR + qrot(cq, ch['rh']); E, tip, sp = lead(Y, fist, one * B.unit(np.array(G['edge'], float)), tk.get('edges'), T, long, B, tk.get('edge', 1)); ch['bq'] = B.basis(Y, E)
    if not two:
        g = rows(G, 'l'); K = tk.get('offpath'); P, Yl, _ = way([g] + (K or []) + [g], tk['offgo'] if K else [[T[0], 0], [T[-1], 1]], T, sg, B); ch['lh'] = P
        SL = SR + qrot(cq, one * (sho['l'] - sho['r'])); fl = SL + qrot(cq, P); E, tl, sl_ = lead(Yl, fl, one * B.unit(np.array(G['offedge'], float)), tk.get('offedges'), T, G.get('offlong', 0.3), B, tk.get('offedge', 1)); ch['oq'] = B.basis(Yl, E)
        if tk.get('kind') == 'off': return fl, tl, sl_
    return fist, tip, sp
