"""python 2_pack.py workdir outdir [plant ...] : the picked pictures (plants.py PICK) -> afk/art/plants/<plant>.js, and workdir/s/<plant>.png to look at.
One picture a plant, 1024 x 1024: above, its whole stalks (the ground keyed out, each found by itself, the place of its foot noted, the colour carried out past the edges so
no rim shows); below, what else it needs: skin (stems, roots, cut ends), twine, leaves for the foot, a mushroom's cap and gills, the moss from above."""
import sys, os, io, json, base64, importlib.util
import numpy as np
from PIL import Image
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); from plants import *
sys.path.insert(0, os.path.join(HERE, '..', 'afk-trees')); sp_ = importlib.util.spec_from_file_location('treepack', os.path.join(HERE, '..', 'afk-trees', '2_pack.py')); TP = importlib.util.module_from_spec(sp_); sp_.loader.exec_module(TP)
LUM = TP.LUM; N = 1024; TOP = 736
def parts(a, most, tall):   # the separate things in an alpha, left to right
    lb, n = nd.label(nd.binary_dilation(a > 0.3, iterations=2)); B = nd.find_objects(lb); out = []
    # (heads that touch: cut half way between their feet)
    for j, (ys, xs) in enumerate(list(B)):
        if ys.stop - ys.start <= tall * N: continue
        me = lb == j + 1; y1 = ys.stop; r = (a * me)[int(y1 - 0.1 * (ys.stop - ys.start)):int(y1 - 0.03 * (ys.stop - ys.start))].max(0) > 0.5; f, k = nd.label(nd.binary_closing(r, iterations=12))
        if k > 1:
            c = [q[0] * 1.0 for q in nd.center_of_mass(f > 0, f, range(1, k + 1))]
            for m in range(1, k): n += 1; lb[me & (np.arange(N)[None, :] > (c[m - 1] + c[m]) / 2)] = n
    B = nd.find_objects(lb)
    for j, (ys, xs) in enumerate(B):
        if ys.stop - ys.start > tall * N: out.append(((a * (lb == j + 1)).sum(), xs.start, j + 1))
    out = sorted(out, reverse=True)[:most]; return [(lb == k) for _, _, k in sorted(out, key=lambda q: q[1])]
