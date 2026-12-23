"""python rawview.py model.glb out.png [turn in degrees, 180 the back] : a raw TRELLIS model drawn flat and clean (1344 x 2016), for FLUX to paint over: a picture of the back with exactly the model's own outline and plates, where a
back FLUX makes up from the front has other plates than the model and smears when it is laid on."""
import sys, json, struct
import numpy as np
from PIL import Image
from scipy import ndimage
b = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); D = b[28 + n:]; pr = J['meshes'][0]['primitives'][0]
def acc(i):
    q = J['accessors'][i]; v = J['bufferViews'][q['bufferView']]; t = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[q['componentType']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[q['type']]; x = np.frombuffer(D, t, q['count'] * c, v.get('byteOffset', 0) + q.get('byteOffset', 0)).reshape(-1, c); return x / np.iinfo(t).max if q.get('normalized') else x
P = acc(pr['attributes']['POSITION']).astype(float); C = acc(pr['attributes']['COLOR_0'])[:, :3].astype(float); F = acc(pr['indices']).reshape(-1, 3).astype(int); t = np.radians(float(sys.argv[3]) if len(sys.argv) > 3 else 180); P = P - (P.min(0) + P.max(0)) / 2; P = P @ np.array([[np.cos(t), 0, np.sin(t)], [0, 1, 0], [-np.sin(t), 0, np.cos(t)]]).T
W, H = 1344, 2016; k = H * .93 / np.ptp(P[:, 1]); T = P[F]; f = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); N = np.zeros_like(P); [np.add.at(N, F[:, c], f) for c in range(3)]; N /= np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]; f /= np.maximum(np.linalg.norm(f, axis=1), 1e-12)[:, None]
zb = np.full(W * H, -9.0); im = np.zeros((W * H, 3)); r = np.random.default_rng(0)
for _ in range(26):
    u = r.random((len(F), 2)); q = u.sum(1) > 1; u[q] = 1 - u[q]; w = np.c_[1 - u.sum(1), u][..., None]; X = (T * w).sum(1); i = (W / 2 + X[:, 0] * k).astype(int); j = (H / 2 - X[:, 1] * k).astype(int); a = j * W + i; o = np.argsort(X[:, 2]); a = a[o]; z = X[o, 2]; m = z > zb[a]; a, o, z = a[m], o[m], z[m]
    nn = (N[F[o]] * w[o]).sum(1); c = (C[F[o]] * w[o]).sum(1); sh = .62 + .5 * np.clip(nn @ [-.35, .5, .8], 0, 1); im[a] = np.clip(np.clip(c, 0, 1) ** .45 * sh[:, None], 0, 1); zb[a] = z
zb = zb.reshape(H, W); im = im.reshape(H, W, 3); far = ndimage.percentile_filter(np.where(zb < -5, -9, zb), 80, 9); zb[zb < far - .012 * np.ptp(P[:, 1])] = -9   # (what shines through between the samples)
on = ndimage.binary_closing(zb > -5, iterations=2); hole = on & (zb < -5); ix = ndimage.distance_transform_edt(zb < -5, return_distances=False, return_indices=True); im[hole] = im[ix[0], ix[1]][hole]; im = np.stack([ndimage.median_filter(im[..., c], 3) for c in range(3)], -1); im[~on] = .8; Image.fromarray((im * 255).astype(np.uint8)).save(sys.argv[2])
