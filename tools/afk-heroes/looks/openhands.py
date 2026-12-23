"""openhands.py cut name x y x y [box] : both hands of p/<name>.png (box corners, `box` 320 px a side) enlarged side by side -> h/hands_<name>.png, for FLUX to open the fingers (p/open_<name>_<seed>.png)
openhands.py put name seedL seedR out [top] : the opened hands laid back, their backdrop's tone matched -> r/<out>.png. top: how many px under the box's top the new hand begins (the cuff stays)."""
import sys, json, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G
Z = 768; op, n = sys.argv[1:3]
if op == 'cut':
    v = list(map(int, sys.argv[3:])); B = v[4] if len(v) > 4 else 320; im = Image.open('p/%s.png' % n).convert('RGB'); W = Image.new('RGB', (2 * Z, Z)); b = [v[:2], v[2:4]]
    for i, (x, y) in enumerate(b): W.paste(im.crop((x, y, x + B, y + B)).resize((Z, Z), 3), (i * Z, 0))
    W.save('h/hands_%s.png' % n); json.dump([B, b], open('h/hands_%s.json' % n, 'w'))
else:
    s = sys.argv[3:5]; t = int(sys.argv[6]) if len(sys.argv) > 6 else 40; B, b = json.load(open('h/hands_%s.json' % n)); a = np.asarray(Image.open('p/%s.png' % n).convert('RGB')).astype(float)
    for i, (x, y) in enumerate(b):
        e = np.asarray(Image.open('p/open_%s_%s.png' % (n, s[i])).convert('RGB').crop((i * Z, 0, (i + 1) * Z, Z)).resize((B, B), 1)).astype(float); o = a[y:y + B, x:x + B]
        k = np.zeros((B, B)); k[t:-14, (14 if i == 0 else 70):(-70 if i == 0 else -14)] = 1; k = G(k, 5); m = k < .5; e *= np.median(o[m], 0) / np.median(e[m], 0); a[y:y + B, x:x + B] = o * (1 - k[..., None]) + e * k[..., None]
    Image.fromarray(a.clip(0, 255).astype('uint8')).save('r/%s.png' % sys.argv[5])
