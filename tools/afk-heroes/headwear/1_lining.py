"""An inside for a collar that stands off the neck, in a packed body file, nothing else in it touched (2026-12-22, lantern.js):
python 1_lining.py afk/art/heroes/<body>.js '[[|x|, y0, y1, z0, z1], ...]' '[x, y, z]'
Seen from behind over the shoulder one looked at the back of the breastplate's front, which is not drawn: a hole. The faces in the boxes are laid a
second time, turned round and 1 mm in, all of them with the one texel nearest the given point (dark leather or cloth: no steel shine inside)."""
import sys, json, base64, re
import numpy as np
f, boxes, at = sys.argv[1], json.loads(sys.argv[2]), np.array(json.loads(sys.argv[3])); s = open(f, newline='').read(); i0 = s.index("'] = ") + 5; e = s.rindex(';'); d = json.loads(s[i0:e])
g = lambda k, t, w: np.frombuffer(base64.b64decode(d[k]), t).reshape(-1, w); p, n, t, uv, si, sw = g('p', np.uint16, 3), g('n', np.int8, 3), g('t', np.int8, 4), g('uv', np.uint16, 2), g('si', np.uint8, 4), g('sw', np.uint8, 4); I = g('i', np.uint32 if d.get('i32') else np.uint16, 3)
b = np.array(d['box']); P = p / 65535 * (b[3:] - b[:3]) + b[:3]; c = P[I].mean(1); k = np.zeros(len(I), bool)
for x, y0, y1, z0, z1 in boxes: k |= (np.abs(c[:, 0]) < x) & (c[:, 1] > y0) & (c[:, 1] < y1) & (c[:, 2] > z0) & (c[:, 2] < z1)
u, r = np.unique(I[k], return_inverse=True); r = r.reshape(-1, 3); near = int(np.argmin(((P - at) ** 2).sum(1))); P2 = P[u] - n[u] / 127 * 0.001; p2 = np.round(np.clip((P2 - b[:3]) / (b[3:] - b[:3]), 0, 1) * 65535).astype(np.uint16)
w = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode(); m = len(p); assert m + len(u) < 65536 or d.get('i32')
d['p'], d['n'], d['t'], d['uv'], d['si'], d['sw'], d['i'] = w(np.r_[p, p2]), w(np.r_[n, -n[u]]), w(np.r_[t, t[u]]), w(np.r_[uv, np.repeat(uv[[near]], len(u), 0)]), w(np.r_[si, si[u]]), w(np.r_[sw, sw[u]]), w(np.r_[I, (r[:, ::-1] + m).astype(I.dtype)])
open(f, 'w', newline='').write(s[:i0] + json.dumps(d, separators=(',', ':')) + s[e:]); print(f, 'lining', int(k.sum()), 'faces, texel of', P[near].round(3))
