"""Depthcrawl AFK heroes: a head model (TRELLIS bust) painted point by point from pictures of it from four sides - the user's own sheets (front, three-quarter,
profile facing right, back) - before bust.py puts it on a body. One painted head a race, so both its bodies wear the same one.
python headpaint.py config.json    config: {"glb", "yaw" (turns its face to the front), "out": "<file>.npz", "views": {"f": {"pic", "mask", "a": 0}, "q": {"a": 42}, "s": {"a": 90}, "b": {"a": 180}},
  "zc": [a share of the height for each view under which the outline is not compared (clothes)], "marks": {"f": [[[x, z], [u, v]] ...]} (in the view's own plane and picture pixels), "bend": ["s", "f"]}
The camera of a view stands `a` degrees round toward the character's right hand: u = x cos a - y sin a. Each picture is fitted (scale, place, angle) to the model's
outline, laid on it by register.py's demons, the model bent to the views in `bend` (profile: fore and aft; front: across and up), then every point takes the
pictures that see it squarely. Writes points, colours, triangles, how well seen; and <out>_reg.jpg, <out>_view.jpg to check."""
import sys, os, json, struct
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
H_ = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H_); from lab import s2l, l2s
src = open(os.path.join(H_, '..', 'register.py')).read(); g = {'np': np, 'ndimage': ndimage, 'V': None, 'C': None, 's2': l2s}
exec(src[src.index('def splat'):src.index('def whole')], g); exec(src[src.index('def demons'):src.index('SP = os.path.join')], g); exec(src[src.index('def rbf'):src.index('QW = 672')], g); splat, demons, rbf = g['splat'], g['demons'], g['rbf']
P = json.load(open(sys.argv[1])); base = os.path.splitext(P['out'])[0]
def glb(f, yaw):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); D = b[28 + n:]; pr = J['meshes'][0]['primitives'][0]
    def acc(i): a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[a['componentType']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; x = np.frombuffer(D, t, a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c); return x / np.iinfo(t).max if a.get('normalized') else x
    B = acc(pr['attributes']['POSITION']).astype(float); C = acc(pr['attributes']['COLOR_0'])[:, :3].astype(float); F = acc(pr['indices']).reshape(-1, 3).astype(np.int64); a = np.radians(yaw)
    B = np.stack([np.cos(a) * B[:, 0] - np.sin(a) * B[:, 2], B[:, 1], np.sin(a) * B[:, 0] + np.cos(a) * B[:, 2]], 1); B = np.stack([B[:, 0], -B[:, 2], B[:, 1]], 1); B -= (B.min(0) + B.max(0)) / 2; return B / np.ptp(B[:, 2]), C, F
if P['glb'].endswith('.npz'): z = np.load(P['glb']); V, C, F = z['V'].astype(float), z['C'].astype(float), z['F']
else: V, C, F = glb(P['glb'], P.get('yaw', 0))
V[:, 2] -= P.get('z0', V[:, 2].min()); QW = 512   # (z0: the foot the landmarks were read from, when the model has got a longer neck since, solid.py)
def normals(V): N = np.zeros_like(V); f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); [np.add.at(N, F[:, k], f) for k in range(3)]; return N / np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]
def turn(X, a, m=1): t = np.radians(a); x = X[:, 0] * m; return np.stack([x * np.cos(t) - X[:, 1] * np.sin(t), x * np.sin(t) + X[:, 1] * np.cos(t), X[:, 2]], 1)
views = P['views']; REG = {}
MI = {}   # (each landmark's own point of the model, so that it moves with it when it is bent: `marks` places are read off the model as it came, grid.py)
for k_, ms in P.get('marks', {}).items():
    X = turn(V, views[k_]['a']); MI[k_] = []
    for (x, z_), _ in ms: d = np.hypot(X[:, 0] - x, X[:, 2] - z_); c_ = np.where(d < max(0.004, d.min() * 1.5))[0]; MI[k_].append(c_[np.argmin(X[c_, 1])])
