"""List a GLB's animations (name, seconds, channels) and its skeleton.  python -I glbinfo.py file.glb [--bones]"""
import json, struct, sys

def load(path):
    b = open(path, 'rb').read()
    assert b[:4] == b'glTF'
    n = struct.unpack('<I', b[12:16])[0]
    js = json.loads(b[20:20 + n])
    bin0 = b[20 + n + 8:]
    return js, bin0

if __name__ == '__main__':
    js, bn = load(sys.argv[1])
    acc = js['accessors']
    for a in js.get('animations', []):
        t = max(acc[s['input']]['max'][0] for s in a['samplers'])
        print('%-40s %6.2fs %4d ch' % (a['name'], t, len(a['channels'])))
    if '--bones' in sys.argv:
        par = {}
        for i, n in enumerate(js['nodes']):
            for c in n.get('children', []): par[c] = i
        for i, n in enumerate(js['nodes']):
            print(i, n.get('name'), 'parent=', js['nodes'][par[i]].get('name') if i in par else None, n.get('translation'), n.get('rotation'), n.get('scale'))
