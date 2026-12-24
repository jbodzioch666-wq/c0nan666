"""python 2_pack.py workdir outdir [wood ...] : the picked pictures (woods.py PICK) -> afk/art/trees/<wood>.js, and workdir/s/<wood>.png to look at.
Bark: a flat piece of the picture, its broad light and shade evened, its edges sewn together (tiles both ways), toned to the log's own colour; the height from
its dark cracks, from that the normal map, the roughness and a small height field for the trunk's shape. Sprays: the plain ground keyed out, the leaves' colour
carried out past their edges (no pale rims), laid into one atlas. Cut: the round of the log, as wide as the picture."""
import sys, os, io, json, base64
import numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from woods import *
LUM = np.array([0.3, 0.59, 0.11])
def load(w, name): return np.asarray(Image.open(os.path.join(WD, 'p', w + '_' + name + '.png')).convert('RGB')).astype(np.float32) / 255
def size(a, wh): return np.stack([np.asarray(Image.fromarray(a[..., c]).resize(wh, Image.LANCZOS)) for c in range(a.shape[2])], -1)
def seam(E):   # the cheapest way down through E (rows, across): its column a row
    C = E.copy()
    for j in range(1, len(C)): C[j] += np.minimum(np.minimum(C[j - 1], np.r_[1e9, C[j - 1][:-1]]), np.r_[C[j - 1][1:], 1e9])
    s = np.zeros(len(C), int); s[-1] = C[-1].argmin()
    for j in range(len(C) - 2, -1, -1): a = max(0, s[j + 1] - 1); s[j] = a + C[j][a:s[j + 1] + 2].argmin()
    return s
def tile_x(I, ov, f):   # left and right edge sewn along the cheapest seam in an overlap ov wide, softened f px
    W = I.shape[1]; A = I[:, W - ov:]; B = I[:, :ov]; E = ((A - B) ** 2).sum(-1); E = nd.gaussian_filter(E, 1.5); s = seam(E)
    m = np.clip((np.arange(ov)[None] - s[:, None]) / f + 0.5, 0, 1)[..., None]
    out = I[:, :W - ov].copy(); out[:, :ov] = A * (1 - m) + B * m; return out
def tiled(I, ov, f=10): return tile_x(tile_x(I, ov, f).transpose(1, 0, 2), ov, f).transpose(1, 0, 2)
def uri(a, q, **k):
    b = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(b, 'WEBP', quality=q, method=6, **k); SIZES.append(len(b.getvalue())); return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
def pct(a, lo, hi): p, q = np.percentile(a, [lo, hi]); return np.clip((a - p) / max(1e-4, q - p), 0, 1)

