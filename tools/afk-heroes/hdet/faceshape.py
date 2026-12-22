"""Depthcrawl AFK heroes: a TRELLIS face made as smooth as the picture's (art round 3, the Tiefling: flat-topped nose bridge with hard edges, torn lids at two heights, hollow cheeks, scratches).
python faceshape.py in.npz out.npz json     in.npz: solid.py's (V, C, F; the face to -y). The face is read as distances from an upright axis (`axis` [x, y]) by angle and height, evened there and
the points moved in or out by the difference; what the pictures see from the front stays where it is. json: axis; z [low, high] and top [[|x|, z] ...] (up to where: horns, hair); angle (degrees either
side); sym (0..1, how far left and right are made alike); even [[x, z, rx, rz, sigma in own units] ...] (discs evened more: the eyes, the nose), sigma (all the rest); fill [[ball, share, |x|0, |x|1, z0, z1] ...] (hollows a ball of that
radius bridges, filled by this share)."""
import sys, json
import numpy as np
from scipy import ndimage
z = np.load(sys.argv[1]); P = json.loads(open(sys.argv[3]).read() if sys.argv[3].endswith('.json') else sys.argv[3]); V = z['V'].astype(float); ax, ay = P['axis']; dt, dz = np.radians(0.5), 0.002; A = np.radians(P.get('angle', 80)); z0, z1 = P['z']
def polar(V): x, y = V[:, 0] - ax, V[:, 1] - ay; return np.arctan2(x, -y), np.hypot(x, y)
th, r = polar(V); NT, NZ = int(2 * A / dt) + 1, int((z1 - z0) / dz) + 1; u, w = (th + A) / dt, (V[:, 2] - z0) / dz; ok = (u > 0) & (u < NT - 1) & (w > 0) & (w < NZ - 1)
R = np.full((NZ, NT), -1.0); np.maximum.at(R, (np.round(w[ok]).astype(int), np.round(u[ok]).astype(int)), r[ok]); m = R > 0; ix = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); R = ndimage.median_filter(R[ix[0], ix[1]], 3)
tz = (np.arange(NZ) * dz + z0)[:, None] * np.ones((1, NT)); tt = (np.arange(NT) * dt - A)[None] * np.ones((NZ, 1)); sx = R * np.sin(tt); S = R + 0; sm = lambda t: (lambda t: t * t * (3 - 2 * t))(np.clip(t, 0, 1))
S = S * (1 - P['sym'] / 2) + S[:, ::-1] * P['sym'] / 2; cell = dz
def gauss(q, s): return ndimage.gaussian_filter(q, (s / dz, s / (0.25 * dt)))
T = gauss(S, P['sigma'])
for x, zc, rx, rz, s in P.get('even', []): d = np.hypot((sx - x) / rx, (tz - zc) / rz); k = sm((1.35 - d) / 0.7); T = T * (1 - k) + gauss(S, s) * k
if 'ridge' in P:   # ([half width, z0, z1]: the profile's own line, which the evening shaved off the nose's tip, given back along the middle)
    c0 = NT // 2; hw, q0, q1 = P['ridge']; line = ndimage.gaussian_filter1d(np.median(R[:, c0 - 3:c0 + 4], 1), 1.5); lost = np.clip(line - T[:, c0 - 1:c0 + 2].mean(1), -0.01, 0.05); zz = np.arange(NZ) * dz + z0; lost *= sm((zz - q0) / 0.03) * sm((q1 - zz) / 0.03); print('profile given back, most %.4f' % lost.max()); T = T + lost[:, None] * np.exp(-0.5 * (sx / hw) ** 2)
for b, sh, x0, x1, q0, q1 in P.get('fill', []):   # (a grey closing: the surface a ball touches when it rolls over it)
    nr, nt = int(b / dz), int(b / (0.25 * dt)); a, c = np.mgrid[-nr:nr + 1, -nt:nt + 1]; h2 = b * b - (a * dz) ** 2 - (c * 0.25 * dt) ** 2; se = np.sqrt(np.maximum(h2, 0)) - b; C2 = ndimage.grey_closing(T, footprint=h2 > 0, structure=se)
    k = sm((np.abs(sx) - x0) / 0.03) * sm((x1 - np.abs(sx)) / 0.03) * sm((tz - q0) / 0.03) * sm((q1 - tz) / 0.03); f = gauss((C2 - T) * k, 0.008); print('filled most %.4f' % f.max()); T = T + sh * f
top = np.interp(np.abs(sx), *np.array(P['top']).T); e = sm((A - np.abs(tt)) / np.radians(18)) * sm((tz - z0) / 0.03) * sm((top - tz) / 0.03); D = ndimage.gaussian_filter((T - R) * e, 0.7)
dv = ndimage.map_coordinates(D, [w, u], order=1, mode='constant'); Rv = ndimage.map_coordinates(R, [w, u], order=1, mode='nearest'); dv = dv * ok * sm((r - Rv + 0.05) / 0.03); lay = ok * sm((r - Rv + 0.05) / 0.02) * ndimage.map_coordinates(e, [w, u], order=1, mode='constant'); dv += np.clip(Rv - r, 0, 1) * lay   # (under a brow, a lid, a nostril's edge: laid on the outer surface too, no ledge left)
V[:, 0] += dv * np.sin(th); V[:, 1] -= dv * np.cos(th)
# the skin's own small scratches: evened along the surface, in the same region
from scipy.sparse import coo_matrix
F = z['F']; E = np.r_[F[:, :2], F[:, 1:], F[:, [2, 0]]]; n = len(V); G = coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(n, n)).tocsr(); dg = np.maximum(np.asarray(G.sum(1))[:, 0], 1); k = ndimage.map_coordinates(e, [w, u], order=1, mode='constant') * ok
for _ in range(P.get('rounds', 12)): V += 0.5 * k[:, None] * (G @ V / dg[:, None] - V)
print('moved most %.4f mean %.4f' % (np.abs(dv).max(), np.abs(dv[k > 0.5]).mean())); np.savez(sys.argv[2], V=V.astype(np.float32), C=z['C'], F=F)
