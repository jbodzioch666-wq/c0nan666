"""The collection's icons of the fine pieces: python 6_icons.py [--only=a,b] [--sheet=DIR] -> afk/icons/<id>.webp (128 x 128), as the older ones: a dark ground with a faint warm light in its middle, a thin warm rim.
6_icons.js photographs the pieces as the hall has them, so nothing has to be cut out of a backdrop: no halo, no filled holes, no shadow left standing. picks.json "icon": how far the piece is turned for it (radians)."""
import os, subprocess, sys, tempfile
import numpy as np
from PIL import Image, ImageFilter
import json
HERE = os.path.dirname(os.path.abspath(__file__)); opt = lambda n, d=None: next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--%s=' % n)), d)
D = opt('sheet') or os.path.join(tempfile.gettempdir(), 'afk-hall-icons'); ids = (opt('only') or ','.join(json.load(open(os.path.join(HERE, 'picks.json')))['fine'])).split(',')
subprocess.run(['node', os.path.join(HERE, '6_icons.js'), '--only=' + ','.join(ids), '--sheet=' + D], check=True); N = 768; sheet = Image.new('RGB', (256 * min(5, len(ids)), 256 * -(-len(ids) // 5)))
yy, xx = np.mgrid[0:N, 0:N]; r = np.hypot(xx - N / 2, yy - N / 2) / (N / 2); ground = Image.fromarray((np.array([12, 10, 8]) + np.clip(1 - r, 0, 1)[..., None] ** 1.5 * np.array([26, 18, 9])).astype('uint8'))
for i, k in enumerate(ids):
    a = Image.open(os.path.join(D, k + '.png')).convert('RGBA'); a = a.crop(a.getchannel('A').point(lambda v: 255 * (v > 40)).getbbox()); q = 660 / max(a.size); a = a.resize((int(a.width * q), int(a.height * q)), 3); p = ((N - a.width) // 2, (N - a.height) // 2)
    F = Image.new('L', (N, N)); F.paste(a.getchannel('A'), p); o = ground
    for rad, w in ((26, .3), (7, .42)): o = Image.composite(Image.new('RGB', o.size, (214, 140, 60)), o, F.filter(ImageFilter.GaussianBlur(rad)).point(lambda v: int(v * w)))
    o = o.copy(); o.paste(a.convert('RGB'), p, a.getchannel('A')); o = o.resize((128, 128), Image.LANCZOS); o.save(os.path.join(HERE, '..', '..', 'afk', 'icons', k + '.webp'), quality=86, method=6); sheet.paste(o.resize((256, 256), 3), (i % 5 * 256, i // 5 * 256))
sheet.save(os.path.join(D, 'sheet.png')); print(os.path.join(D, 'sheet.png'))