def bark(w, P):
    x0, y0, x1, y1 = P.get('crop', (0.12, 0.0, 0.88, 1.0)); I = load(w, 'bark_%d' % P['bark']); H, W = I.shape[:2]; I = I[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)]
    L = I @ LUM; lo = np.stack([nd.gaussian_filter(I[..., c], 110) for c in range(3)], -1); I = I * (lo.mean((0, 1)) / np.maximum(lo, 0.02)) ** P.get('even', 0.8)
    I = np.clip(size(tiled(np.clip(I, 0, 1), int(min(I.shape[:2]) * 0.2)), (1024, 1024)), 0, 1)
    m = 'wrap'; L = I @ LUM; M = nd.median_filter(L, 7, mode=m) if P.get('glint') else L
    h = pct(nd.gaussian_filter(M, 1.2, mode=m) * 0.4 + nd.gaussian_filter(M, 5, mode=m) * 0.6 - P.get('hp', 0.75) * nd.gaussian_filter(M, 70, mode=m), 2, 90) ** P.get('hg', 0.8)
    if P.get('flat'): h = 0.55 + (h - 0.55) * P['flat']
    s = P.get('bump', 5.0); hh = nd.gaussian_filter(h, 1.6, mode=m) * 8 + nd.gaussian_filter(M - nd.gaussian_filter(M, 4, mode=m), 0.8, mode=m) * 3
    gx = (np.roll(hh, -1, 1) - np.roll(hh, 1, 1)) * s / 2; gy = (np.roll(hh, -1, 0) - np.roll(hh, 1, 0)) * s / 2; n = np.stack([-gx, gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    # its colour brought to the log's: mean and spread, in linear light by channel; `sat`, `con`
    C = I.copy(); g = (C @ LUM)[..., None]; C = g + (C - g) * P.get('sat', 1); mu = C.mean((0, 1)); C = mu + (C - mu) * P.get('con', 1)
    if P.get('tone'): t = np.array(P['tone']) / 255; C = np.clip(C, 0, 1); k = np.log(np.clip(t, 0.02, 0.98)) / np.log(np.clip(C.mean((0, 1)), 0.02, 0.98)); C = C ** k
    if P.get('crack'): c, k = np.array(P['crack'][:3]) / 255, P['crack'][3]; q = (np.clip(1 - h / 0.42, 0, 1) ** 1.2)[..., None] * k; C = C * (1 - q) + c * (0.45 + 0.9 * (C @ LUM)[..., None]) * q
    r = np.clip(P.get('rough', 0.9) - 0.12 * h + (P.get('glint', 0) and -0.5 * np.clip((L - M) * 6, 0, 1)), 0.2, 1)
    mr = size(np.stack([h, r, h * 0], -1), (512, 512)); f = nd.gaussian_filter(h, 5, mode=m)[4::8, 4::8]
    return C, n * 0.5 + 0.5, mr, (np.clip(f[::-1], 0, 1) * 255).astype(np.uint8)   # (rows from the picture's foot up, as v runs)

def key(w, name, bg, P):
    I = load(w, name); b = np.median(np.concatenate([I[:30].reshape(-1, 3), I[-30:].reshape(-1, 3), I[:, :30].reshape(-1, 3)]), 0)
    d = np.abs(I - b).max(-1) if bg == W else (I - b).max(-1); lo, hi = P.get('key', (0.12, 0.34) if bg == W else (0.07, 0.24)); a = np.clip((d - lo) / (hi - lo), 0, 1)
    sat = I.max(-1) - I.min(-1)
    if bg == W: a *= np.clip((sat - 0.03) / 0.06 + (I.max(-1) < 0.55), 0, 1)   # (a grey shadow on the white is not a leaf)
    lb, n = nd.label(a > 0.4); sz = nd.sum(a > 0.4, lb, range(1, n + 1)); keep = np.r_[False, sz > 60]; a = a * nd.binary_dilation(keep[lb], iterations=3)
    C = np.clip((I - (1 - a[..., None]) * b) / np.maximum(a[..., None], 0.35), 0, 1); core = a > 0.9
    ix = nd.distance_transform_edt(~core, return_distances=False, return_indices=True); F = C[ix[0], ix[1]]; k = np.clip((a - 0.6) / 0.3, 0, 1)[..., None]; C = C * k + F * (1 - k)
    ys, xs = np.where(a > 0.3); return C, a, (max(0, xs.min() - 6), max(0, ys.min() - 2), min(1024, xs.max() + 7), min(1024, ys.max() + 7))
def leaves(w, P, bg):
    N = 1024; A = np.zeros((N, N, 4), np.float32); cells, fall = [], []; g = np.array(P.get('leaf', (1, 1, 1)))
    jobs = [(q, (i % 2) * 512, (i // 2) * 512, 512, 512) for i, q in enumerate(P.get('sprays', [])[:3])] + [('fall_%d' % P['fall'], 512, 512, 512, 512)]
    if P.get('fronds'): jobs = [(q, i * 256, 0, 256, 1024) for i, q in enumerate(P['fronds'])] + [('fall_%d' % P['fall'], 768, 0, 256, 512), ('fall_%d' % P['fall'], 768, 512, 256, 512)]
    for q, x, y, cw, ch in jobs:
        part = None
        if isinstance(q, tuple): q, part = q[0], q[1:]
        C, a, (x0, y0, x1, y1) = key(w, q, bg, P)
        if part: a = a.copy(); a[:, :int(part[0] * 1024)] = 0; a[:, int(part[1] * 1024):] = 0; lb, n = nd.label(nd.binary_dilation(a > 0.3, iterations=4)); sz = nd.sum(a > 0.3, lb, range(1, n + 1)); a *= lb == 1 + int(np.argmax(sz)); ys, xs = np.where(a > 0.3); x0, x1, y0, y1 = max(0, xs.min() - 4), xs.max() + 5, max(0, ys.min() - 2), min(1024, ys.max() + 4)
        isf = q.startswith('fall')
        lum = (C @ LUM)[..., None]; C = lum + (C - lum) * P.get('lsat', 1); C = np.clip(C * (np.array(P.get('fallc', g)) if isf else np.array(P['by'][q]) if q in P.get('by', {}) else g), 0, 1)
        k = min((cw - 8) / (x1 - x0), (ch - 8) / (y1 - y0)); wd, hg = int((x1 - x0) * k), int((y1 - y0) * k); im = size(np.dstack([C, a])[y0:y1, x0:x1], (wd, hg)); ox = x + (cw - wd) // 2; oy = y + (4 if not isf else (ch - hg) // 2); A[oy:oy + hg, ox:ox + wd] = im
        if not isf: cells.append([ox / N, 1 - oy / N, (ox + wd) / N, 1 - (oy + hg) / N, round(wd / hg, 3)]); continue
        # (every fallen leaf by itself, the largest dozen)
        lb, n = nd.label(im[..., 3] > 0.35); B = nd.find_objects(lb); ar = nd.sum(im[..., 3] > 0.35, lb, range(1, n + 1))
        for j in np.argsort(-ar)[:14]:
            if ar[j] < 0.25 * np.max(ar): break
            ya, xa = B[j]; fall.append([(ox + xa.start - 1) / N, 1 - (oy + ya.start - 1) / N, (ox + xa.stop + 1) / N, 1 - (oy + ya.stop + 1) / N, round((xa.stop - xa.start) / (ya.stop - ya.start), 3)])
    a = np.clip(A[..., 3], 0, 1); ix = nd.distance_transform_edt(a < 0.5, return_distances=False, return_indices=True); A[..., :3] = A[..., :3][ix[0], ix[1]]; A[..., 3] = a
    return np.clip(A, 0, 1), [[round(float(v), 5) for v in c] for c in cells], [[round(float(v), 5) for v in c] for c in fall]
def cut(w, P):
    I = load(w, 'cut_%d' % P['cut']); m = nd.binary_fill_holes(nd.binary_opening(I.max(-1) > 0.10, iterations=4)); lb, n = nd.label(m); m = lb == 1 + int(np.argmax(nd.sum(m, lb, range(1, n + 1)))); ys, xs = np.where(m); cy, cx = (ys.min() + ys.max()) / 2, (xs.min() + xs.max()) / 2; r = (np.ptp(ys) + np.ptp(xs)) / 4 * P.get('cutr', 0.985)
    ix = nd.distance_transform_edt(~nd.binary_erosion(m, iterations=5), return_distances=False, return_indices=True); I = I[ix[0], ix[1]]
    im = np.asarray(Image.fromarray((I * 255).astype(np.uint8)).transform((512, 512), Image.EXTENT, (cx - r, cy - r, cx + r, cy + r), Image.BICUBIC)).astype(np.float32) / 255
    if P.get('cutk'): im = np.clip(im * np.array(P['cutk']), 0, 1)
    return im
if __name__ == '__main__':
    WD, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); os.makedirs(os.path.join(WD, 's'), exist_ok=True)
    for w, d in WOODS.items():
        if sys.argv[3:] and w not in sys.argv[3:]: continue
        P = PICK[w]; SIZES = []; C, n, mr, h = bark(w, P); A, cells, fall = leaves(w, P, d['bg']); c = cut(w, P); q = P.get('q', 80)
        ch = np.median(c[180:330, 180:330].reshape(-1, 3), 0); ch = np.clip(ch * P.get('chipk', 1.0), 0, 1)
        o = dict(col=uri(C, q), nrm=uri(n, P.get('nq', 58)), mr=uri(mr, 70), leaf=uri(A, 82, exact=True, alpha_quality=80), cut=uri(c, 78), h=base64.b64encode(h.tobytes()).decode(), hn=128, cells=cells, fall=fall, chip=int('%02x%02x%02x' % tuple(int(v * 255) for v in ch), 16))
        f = os.path.join(OUT, w + '.js'); open(f, 'w', newline='\n').write('/* made by tools/afk-trees (woods.py, 2_pack.py) */\n(window.AFKArt = window.AFKArt || {}).tree_%s = %s;\n' % (w, json.dumps(o, separators=(',', ':'))))
        s = np.zeros((512, 512 * 5 + 512, 3)); s[:, :512] = size(np.tile(C, (2, 2, 1)), (512, 512)); s[:, 512:1024] = size(C, (512, 512)); s[:, 1024:1536] = size(n, (512, 512)); s[:, 1536:2048] = mr[..., :1]; a = size(A, (512, 512)); s[:, 2048:2560] = a[..., :3] * a[..., 3:] + 0.28 * (1 - a[..., 3:]); s[:, 2560:] = c
        Image.fromarray((np.clip(s, 0, 1) * 255).astype(np.uint8)).save(os.path.join(WD, 's', w + '.png')); print(w, os.path.getsize(f) // 1024, 'KB', [x // 1024 for x in SIZES], '#%06x' % o['chip'], 'bark mean', (C.mean((0, 1)) * 255).astype(int))
