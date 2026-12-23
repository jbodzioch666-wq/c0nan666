import json, subprocess, sys
SP = 'C:/Users/c0nan/AppData/Local/Temp/claude/d64c9706dc9ed255/e6029d12-a503-4849-a43a-1bd84703eea5/scratchpad/'
sys.path.insert(0, SP); from zp import z
F = 'C:/Users/c0nan/c0nan666/depthcrawl.html'
BASE = subprocess.run(['git', '-C', 'C:/Users/c0nan/c0nan666', 'log', '--format=%h', '--grep=^RS-949', '-1'], capture_output=True, text=True).stdout.strip()
s = subprocess.run(['git', '-C', 'C:/Users/c0nan/c0nan666', 'show', BASE + ':depthcrawl.html'], capture_output=True).stdout.decode('utf8').replace('\r\n', '\n')
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:110], s.count(a)); s = s.replace(a, b)
# ---- the kit: a body recoloured per person (recol: { key(o), paint(o, S, colours) }) ----
rep("function skfKit(PARTS, RIG, part, extra, restBind){", "function skfKit(PARTS, RIG, part, extra, restBind, recol){")
rep("  let geo = null;\n  const skin = (root, rig, mats)=>{ const T = THREE, S = PARTS.skin;", "  let geo = null; const geos = new Map();\n  const skin = (root, rig, mats, o)=>{ const T = THREE, S = PARTS.skin;")
rep("      geo.computeVertexNormals(); m3dUV(geo, 16); geo.computeBoundingBox(); geo.computeBoundingSphere(); }\n    const by = (a, s)=>a.find(q=>q.s===s), host = [rig.hips, rig.torsoIn, rig.head];",
    "      geo.computeVertexNormals(); m3dUV(geo, 16); geo.computeBoundingBox(); geo.computeBoundingSphere(); }\n"
    "    const key = recol ? recol.key(o || {}) : ''; let g1 = geos.get(key);   /* (RS-950: one geometry per colouring, sharing everything but its colours) */\n"
    "    if (!g1){ if (!recol) g1 = geo; else { g1 = new T.BufferGeometry(); for (const k in geo.attributes) if (k!=='color') g1.setAttribute(k, geo.attributes[k]); g1.setIndex(geo.index); g1.boundingBox = geo.boundingBox; g1.boundingSphere = geo.boundingSphere;\n"
    "      const c = geo.attributes.color.array.slice(); recol.paint(o || {}, S, c); g1.setAttribute('color', new T.BufferAttribute(c, 3)); } geos.set(key, g1); }\n"
    "    const by = (a, s)=>a.find(q=>q.s===s), host = [rig.hips, rig.torsoIn, rig.head];")
rep("    const m = new T.SkinnedMesh(geo, m3dMat(mats, '#ffffff', 'skin', true)); m.castShadow = m.receiveShadow = true; m.userData.part = part;",
    "    const m = new T.SkinnedMesh(g1, m3dMat(mats, '#ffffff', 'skin', true)); m.castShadow = m.receiveShadow = true; m.userData.part = part;")
# ---- the tiefling townsfolk ----
parts = []; rigs = []
for k in ('m1', 'm2', 'f1', 'f2'):
    d = json.load(open(SP + 'tf/tfx_' + k + '.json')); parts.append(z(json.dumps({'skin': d['skin']}, separators=(',', ':')))); rigs.append(d['rig'])
