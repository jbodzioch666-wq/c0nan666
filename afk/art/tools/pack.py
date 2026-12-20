import json, sys, os
ART = r'C:\Users\c0nan\c0nan666\.claude\worktrees\agent-a0f4e3fe680769724\afk\art'
name, desc, cleanup, L = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
d = json.load(open(os.path.join('out', name + '.json')))
o = {k: d[k] for k in ('box', 'p', 'n', 'c', 'i')}
if d.get('i32'): o['i32'] = True
o['grip'] = [0, 0, 0]; o['len'] = L
os.makedirs(ART, exist_ok=True)
with open(os.path.join(ART, name + '.js'), 'w', newline='\n') as f:
    f.write('/* Depthcrawl AFK art: %s. FLUX picture -> TRELLIS.2 image-to-3D -> %s; units metres; vertex colours sRGB. */\n' % (desc, cleanup))
    f.write("(window.AFKArt = window.AFKArt || {})['%s'] = %s;\n" % (name, json.dumps(o, separators=(',', ':'))))
print(name, d['tris'], 'tris', os.path.getsize(os.path.join(ART, name + '.js')), 'bytes')
