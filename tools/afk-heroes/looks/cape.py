"""The Shieldwarden's capes of looks 3 and 4: a cloth sheet shaped like a cape from the shoulders down, its hem's embroidery laid on from a picture of the flat band. For packgear.py.
python cape.py outdir name json
json: band {pic, box [x0, y0, x1, y1] (shares of the picture: the piece of the band used, its foot the hem's edge), h (metres high on the cape), n (times across the half, mirrored about the middle)}
 braid {box, w} the narrow braid up both sides, turned upright; col [r, g, b] the cloth, gold [r, g, b]; velvet strength; folds, fold (metres deep at the hem), top (half width at the shoulders), hem (half width), len
The frame is the present cape's: metres, y 0 the collar and down from there, -z out from the back. Writes _lo.json, _col, _nrm, _mr, _mask (and _glow none)."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hdet'))
from lab import lab
o, n, P = sys.argv[1], sys.argv[2], json.loads(sys.argv[3]); os.makedirs(o, exist_ok=True); p = lambda s: os.path.join(o, n + s)
LEN, TOP, HEM, NF, FD = P.get('len', 1.08), P.get('top', 0.2), P.get('hem', 0.29), P.get('folds', 9), P.get('fold', 0.034); st = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1); ss = lambda x, a, b: st(x, a, b) ** 2 * (3 - 2 * st(x, a, b))
drop = lambda s: P.get('slope', 0.075) * np.abs(s) ** 1.7        # the top edge: the collar's middle high, the shoulders' ends lower
fph = np.array([0.4, 2.1, 4.4])
def foldz(s, t):   # folds that start at the shoulders and deepen to the hem, no two alike
    w = s * NF * np.pi / 2 * (1 + 0.10 * np.sin(2.3 * s + 0.8)) + 0.25 * np.sin(2.2 * t + 3 * s); a = np.sin(w + fph[0]); f = 0.72 * a + 0.2 * np.sin(2.05 * w + fph[1] + 1.2 * t) + 0.18 * np.sin(0.47 * w + fph[2]); return f * (0.22 * ss(t, 0.0, 0.16) + 0.78 * ss(t, 0.1, 1.0) ** 0.8) * (1 - 0.35 * np.abs(s) ** 4)
def point(s, t):
    y = -drop(s) - t * (LEN - drop(s) + 0.012 * np.cos(s * NF * np.pi / 2) * t); x = s * (TOP + (HEM - TOP) * t ** 0.75); x = x + 0.010 * np.cos(s * NF * np.pi / 2 + fph[0]) * ss(t, 0.15, 1); z = -FD * foldz(s, t) + P.get('wrap', 0.03) * np.abs(s) ** 2.4 * (1 - 0.6 * t); return np.stack([x, y, z], -1)
nx, ny = P.get('grid', [84, 64]); S, Tt = np.meshgrid(np.linspace(-1, 1, nx + 1), np.linspace(0, 1, ny + 1)); V = point(S, Tt); N = np.cross(np.gradient(V, axis=1), np.gradient(V, axis=0)); N /= np.linalg.norm(N, axis=2, keepdims=True); N = np.where(N[..., 2:].mean() > 0, -N, N); idx = []
for j in range(ny):
    for i in range(nx): a = j * (nx + 1) + i; b = a + nx + 1; idx += [a, b, b + 1, a, b + 1, a + 1]
tri = np.array(idx).reshape(-1, 3); v_, n_ = V.reshape(-1, 3), N.reshape(-1, 3); wn = np.einsum('ij,ij->i', np.cross(v_[tri[:, 1]] - v_[tri[:, 0]], v_[tri[:, 2]] - v_[tri[:, 0]]), n_[tri[:, 0]])
if (wn < 0).mean() > 0.5: idx = tri[:, ::-1].ravel().tolist()   # (wound the way it looks)
json.dump({'pos': V.reshape(-1, 3).round(5).tolist(), 'nrm': N.reshape(-1, 3).round(4).tolist(), 'uv': np.stack([(S + 1) / 2, 1 - Tt], 2).reshape(-1, 2).round(5).tolist(), 'idx': idx}, open(p('_lo.json'), 'w'))
W = P.get('res', 2048); u = (np.arange(W) + 0.5) / W; SU, TV = np.meshgrid(u * 2 - 1, u); lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - 0.055)
half = TOP + (HEM - TOP) * TV ** 0.75; XM = SU * half; YH = (1 - TV) * LEN   # metres: across, over the hem
noise = lambda sx, sy, k: (lambda g: g / g.std())(nd.gaussian_filter(np.random.RandomState(k).normal(size=(W, W)), (sy, sx), mode='wrap'))
f = foldz(SU, TV); shade = np.exp(P.get('deep', 0.3) * np.clip(f, -1.3, 0.8) * ss(TV, 0.03, 0.4)) * np.exp(P.get('velvet', 0.05) * noise(26, 60, 1) + 0.03 * noise(5, 14, 2) + 0.05 * noise(0.8, 0.8, 3)); L = lin(np.array(P['col']) / 255.0)[None, None] * shade[..., None]; G = np.zeros((W, W)); H = np.zeros((W, W))
pic = np.asarray(Image.open(P['band']['pic']).convert('RGB')).astype(np.float32) / 255; ph, pw = pic.shape[:2]; lb = lab(pic.astype(np.float64)); am = nd.gaussian_filter(st(lb[..., 2] - 0.45 * lb[..., 1], *P.get('key', [6, 15])), 0.6); lm = lin(pic) @ np.array([0.2126, 0.7152, 0.0722]); al = am > 0.5; rel = np.log(np.maximum(lm, 1e-3)); rel = rel - nd.gaussian_filter(rel * al, 25) / np.maximum(nd.gaussian_filter(al.astype(float), 25), 1e-3); rel = np.clip(rel, -1.2, 0.6) * al
def lay(px, py, m):   # the picture at px, py (its pixels) where m: gold thread over the cloth
    global L, G, H
    a = nd.map_coordinates(am, [py, px], order=1, mode='constant') * m; d = nd.map_coordinates(rel, [py, px], order=1, mode='nearest'); c = lin(np.array(P['gold']) / 255.0)[None, None] * np.exp(np.clip(d * 0.75, -1.1, 0.4))[..., None]; ed = np.clip(nd.gaussian_filter(a, 3) - a, 0, 1) * 0.9; L = L * (1 - ed)[..., None]; L = L * (1 - a[..., None]) + c * a[..., None]; G = np.maximum(G, a); H = np.maximum(H, a * (1 + 0.35 * d))
if P.get('braid'):
    b = P['braid']; x0, y0, x1, y1 = b['box']; w = b['w']; e = half - np.abs(XM) - b.get('in', 0.004); ln = w * (x1 - x0) * pw / ((y1 - y0) * ph); q = (YH / ln) % 2; q = np.where(q > 1, 2 - q, q); lay((x0 + q * (x1 - x0)) * pw, (y0 + np.clip(e / w, 0, 1) * (y1 - y0)) * ph, (e > 0) & (e < w))
b = P['band']; x0, y0, x1, y1 = b['box']; span = HEM / b.get('n', 1); q = np.abs(XM) / span; k = np.floor(q); q = q - k; q = np.where(k % 2 == 1, 1 - q, q); keep = 1.0
if P.get('braid'): keep = (half - np.abs(XM)) > P['braid']['w'] * b.get('clear', 0.0)
lay((x0 + q * (x1 - x0)) * pw, (y1 - (YH - b.get('up', 0.002)) / b['h'] * (y1 - y0)) * ph, (YH > b.get('up', 0.002)) & (YH < b['h']) & keep)
img = lambda A, s: Image.fromarray((np.clip(A, 0, 1) * 255 + 0.5).astype(np.uint8)).save(p(s)); img(srgb(L), '_col.png'); img(np.stack([G * 0, G, 1 - G], 2), '_mask.png'); img(np.stack([1 - G, 0.88 - 0.38 * G, 0.75 * G], 2), '_mr.png')
hh = nd.gaussian_filter(H, 1.2) * 4.5 + 0.10 * noise(0.9, 0.9, 5) * (1 - G); gy, gx = np.gradient(hh); nn = np.stack([-gx, gy, np.ones_like(gx)], -1); nn /= np.linalg.norm(nn, axis=2, keepdims=True); Image.fromarray(((nn + 1) * 127.5).astype(np.uint8)).save(p('_nrm.png'))
print(n, len(idx) // 3, 'tris; gold share %.3f' % G.mean(), 'box', V.reshape(-1, 3).min(0).round(3), V.reshape(-1, 3).max(0).round(3))
