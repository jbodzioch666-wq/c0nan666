"""The gear.py parameters of an animal as one line of json: the defaults and its own (beasts.py), its longest side made 1. python gearargs.py model.glb name"""
import sys, json, struct
from beasts import GEAR, BAKE
f = open(sys.argv[1], 'rb'); f.read(12); n = struct.unpack('<I', f.read(8)[:4])[0]; J = json.loads(f.read(n)); lo, hi = [9e9] * 3, [-9e9] * 3
for m in J['meshes']:
    for p in m['primitives']: a = J['accessors'][p['attributes']['POSITION']]; lo = [min(x, y) for x, y in zip(lo, a['min'])]; hi = [max(x, y) for x, y in zip(hi, a['max'])]
s = [b - a for a, b in zip(lo, hi)]; d = dict(GEAR, sizeAxis='XYZ'[s.index(max(s))]); d.update(BAKE.get(sys.argv[2], {})); print(json.dumps(d))
