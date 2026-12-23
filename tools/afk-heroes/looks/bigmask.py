"""python bigmask.py file.js mask.png : tex.mask of a packed file (after mask.py) again from its picture at full size, edges soft: at the normal map's size the borders came out ragged."""
import sys, re, io, base64
from PIL import Image
f, m = sys.argv[1:3]; t = open(f, encoding='utf-8', newline='').read(); b = io.BytesIO(); Image.open(m).convert('RGB').point(lambda v: round(v / 51) * 51).save(b, 'WEBP', lossless=True, quality=100, method=6)
t, n = re.subn(r'("mask":\s*"data:image/webp;base64,)[^"]*"', lambda g: g.group(1) + base64.b64encode(b.getvalue()).decode() + '"', t); assert n == 1; open(f, 'w', encoding='utf-8', newline='').write(t); print('mask', Image.open(m).size, len(b.getvalue()), 'bytes; file', len(t))
