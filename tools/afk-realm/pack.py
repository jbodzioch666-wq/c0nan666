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
k = dict(q[3]); k.setdefault('col', 1024); sys.argv = ['packprop.py', outd, name]
exec(compile(src, 'packprop.py', 'exec'), {'__file__': os.path.join(H, 'x.py'), '__name__': '__main__', 'PACK_': k})
