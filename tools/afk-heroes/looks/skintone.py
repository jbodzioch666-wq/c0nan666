"""Depthcrawl AFK heroes: a picture's bare skin brought to the class's own hue before the model is made from it (FLUX gives back a pink man however it is asked), so that model, paint and masks can tell skin from hide.
python skintone.py in.png out.png '{"rgb": [r, g, b] linear, "poly": [[[x, y] ...] ...] where skin may be, "hue": [6, 40], "sat": 0.14, "keep": share of its own hue left (0.15), "heal": px (thin dark hairs across the skin closed; `healin` only in these of the polys),
 "even": [[[[x, y] ...], [r, g, b] linear or null, share of hue, share of the broad light and dark], ...] (hide with stains: its hue drawn to one, its dark clouds lightened; skin left out), "match": [[[[x, y] ...], [r, g, b] linear], ...] (a stuff brought to that middle colour: front and back pictures alike), "lift": gamma (< 1: all darks lifted), "grey": share of colour taken out of what is nearly black}'"""
import sys, json
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
im = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32) / 255; O = json.loads(sys.argv[3]); H, W = im.shape[:2]; lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - .055); Lw = np.array([.2126, .7152, .0722])
def area(ps):
    a = Image.new('L', (W, H)); d = ImageDraw.Draw(a); [d.polygon([tuple(q) for q in p], fill=255) for p in ps]; return np.asarray(a) > 127
mx, mn = im.max(2), im.min(2); d = np.maximum(mx - mn, 1e-6); r, g, b = im[..., 0], im[..., 1], im[..., 2]; hue = np.where(mx == r, (g - b) / d, 9) * 60; sat = d / np.maximum(mx, 1e-3); A = lin(im); L = A @ Lw
sk = area(O['poly']); like = sk & (hue > O.get('hue', [6, 40])[0]) & (hue < O.get('hue', [6, 40])[1]) & (sat > O.get('sat', .14)) & (mx > .12); like = nd.binary_closing(like, iterations=6) & sk; like = nd.binary_opening(like, iterations=2)
lb, n = nd.label(~like & sk); sz = nd.sum(np.ones_like(lb), lb, range(1, n + 1)) if n else []; like |= np.isin(lb, 1 + np.where(np.array(sz) < 900)[0])   # (nails, nostrils, creases)
m = nd.gaussian_filter(like.astype(np.float32), 1.5); out = A.copy()
for ps, c, kh, kl in O.get('even', []):
    a = area([ps]) & ~nd.binary_dilation(like, iterations=3) & (mx < .85) & ~((mx > .5) & (sat < .14)); w = nd.gaussian_filter(a.astype(np.float32), 5) * a; lg = np.log(L + .01); q = lambda s: nd.gaussian_filter(np.where(a, lg, 0), s) / np.maximum(nd.gaussian_filter(a.astype(np.float32), s), 1e-3); f = np.exp((q(150) - q(18)) * kl * w)
    hv = A / np.maximum(L, 1e-4)[..., None]; t = np.array(c) / (np.array(c) @ Lw) if c else np.median(hv[a], 0); hv = hv + (t - hv) * (kh * w)[..., None]; hv /= np.maximum(hv @ Lw, 1e-4)[..., None]; out = np.where(a[..., None], (L * f)[..., None] * hv, out)
for ps, c in O.get('match', []): a = area([ps]) & ~nd.binary_dilation(like, iterations=2); d_ = np.abs(im - np.median(np.r_[im[:20].reshape(-1, 3), im[:, :20].reshape(-1, 3)], 0)).max(2); a &= d_ > .1; w = np.clip(nd.gaussian_filter(a.astype(np.float32), 2) * 1.5 - .25, 0, 1)[..., None]; out = out * (1 - w) + out * (np.array(c) / np.maximum(np.median(out[a], 0), 1e-4)) * w
Lo = out @ Lw
if O.get('heal'): c_ = nd.grey_closing(Lo, size=(O['heal'],) * 2); c_ = nd.gaussian_filter(c_, 1.2); inn = nd.binary_erosion(like & area([O['poly'][i] for i in O.get('healin', range(len(O['poly'])))]), iterations=O['heal']); Lo = np.where(inn & (c_ > Lo * 1.12), c_, Lo)
t = np.array(O['rgb']); t = t / (t @ Lw); hv = out / np.maximum(out @ Lw, 1e-4)[..., None]; k = O.get('keep', .15); s = Lo[..., None] * (t * (1 - k) + hv * k); out = out * (1 - m[..., None]) + s * m[..., None]
if O.get('grey'): lu = (out @ Lw)[..., None]; q = O['grey'] * np.clip((.06 - lu) / .04, 0, 1) * (1 - m[..., None]); out = out + (lu - out) * q
e = srgb(np.clip(out, 0, 1))
if O.get('lift'): v = e.max(2, keepdims=True); e = e * np.where(v > 1e-3, np.maximum(v, 1e-3) ** (O['lift'] - 1), 1)
Image.fromarray((np.clip(e, 0, 1) * 255 + .5).astype(np.uint8)).save(sys.argv[2]); print('skin', round(float(like.mean()), 4))