def fit(k_):   # the view's scale, place and angle by the outline above zc
    v = views[k_]; im = Image.open(v['pic']).convert('RGB'); q = im.width / QW; im = np.asarray(im.resize((QW, round(im.height / q)), Image.LANCZOS)).astype(float) / 255; H, W = im.shape[:2]; mk = np.asarray(Image.open(v['mask']).convert('L').resize((W, H), Image.LANCZOS)) > 127; zc = P['zc'][k_]
    rng = np.random.default_rng(0); S = V[rng.choice(len(V), min(len(V), 160000), False)]
    def sil(p): X = turn(S, p[3]); u = np.round(X[:, 0] * p[0] + p[1]).astype(int); y = np.round(p[2] - X[:, 2] * p[0]).astype(int); ok = (u >= 0) & (u < W) & (y >= 0) & (y < H); m = np.zeros((H, W), bool); m[y[ok], u[ok]] = True; return ndimage.binary_closing(m, iterations=2)
    def iou(p): m = sil(p); r = int(p[2] - zc * p[0]); a, b = m[:max(r, 1)], mk[:max(r, 1)]; return (a & b).sum() / max(1, (a | b).sum())
    rows = np.where(mk.any(1))[0]; k0 = v.get('k', (H - rows.min()) / 1.0 / 1.0) if 'k' in v else None; best, bi = None, -1; X = turn(S, v['a']); top = S[:, 2].max()
    for s in ([v['k']] if 'k' in v else np.linspace(0.55, 1.15, 13) * H):
        ur = np.where(mk[:int(rows.min() + (top - zc) * s)].any(0))[0]; hx = X[X[:, 2] > zc, 0]; p = (s, (ur.min() + ur.max()) / 2 - (hx.min() + hx.max()) / 2 * s, rows.min() + top * s, float(v['a'])); i = iou(p)
        if i > bi: best, bi = p, i
    st = [best[0] * 0.03, 8, 8, 4]
    for _ in range(80):
        imp = False
        for j in range(4):
            for d in (-1, 1):
                p = list(best); p[j] += d * st[j]
                if abs(p[3] - v['a']) > v.get('da', 0) + 1e-6: continue
                i = iou(p)
                if i > bi: best, bi, imp = tuple(p), i, True
        if not imp:
            st = [x * 0.5 for x in st]
            if st[1] < 0.3: break
    return best, bi, im, mk, q
def lay(k_):
    (k, tx, ty, a), bi, im, mk, q = fit(k_); H, W = im.shape[:2]; X = turn(V, a); ren, full = splat(k, tx, ty, W, H, -1, X, np.clip(C, 0, 1), 2); r = max(1, int(ty - P['zc'][k_] * k)); m2, f2 = mk.copy(), full.copy(); m2[r:] = False; f2[r:] = False; D0 = None
    ms = P.get('marks', {}).get(k_)
    if ms: M_ = turn(V[MI[k_]], a); A = np.stack([M_[:, 0] * k + tx, ty - M_[:, 2] * k], 1); D0 = tuple(rbf(A, np.array([[u / q, w / q] for _, (u, w) in ms]), W, H))
    dx, dy = demons(ren, im, f2, m2, P.get('wc', 0.6), D0, ((4, 60, 7), (2, 60, 8), (1, 30, 9)) if not ms else ((2, 30, 9), (1, 20, 9)))
    if ms:   # (the landmarks again: colours alone draw an eye off its lid)
        A2 = A + 0; at = [A2[:, 1], A2[:, 0]]; e = np.array([[u / q, w / q] for _, (u, w) in ms]) - A2 - np.stack([ndimage.map_coordinates(f, at, order=1) for f in (dx, dy)], 1); s2_ = (0.05 * k) ** 2; yy, xx = np.mgrid[0:H, 0:W].astype(float); wt = np.exp(-((xx[..., None] - A2[:, 0]) ** 2 + (yy[..., None] - A2[:, 1]) ** 2) / (2 * s2_)); sw = wt.sum(-1); dx += (wt @ e[:, 0]) / np.maximum(sw, 1); dy += (wt @ e[:, 1]) / np.maximum(sw, 1)
    yy, xx = np.mgrid[0:H, 0:W].astype(float); wa = np.stack([ndimage.map_coordinates(im[..., c], [yy + dy, xx + dx], order=1) for c in range(3)], -1); e = full ^ ndimage.binary_erosion(full); wa[e] = [1, 0, 1]; print(k_, 'iou %.3f k %.1f tx %.1f ty %.1f a %.1f shift max %.1f px' % (bi, k, tx, ty, a, np.hypot(dx, dy)[f2].max()))
    REG[k_] = dict(k=k, tx=tx, ty=ty, a=a, dx=dx, dy=dy, mk=mk, q=q, sheet=np.concatenate([im, wa, ren], 1))
