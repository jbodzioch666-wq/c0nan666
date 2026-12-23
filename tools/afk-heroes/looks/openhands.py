"""openhands.py cut name x y x y [box] : both hands of p/<name>.png (box corners, `box` 320 px a side) enlarged side by side -> h/hands_<name>.png, for FLUX to open the fingers (p/open_<name>_<seed>.png)
openhands.py put name <left one> <right one> out [picture] : the opened hands laid back, their backdrop's tone matched -> r/<out>.png. Each <seed>[:dx[:dy[:top]]] in shares of the box: moved, from how far under the box's top the new hand
begins (the cuff stays); <other picture's name>_<seed> takes that one's; m<seed>: the other hand of that picture mirrored (FLUX opens one hand well and leaves the other)."""
import sys, json, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G
Z = 768; op, n = sys.argv[1:3]
if op == 'cut':
    v = list(map(int, sys.argv[3:])); B = v[4] if len(v) > 4 else 320; im = Image.open('p/%s.png' % n).convert('RGB'); W = Image.new('RGB', (2 * Z, Z)); b = [v[:2], v[2:4]]
    for i, (x, y) in enumerate(b): W.paste(im.crop((x, y, x + B, y + B)).resize((Z, Z), 3), (i * Z, 0))
    W.save('h/hands_%s.png' % n); json.dump([B, b], open('h/hands_%s.json' % n, 'w'))
else:
    B, b = json.load(open('h/hands_%s.json' % n)); a = np.asarray(Image.open((sys.argv[6] if len(sys.argv) > 6 else 'p/%s.png' % n)).convert('RGB')).astype(float)
    for i, (x, y) in enumerate(b):
        q = sys.argv[3 + i].split(':'); mir = q[0][0] == 'm'; j = 1 - i if mir else i; dx, dy, t = [float(v) for v in (q[1:] + ['0', '0', '.13'][len(q) - 1:])]
        e = Image.open('p/open_%s.png' % (q[0].lstrip('m') if '_' in q[0] else n + '_' + q[0].lstrip('m'))).convert('RGB').crop((j * Z, 0, (j + 1) * Z, Z)).resize((B, B), 1); e = np.asarray(e.transpose(0) if mir else e).astype(float); X, Y = int(dx * B), int(dy * B); e = np.pad(e, ((B, B), (B, B), (0, 0)), 'edge')[B - Y:2 * B - Y, B - X:2 * B - X]
        o = a[y:y + B, x:x + B]; bg = np.median(o[int(B * .8):, 40:-60].reshape(-1, 3), 0); eb = np.median(e[int(B * .9):, 40:-60].reshape(-1, 3), 0); e = np.minimum(e * (bg / eb), 255); k = np.zeros((B, B)); k[int(t * B):-10, 10:(-50 if i == 0 else -10)] = 1; k = G(k, 3); w = o.shape[1]; e, k = e[:, :w], k[:, :w]
        a[y:y + B, x:x + B] = o * (1 - k[..., None]) + e * k[..., None]
    Image.fromarray(a.clip(0, 255).astype('uint8')).save('r/%s.png' % sys.argv[5])
