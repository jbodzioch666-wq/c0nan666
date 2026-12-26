"""Depthcrawl AFK mummies (used by pack.py): what hangs loose. Torn ends of linen are made here - ribbons sewn to the wrappings - and the long cloths (the king's red one, the priest's two
blue ones) are found on the body by their colour; both get bones that swing (afk/src/foeskin3d.js `move`). The atlas gives a band along its foot to the ribbons' linen."""
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
BAND = 0.0625
# where a ribbon is sewn on: [host, [x, y, z] near the place, the way out of the body, length, width] (figure's frame, metres; x < 0 its right)
def arm(s): return [['el%d' % s, [s * .30, 1.0, -.04], [s, 0, -.5], .30, .030], ['el%d' % s, [s * .345, .87, .0], [-s * .4, 0, -1], .24, .026], ['sh%d' % s, [s * .235, 1.27, -.03], [s, 0, -.6], .17, .028]]
ENDS = {
    'plain': arm(-1) + [arm(1)[0], arm(1)[2]] + [['el1', [.35, .86, .03], [1, 0, .4], .34, .028], ['hips', [-.15, .93, .06], [-1, 0, .7], .33, .032], ['hips', [.16, .9, -.03], [1, 0, -.3], .27, .03], ['hips', [.05, .97, -.12], [0, 0, -1], .36, .03],
        ['knee-1', [-.17, .42, -.02], [-1, 0, -.4], .22, .026], ['knee1', [.13, .43, -.06], [0, 0, -1], .25, .026], ['head', [-.05, 1.62, -.09], [-.4, 0, -1], .24, .024], ['torsoIn', [.13, 1.17, .08], [.6, 0, 1], .19, .026], ['torsoIn', [-.1, 1.15, -.1], [-.4, 0, -1], .26, .03]],
    'royal': [arm(-1)[2], arm(1)[2], ['hips', [-.17, .9, 0], [-1, 0, .2], .28, .03], ['hips', [.17, .89, -.03], [1, 0, -.2], .33, .03], ['knee-1', [-.17, .42, -.02], [-1, 0, -.4], .2, .026], ['knee1', [.17, .4, -.02], [1, 0, -.4], .24, .026], ['torsoIn', [.11, 1.12, .07], [.6, 0, 1], .17, .026]],
    'priest': [arm(-1)[0], arm(-1)[1], arm(1)[0], arm(1)[1], ['hips', [.12, 1.0, -.1], [.4, 0, -1], .34, .03], ['knee-1', [-.17, .4, -.03], [-1, 0, -.6], .24, .026], ['knee1', [.17, .4, -.03], [1, 0, -.6], .21, .026], ['head', [.05, 1.6, -.09], [.4, 0, -1], .2, .024]]
}
def linen(rank, size, tag):
    """The ribbons' own strip of cloth: threads both ways, stains, darker torn edges; the strip lies along u."""
    w, h = size, int(round(size * BAND)); rng = np.random.default_rng(11); n = lambda sy, sx, seed: (lambda a: a / a.std())(ndimage.gaussian_filter(np.random.default_rng(seed).normal(size=(h, w)), (sy, sx), mode='wrap'))
    th = 0.5 * n(0.5, 7, 1) + 0.5 * n(7, 0.5, 2); st = np.clip(n(h * .25, h * .5, 3), -1, 2); y = np.abs((np.arange(h) + .5) / h * 2 - 1)[:, None]; edge = np.clip((y - .72) / .28, 0, 1)
    if tag == 'mr': return np.stack([np.zeros((h, w)), np.full((h, w), .95), np.zeros((h, w))], -1)
    if tag == 'nrm': gy, gx = np.gradient(ndimage.gaussian_filter(th, .6)); v = np.stack([-gx * 1.1, gy * 1.1, np.ones((h, w)) * 2.2], -1); return v / np.linalg.norm(v, axis=-1, keepdims=True) * .5 + .5
    base = np.array({'plain': [.47, .41, .33], 'royal': [.48, .42, .34], 'priest': [.17, .145, .125]}[rank]); l = 1 + .1 * th - .2 * np.maximum(st, 0) - .32 * edge; return np.clip(base * l[..., None] * (1 - np.maximum(st, 0)[..., None] * [.0, .05, .1]), 0, 1)
