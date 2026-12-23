"""A realm piece packed by the house props' packer (../afk-props/packprop.py) with this folder's table, as afk/art/props/rl_<name>.js.
python pack.py outdir name      python pack.py --gear name  (gear.py's parameters as one line of json)"""
import sys, os, json, types
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H); from pieces import P, GEAR
if sys.argv[1] == '--gear': q = P[sys.argv[2]]; print(json.dumps(dict(GEAR, len=q[0], **q[2]))); sys.exit()
outd, name = sys.argv[1], sys.argv[2]; q = P[name]; A = os.environ.get('AFKPROPS') or os.path.join(H, '..', 'afk-props')
src = open(os.path.join(A, 'packprop.py'), encoding='utf8').read().split('# the size table in props3d.js')[0]
def swap(a, b):
    global src; assert src.count(a) == 1, a; src = src.replace(a, b)
swap("from pieces import P as PIECES", "PIECES = {%r: ([0, %r, 0], %r, 'realm', '')}" % (name, q[0], q[1]))
swap("K = json.load(open(os.path.join(H, 'params.json'))).get(name, {}).get('pack', {})", "K = PACK_")
src = src.replace("name + '.js'", "'rl_' + name + '.js'").replace("['prop_%s']", "['prop_rl_%s']").replace('tools/afk-props;', 'tools/afk-realm;').replace('house prop:', 'realm piece:')
k = dict(q[3]); k.setdefault('col', 1024)
if k.pop('mirror', 0):   # (each triangle clipped at the middle, the right side kept, its mirror image wound the other way)
    f = os.path.join(outd, name + '_lo.json'); R = json.load(open(f)); V = [p_ + n_ + u_ for p_, n_, u_ in zip(R['pos'], R['nrm'], R['uv'])]; x = [v[0] for v in V]; m = (min(x) + max(x)) / 2
    for v in V: v[0] -= m
    O, I = [], []
    for i in range(0, len(R['idx']), 3):
        t = [V[j] for j in R['idx'][i:i + 3]]; s = []
        for a_, b_ in zip(t, t[1:] + t[:1]):
            if a_[0] >= 0: s.append(a_)
            if (a_[0] >= 0) != (b_[0] >= 0): w = a_[0] / (a_[0] - b_[0]); s.append([p_ + (q_ - p_) * w for p_, q_ in zip(a_, b_)])
        for j in range(1, len(s) - 1):
            for tri in ([s[0], s[j], s[j + 1]], [[-v[0], v[1], v[2], -v[3]] + v[4:] for v in (s[0], s[j + 1], s[j])]): I += [len(O), len(O) + 1, len(O) + 2]; O += tri
    key, U = {}, []
    for j, v in enumerate(O): h = tuple(round(c, 5) for c in v); U.append(key.setdefault(h, len(key)))
    L = list(key); json.dump({'pos': [v[:3] for v in L], 'nrm': [v[3:6] for v in L], 'uv': [v[6:8] for v in L], 'idx': [U[j] for j in I]}, open(os.path.join(outd, name + 'm_lo.json'), 'w'))
    import shutil
    for e in ('_col.png', '_nrm.png'): shutil.copy(os.path.join(outd, name + e), os.path.join(outd, name + 'm' + e))
    src = src.replace("name + '_lo.json'", "name + 'm_lo.json'")
sys.argv = ['packprop.py', outd, name]
exec(compile(src, 'packprop.py', 'exec'), {'__file__': os.path.join(H, 'x.py'), '__name__': '__main__', 'PACK_': k})
