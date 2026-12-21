"""Depthcrawl AFK heroes: the arms' and hands' skin given the face's hue (TRELLIS coloured the Half-Orc's arms a warm tan and the
hands pink while the photo-projected face is grey-green). After texfix, before pack.py.
python skinfix.py outdir name [--xmin 0.24] [--y0 0.6] [--y1 1.38] [--rg 1.5] [--lmin 0.28] [--lmax 1] [--dry]
The face's colour is measured (the front of the head between the eyes and the chin). Texels of the triangles out on the arms
(|x| > xmin, y0 < y < y1) that look like skin (red >= green >= blue, red / green under rg, brighter than lmin: the leather bracers
are darker and redder; under lmax: a pale linen sleeve) take the face's chroma at their own brightness, blended in by how skin-like they are. Works on
<name>_col.png in place (the first kept as <name>_col_skin.png; re-runnable: it always starts from that)."""
import os, json, argparse
import numpy as np
from PIL import Image
ap = argparse.ArgumentParser(); ap.add_argument('outd'); ap.add_argument('name')
ap.add_argument('--xmin', type=float, default=0.24); ap.add_argument('--y0', type=float, default=0.6); ap.add_argument('--y1', type=float, default=1.38)
ap.add_argument('--rg', type=float, default=1.5); ap.add_argument('--lmin', type=float, default=0.28); ap.add_argument('--lmax', type=float, default=1.0); ap.add_argument('--dry', action='store_true')
a = ap.parse_args()
R = json.load(open(os.path.join(a.outd, a.name + '_rig.json')))
src = os.path.join(a.outd, a.name + '_col_skin.png')
if not os.path.exists(src): Image.open(os.path.join(a.outd, a.name + '_col.png')).save(src)
img = np.asarray(Image.open(src).convert('RGB')).astype(np.float64) / 255.0
H, W = img.shape[:2]
P = np.array(R['pos']); UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3); J = R['joints']
def at(m): return img[np.clip(((1 - UV[m, 1]) * H).astype(int), 0, H - 1), np.clip((UV[m, 0] * W).astype(int), 0, W - 1)]
headY, topY = J['head'][1], J['top'][1]
fm = (P[:, 1] > headY) & (P[:, 1] < headY + 0.45 * (topY - headY)) & (P[:, 2] > np.percentile(P[(P[:, 1] > headY), 2], 70))
face = np.median(at(fm), 0); kf = face / face.mean()
print('face colour', face.round(3), 'from', int(fm.sum()), 'points')
arm = np.zeros((H, W), bool)
sel = I[(np.abs(P[I][:, :, 0]).min(1) > a.xmin) & (P[I][:, :, 1].min(1) > a.y0) & (P[I][:, :, 1].max(1) < a.y1)]
for t in sel:
    uv = UV[t] * [W, H]; uv[:, 1] = H - uv[:, 1]
    x0, y0 = np.floor(uv.min(0)).astype(int) - 1; x1, y1 = np.ceil(uv.max(0)).astype(int) + 1
    arm[max(y0, 0):min(y1, H - 1) + 1, max(x0, 0):min(x1, W - 1) + 1] = True
r, g, b = img[..., 0], img[..., 1], img[..., 2]; L = img.mean(2)
rg = r / np.maximum(g, 1e-3)
w = arm & (r >= g - 0.01) & (g >= b - 0.01)
w = w * np.clip((a.rg - rg) / 0.12, 0, 1) * np.clip((L - a.lmin) / 0.06, 0, 1) * np.clip((a.lmax - L) / 0.06, 0, 1)
out = img * (1 - w[..., None]) + (L[..., None] * kf) * w[..., None]
print('skin texels recoloured', int((w > 0.5).sum()))
if not a.dry: Image.fromarray(np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8)).save(os.path.join(a.outd, a.name + '_col.png'))
