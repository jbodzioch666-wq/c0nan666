"""Noise in space, for make.py: everything is a function of a point (metres of the rig), so a pattern goes on across every edge of the atlas."""
import numpy as np
from scipy.spatial import cKDTree


def _h(ix, iy, iz, s):
    h = (ix * 374761393 + iy * 668265263 + iz * 2654435761 + s * 1103515245) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffff).astype(np.float32) / 65535.0


def value(P, f, s=0):
    """smooth noise 0..1, f cells a unit"""
    Q = P * f + 1000.0
    I = np.floor(Q).astype(np.int64); F = (Q - I).astype(np.float32); F = F * F * F * (F * (F * 6 - 15) + 10)
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (F[..., 0] if a else 1 - F[..., 0]) * (F[..., 1] if b else 1 - F[..., 1]) * (F[..., 2] if c else 1 - F[..., 2])
                out = out + w * _h(I[..., 0] + a, I[..., 1] + b, I[..., 2] + c, s)
    return out


def fbm(P, f, n=4, s=0, gain=0.5):
    o, k, t = 0, 1.0, 0
    for i in range(n):
        o = o + k * value(P, f * 2.03 ** i, s + 17 * i); t += k; k *= gain
    return o / t


def ridged(P, f, n=3, s=0):
    """thin raised lines, 0..1"""
    o, k, t = 0, 1.0, 0
    for i in range(n):
        o = o + k * (1 - np.abs(2 * value(P, f * 2.03 ** i, s + 31 * i) - 1)) ** 2; t += k; k *= 0.5
    return o / t


def cells(P, f, s=0, jit=0.9):
    """(to the nearest seed, to the border between two cells, the cell's own number 0..1), in cells"""
    Q = (P * f).reshape(-1, 3); lo = np.floor(Q.min(0)).astype(int) - 1; hi = np.ceil(Q.max(0)).astype(int) + 1
    G = np.unique(np.floor(Q).astype(int), axis=0)
    off = np.stack(np.meshgrid([-1, 0, 1], [-1, 0, 1], [-1, 0, 1], indexing='ij'), -1).reshape(-1, 3)
    G = np.unique((G[:, None] + off[None]).reshape(-1, 3), axis=0)
    g = G.astype(np.int64) + 5000
    J = np.stack([_h(g[:, 0], g[:, 1], g[:, 2], s + k) for k in (1, 2, 3)], -1)
    pts = G + 0.5 + (J - 0.5) * jit; own = _h(g[:, 0], g[:, 1], g[:, 2], s + 9)
    d, i = cKDTree(pts).query(Q.astype(np.float64), k=2, workers=6)
    sh = P.shape[:-1]
    return d[:, 0].reshape(sh).astype(np.float32), (d[:, 1] - d[:, 0]).reshape(sh).astype(np.float32), own[i[:, 0]].reshape(sh)


def sm(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
