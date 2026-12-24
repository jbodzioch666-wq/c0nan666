"""A mount's tack packed by the realm pieces' packer (../afk-realm/pack.py) with this folder's table, as afk/art/props/mt_<name>.js.
python pack.py outdir name      python pack.py --gear name  (gear.py's parameters as one line of json)"""
import os
H = os.path.dirname(os.path.abspath(__file__)); f = os.path.join(H, '..', 'afk-realm', 'pack.py')
s = open(f, encoding='utf8').read().replace("'rl_'", "'mt_'").replace('prop_rl_%s', 'prop_mt_%s').replace('tools/afk-realm;', 'tools/afk-mounts;').replace('realm piece:', "a mount's tack:")
exec(compile(s, f, 'exec'), {'__file__': os.path.abspath(__file__), '__name__': '__main__'})
