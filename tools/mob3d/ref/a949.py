import json, subprocess, sys
SP = 'C:/Users/c0nan/AppData/Local/Temp/claude/d64c9706dc9ed255/e6029d12-a503-4849-a43a-1bd84703eea5/scratchpad/'
sys.path.insert(0, SP); from zp import z
F = 'C:/Users/c0nan/c0nan666/depthcrawl.html'
BASE = subprocess.run(['git', '-C', 'C:/Users/c0nan/c0nan666', 'log', '--format=%h', '--grep=^RS-948', '-1'], capture_output=True, text=True).stdout.strip()
s = subprocess.run(['git', '-C', 'C:/Users/c0nan/c0nan666', 'show', BASE + ':depthcrawl.html'], capture_output=True).stdout.decode('utf8').replace('\r\n', '\n')
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:110], s.count(a)); s = s.replace(a, b)
k = json.load(open(SP + 'mf/mf_skin.json')); RIG = k['rig']
# ---- the shared kit, Orcus on it, and the mind flayer ----
i0 = s.index("/* (RS-948) Orcus remade from the reference sheets by image-to-3D"); i1 = s.index("const DBN_CLOTH = ")
s = s[:i0] + '''/* (RS-948, RS-949) a creature modelled by image-to-3D and rigged in Blender as one skinned body (Orcus, the mind flayer): an armature at
   its own joints, automatic (bone heat) weights, each vertex bound to up to four of them. PARTS.skin is bound to bones hosted on the humanoid
   rig's joints, in the order they were weighted (skin.bones): hips, chest, head, each side's thigh, shin, foot, upper arm, forearm and hand,
   then two of the creature's own (extra(rig, s): Orcus's wings, the mind flayer's tentacles). It bends smoothly at every joint, no seams;
   RIG moves the rig's joints to where the model has them (for the right side, mirrored for the left) */
function skfKit(PARTS, RIG, part, extra, restBind){
  const F = mkFigure(PARTS, { GAIN:{ S:1.12, H:1.1, C:1.1, T:1.1, L:1.1, G:1.15, F:1.1, B:1.35, E:1.15 }, GREY:{}, warp:()=>{} });
  const put = (par, name, mats, tint, sx)=>{ const g = F.put(par, name, mats, tint, (sx||1) < 0 ? -1 : 1, 1, 1); g.userData.part = name; return g; };
  let geo = null;
  const skin = (root, rig, mats)=>{ const T = THREE, S = PARTS.skin; if (!S || !rig.legs || rig.legs.length < 2 || !rig.arms || rig.arms.length < 2) return null;
    if (!geo){ const b64 = s=>{ const r = atob(s), u = new Uint8Array(r.length); for (let i=0;i<r.length;i++) u[i] = r.charCodeAt(i); return u; }, lin = v=>{ v /= 255; return v <= 0.04045 ? v/12.92 : Math.pow((v + 0.055)/1.055, 2.4); };
      const q = new Uint16Array(b64(S.p).buffer), c = b64(S.c), n = q.length/3, pos = new Float32Array(n*3), col = new Float32Array(n*3);
      for (let i=0;i<n;i++) for (let k=0;k<3;k++){ pos[i*3+k] = S.lo[k] + q[i*3+k]/65535*(S.hi[k] - S.lo[k]); col[i*3+k] = lin(c[i*3+k])*1.12; }
      geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
      geo.setAttribute('skinIndex', new T.BufferAttribute(b64(S.j), 4)); geo.setAttribute('skinWeight', new T.BufferAttribute(b64(S.w), 4, true)); geo.setIndex(new T.BufferAttribute(new Uint16Array(b64(S.i).buffer), 1));
      geo.computeVertexNormals(); m3dUV(geo, 16); geo.computeBoundingBox(); geo.computeBoundingSphere(); }
    const by = (a, s)=>a.find(q=>q.s===s), host = [rig.hips, rig.torsoIn, rig.head];
    for (const s of [-1, 1]){ const l = by(rig.legs, s), a = by(rig.arms, s); host.push(l.hip, l.knee, l.ankle, a.sh, a.el, a.hand); }
    for (const s of [-1, 1]) host.push((extra && extra(rig, s)) || rig.torsoIn);
    if (restBind) try{ m3dPoseHumanoid(rig, 0, 0, 0, 0, 0, {}); }catch(err){}   /* (RS-949: bound in the game's standing pose, so standing it looks just as modelled) */
    const bones = host.map(h=>{ const b = new T.Bone(); h.add(b); return b; }); root.updateMatrixWorld(true);
    const m = new T.SkinnedMesh(geo, m3dMat(mats, '#ffffff', 'skin', true)); m.castShadow = m.receiveShadow = true; m.userData.part = part; root.add(m); root.updateMatrixWorld(true);
    m.bind(new T.Skeleton(bones)); rig.skf = m; return m; };
  return Object.assign({}, F, { F, put, head:()=>{}, helmAt:h=>h, skin, rig:RIG });
}
/* (RS-948) Orcus, remade from the reference sheets (Pixal3D in ComfyUI, remeshed as one watertight solid; 80k faces), the arms posed
   down to the game's rest. His glowing eyes and the Wand of Orcus are pieces of their own */
const ORC = (()=>{
  const K = skfKit(ORC_PARTS, ORC_RIG, 'orcus', (rig, s)=>((rig.wings || []).find(q=>q.s===s) || {}).w);
  K.head = (h, o, mats, tint)=>{ K.put(h, 'eyes', mats, tint, 1); };
  K.wand = (mats, tint)=>{ const g = new THREE.Group(); K.F.put(g, 'wand', mats, tint, 1); return g; };
  return K;
})();
/* (RS-949) the mind flayer, from the Monster Manual's drawing: painted in colour by FLUX, made solid by image-to-3D (Pixal3D), the hood's
   point rounded off and the robe dyed purple, rigged in Blender (60k faces). Its arms reach out as in the drawing; its four tentacles hang
   on two bones of their own from the mouth (rig.tents), which sway, and lash out when it strikes */
const MFL_PARTS = ''' + z(json.dumps({'skin': k['skin']}, separators=(',', ':'))) + ''';
const MFL_RIG = ''' + json.dumps(RIG, separators=(',', ':')) + ''';
const MFL = skfKit(MFL_PARTS, MFL_RIG, 'mindflayer', (rig, s)=>{ const g = new THREE.Group(); g.position.set(...MFL_RIG.tent); rig.head.add(g); (rig.tents = rig.tents || []).push(g); return g; }, true);
''' + s[i1:]
# ---- the humanoid builder: the mind flayer takes Orcus's road ----
rep("|| !!o.dbn || !!o.orc, wD = !!o.dwf || wQ, FG = o.orc ? ORC : ", "|| !!o.dbn || !!o.orc || !!o.mfl, wD = !!o.dwf || wQ, FG = o.orc ? ORC : o.mfl ? MFL : ")
rep("q.rotation.y = o.orc ? 0 : s*0.16;", "q.rotation.y = o.orc || o.mfl ? 0 : s*0.16;")
rep("  if (o.orc){ const R = ORC.rig, mx = (v, s)=>[-s*v[0], v[1], v[2]];", "  if (o.orc || o.mfl){ const R = (o.orc ? ORC : MFL).rig, mx = (v, s)=>[-s*v[0], v[1], v[2]];")
rep("  if (o.orc) try{ ORC.skin(root, rig, mats); }catch(err){ console.error(err); }", "  if (o.orc || o.mfl) try{ (o.orc ? ORC : MFL).skin(root, rig, mats); }catch(err){ console.error(err); }")
rep("  if (r.wings) r.wings.forEach(W=>{ W.w.rotation.y = W.s*(-0.5 + Math.sin(t*(e.lift ? 7 : 2.5))*0.35); });\n",
    "  if (r.wings) r.wings.forEach(W=>{ W.w.rotation.y = W.s*(-0.5 + Math.sin(t*(e.lift ? 7 : 2.5))*0.35); });\n"
    "  if (r.tents) r.tents.forEach((g, k)=>{ g.rotation.x = 0.08*Math.sin(t*1.7 + k*1.9) - strike*0.5 + wind*0.15; g.rotation.z = 0.05*Math.sin(t*1.3 + k*2.3); });   /* (RS-949: a mind flayer's tentacles sway, and lash out as it strikes) */\n")
