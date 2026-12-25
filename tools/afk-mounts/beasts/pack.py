"""python pack.py workdir [name ...] : the baked beasts (workdir/g) finished by the house props' packer (../../afk-props/packprop.py) with beasts.py's numbers
-> workdir/o/<name>.js, then joined into afk/art/props/<file>.js (JOIN): one file holds the models of several mounts (window.AFKArt.prop_mt_<name> each; mount3d_more.js knows which)."""
import sys, os, re, json
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H); from beasts import PACK, JOIN; import bend
W = sys.argv[1]; A = os.path.join(H, '..', '..', 'afk-props'); os.makedirs(W + '/o', exist_ok=True)
SRC = open(os.path.join(A, 'packprop.py'), encoding='utf8').read().split('# the size table in props3d.js')[0]
def one(n):
    s = SRC; q = PACK[n]; k = dict(q)
    def swap(a, b):
        nonlocal s; assert s.count(a) == 1, a; s = s.replace(a, b)
    swap("from pieces import P as PIECES", "PIECES = {%r: ([0, %r, 0], 'floor', 'mount', '')}" % (n, k.pop('size', 0)))
    swap("K = json.load(open(os.path.join(H, 'params.json'))).get(name, {}).get('pack', {})", "K = PACK_")
    swap("sc = np.array(K.get('scale'", "P, N = BEND_(name, P, N, I)\nsc = np.array(K.get('scale'")
    swap("base = P if wall else", "base = P if wall or K.get('whole') else")
    swap("    if q_ == 70: nr", "    q_ = K.get('q', 78)\n    if 0: nr")
    swap("nr, mr_, mesh = img((NM + 1) / 2, min(1024, K.get(\"nrm\", 1024)), 84), img(MR, min(512, K.get(\"nrm\", 1024)), 86)", "nr, mr_, mesh = img((NM + 1) / 2, K.get('nrm', 512), K.get('nq', 76)), img(MR, K.get('mr', 256), 70)")
    swap("os.makedirs(os.path.join(A, 'art', 'props'), exist_ok=True); out = os.path.join(A, 'art', 'props', name + '.js')", "out = os.path.join(WORK_, 'o', name + '.js')")
    s = s.replace("['prop_%s']", "['prop_mt_%s']").replace('house prop:', 'mount:').replace('tools/afk-props;', 'tools/afk-mounts/beasts;')
    k.setdefault('col', 1024); sys.argv = ['packprop.py', os.path.join(W, 'g'), n]
    exec(compile(s, 'packprop.py', 'exec'), {'__file__': os.path.join(A, 'x.py'), '__name__': '__main__', 'PACK_': k, 'BEND_': bend.bend, 'WORK_': W})
for n in sys.argv[2:] or PACK: one(n)
tot = 0
for f, L in JOIN.items():
    if not all(os.path.exists('%s/o/%s.js' % (W, n)) for n in L): print('not yet:', f); continue
    t = '/* Depthcrawl AFK mounts: %s. Picture (FLUX) -> TRELLIS.2 image-to-3D -> tools/afk-mounts/beasts; metres, +Z the front, origin the middle of the foot. */\n' % ', '.join(L)
    for n in L: t += open('%s/o/%s.js' % (W, n), encoding='utf8').read().split('\n', 1)[1]
    out = os.path.join(H, '..', '..', '..', 'afk', 'art', 'props', f + '.js'); open(out, 'w', encoding='utf8', newline='\n').write(t); tot += len(t); print(f, len(t) // 1024, 'KB', {n: os.path.getsize('%s/o/%s.js' % (W, n)) // 1024 for n in L})
print('all', tot // 1024, 'KB')