def atlas(im, rank, tag):
    """The body's picture drawn into the upper part, the linen under it."""
    im = im.convert('RGB'); s = im.width; h = int(round(s * BAND)); o = Image.new('RGB', (s, s)); o.paste(im.resize((s, s - h), Image.LANCZOS), (0, 0)); o.paste(Image.fromarray((linen(rank, s, tag) * 255).round().astype(np.uint8)), (0, s - h)); return o
def ribbons(rank, R, P, N, col, uv, base):
    """-> points, normals, uvs, faces, [(bone, weight) ...] a point, bones; `base` the number of the first new bone, `col` the body's colours a point."""
    H = R['hosts']; pts, nr, tx, fc, wt, bones = [], [], [], [], [], []; pale = col.max(1) > (0.05 if rank == 'priest' else 0.22); si = np.array(R['si'])[np.arange(len(P)), np.argmax(np.array(R['sw']), 1)]; rng = np.random.default_rng(3)
    for host, at, out, L, wd in ENDS[rank]:
        at, out = np.array(at, float), np.array(out, float); out /= np.linalg.norm(out); ok = np.where(pale & (si == H.index(host)) & (N @ out > .35))[0]
        if not len(ok): print('  no place for', host, at); continue
        k = ok[np.argmin(np.linalg.norm(P[ok] - at, axis=1))]; p0 = P[k]; o = N[k] * [1, 0, 1]; o /= max(np.linalg.norm(o), 1e-6); side = np.cross([0, 1, 0], o); rows = 9; two = L > .2; b0 = base + len(bones); mid = L * .5
        bones.append({'parent': H.index(host), 'at': (p0 + o * .004).round(5).tolist(), 'k': 'rag', 'len': round(mid if two else L, 4), 'dir': [0, -1, 0], 'stiff': 1.5})
        if two: bones.append({'parent': b0, 'at': (p0 + o * .004 - [0, mid, 0]).round(5).tolist(), 'k': 'rag', 'len': round(L - mid, 4), 'dir': [0, -1, 0], 'stiff': 0.6})
        u0 = rng.uniform(0, .7); ph = rng.uniform(0, 6); n0 = len(pts); tw = rng.uniform(-.9, .9)
        for r in range(rows + 1):
            t = r / rows; y = -L * t + .012; a = tw * t; sd = side * np.cos(a) + o * np.sin(a); nn = o * np.cos(a) - side * np.sin(a); w = wd * (1 - .3 * t) * (1 + .16 * np.sin(9 * t + ph)); c = p0 + o * (.0035 if r else -.003) + [0, y, 0] + o * .012 * np.sin(5 * t + ph) * t + side * .012 * np.sin(4 * t + ph * 2) * t
            for q, f in enumerate((-.5, 0, .5)):
                yy = (rng.uniform(-.05, .035) if r == rows else rng.uniform(-.004, .004)) * (1 if q != 1 or r == rows else 0); pts.append(c + sd * w * f + nn * (.004 if q == 1 else 0) + [0, yy, 0]); nr.append(nn + sd * f * .7); tx.append([u0 + .3 * t * L / .3, BAND * (.5 + f * .94)])
                s = -y / L; g = np.clip((s - .42) / .16, 0, 1) if two else 0; h_ = np.clip(1 - s / .12, 0, 1) if r else 1.; wt.append([(H.index(host), h_), (b0, (1 - h_) * (1 - g))] + ([(b0 + 1, (1 - h_) * g)] if two else []))
            if r: a_ = n0 + 3 * (r - 1); fc += [[a_ + j, a_ + j + 3, a_ + j + 1] for j in (0, 1)] + [[a_ + j + 1, a_ + j + 3, a_ + j + 4] for j in (0, 1)]
        for q in range(3):   # (threads out of the torn end)
            e = n0 + 3 * rows + q; m = len(pts); tip = pts[e] + [rng.uniform(-.012, .012), -rng.uniform(.03, .075), rng.uniform(-.01, .01)]; pts += [pts[e] + side * .0016, pts[e] - side * .0016, tip]; nr += [nr[e]] * 3; tx += [tx[e], tx[e], tx[e]]; wt += [wt[e]] * 3; fc.append([m, m + 1, m + 2])
    nr = np.array(nr); return np.array(pts), nr / np.linalg.norm(nr, axis=1, keepdims=True), np.array(tx), np.array(fc), wt, bones
