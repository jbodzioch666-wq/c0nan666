"""The elf's head out of two models (both through elfhead.py, each bent to the sheet, then headparts.py): the face, ears, crown leaves and front braids of the one made from the three-quarter
picture, and the back of the hair (the crown braid's join, the middle braid, the two thin leafed ones) of the one made from the picture from behind.
python headjoin.py front.npz back.npz out.npz json{"f": [kb, txb, ks, txs, tys], "b": [the same]} (each model's last `b` and `s` fits, as elfhead.py printed them), "y": where they meet
(behind the ears), "lap", "drop": [[|x|0 |x|1 y0 y1 z0 z1 kind|-1] ...] of the back model} [check.jpg]"""
import sys, json
import numpy as np
A, B = [dict(np.load(f)) for f in sys.argv[1:3]]; P = json.loads(sys.argv[4]); V = B['V'].astype(float); (kf, xf, sf, yf, zf), (kb, xb, sb, yb, zb) = P['f'], P['b']
V = np.stack([-((-V[:, 0] * kb + xb) - xf) / kf, -((-V[:, 1] * sb + yb) - yf) / sf, (zf - (zb - V[:, 2] * sb)) / sf], 1); Y, L = P['y'], P['lap']
def cut(V, C, F, k, keep): f = F[keep[F].all(1)]; u, i = np.unique(f, return_inverse=True); return V[u], C[u], i.reshape(-1, 3), k[u]
kb_ = B['kind']; keep = (V[:, 1] > Y - L - 0.08 * (V[:, 2] < 0.6) * (np.abs(V[:, 0]) > 0.125)) & ~((kb_ == 1) & (np.abs(V[:, 0]) > 0.14) & (V[:, 2] > 0.5)); kb_ = np.where(kb_ == 1, 2, kb_)
for x0, x1, y0, y1, z0, z1, k in P.get('drop', []): keep &= ~((np.abs(V[:, 0]) > x0) & (np.abs(V[:, 0]) < x1) & (V[:, 1] > y0) & (V[:, 1] < y1) & (V[:, 2] > z0) & (V[:, 2] < z1) & ((kb_ == k) | (k < 0)))
b = cut(V, B['C'], B['F'], kb_, keep); a = A['V'].astype(float); ka = A['kind']; r = np.interp(a[:, 2], [0.0, 0.45, 0.75, 1.0], [Y - 0.04, Y, Y, Y]) + 0.035 * (np.abs(a[:, 0]) > 0.13) * (a[:, 2] < 0.62) * (a[:, 2] > 0.25); a_ = cut(a, A['C'], A['F'], ka, (a[:, 1] < r + L) | (ka == 1) | (ka == 3) & (np.abs(a[:, 0]) > 0.15))
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
def big(q, n): v, c, f, k = q; lb = connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), shape=(len(v),) * 2), False)[1]; s = np.bincount(lb); return cut(v, c, f, k, s[lb] > n)
# (the front model's own back hair, a little smaller, kept under the other's: no hole to look through)
u = cut(a, A['C'], A['F'], ka, (ka == 2) & (a[:, 1] > r - 0.01) & (a[:, 2] > 0.68)); k_ = np.clip((u[0][:, 1] - Y + 0.01) / 0.06, 0, 1) * P.get('under', 0.045); c_ = np.stack([0 * u[0][:, 0], 0 * u[0][:, 1] + 0.0, np.minimum(u[0][:, 2], 0.72)], 1); d_ = c_ - u[0]; u[0][:] += d_ / np.maximum(np.linalg.norm(d_, axis=1), 1e-6)[:, None] * k_[:, None]
a_, b, u = big(a_, 400), big(b, 400), big(u, 400); a_ = (np.r_[a_[0], u[0]], np.r_[a_[1], u[1]], np.r_[a_[2], u[2] + len(a_[0])], np.r_[a_[3], u[3]]); np.savez(sys.argv[3], V=np.r_[a_[0], b[0]].astype(np.float32), C=np.r_[a_[1], b[1]].astype(np.float32), F=np.r_[a_[2], b[2] + len(a_[0])], kind=np.r_[a_[3], b[3]].astype(np.int8)); print('front', len(a_[0]), 'back', len(b[0]))
if len(sys.argv) > 5:
    from PIL import Image
    W = []; s = lambda c: np.clip(c, 0, 1) ** (1 / 2.2)
    for tint in (0, 1):
        for ang in (0, 45, 90, 135, 180, 270):
            t = np.radians(ang); im = np.full((760, 330, 3), .2); X, K, Nn = [], [], []
            for q, tc in ((a_, [1, .8, .5]), (b, [.5, .75, 1])):
                T = q[0][q[2]]; n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]; rg = np.random.default_rng(0)
                for _ in range(4): r_ = rg.random((len(T), 2)); m = r_.sum(1) > 1; r_[m] = 1 - r_[m]; X.append(T[:, 0] * (1 - r_.sum(1))[:, None] + T[:, 1] * r_[:, :1] + T[:, 2] * r_[:, 1:]); K.append(np.full((len(T), 3), tc) if tint else s(q[1])[q[2][:, 0]]); Nn.append(n)
            X, K, Nn = map(np.concatenate, (X, K, Nn)); hx = X[:, 0] * np.cos(t) - X[:, 1] * np.sin(t); dy = X[:, 0] * np.sin(t) + X[:, 1] * np.cos(t); n2 = Nn[:, 0] * np.sin(t) + Nn[:, 1] * np.cos(t); lt = np.clip(-(n2 * .75 + (Nn[:, 0] * np.cos(t) - Nn[:, 1] * np.sin(t)) * .4 - Nn[:, 2] * .5), 0, 1); i = np.argsort(-dy); im[np.clip((750 - X[i, 2] * 720).astype(int), 0, 759), np.clip((hx[i] * 480 + 165).astype(int), 0, 329)] = K[i] * (.4 + .6 * lt[i])[:, None]; W.append(im)
    Image.fromarray((np.concatenate([np.concatenate(W[:6], 1), np.concatenate(W[6:], 1)], 0).clip(0, 1) * 255).astype(np.uint8)).save(sys.argv[5], quality=92)
