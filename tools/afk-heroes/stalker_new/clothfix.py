"""Depthcrawl AFK: after finish.py, before facefin.py: python clothfix.py outdir name json   (_col.png in place)
The clothes' and the hair's colour brought to the drawn ones. What no picture saw squarely (inner legs, flanks, the pouch) had kept TRELLIS's own bluish grey: such a texel takes the hue of the
clean leather or cloth nearest to it, at its own light. Then the browns, the greens and the hair each a gain (linear) toward the sheet: {"brown": [r, g, b], "green": [...], "hair": [...],
"level": how much of a too pale or too dark patch's light is evened (0..1), "collar": [z0, z1, |x|] (the shirt's white given back to texels the old throat had stained)}"""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as N
from scipy.spatial import cKDTree
def texels(outd, name):
    """The body's texels: which triangle, the place and the normal there; the points' kinds (-1 body, 1 skin, 2 hair, 3 leaf, 4 acorn)."""
    j = lambda s: os.path.join(outd, name + s); R = json.load(open(j('_rig.json'))); P = np.array(R['pos']); I = np.array(R['idx']).reshape(-1, 3); UV = np.array(R['uv']); NR = np.array(R['nrm']); Z = np.load(j('_hi.npz')); g = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1); B = g(np.concatenate([Z['V1'], Z['V2'], Z['V3']]).astype(float)); KD = np.concatenate([Z['kind1'], Z['kind2'], Z['kind3']]); bd = g(Z['V0'].astype(float)); d1, i1 = cKDTree(B).query(P); d0, _ = cKDTree(bd[::2]).query(P); kind = np.where(d1 < d0, KD[i1], -1)
    # (a piece of the mesh that is mostly hair is hair: the ends that lie on the clothes were nearer to those)
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    wd = np.unique(np.round(P / 2e-5).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); J_ = wd[I]; n_ = wd.max() + 1; lb = connected_components(coo_matrix((np.ones(len(I) * 2), (np.r_[J_[:, 0], J_[:, 1]], np.r_[J_[:, 1], J_[:, 2]])), shape=(n_, n_)), False)[1][wd]; m_ = np.bincount(lb); hs = np.bincount(lb, weights=(kind == 2)) / np.maximum(m_, 1); kind = np.where((kind == -1) & (hs[lb] > 0.5), 2, kind)
    C = np.asarray(Image.open(j('_col.png')).convert('RGB')).astype(np.float32) / 255; S = C.shape[0]; own = np.full((S, S), -1, np.int32); TP = np.zeros((S, S, 3), np.float32); TN = np.zeros((S, S, 3), np.float32); uvp = UV * [S, -S] + [0, S]
    for t_ in range(len(I)):
        p = uvp[I[t_]]; x0, y0 = np.floor(p.min(0)).astype(int); x1, y1 = np.ceil(p.max(0)).astype(int); xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1, S - 1) + 1), np.arange(max(y0, 0), min(y1, S - 1) + 1)); X, Y = xs + .5, ys + .5; (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9: continue
        u = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d; v = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d; q = (u >= -.02) & (v >= -.02) & (u + v <= 1.02); own[ys[q], xs[q]] = t_; L3 = np.clip(np.stack([u[q], v[q], 1 - u[q] - v[q]], 1), 0, 1); L3 /= L3.sum(1, keepdims=True); TP[ys[q], xs[q]] = L3 @ P[I[t_]]; TN[ys[q], xs[q]] = L3 @ NR[I[t_]]
    return R, C, own, kind[I[:, 0]][np.maximum(own, 0)], TP, TN
if __name__ == '__main__':
    outd, name, J = sys.argv[1], sys.argv[2], json.loads(sys.argv[3]); R, C, own, kt, TP, TN = texels(outd, name); have = own >= 0; lin = C ** 2.2; sm = lambda x, p, q: (lambda t: t * t * (3 - 2 * t))(np.clip((x - p) / (q - p), 0, 1)); rng = np.random.default_rng(0)
    hand = (np.abs(TP[..., 0]) > 0.30) & (TP[..., 1] < R['joints']['wrR'][1] + 0.01); m = have & (kt < 0) & ~hand; c = lin[m]; p = TP[m].astype(float); L = c.mean(1); rg, bg = c[:, 0] / np.maximum(c[:, 1], 1e-4), c[:, 2] / np.maximum(c[:, 1], 1e-4)
    if J.get('brown') or J.get('green'):
        br = (rg > 1.32) & (bg < 0.74); gr = (rg < 1.0) & (bg < 0.84); ok = np.where((br | gr) & (L > 0.012))[0]; s_ = rng.choice(ok, min(70000, len(ok)), replace=False); tr = cKDTree(p[s_]); d, i = tr.query(p, k=24, workers=-1); w = 1 / (d + 0.006) ** 2; isb = br[s_][i]; pb = (w * isb).sum(1) / w.sum(1)
        lean = np.clip((rg - 1.0) / 0.32, 0, 1); pb = np.clip(pb * 0.75 + 0.25 * lean, 0, 1) > 0.5; same = isb == pb[:, None]; w = w * (same + 1e-6); ch = c[s_] / L[s_][:, None]; hue = (ch[i] * w[..., None]).sum(1) / w.sum(1)[:, None]; hue /= hue.mean(1, keepdims=True)
        brass = (bg < 0.55) & (rg > 1.05) & (rg < 1.6) & (L > 0.17); bad = np.where(pb, np.maximum(sm(bg, 0.72, 0.86), sm(rg, 1.32, 1.16)), np.maximum(sm(bg, 0.84, 0.97), sm(rg, 1.0, 1.14))) * ~brass
        lv = (L[s_][i] * w).sum(1) / w.sum(1); L2 = L * (lv / np.maximum(L, 1e-4)) ** (J.get('level', 0.35) * bad); c = c * (1 - bad[:, None]) + hue * L2[:, None] * bad[:, None]
        b_ = N.gaussian_filter(np.where(m, 0, 0).astype(np.float32), 1); F = np.zeros(m.shape, np.float32); F[m] = pb; W = m.astype(np.float32); F = (N.gaussian_filter(F, 1.5) / np.maximum(N.gaussian_filter(W, 1.5), 1e-3))[m][:, None]; c = c * (F * np.array(J.get('brown', [1, 1, 1])) + (1 - F) * np.array(J.get('green', [1, 1, 1]))); print('clothes: leather and trousers', round(float(pb.mean()), 2), 'mended', round(float((bad > 0.5).mean()), 3))
    if J.get('collar'):   # (the shirt round the neck: no skin or shadow brown on it, its white from the clean shirt near)
        z0, z1, x1 = J['collar']; q = (p[:, 1] > z0) & (p[:, 1] < z1) & (np.abs(p[:, 0]) < x1) & (rg > 1.08); q[q] = cKDTree(p[(rg < 1.0) & (bg < 0.85) & (L < 0.2)][::5]).query(p[q])[0] > 0.004; s3 = c ** (1 / 2.2); sat = (s3.max(1) - s3.min(1)) / np.maximum(s3.max(1), 1e-3); cl = (p[:, 1] > z0 - 0.1) & (sat < 0.14) & (L > 0.3); wh = np.median(c[cl], 0); f = q * np.maximum(sm(sat, 0.12, 0.2), sm(L, 0.62 * wh.mean(), 0.45 * wh.mean())); L2 = np.clip(L, 0.72 * wh.mean(), None); c = c * (1 - f[:, None]) + wh / wh.mean() * L2[:, None] * f[:, None]; print('collar', int((f > 0.5).sum()), 'white', (wh ** (1 / 2.2) * 255).round())
    lin[m] = c
    if J.get('hair'):   # (hair no picture saw kept a grey blue too: its hue from the rest, and no darker than its shade)
        h = have & (kt >= 2); c = lin[h]; L = c.mean(1); hg = c[:, 1] > c[:, 0] * 0.95; ok = (c[:, 2] < c[:, 1] * 0.8) & (c[:, 0] > c[:, 1] * 1.4); hu = np.median(c[ok] / np.maximum(L[ok], 1e-4)[:, None], 0); f = np.maximum(sm(c[:, 2] / np.maximum(c[:, 1], 1e-4), 0.74, 0.88), 0) * ~(hg & (c[:, 1] > c[:, 2] * 1.25)); lm = np.median(L[ok]); L2 = np.maximum(L, 0.45 * lm); c = c * (1 - f[:, None]) + hu * L2[:, None] * f[:, None]; L = c.mean(1); nt = ~(hg & (c[:, 1] > c[:, 2] * 1.25)); c = c * np.where(nt, np.clip((0.4 * L + 0.6 * 0.55 * lm) / np.maximum(L, 1e-4), 1, 8), 1)[:, None]; lin[h] = c; print('hair mended', round(float((f > 0.5).mean()), 3))
        h = have & (kt == 2); f = N.gaussian_filter(h.astype(np.float32), 0.7)[..., None] * have[..., None]; lin = lin * (1 + (np.array(J['hair']) - 1) * f)
    ix = N.distance_transform_edt(~have, return_distances=False, return_indices=True); lin = lin[ix[0], ix[1]]; Image.fromarray((np.clip(lin, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)).save(os.path.join(outd, name + '_col.png'))