def at(k_, X):   # a point's place in the view's picture (pixels at QW)
    R = REG[k_]; u, v = X[:, 0] * R['k'] + R['tx'], R['ty'] - X[:, 2] * R['k']; d = [ndimage.map_coordinates(R[c], [v, u], order=1, mode='nearest') for c in ('dx', 'dy')]; return u, v, u + d[0], v + d[1]
for k_ in P.get('bend', []):   # the model moved to where the picture has it (a smooth part of the field only; nothing under the neck)
    lay(k_); R = REG[k_]; R['dx'], R['dy'] = [ndimage.gaussian_filter(R[c], 4) for c in ('dx', 'dy')]; X = turn(V, R['a']); u, v, u2, v2 = at(k_, X); w = np.clip((V[:, 2] - P['bendz'][0]) / (P['bendz'][1] - P['bendz'][0]), 0, 1); du = (u2 - u) / R['k'] * w; dz = -(v2 - v) / R['k'] * w; t = np.radians(R['a']); V += np.stack([du * np.cos(t), -du * np.sin(t), dz], 1); print('bent to', k_, 'most %.4f' % np.hypot(du, dz).max())
for k_ in views: lay(k_)
N = normals(V); nv = len(V)
if P.get('fine'):   # ([|x|, y most, z0, z1, points a triangle]: the face front painted finer than the model's points lie - an iris is 14 of them across; written to <out>_fine.npz for photobake.py)
    b = P['fine']; q_ = (np.abs(V[:, 0]) < b[0]) & (V[:, 1] < b[1]) & (V[:, 2] > b[2]) & (V[:, 2] < b[3]); f_ = F[q_[F].all(1)]; rg = np.random.default_rng(3); w_ = rg.dirichlet((1, 1, 1), (len(f_), b[4])); mix = lambda x: (x[f_][:, None] * w_[..., None]).sum(2).reshape(-1, 3); V, N, C = np.r_[V, mix(V)], np.r_[N, mix(N)], np.r_[C, mix(C)]; N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); num = np.zeros_like(C); den = np.zeros(len(C)); own = s2l(l2s(np.clip(C, 0, 1)))
for k_ in views:
    v = views[k_]; R = REG[k_]; im = s2l(np.asarray(Image.open(v['pic']).convert('RGB')).astype(np.float64) / 255); inn = ndimage.distance_transform_edt(R['mk'])
    for m in (1, -1) if v.get('mirror') else (1,):
        X = turn(V, R['a'], m); n = turn(N, R['a'], m); u, w, u2, w2 = at(k_, X); g_ = R['k'] * 1.0; H, W = R['mk'].shape; zb = np.full((H, W), 9.0); ui, wi = np.clip(np.round(u).astype(int), 0, W - 1), np.clip(np.round(w).astype(int), 0, H - 1); np.minimum.at(zb, (wi, ui), X[:, 1]); zb = ndimage.minimum_filter(zb, 3); vis = smooth(zb[wi, ui] - X[:, 1], -0.016, -0.006)
        ok = smooth(np.array(ndimage.map_coordinates(inn, [w2, u2], order=1)), 0.8, 3.0) * (u2 > 1) * (u2 < W - 2) * (w2 < H - 2); f = smooth(-n[:, 1], *v.get('face', [0.15, 0.75])); W_ = (vis * ok * f * v.get('w', 1) * (v['mirror'] if m < 0 else 1)); W_ = W_ ** 2
        if P.get('front') and k_ != 'f': b = P['front']; W_ = W_ * (1 - smooth(b[0] - np.abs(V[:, 0]), 0, 0.03) * smooth(b[1] - V[:, 1], 0, 0.03) * smooth(V[:, 2] - b[2], 0, 0.02) * smooth(b[3] - V[:, 2], 0, 0.02))   # ([|x|, y, z0, z1]: eyes, nose and mouth from one picture only: two of them make two pairs of lids)
        c = np.stack([ndimage.map_coordinates(im[..., i], [(w2 + 0.5) * R['q'] - 0.5, (u2 + 0.5) * R['q'] - 0.5], order=1, mode='nearest') for i in range(3)], 1)
        for q_ in P.get('kinds', []):   # (what the model says a point is: a picture's colour that cannot be that is not taken)
            if m == 1 and k_ == list(views)[0] and 'mask_' not in q_: L_ = own.max(1); r_ = own[:, 0] / np.maximum(own[:, 2], 1e-4); q_['mask_'] = (L_ >= q_['L'][0]) & (L_ < q_['L'][1]) & (r_ >= q_['rb'][0]) & (r_ < q_['rb'][1]) & (V[:, 1] > q_.get('ymin', -9)) & (V[:, 2] < q_.get('zmax', 9))
            rb = c[:, 0] / np.maximum(c[:, 2], 1e-4); W_ = W_ * np.where(q_['mask_'] & ~((rb >= q_['pic'][0]) & (rb < q_['pic'][1]) & (c.max(1) < q_.get('Lmax', 9))), 0, 1)
        num += c * W_[:, None]; den += W_
