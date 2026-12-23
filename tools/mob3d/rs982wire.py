# RS-982: the undead remake's game wiring (exact strings, each count asserted). Run once on the RS-981 html; pack.py writes the kits.
import sys
F = 'depthcrawl.html'; s = open(F, 'rb').read().decode('utf8').replace('\r\n', '\n')
def rep(a, b, n=1):
    global s; c = s.count(a); assert c == n, (c, a[:120]); s = s.replace(a, b)
STEPS = sys.argv[1:] or ['skel']
if 'skel' in STEPS:
    rep("function sk3Wanted(m){ return !!(m && m.nm && /skelet|lich/.test(m.nm.toLowerCase()) && !/dragon|giant|horse|hound|wolf/.test(m.nm.toLowerCase())); }",
        "function sk3Wanted(m){ return !!(m && m.nm && /skelet|lich/.test(m.nm.toLowerCase()) && !/dragon|giant|horse|hound|wolf/.test(m.nm.toLowerCase())) && !udKitOn(m); }   /* (RS-982: a skeleton or lich whose portrait has an image-to-3D kit (o.kitSk) wears it once the kit is here; until then the sculpted figure stands in) */\n"
        "function udKitOn(m){ if (!m || !m.undead) return false; const pt = undeadPortraitFor(m.nm, true) || (m.baseNm && m.baseNm!==m.nm ? undeadPortraitFor(m.baseNm, true) : null), k = pt && pt.o && pt.o.kitSk; if (!k) return false; if (MOBK_RIGS[k]) return true; if (MOBK_LIST[k]!==undefined) mobkLoad(k); return false; }")
    rep("  'skeleton':          {paint:udPaintSkeleton, o:{eyes:null}},\n  'skeletal warrior':  {paint:udPaintSkeleton, o:{eyes:'255,180,80', armor:true}},\n  'skeletal knight':   {paint:udPaintSkeleton, o:{eyes:'120,200,255', armor:true, helm:true, shield:true}, h:1.04},",
        "  'skeleton':          {paint:udPaintSkeleton, o:{eyes:null, kitSk:'uskel', cls:'plain'}},\n  'skeletal warrior':  {paint:udPaintSkeleton, o:{eyes:'255,180,80', armor:true, kitSk:'uskel', cls:'blade'}},\n  'skeletal knight':   {paint:udPaintSkeleton, o:{eyes:'120,200,255', armor:true, helm:true, shield:true, kitSk:'uskel', cls:'knight'}, h:1.04},\n"
        "  'skeleton warrior':  {paint:udPaintSkeleton, o:{eyes:'255,180,80', armor:true, kitSk:'uskel', cls:'warrior'}},   /* (RS-982: the skeleton family's ranks, each its own portrait for the kit's gear) */\n"
        "  'skeleton archer':   {paint:udPaintSkeleton, o:{eyes:'154,224,96', kitSk:'uskel', cls:'archer'}},\n"
        "  'skeleton mage':     {paint:udPaintSkeleton, o:{eyes:'192,128,255', kitSk:'uskel', cls:'mage'}},\n"
        "  'skeleton champion': {paint:udPaintSkeleton, o:{eyes:'255,208,64', armor:true, helm:true, shield:true, kitSk:'uskel', cls:'champion'}, h:1.12},")
    rep("  const r = h ? { paint:mpHumanoid, o:h, h:(pt.h||1)*(h.mobk==='zombie' ? ZOM_S : h.mobk==='mummy' ? MUM_S : h.mobk==='vampyre' ? VAM_S : h.mobk==='deathknight' ? DKN_S : 1), lift:pt.lift||0 } : null;",
        "  else if (p===udPaintSkeleton && o.kitSk) h = udSkelKit(o);   /* (RS-982: the skeletons wear the image-to-3D skeleton, see udSkelKit) */\n"
        "  const r = h ? { paint:mpHumanoid, o:h, h:(pt.h||1)*(h.mobk==='zombie' ? ZOM_S : h.mobk==='mummy' ? MUM_S : h.mobk==='vampyre' ? VAM_S : h.mobk==='deathknight' ? DKN_S : h.mobk==='uskel' ? USK_S : 1), lift:pt.lift||0 } : null;\n"
        "  if (r && h.hCap) r.hCap = h.hCap;")
    rep("const M3D_UD = new WeakMap();\n",
        "const M3D_UD = new WeakMap();\n"
        "/* (RS-982) a skeleton's kit portrait by its rank: bare bones in a rusted mail shirt (tools/mob3d x_skel), its eyes lit in its rank's colour (kitLitEye on the\n"
        "   picture's ember-lit sockets); the plain and risen skeleton and the warriors a sword and round shield, the skeletal warrior the sword alone, the archer a bow, the\n"
        "   mage a staff and a violet glow, the champion a sword and shield, bigger; hCap lets it stand as tall as the sculpted skeleton did (0.95 high, over a man's 0.74) */\n"
        "const USK_S = 1.48, USK_CAP = 1.3;\n"
        "function udSkelKit(o){ const c = o.cls || 'plain', eye = o.eyes || '255,90,60', hx = '#' + eye.split(',').map(v=>(+v|0).toString(16).padStart(2, '0')).join('');\n"
        "  const h = MKIT('uskel', { head:'human', skin:'#cfc3a4', claws:false, hCap:USK_CAP, mobTint:'#8f8468', kitLitEye:{ at:[[-0.016, 0.871, 0.1], [0.024, 0.871, 0.1]], rMax:0.0065, bulge:0.5, iris:hx, iris2:hx, glow:0.7, halo:0.25, haloCol:hx } });\n"
        "  if (c==='archer') h.weapon = 'bow'; else if (c==='mage'){ h.weapon = 'staff'; h.aura = eye; h.auraA = 0.16; } else h.weapon = 'sword';\n"
        "  if (c==='plain' || c==='warrior' || c==='knight' || c==='champion') h.shield = { col:c==='champion' ? '#2e2a26' : '#3a2a18', rim:c==='champion' ? '#b8913a' : '#6a6a6a' };\n"
        "  if (c==='champion'){ h.mobTint = '#74684f'; h.aura = eye; h.auraA = 0.12; }   /* (the champion's bones older and darker) */\n"
        "  return h; }\n")
    rep("H = Math.min(szK >= 2.5 ? 4.2 : szK > 1 ? 2.4 : 0.98, 0.74*ph",
        "H = Math.min(szK >= 2.5 ? 4.2 : szK > 1 ? 2.4 : (spt.hCap || 0.98), 0.74*ph")   # (RS-982: a portrait may stand taller than the cap: the skeletons and liches the sculpted figure's height)