def main(w, d):
    P = PICK.get(w, {}); A = np.zeros((N, N, 4), np.float32); TP.WD = WD; name = lambda k, i=0: '%s_%d' % (k, P.get(k, SEED[k] + 10 * list(PLANTS).index(w)) + i)
    KP = dict(key=P['key']) if 'key' in P else {}; g = np.array(P.get('leaf', (1, 1, 1))); o = {}
    def grade(C): l = (C @ LUM)[..., None]; return np.clip((l + (C - l) * P.get('sat', 1)) * g, 0, 1)
    def put(C, a, x, y, cw, ch, foot=None):
        ys, xs = np.where(a > 0.3); x0, x1, y0, y1 = max(0, xs.min() - 3), min(N, xs.max() + 4), max(0, ys.min() - 2), min(N, ys.max() + 2); k = min((cw - 10) / (x1 - x0), (ch - 8) / (y1 - y0)); W2, H2 = max(4, int((x1 - x0) * k)), max(4, int((y1 - y0) * k))
        im = np.clip(TP.size(np.dstack([C, a])[y0:y1, x0:x1], (W2, H2)), 0, 1); ox = x + (cw - W2) // 2; oy = y + ch - 4 - H2; A[oy:oy + H2, ox:ox + W2] = im
        c = [ox / N, 1 - oy / N, (ox + W2) / N, 1 - (oy + H2) / N, W2 / H2]
        if foot: b = a[y0:y1, x0:x1]; r = b[int((y1 - y0) * 0.955):int((y1 - y0) * 0.995)].sum(0); cs = np.cumsum(r); c.append(float(np.searchsorted(cs, cs[-1] / 2) / (x1 - x0)))
        return [round(float(v), 4) for v in c]
    C, a, _ = TP.key(w, name('st'), d['bg'], KP); C = grade(C); a = a * (nd.binary_dilation(a > 0.5, iterations=6)); Q = parts(a, 4, P.get('tall', 0.42))
    if P.get('use'): Q = [Q[i] for i in P['use']]
    if P.get('trim'): a[int(P['trim'] * N):] = 0
    n = len(Q); o['st'] = [put(C, a * m, i * (N // n), 0, N // n, TOP, True) for i, m in enumerate(Q)]
    up = np.zeros_like(a, bool); st = np.zeros_like(a, bool)
    for m in Q: ys, xs = np.where((a > 0.9) & m); h = np.ptp(ys); up |= m & (a > 0.9) & (np.arange(N)[:, None] < ys.min() + h * 0.4); st |= m & (a > 0.9) & (np.arange(N)[:, None] > ys.min() + h * 0.82)
    col = C[up]; l = col @ LUM; chip = np.median(col[l > np.percentile(l, 40)], 0) if len(col) else np.array([0.5, 0.7, 0.4]); stem = np.median(C[st], 0) if st.any() else chip
    x = 0; y = TOP + 8; hh = N - y; pad = 6
    def flat(im, wd):
        nonlocal x
        im = np.asarray(Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).resize((wd, hh), Image.LANCZOS)).astype(np.float32) / 255; A[y:y + hh, x:x + wd, :3] = im; A[y:y + hh, x:x + wd, 3] = 1; c = [(x + 4) / N, 1 - (y + hh - 4) / N, (x + wd - 4) / N, 1 - (y + 4) / N]; x += wd + pad; return [round(v, 4) for v in c]
    if 'skin' in d: S = TP.load(w, name('skin')); x0, y0, x1, y1 = P.get('skinbox', (0.25, 0, 0.75, 1)); S = S[int(y0 * N):int(y1 * N), int(x0 * N):int(x1 * N)]; t = P.get('skint'); S = np.clip(S * (np.array(t) / 255 / S.mean((0, 1)) if t else 1), 0, 1)
    else: r = np.random.default_rng(5); q = nd.gaussian_filter(r.normal(size=(256, 128)), (26, 1.6)); q2 = nd.gaussian_filter(r.normal(size=(256, 128)), (5, 1)); S = np.clip(stem * (1 + 0.16 * q / q.std() + 0.05 * q2 / q2.std())[..., None], 0, 1)
    o['skin'] = flat(S, 96)
    yy, xx = np.mgrid[0:256, 0:64]; tw = 0.5 + 0.5 * np.sin((xx * 0.55 + yy * 0.5)); o['twine'] = flat(np.array([0.62, 0.52, 0.38]) * (0.55 + 0.5 * tw)[..., None], 40)
    for k in ('cap', 'gill'):
        if k in d:
            I = TP.load(w, name(k)); m = nd.binary_fill_holes(nd.binary_opening(I.max(-1) > 0.2, iterations=2)); lb, _ = nd.label(m); m = lb == 1 + np.argmax(np.bincount(lb.ravel())[1:]); ys, xs = np.where(m); ix = nd.distance_transform_edt(~nd.binary_erosion(m, iterations=6), return_distances=False, return_indices=True); I = I[ix[0], ix[1]][ys.min():ys.max(), xs.min():xs.max()]; l = (I @ LUM)[..., None]; o[k] = flat((l + (I - l) * P.get(k + 'sat', 1)) * np.array(P.get(k + 'k', (1, 1, 1))), hh)
    if 'top' in d: I = TP.load(w, name('top'))[200:824, 200:824]; o['top'] = flat(np.clip(I * np.array(P.get('topk', (1, 1, 1))), 0, 1), hh)
    o['low'] = []
    if 'low' in d:
        C, a, _ = TP.key(w, name('low'), d['bg'], KP); C = np.clip(grade(C) * np.array(P.get('lowk', (1, 1, 1))), 0, 1); Q = parts(a, 3, 0.2)
        cw = min(hh + 40, (N - x) // len(Q)); o['low'] = [put(C, a * m, x + i * cw, y, cw, hh, True) for i, m in enumerate(Q)]
    al = np.clip(A[..., 3], 0, 1); ix = nd.distance_transform_edt(al < 0.5, return_distances=False, return_indices=True); A[..., :3] = A[..., :3][ix[0], ix[1]]; A[..., 3] = al; TP.SIZES = []
    o['leaf'] = TP.uri(A, P.get('q', 84), exact=True, alpha_quality=80); o['chip'] = int('%02x%02x%02x' % tuple(int(v * 255) for v in np.clip(np.array(P['chip']) / 255 if 'chip' in P else chip, 0, 1)), 16)
    f = os.path.join(OUT, w + '.js'); open(f, 'w', newline='\n').write('/* made by tools/afk-plants (plants.py, 2_pack.py) */\n(window.AFKArt = window.AFKArt || {}).plant_%s = %s;\n' % (w, json.dumps(o, separators=(',', ':'))))
    s = A[..., :3] * A[..., 3:] + 0.35 * (1 - A[..., 3:]); Image.fromarray((np.clip(s, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(os.path.join(WD, 's', w + '.png')); print(w, os.path.getsize(f) // 1024, 'KB', n, 'stalks', len(o['low']), 'low', '#%06x' % o['chip'], [c[4:] for c in o['st']])
if __name__ == '__main__':
    WD, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); os.makedirs(os.path.join(WD, 's'), exist_ok=True)
    for w, d in PLANTS.items():
        if not sys.argv[3:] or w in sys.argv[3:]: main(w, d)
