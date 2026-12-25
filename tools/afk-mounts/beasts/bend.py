"""What is set right in a beast after its bake: a head TRELLIS made looking aside is turned to the front, over the neck's length."""
import numpy as np
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def yaw(P, N, w, ang, cx, cz):   # (turned about an upright line through cx, cz by w x ang degrees)
    a = np.radians(ang) * w; c, s = np.cos(a), np.sin(a); x, z = P[:, 0] - cx, P[:, 2] - cz; P = P.copy(); N = N.copy()
    P[:, 0], P[:, 2] = cx + c * x + s * z, cz + c * z - s * x; x, z = N[:, 0].copy(), N[:, 2].copy(); N[:, 0], N[:, 2] = c * x + s * z, c * z - s * x; return P, N
def parts(P, I):   # (which connected piece each point belongs to, seams of the texture welded)
    k = np.unique(np.round(P, 5), axis=0, return_inverse=True)[1].ravel(); g = np.arange(k.max() + 1); F = k[I]
    while True:
        m = g[F].min(1); h = g.copy(); [np.minimum.at(h, F[:, j], m) for j in range(3)]
        if (h == g).all(): return g[k]
        g = h
def bend(name, P, N, I):
    x, y, z = P.T
    if name == 'camel':
        f = z > 0.62 * z.max(); c = f & (y > 0.76 * y.max()) & (y < 0.84 * y.max()); cx, cz = (x[c].min() + x[c].max()) / 2, (z[c].min() + z[c].max()) / 2; return yaw(P, N, sm(0.70, 0.90, y / y.max()) * (f | (y > 0.89 * y.max()) & (z > 0.3)), -82, cx, cz)
    if name == 'ram':
        H = y.max(); w = np.where((z < 0.23 * np.ptp(z) + 0.0) & (y < 0.75 * H), 0, np.maximum(sm(0.67, 0.8, y / H), sm(z.max() - 0.4, z.max() - 0.3, z) * sm(0.66, 0.68, y / H))); b = z < 0; P, N = yaw(P, N, w, -29, (x[b].min() + x[b].max()) / 2 + 0.03, z.max() - 0.45)
        # (a clump of loops grew behind the right horn: laid flat onto the nape, whose skin it had broken. Numbers from the picture of the packed model, whose middle lies elsewhere)
        dx, dz = (P[:, 0].min() + P[:, 0].max()) / 2, P[:, 2].min() + 0.62; X, Y, Z = P[:, 0] - dx, P[:, 1], P[:, 2] - dz; q = (Y > 1.265) & (Z < 0.5) & (X < 0.07) & (X > np.where(Z < 0.4, -0.125, -0.085))
        yy = 1.265 + (Y - 1.265) * 0.62; xx = np.maximum(X, -0.075); zz = np.maximum(Z, 0.45 + (yy - 1.265) * 0.5 + ((xx - 0.035) / 0.1) ** 2 * 0.04); q &= zz > Z + 0.004; print('laid', q.sum()); P[q] = np.stack([xx + dx, yy, zz + dz], 1)[q]
        n = np.stack([(xx - 0.035) * 6, 0.45 + 0 * xx, -0.9 + 0 * xx], 1); N[q] = (n / np.linalg.norm(n, axis=1)[:, None])[q]
        e = np.max([np.linalg.norm(P[I[:, a]] - P[I[:, b]], axis=1) for a, b in ((0, 1), (1, 2), (2, 0))], 0); t = q[I].any(1) & (e > 0.045) & ((P[I][:, :, 2] - dz).min(1) < 0.43); I[t] = I[t][:, :1]; print('spikes', t.sum()); return P, N
    if name == 'ray':   # (both wings brought to the same height and sweep: the mean of the two, by how far out)
        h = z > z.max() - 0.25; P = P.copy(); P[:, 0] -= (x[h].min() + x[h].max()) / 2; W = np.abs(P[:, 0]).max(); u = np.abs(P[:, 0]); s = P[:, 0] > 0; k = z > z.min() + 0.45 * np.ptp(z)
        P[:, 0] *= np.where(s, W / P[:, 0].max(), W / -P[:, 0].min()); u = np.abs(P[:, 0]); b = np.linspace(0.3, W, 14)
        for j in (1, 2):
            m = [np.array([np.nan if not (q := (s == side) & k & (np.abs(u - c) < 0.07)).any() else (P[q, j].min() + P[q, j].max()) / 2 for c in b]) for side in (True, False)]; d = np.nan_to_num((m[0] - m[1]) / 2); d = np.polyval(np.polyfit(b, d - d[0], 3, w=1 + b), u) * sm(0.3, 0.55, u); P[:, j] -= np.where(s, d, -d)
        l = sm(0.17, 0.24, np.abs(P[:, 0])) * sm(1.0, 1.1, P[:, 2]); P[:, 2] -= l * (P[:, 2] - 1.05) * 0.5; return P, N   # (the two lobes beside its mouth shorter: they stood out like two heads)
    if name == 'seahorse':   # (the end of the tail came out as a ring of its own, loose inside the curl: opened where it is nearest the tail and drawn out to the last turn of the spiral, ever thinner)
        c = parts(P, I); cy, cz = 0.29, 0.06; rr = np.hypot(y - cy, z - cz); L = [j for j in np.unique(c) if rr[c == j].max() < 0.15 and (c == j).sum() > 60]; print('ring', L, [(c == j).sum() for j in L]); q = np.isin(c, L)
        cy, cz = (y[q].min() + y[q].max()) / 2, (z[q].min() + z[q].max()) / 2; ro, ri = rr[q].max(), rr[q].min(); R0, th = (ro + ri) / 2, (ro - ri) / 2; a0 = -0.5
        a = np.mod(np.arctan2(-(z - cz), y - cy) - a0, 2 * np.pi); f = I[q[I].all(1)]; bad = np.ptp(a[f], axis=1) > np.pi; keep = np.ones(len(I), bool); keep[np.where(q[I].all(1))[0][bad]] = False
        u = a / (2 * np.pi); tk = (0.046 * (1 - u) + 0.004) / th; rc = 0.19 * (1 - u) ** 0.8 + 0.035; r2 = rc + (np.hypot(y - cy, z - cz) - R0) * tk; b = a * 1.12 + a0; P = P.copy(); P[q, 1] = (cy + r2 * np.cos(b))[q]; P[q, 2] = (cz - r2 * np.sin(b))[q]; P[q, 0] = (x * tk)[q]; I[~keep] = I[~keep][:, :1]; return P, N
    return P, N
