"""Depthcrawl AFK heroes: a clean cloth cape from a gear.py cape sheet (its <name>_lo.json), for packgear.py.
python capecloth.py src_outdir src_name out_outdir out_name [--col R,G,B] [--folds 9] [--fold 0.014] [--res 1024]
The image-to-3D cape (a sheet cast onto the model from behind) keeps its depth (how it wraps round the back), smoothed; the sides
are made straight (each row's half width fitted by a line down the height, not the cast's staircase), the hem even, and soft
vertical folds that deepen toward the hem are added. Its maps are made, not baked: wool of one colour (the bake of the projected
picture came out speckled and its normal map was noise) shaded by the sheet's own folds and hollows, a darker hem and collar band
with a stitch line, a fine weave in the normal map, no metal. Writes <out_name>_lo.json, _col.png, _nrm.png, _mr.png."""
import sys, os, json, argparse
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.interpolate import griddata
ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('sname'); ap.add_argument('out'); ap.add_argument('name')
ap.add_argument('--col', default='88,18,24'); ap.add_argument('--folds', type=float, default=9); ap.add_argument('--fold', type=float, default=0.014)
ap.add_argument('--nx', type=int, default=44); ap.add_argument('--ny', type=int, default=96); ap.add_argument('--res', type=int, default=1024)
a = ap.parse_args()
R = json.load(open(os.path.join(a.src, a.sname + '_lo.json')))
P = np.array(R['pos'])                      # game frame: x across, y up (0 at the collar, negative down), z toward the hero's front
ytop, ybot = P[:, 1].max(), P[:, 1].min()
# each row's half width, fitted by a line in y (the cast's sides come in steps)
rows = np.linspace(ytop, ybot, 40); hw = []
for i in range(len(rows) - 1):
    m = (P[:, 1] <= rows[i]) & (P[:, 1] > rows[i + 1])
    if m.any(): hw.append(((rows[i] + rows[i + 1]) / 2, np.abs(P[m, 0]).max()))
hw = np.array(hw); A = np.polyfit(hw[:, 0], hw[:, 1], 1)
half = lambda y: np.polyval(A, y)
print('half width top %.3f hem %.3f' % (half(ytop), half(ybot)))
# the depth field z(x, y) from the sheet, smoothed (a 2 cm blur), filled past its edges with the nearest
GX, GY = np.meshgrid(np.linspace(-0.4, 0.4, 161), np.linspace(ytop, ybot, 221))
Z = griddata(P[:, :2], P[:, 2], (GX, GY), method='linear')
Zn = griddata(P[:, :2], P[:, 2], (GX, GY), method='nearest'); Z = np.where(np.isnan(Z), Zn, Z)
Z = ndimage.gaussian_filter(Z, 4)
def zat(x, y):
    i = (ytop - y) / (ytop - ybot) * 220; j = (x + 0.4) / 0.8 * 160
    return ndimage.map_coordinates(Z, [np.clip(i, 0, 220), np.clip(j, 0, 160)], order=1, mode='nearest')
# the grid: s across (-1..1), t down (0 at the collar, 1 at the hem; the hem a touch higher at the sides)
nx, ny = a.nx, a.ny
s = np.linspace(-1, 1, nx + 1); t = np.linspace(0, 1, ny + 1)
S, Tt = np.meshgrid(s, t)
Y = ytop + Tt * ((ybot + 0.025 * S ** 2) - ytop)
X = S * half(Y)
Zb = zat(X.ravel(), Y.ravel()).reshape(X.shape)
amp = 0.003 + a.fold * Tt ** 1.15
ph = np.sin(np.pi * S * a.folds / 2 + 0.6) + 0.35 * np.sin(np.pi * S * a.folds * 1.37 + 1.9 + 3 * Tt)
Zf = -amp * ph                               # (a ridge stands out from the back: toward -z)
Zf *= np.clip(Tt / 0.12, 0, 1)                # (the yoke stays smooth)
V = np.stack([X, Y, Zb + Zf], 2)
# normals (the outside faces the hero's back, -z), uvs planar
dU = np.gradient(V, axis=1); dV = np.gradient(V, axis=0)
Nn = np.cross(dU, dV); Nn /= np.maximum(np.linalg.norm(Nn, axis=2, keepdims=True), 1e-9)
if Nn[..., 2].mean() > 0: Nn = -Nn
UV = np.stack([(S + 1) / 2, 1 - Tt], 2)
idx = []
for j in range(ny):
    for i in range(nx):
        q0, q1, q2, q3 = j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i
        idx += [q0, q3, q2, q0, q2, q1]