if 'more' in STEPS:
    rep("  if (m3dBuilders().has(pt.paint)) return pt;\n  return m3dFromUndead(pt);",
        "  if (m3dBuilders().has(pt.paint)) return pt;\n  if (pt.paint===udPaintSkeleton && pt.o && pt.o.kitSk && !udKitOn(m)) return null;   /* (RS-982: a skeleton has no portrait until its kit is here - the sculpted skeleton stands in, as before) */\n  return m3dFromUndead(pt);")
    for a, b in (("  'zombie':            {paint:udPaintZombie, o:{}},", "  'zombie':            {paint:udPaintZombie, o:{kitSk:'uzombie'}},"),
                 ("cloth:'#3d3524', moss:true}},", "cloth:'#3d3524', moss:true, kitSk:'uzombie'}},"),
                 ("weed:true, eyes:'140,230,230'}},", "weed:true, eyes:'140,230,230', kitSk:'uzombie'}},"),
                 ("crown:true, eyes:'200,255,120'}, h:1.12},", "crown:true, eyes:'200,255,120', kitSk:'uzombie'}, h:1.12},"),
                 ("  'ghoul':             {paint:udPaintGhoul, o:{}, h:0.84},", "  'ghoul':             {paint:udPaintGhoul, o:{kitSk:'ughoul'}, h:0.84},"),
                 ("  'ghoul pack leader': {paint:udPaintGhoul, o:{scars:true, eyes:'255,120,60'}, h:0.92},", "  'ghoul pack leader': {paint:udPaintGhoul, o:{scars:true, eyes:'255,120,60', kitSk:'ughoul'}, h:0.92},"),
                 ("  'ghast':             {paint:udPaintGhoul, o:{skin:'#8a9a78', skinD:'#3c4a30', skinL:'#b9c6a2', drool:true}, h:0.84},", "  'ghast':             {paint:udPaintGhoul, o:{skin:'#8a9a78', skinD:'#3c4a30', skinL:'#b9c6a2', drool:true, kitSk:'ughoul'}, h:0.84},"),
                 ("drool:true, scars:true, eyes:'255,120,60'}, h:0.92},", "drool:true, scars:true, eyes:'255,120,60', kitSk:'ughoul'}, h:0.92},"),
                 ("  'wight':             {paint:udPaintWight, o:{}},", "  'wight':             {paint:udPaintWight, o:{kitSk:'uwight'}},"),
                 ("cloak:'#3a1e1c', skin:'#8e7b6c'}},", "cloak:'#3a1e1c', skin:'#8e7b6c', kitSk:'uwight'}},")):
        rep(a, b)
    rep("'karil':UNDEAD_PORTRAITS['revenant'], 'ahrim':UNDEAD_PORTRAITS['lich acolyte'] });",
        "'karil':Object.assign({}, UNDEAD_PORTRAITS['revenant'], {noKit:true}), 'ahrim':Object.assign({}, UNDEAD_PORTRAITS['lich acolyte'], {noKit:true}) });   /* (RS-982: Karil and Ahrim keep their old figures, noKit) */")
    rep("const pt = undeadPortraitFor(m.nm, true) || (m.baseNm && m.baseNm!==m.nm ? undeadPortraitFor(m.baseNm, true) : null), k = pt && pt.o && pt.o.kitSk;",
        "const pt = undeadPortraitFor(m.nm, true) || (m.baseNm && m.baseNm!==m.nm ? undeadPortraitFor(m.baseNm, true) : null), k = pt && !pt.noKit && pt.o && pt.o.kitSk;")
    rep("  const r = h ? { paint:mpHumanoid, o:h, h:(pt.h||1)*(h.mobk==='zombie' ? ZOM_S : h.mobk==='mummy' ? MUM_S : h.mobk==='vampyre' ? VAM_S : h.mobk==='deathknight' ? DKN_S : h.mobk==='uskel' ? USK_S : 1), lift:pt.lift||0 } : null;",
        "  if (h && o.kitSk && o.kitSk!=='uskel' && !pt.noKit){ const old = { paint:mpHumanoid, o:h, h:(pt.h||1)*(h.mobk==='zombie' ? ZOM_S : 1), lift:pt.lift||0 }; h = udKitHum(o, p, h); h.oldFig = old; }   /* (RS-982: the zombies, ghouls and wights wear their image-to-3D kits, see udKitHum; the old figure stands in until the kit has come) */\n"
        "  const r = h ? { paint:mpHumanoid, o:h, h:(pt.h||1)*(h.udS || (h.mobk==='zombie' ? ZOM_S : h.mobk==='mummy' ? MUM_S : h.mobk==='vampyre' ? VAM_S : h.mobk==='deathknight' ? DKN_S : h.mobk==='uskel' ? USK_S : 1)), lift:pt.lift||0 } : null;")
    rep("function udSkelKit(o){",
        "/* (RS-982) the other undead kits (tools/mob3d x_zombie, x_ghoul, x_wight): a rotting peasant in a linen tunic, a grey clawed ghoul with lit yellow eyes, a crowned\n"
        "   wight in mail and a grey cloak; each rank's colour by mobTint (mobTintAt: the hue brought to the kit's own mean brightness),\n"
        "   weapons, auras and eyes as the old figures had them; udS sizes each so its head stands where the old figure's did */\n"
        "const UZM_S = 1.04, UZM_L = 0.12, UGH_S = 0.9, UGH_L = 0.18, UWI_S = 0.92, UWI_L = 0.13;\n"
        "function udHex(c){ return '#' + String(c).split(',').map(v=>(+v|0).toString(16).padStart(2, '0')).join(''); }\n"
        "function udKitHum(o, p, old){\n"
        "  if (p===udPaintZombie) return MKIT('uzombie', { head:'human', skin:old.skin, openHand:1, udS:UZM_S, mobTint:o.skin ? mobTintAt(o.skin, UZM_L) : null });\n"
        "  if (p===udPaintGhoul){ const x = udHex(o.eyes || '255,200,90'); return MKIT('ughoul', { head:'human', skin:old.skin, udS:UGH_S, mobTint:o.skin ? mobTintAt(o.skinD || o.skin, UGH_L) : null,\n"
        "    kitLitEye:{ hue:[20, 70], s:0.35, v:0.4, front:0.6, xw:0.07, y0:0.84, rMax:0.008, iris:x, iris2:x, glow:0.8, halo:0.3, haloCol:x } }); }\n"
        "  if (p===udPaintWight){ const x = udHex(o.eyes || '140,200,255'); return MKIT('uwight', { head:'human', skin:old.skin, weapon:old.weapon, udS:UWI_S, mobTint:o.cloak ? mobTintAt(o.cloak, UWI_L) : null,\n"
        "    kitLitEye:{ at:[[-0.032, 0.99, 0.057], [0.031, 0.99, 0.059]], rMax:0.0065, bulge:0.5, iris:x, iris2:x, glow:0.8, halo:0.3, haloCol:x } }); }\n"
        "  return old; }\n"
        "function udSkelKit(o){")
s2 = s.replace('\r\n', '\n').replace('\n', '\r\n'); assert '\r\r' not in s2
open(F, 'wb').write(s2.encode('utf8')); print('ok', STEPS)