rep("const MFL = skfKit(", '''/* (RS-950) tiefling townsfolk, each painted by FLUX in the game's look and made by image-to-3D (Pixal3D), rigged in Blender as one body
   (30k faces): a man in a long burgundy coat, a man in a laced jerkin over a linen shirt, a woman in a violet coat-dress, a woman in a
   bodice and skirt. Their skin and hair (ORC-style classes in skin.k: 1 skin, 2 hair) take each townsperson's colours (o.skin, o.hair),
   keeping the model's own shading: the colour times the vertex's brightness over the model's mean for that class (skin.ref) */
const TFX_PAINT = { key:o=>(o.skin || '') + '|' + (o.hair || ''), paint:(o, S, c)=>{
  if (!S.k) return; const r = atob(S.k), lin = v=>v <= 0.04045 ? v/12.92 : Math.pow((v + 0.055)/1.055, 2.4), L = (a, b, d)=>0.2126*a + 0.7152*b + 0.0722*d;
  const want = [o.skin, o.hair].map(h=>{ if (!h) return null; const q = new THREE.Color(h); return [q.r, q.g, q.b]; });   /* (THREE.Color reads a hex as linear in the working space) */
  const ref = S.ref.map(v=>{ const q = v.map(lin); return Math.max(0.004, L(q[0], q[1], q[2])*1.3); });
  for (let i=0;i<r.length;i++){ const k = r.charCodeAt(i); if (!k || !want[k - 1]) continue; const w = want[k - 1], f = Math.min(2.4, Math.max(0.3, L(c[i*3], c[i*3+1], c[i*3+2])/ref[k - 1]));
    c[i*3] = w[0]*f; c[i*3+1] = w[1]*f; c[i*3+2] = w[2]*f; } } };
const TFX_PARTS = [''' + ',\n  '.join(parts) + '''];
const TFX_RIGS = ''' + json.dumps(rigs, separators=(',', ':')) + ''';
const TFX = TFX_PARTS.map((P, i)=>skfKit(P, TFX_RIGS[i], 'tiefling', (rig, s)=>{ if (s < 0) return null; const g = new THREE.Group(); g.position.set(...TFX_RIGS[i].tail); rig.hips.add(g); rig.tfxTail = g; return g; }, true, TFX_PAINT));   /* (its tail on a bone of its own, rig.tfxTail, swaying) */
const MFL = skfKit(''')
# ---- the builder: a townsperson in one of them ----
rep("FG = o.orc ? ORC : o.mfl ? MFL : ", "FG = o.orc ? ORC : o.mfl ? MFL : o.tfx!=null && TFX[o.tfx] ? TFX[o.tfx] : ")
rep("q.rotation.y = o.orc || o.mfl ? 0 : s*0.16;", "q.rotation.y = o.orc || o.mfl || o.tfx!=null ? 0 : s*0.16;")
rep("  if (o.orc || o.mfl){ const R = (o.orc ? ORC : MFL).rig, mx = (v, s)=>[-s*v[0], v[1], v[2]];", "  if (o.orc || o.mfl || (o.tfx!=null && TFX[o.tfx])){ const R = (o.orc ? ORC : o.mfl ? MFL : TFX[o.tfx]).rig, mx = (v, s)=>[-s*v[0], v[1], v[2]];")
rep("  if (o.orc || o.mfl) try{ (o.orc ? ORC : MFL).skin(root, rig, mats); }catch(err){ console.error(err); }", "  if (o.orc || o.mfl || (o.tfx!=null && TFX[o.tfx])) try{ (o.orc ? ORC : o.mfl ? MFL : TFX[o.tfx]).skin(root, rig, mats, o); }catch(err){ console.error(err); }")
# ---- the town: its plain-clothed tieflings ----
rep("""  if (entry.o && entry.o.head==='hood'){ delete o.gnomeHat; delete o.hat; o.head = 'hood'; for (const key of ['outfit','cloth','cape','trim','weapon','faceShow']) if (entry.o[key]!==undefined) o[key] = entry.o[key]; }
  return Object.assign({}, entry, { o, stature:(RACE_BODY[r] || [1])[0] });""", """  if (entry.o && entry.o.head==='hood'){ delete o.gnomeHat; delete o.hat; o.head = 'hood'; for (const key of ['outfit','cloth','cape','trim','weapon','faceShow']) if (entry.o[key]!==undefined) o[key] = entry.o[key]; }
  if (r==='tiefling' && o.tfl && o.leafDress && o.outfit==='none' && !o.helm && o.head!=='hood'){ o.tfx = (o.fem ? 2 : 0) + ((k*3) >> 1) % 2; for (const q of ['tail', 'beard', 'beardStyle', 'cape', 'highCollar']) delete o[q]; }   /* (RS-950: a plain-clothed tiefling is one of the image-to-3D townsfolk, TFX) */
  return Object.assign({}, entry, { o, stature:(RACE_BODY[r] || [1])[0] });""")
rep("  if (r.tents) r.tents.forEach((g, k)=>{ g.rotation.x = 0.08*Math.sin(t*1.7 + k*1.9)", "  if (r.tfxTail){ r.tfxTail.rotation.y = 0.2*Math.sin(t*1.3) + strike*0.2; r.tfxTail.rotation.x = 0.1*Math.sin(t*0.9 + 1) + moving*0.08*Math.sin(t*5); r.tfxTail.rotation.z = 0.06*Math.sin(t*1.1); }   /* (RS-950: a tiefling's tail sways) */\n  if (r.tents) r.tents.forEach((g, k)=>{ g.rotation.x = 0.08*Math.sin(t*1.7 + k*1.9)")
rep("const GAME_VERSION = 'rs-949';", "const GAME_VERSION = 'rs-950';")
open(F, 'w', encoding='utf8', newline='\r\n').write(s); print('ok', len(s))