def cloths(S, R, P, I, col, base):
    """The long cloths by their colour (spec `cloths`: {is red|blue, x [x0, x1], y [foot, top], front 1|-1, legs}): -> {point: [(bone, weight)]}, bones, faces to leave out (where the model grew cloth and leg together). Two bones each, over and under the knee."""
    r, g, b = col.T; T = I.reshape(-1, 3); E = np.r_[T[:, :2], T[:, 1:], T[:, ::2]]; _, w = np.unique(P.round(4), axis=0, return_inverse=True); w = w.ravel(); nw = w.max() + 1; out, bones, cut = {}, [], np.zeros(len(T), bool)
    for q in S.get('cloths', []):
        m = {'red': (b > g * .98) & (r > g * 1.45) & (r > .09), 'blue': (b > r * 1.18) & (b > g * 1.02)}[q['is']].astype(float); m = np.bincount(w, m, nw) / np.maximum(np.bincount(w, minlength=nw), 1)
        for _ in range(6): a = np.bincount(w[E[:, 0]], m[w[E[:, 1]]], nw) + np.bincount(w[E[:, 1]], m[w[E[:, 0]]], nw); c = np.bincount(w[E[:, 0]], minlength=nw) + np.bincount(w[E[:, 1]], minlength=nw); m = .4 * m + .6 * a / np.maximum(c, 1)
        m = m[w]; y0, y1 = q['y']; ok = (m > .42) & (P[:, 0] > q['x'][0]) & (P[:, 0] < q['x'][1]) & (P[:, 1] > y0) & (P[:, 1] < y1) & (P[:, 2] * q['front'] > q.get('z', .0)); k = np.where(ok)[0]
        if 'all' in q: ok |= (np.abs(P[:, 0]) < q['all'][0]) & (P[:, 1] < q['all'][1]) & (P[:, 1] > .12); k = np.where(ok)[0]   # (between the knees there is nothing else)
        e_ = E[ok[E].all(1)]; lab = connected_components(coo_matrix((np.ones(len(e_)), (w[e_[:, 0]], w[e_[:, 1]])), (nw, nw)), False)[1][w]; u, n_ = np.unique(lab[k], return_counts=True); print('  pieces', sorted(n_)[-5:]); k = k[lab[k] == u[np.argmax(n_)]]   # (the cloth itself, no red stain on a leg)
        if len(k) < 20: print('  no cloth', q); continue
        b0 = base + len(bones); top = P[k][P[k][:, 1] > y1 - .12]; c = top.mean(0); c[1] = y1; ym = q.get('mid', .5); foot = P[k, 1].min()
        for j, (a, e, par) in enumerate(((y1, ym, R['hosts'].index('hips')), (ym, foot, b0))): cz = P[k][np.abs(P[k][:, 1] - a) < .06]; at = [float(cz[:, 0].mean()), a, float(cz[:, 2].mean())]; bones.append({'parent': par, 'at': [round(v, 5) for v in at], 'k': 'rag', 'len': round(a - e, 4), 'dir': [0, -1, 0], 'stiff': 2.5 if j == 0 else 1.2, 'front': q['front'], 'legs': q['legs']})
        ic = np.zeros(len(P), bool); ic[k] = True; tn = ic[T].sum(1); cut |= (tn > 0) & (tn < 3) & (P[T][:, :, 1].max(1) < y1 - .1)
        for i in k: y = P[i, 1]; h_ = np.clip((y - (y1 - .1)) / .09, 0, 1); lo = np.clip((ym + .05 - y) / .1, 0, 1); out[int(i)] = [(R['hosts'].index('hips'), h_), (b0, (1 - h_) * (1 - lo)), (b0 + 1, (1 - h_) * lo)]
        print('  cloth', q['is'], len(k), 'points, foot at', round(float(foot), 3))
    return out, bones, cut