seen = smooth(den, 0.02, 0.12); col = num / np.maximum(den, 1e-9)[:, None]
# the unseen: the model's own colour there, brought to the nearest seen points' (hair to hair, skin to skin: by place and by the model's own colour)
sr = np.where(seen > 0.95)[0]; sr = sr[:: max(1, len(sr) // 200000)]; fe = lambda i: np.c_[V[i] * 1.0, np.sqrt(own[i]) * 0.25]; ds = np.where(seen < 0.999)[0]; d, i = cKDTree(fe(sr)).query(fe(ds), k=8, workers=-1); w = 1 / (d + 0.004) ** 2; w /= w.sum(1, keepdims=True); nb = (col[sr[i]] * w[..., None]).sum(1); no = (own[sr[i]] * w[..., None]).sum(1); fl = nb * np.clip((own[ds].mean(1) + 0.01) / (no.mean(1) + 0.01), 0.55, 1.5)[:, None]; col[ds] = col[ds] * seen[ds][:, None] + fl * (1 - seen[ds][:, None])
if P.get('light'):   # (the pictures' own soft light and shade taken out of the skin, by `k`: the game lights it once more; freckles, pores, lids and lips stay. Skin: `rb` red over blue, not darker than
    # `dark` of the middle; s how wide a shade is; hue k for the colour; brow: how much the dark brows are lifted; z the lowest, box [|x|, y] where)
    q = P['light']; Y = col @ [0.2126, 0.7152, 0.0722]; fr = (V[:, 1] < q['y']) & (V[:, 2] > q['z'][0]) & (V[:, 2] < q['z'][1]); rb_ = col[:, 0] / np.maximum(col[:, 2], 1e-4); m0 = fr & (rb_ > q['rb']) & (rb_ < 9) & (col[:, 1] < 0.62 * col[:, 0]); med = np.median(col[m0 & (np.abs(V[:, 0]) < 0.17)], 0); my = med @ [0.2126, 0.7152, 0.0722]; sk = m0 & (Y > q['dark'] * my)
    g_ = 0.006; lo = V.min(0) - 0.05; sh = np.ceil((V.max(0) + 0.05 - lo) / g_).astype(int); ic = tuple(((V[sk] - lo) / g_).astype(int).T); LC = np.log(np.clip(col, 1e-4, 9)); den_ = np.zeros(sh); np.add.at(den_, ic, 1); den_ = ndimage.gaussian_filter(den_, q['s'] / g_); at_ = ((V - lo) / g_ - 0.5).T; fl = []
    for c_ in range(3): n_ = np.zeros(sh); np.add.at(n_, ic, LC[sk, c_]); fl.append(ndimage.map_coordinates(ndimage.gaussian_filter(n_, q['s'] / g_), at_, order=1) / np.maximum(ndimage.map_coordinates(den_, at_, order=1), 1e-6))
    fl = np.stack(fl, 1) - np.log(med); y_ = fl.mean(1, keepdims=True); yes = smooth(rb_, q['rb'] * 0.8, q['rb']) * smooth(Y, 0.15 * my, 0.4 * my) * smooth(ndimage.map_coordinates(den_, at_, order=1), 0.02, 0.2) * smooth(q['y'] + 0.02 - V[:, 1], 0, 0.04) * smooth(V[:, 2] - q['z'][0], 0, 0.03); tg_ = np.array(q.get('tint', [1, 1, 1])); hr_ = smooth(q['dark'] * my - Y, 0, 0.3 * my) * fr * (np.abs(V[:, 0]) < 0.16) * smooth(0.6 - V[:, 2], 0, 0.02)
    hf = LC.mean(1) - np.log(med).mean() - y_[:, 0]; ln_ = smooth(V[:, 1], -0.09, -0.05) * smooth(q.get('line', 0) - V[:, 2], 0, 0.03) * smooth(own[:, 0] / np.maximum(own[:, 2], 1e-4), 1.8, 2.1)   # (line: under this height, behind the chin, the skin is one tone with half its own detail: dark cracks of the model's and a bright rim along the jaw read as a cut)
    ch = np.clip(-(q['k'] * y_ + q['hue'] * (fl - y_)), -0.9, 0.9); col = np.clip(col * np.exp(ch * np.maximum(yes, hr_ * 0.5)[:, None]) * (1 + (tg_ - 1) * yes[:, None]) * (1 + (q.get('brow', 1) - 1) * hr_)[:, None], 0, 1); col = col * (1 - ln_[:, None]) + med * tg_ * np.exp(0.5 * np.clip(hf, -0.3, 0.3))[:, None] * ln_[:, None]; print('skin points', int(sk.sum()), 'middle', med.round(3), 'shade most', np.abs(y_[sk]).max().round(2))
for z0, hw, xm, dp, g_ in P.get('rings', []):   # ([z, half height, |x| least, how far in from the ear's back edge, how bright]: a silver cuff round the ear's edge; in the pictures a few pixels, smeared to skin)
    for s_ in (-1, 1):
        m_ = (np.abs(V[:, 2] - z0) < hw) & (V[:, 0] * s_ > xm); 
        m_ &= (own[:, 0] > 2 * own[:, 2])
        if m_.any(): m_ &= V[:, 1] > np.percentile(V[m_, 1], 99.5) - dp; u_ = (V[m_, 2] - z0) / hw; col[m_] = (g_ * (0.25 + 0.75 * np.clip(1 - np.abs(u_ - 0.25) * 1.1, 0, 1)))[:, None] * np.array([0.96, 0.98, 1.0])
if len(V) > nv: np.savez(base + '_fine.npz', V=np.r_[V[nv:], V[:nv]].astype(np.float32), C=np.r_[col[nv:], col[:nv]].astype(np.float32)); V, C, col, seen, N = V[:nv], C[:nv], col[:nv], seen[:nv], N[:nv]
print('points', len(V), 'seen %.2f' % float((seen > 0.5).mean())); np.savez(P['out'], V=V.astype(np.float32), C=col.astype(np.float32), F=F, seen=seen.astype(np.float32), own=np.clip(C, 0, 1).astype(np.float32)); json.dump({k_: [[[round(float(q_), 5) for q_ in turn(V[[i_]], views[k_]['a'])[0][[0, 2]]], m_[1]] for i_, m_ in zip(MI[k_], P['marks'][k_])] for k_ in MI}, open(base + '_marks.json', 'w'))
sh = [Image.fromarray((np.clip(REG[k_]['sheet'], 0, 1) * 255).astype(np.uint8)) for k_ in views]; W = Image.new('RGB', (sum(s.width for s in sh) // 2, sh[0].height // 2 * 1)); x = 0
for s in sh: s = s.resize((s.width // 2, s.height // 2)); W.paste(s, (x, 0)); x += s.width
W.save(base + '_reg.jpg', quality=90); out = []
for a in (0, 42, 90, 180, 270, 318):
    X = turn(V, a); k = 760 / 1.04; ren, full = splat(k, 300, 780, 600, 800, -1, X, np.clip(col * (0.55 + 0.6 * np.clip(turn(N, a) @ np.array([-0.4, -0.75, 0.5]), 0, 1))[:, None], 0, 1), 1); out.append(np.where(full[..., None], ren, 0.2))
Image.fromarray((np.clip(np.concatenate(out, 1), 0, 1) * 255).astype(np.uint8)).resize((1980, 440), Image.LANCZOS).save(base + '_view.jpg', quality=92)
