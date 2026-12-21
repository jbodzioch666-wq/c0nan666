"""Depthcrawl AFK heroes: grey fur that TRELLIS coloured near-white where the photo did not reach (the back of a fur mantle, the
backs of fur boot cuffs: the pale backdrop in the model's own colours) brought down to the fur's tone in the photo. After texfix /
bgfix, before pack.py.
python furfix.py outdir name [--l0 0.55] [--tone 0.4] [--hue 0.12] [--dry]
Texels of the body below the neck (the head keeps its eye whites and tusks) whose colour is near neutral or a little blue (the
backdrop's cast) and brighter than l0 are mapped down: the brightness above l0 is pressed toward `tone` (keeping a little of the
fur's own light and shade), the blue cast taken out. Works on <name>_col.png in place (the first kept as <name>_col_fur.png;
re-runnable: it always starts from that)."""
import os, json, argparse
import numpy as np
from PIL import Image
ap = argparse.ArgumentParser(); ap.add_argument('outd'); ap.add_argument('name')
ap.add_argument('--l0', type=float, default=0.55); ap.add_argument('--tone', type=float, default=0.4)
ap.add_argument('--hue', type=float, default=0.12); ap.add_argument('--dry', action='store_true')
a = ap.parse_args()
R = json.load(open(os.path.join(a.outd, a.name + '_rig.json')))
src = os.path.join(a.outd, a.name + '_col_fur.png')
if not os.path.exists(src): Image.open(os.path.join(a.outd, a.name + '_col.png')).save(src)
img = np.asarray(Image.open(src).convert('RGB')).astype(np.float64) / 255.0
H, W = img.shape[:2]
P = np.array(R['pos']); UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3)
neckY = R['joints']['neck'][1]
# the texels of the triangles wholly below the neck (a 2-texel margin round each, so seams are covered)
body = np.zeros((H, W), bool)
for t in I[P[I][:, :, 1].max(1) < neckY - 0.02]:
    uv = UV[t] * [W, H]; uv[:, 1] = H - uv[:, 1]
    x0, y0 = np.floor(uv.min(0)).astype(int) - 2; x1, y1 = np.ceil(uv.max(0)).astype(int) + 2
    body[max(y0, 0):min(y1, H - 1) + 1, max(x0, 0):min(x1, W - 1) + 1] = True
head = np.zeros((H, W), bool)
for t in I[P[I][:, :, 1].max(1) >= neckY - 0.02]:
    uv = UV[t] * [W, H]; uv[:, 1] = H - uv[:, 1]
    x0, y0 = np.floor(uv.min(0)).astype(int); x1, y1 = np.ceil(uv.max(0)).astype(int)
    head[max(y0, 0):min(y1, H - 1) + 1, max(x0, 0):min(x1, W - 1) + 1] = True
L = img.mean(2)
k = img / np.maximum(L[..., None], 1e-3)
hue = np.abs(k - 1).max(2)
cool = img[..., 2] >= img[..., 0] - 0.02
w = body & ~head & (hue < a.hue) & cool & (L > a.l0)
w = w * np.clip((L - a.l0) / 0.08, 0, 1) * np.clip((a.hue - hue) / 0.04, 0, 1)
Ln = a.tone + (L - a.l0) * 0.35   # (the bright fur pressed down, a little of its own light and shade kept)
grey = Ln[..., None] * np.array([1.0, 0.99, 1.01])
out = img * (1 - w[..., None]) + grey * w[..., None]
print('fur texels darkened', int((w > 0.5).sum()))
if not a.dry: Image.fromarray(np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8)).save(os.path.join(a.outd, a.name + '_col.png'))
Image.fromarray((w * 255).astype(np.uint8)).resize((1024, 1024)).save(os.path.join(a.outd, a.name + '_furmask.png'))