# ---- the portrait ----
rep("  'balor':            HUM({head:'fiend',", "  'mind flayer':      HUM({mfl:1, head:'fiend', skin:'#b48ab8', outfit:'none', leafDress:1, legWear:'skin', openHand:1}, 1.05),   /* (RS-949: the image-to-3D figure, see MFL) */\n  'balor':            HUM({head:'fiend',")
# ---- where it lives: rare, deep, in plain dungeons ----
rep("  night:    { nm:'Creatures of the night',", "  illithid: { nm:'Mind flayers', rare:0.5, t:[['mind flayer',74,{ab:['mindBlast','brainDrain','magicResist','nimbleEscape']}]], lore:'Robed, octopus-headed things from far beneath the deepest mines, who see the rest of us as cattle. Their four tentacles reach for your brain; worse is the mind blast, a cone of psionic force that leaves you reeling. Spells slide off their minds, and a mind flayer losing a fight will run, leaving its fellows behind.' },\n  night:    { nm:'Creatures of the night',")
rep("const MON_ECOSYS = { dungeon:['rat','kobold','goblin','zombie','skeleton','orc','spider','giant','demon'],", "const MON_ECOSYS = { dungeon:['rat','kobold','goblin','zombie','skeleton','orc','spider','giant','demon','illithid'],")
rep("dgAsh:['demon','giant','kobold','orc'],", "dgAsh:['demon','giant','kobold','orc','illithid'],")
rep("dgHaunt:['zombie','skeleton','night','spider','rat','demon'], dgCrystal:['kobold','giant','skeleton','goblin','demon'] };", "dgHaunt:['zombie','skeleton','night','spider','rat','demon','illithid'], dgCrystal:['kobold','giant','skeleton','goblin','demon','illithid'] };")
rep(".filter(k=>MON_FAMILIES[k].t.some(t=>Math.abs(t[1]-L) <= 26));\n  return pool", ".filter(k=>MON_FAMILIES[k].t.some(t=>Math.abs(t[1]-L) <= 26) && (!MON_FAMILIES[k].rare || Math.random() < MON_FAMILIES[k].rare));   /* (RS-949: a rare family only now and then) */\n  return pool")
# ---- its abilities ----
rep("  legendary:'Legendary Actions',\n};", "  legendary:'Legendary Actions', mindBlast:'Mind Blast', brainDrain:'Brain Extraction', magicResist:'Magic Resistance',\n};")
rep("  cold:['#ffffff','#d0f0ff','#7ac4f0','#a0b8c8'],", "  psychic:['#ffffff','#f0c8ff','#b060f0','#2a1040'], cold:['#ffffff','#d0f0ff','#7ac4f0','#a0b8c8'],")
rep("""    if (hasAbility(m,'breath')){
      // undefined means""", """    if (hasAbility(m,'mindBlast')){   /* (RS-949) a mind flayer's mind blast: a cone of psionic force out to 4 tiles, charged as a fight starts and back on a 1 in 4 each turn. A save (d20 vs its DC) halves it and keeps your wits; fail it and you're stunned */
      if (m.blastCharged===false) m.blastCharged = !!chn(1/4);
      if (m.blastCharged!==false && dist>0 && dist<=4 && hasLineOfSight(m.x,m.y,G.player.x,G.player.y)){
        noteFoe(i); m.blastCharged = false;
        const dc = 8 + Math.floor(tierOfCb(monCombatLevel(m))/2), sv = rollDie(20), saved = sv>=dc, stun = !saved && !((G.player.paraGuard||0) > 0);
        let bd = rollDice(mx(2, Math.round((m.maxHp||30)/30)), 6); if (saved) bd = Math.floor(bd/2); bd = mitigate(mx(1, bd)); G.player.hp -= bd;
        try{ isoBreath(m, 'psychic'); }catch(e){}
        if (stun) applyParalysisToPlayer();
        logMsg(`the ${m.nm} looses a mind blast for ${bd}${saved ? ` (you steel your mind: save ${sv} vs DC ${dc}, half damage)` : stun ? ` - your thoughts scatter and you reel, stunned (save ${sv} vs DC ${dc})` : ` (save ${sv} vs DC ${dc})`}`, 'hit');
        if (G.player.hp<=0 && !checkDeathWard()){ playerDies(m.nm); }
        continue;
      }
    }
    if (hasAbility(m,'breath')){
      // undefined means""")