os.makedirs(a.out, exist_ok=True)
json.dump({'pos': V.reshape(-1, 3).round(5).tolist(), 'nrm': Nn.reshape(-1, 3).round(4).tolist(), 'uv': UV.reshape(-1, 2).round(5).tolist(), 'idx': idx},
          open(os.path.join(a.out, a.name + '_lo.json'), 'w'))
# ---- the maps (texel (u, v) -> (s, t) directly)
W = a.res; rng = np.random.RandomState(11)
u = (np.arange(W) + 0.5) / W; vv = (np.arange(W) + 0.5) / W
SU, TV = np.meshgrid(u * 2 - 1, 1 - vv)       # image rows from the top: t from 0
Yt = ytop + TV * ((ybot + 0.025 * SU ** 2) - ytop); Xt = SU * half(Yt)
zb = zat(Xt.ravel(), Yt.ravel()).reshape(Xt.shape)
ampt = 0.003 + a.fold * TV ** 1.15
pht = np.sin(np.pi * SU * a.folds / 2 + 0.6) + 0.35 * np.sin(np.pi * SU * a.folds * 1.37 + 1.9 + 3 * TV)
# shade: fold ridges lighter, the hollows between darker; the big wrap (smoothed depth) a little darker toward the sides
fold = -pht * np.clip(TV / 0.12, 0, 1) * (ampt / (0.003 + a.fold))
cav = zb - ndimage.gaussian_filter(zb, 60)
shade = 0.86 + 0.12 * fold - 2.5 * cav
def noise(sig, seed, sx=1, sy=1):
    g = ndimage.gaussian_filter(np.random.RandomState(seed).normal(size=(W, W)), (sig * sy, sig * sx)); return g / max(g.std(), 1e-6)
shade *= 1 + 0.018 * noise(8, 3, 0.4, 3) + 0.008 * noise(1.5, 4)       # long streaks of the weave, fine fuzz
hem = np.clip((TV - 0.972) / 0.006, 0, 1); col_band = np.clip((0.02 - TV) / 0.006, 0, 1)
shade *= 1 - 0.18 * np.maximum(hem, col_band)
stitch = (np.abs(TV - 0.962) < 0.0016) & (np.sin(SU * 260) > 0.1)
shade *= np.where(stitch, 0.78, 1)
base = np.array([float(c) for c in a.col.split(',')]) / 255
lin = np.where(base <= 0.04045, base / 12.92, ((base + 0.055) / 1.055) ** 2.4)
C = np.clip(lin[None, None, :] * shade[..., None], 0, 1)
srgb = np.where(C <= 0.0031308, C * 12.92, 1.055 * C ** (1 / 2.4) - 0.055)
Image.fromarray((srgb * 255 + 0.5).astype(np.uint8)).save(os.path.join(a.out, a.name + '_col.png'))
# normal map: the weave only (the folds are in the mesh)
h = 0.6 * noise(0.8, 5) + 0.4 * np.sin(np.arange(W)[None, :] * 1.9) * np.sin(np.arange(W)[:, None] * 1.9)
gx = ndimage.sobel(h, 1) * 0.012; gy = ndimage.sobel(h, 0) * 0.012
n = np.stack([-gx, gy, np.ones_like(h)], 2); n /= np.linalg.norm(n, axis=2, keepdims=True)
Image.fromarray(((n * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8)).save(os.path.join(a.out, a.name + '_nrm.png'))
mr = np.zeros((64, 64, 3), np.uint8); mr[..., 0] = 255; mr[..., 1] = 235; mr[..., 2] = 0
Image.fromarray(mr).save(os.path.join(a.out, a.name + '_mr.png'))
print('cape', V.shape[0] * V.shape[1], 'points', len(idx) // 3, 'triangles')