rep("""    logMsg(`the ${m.nm} drains your life force, healing ${heal}`, 'hit');
  }
""", """    logMsg(`the ${m.nm} drains your life force, healing ${heal}`, 'hit');
  }
  if (hasAbility(m,'brainDrain')){   /* (RS-949) a mind flayer's tentacles reach into your skull and it feeds: your prayer drained, its wounds closing */
    const pl = G.player, d = Math.min(pl.prayPts||0, mx(1, Math.ceil(mdmg/2))), heal = mx(1, Math.floor(mdmg/3));
    if (d > 0) pl.prayPts -= d; m.hp = mn(m.maxHp, m.hp + heal);
    logMsg(`the ${m.nm}'s tentacles reach into your skull${d > 0 ? ` - ${d} prayer drained` : ''} - it feeds, healing ${heal}`, 'hit');
  }
""")
rep("""    return false;
  }
  if (meta.k==='cc'){
    rsApplyCC(m, meta, sp);""", """    return false;
  }
  if (hasAbility(m,'magicResist') && roll<20 && chn(0.5)){ logMsg(`the ${m.nm}'s mind turns your ${sp[1]} aside`, ''); fxSplat(m.x+0.5, m.y+0.5, '0', 'block'); return false; }   /* (RS-949: a mind flayer shrugs off half the spells that would land) */
  if (meta.k==='cc'){
    rsApplyCC(m, meta, sp);""")
rep("const GAME_VERSION = 'rs-948';", "const GAME_VERSION = 'rs-949';")
open(F, 'w', encoding='utf8', newline='\r\n').write(s); print('ok', len(s))
