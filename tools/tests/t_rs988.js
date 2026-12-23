// RS-988: four flaws of the code Depthcrawl shares with Depthcrawl AFK (its 3D library is cut from this file).
// 1. The off hand left its grip at the top of a two-handed wind-up on broad figures with short arms: the weapon arm carried the grip further from the off shoulder
//    than the off arm is long (an orc 0.076 of its height off the shaft, a frost giant 0.066, an iron golem 0.211, a dwarf with a greatsword 0.036). The weapon arm
//    is now turned toward the off shoulder by the least angle that brings the grip within reach (m3dGrip2Near). Measured with the zchop2 probe (t_zchop2.run):
//    the gap is gone on every hero look and every two-handed kit monster, no arm turns faster than the blow itself does, and the blows land where they did.
// 2. The two-handed spear thrust (thrust2) drove the point into the floor before the feet (a dwarf's spearhead 0.016 of its height under it). It now ends level,
//    at the height of a foe's chest, further out than before, and stays there through the follow-through.
// 3. m3dDeathPrep's box of the figure (the plain topple's corners) counted parts that are switched off - an archer's drawn string and nocked arrow.
// 4. The flame of the dungeon's brazier and candles (dgkFlame - the cook's fire in AFK) was two plain additive cones. It is a shader flame now: soft at its outline,
//    hot at its heart, torn into tongues that rise, moving; still a MeshBasicMaterial with a colour (a clone keeps the shader), and no light is added.
// Shots: shots/rs988_*.png. RS988_SOFT=1 lists every failure (for a run on an older html)
const shotlib = require('./shotlib'), chop = require('./t_zchop2');
module.exports = async page=>{ page.setDefaultTimeout(0); await shotlib.install(page);
  const SOFT = [], A = (c, m)=>{ if (c) return; if (process.env.RS988_SOFT) SOFT.push(m); else throw new Error('assert: ' + m); };
  // 1 and 2. the blows (first: it starts the game)
  const HERO = ['Human greataxe', 'Dwarf greataxe', 'Half-Orc greataxe', 'Dragonborn greataxe', 'Dwarf heavy greataxe', 'Human halberd', 'Dwarf halberd', 'Human greatsword', 'Dwarf greatsword', 'Dragonborn greatsword', 'Human spear', 'Dwarf spear', 'Dragonborn spear', 'Human staff', 'Dwarf staff'];
  const KIT = ['orc', 'orc warlord', 'orc champion', 'orc overlord', 'goblin warlord', 'warlord', 'warlord commander', 'lizardfolk chieftain', 'frost giant', 'frost giant jarl', "castellan's blade", 'royal champion', 'the usurper king', 'castellan usurper', "king's champion", 'iron golem', 'tomb colossus', 'frost giant warlord',
    'kobold', 'gnoll', 'merfolk raider', 'merrow', 'sahuagin raider', 'castle guard', 'royal guard', 'castle warden', 'tide cultist', 'deep one elder', 'lizardfolk', 'ushabti', 'anubis warden', 'death knight', 'dharok', 'guthan', 'verac', 'torag'];
  /* where the head of the weapon was when the blow landed in RS-987 (z out before the figure, y up, in its heights): the fix must not move a blow that reached */
  /* (RS-991: the five kits whose weapon lies elsewhere in the closed fist have their new places here; before: frost giant 0.738,0.507, lizardfolk chieftain 0.62,0.493, iron golem 0.498,0.32, the king 0.484,0.382, frost giant warlord 0.561,0.405) */
  const HIT987 = { 'Human greataxe':[0.803, 0.414], 'Dwarf greatsword':[0.716, 0.256], 'Human greatsword':[0.7, 0.288], 'orc':[0.692, 0.481], 'frost giant':[0.73, 0.509], 'lizardfolk chieftain':[0.614, 0.495], 'iron golem':[0.56, 0.298], 'the usurper king':[0.52, 0.373], 'frost giant warlord':[0.59, 0.39], "castellan's blade":[0.593, 0.396], 'Human staff':[0.245, 1.083] };
  /* the least distance of a fist from the middle of the head in RS-987, for the figures whose off hand was off its grip */
  const HEAD987 = { 'Dwarf greatsword':0.267, 'orc':0.213, 'warlord':0.19, 'lizardfolk chieftain':0.148, 'frost giant':0.27, "castellan's blade":0.207, 'the usurper king':0.136, 'iron golem':0.289, 'frost giant warlord':0.223, 'lizardfolk':0.318 };
  const c = await chop.run(page, { shot:true, only:HERO.concat(KIT) }); let thrusts = 0, kits = 0;
  for (const k of ['orc', 'frost giant', 'iron golem', 'Dwarf greatsword', 'Dwarf spear', 'castle guard']) if (c[k] && c[k].shots) c[k].shots.forEach((u, i)=>shotlib.save(u, 'rs988_' + k.replace(/\W+/g, '_') + '_' + String(c[k].A[i]).replace('.', '')));
  for (const k of HERO.concat(KIT)){ const q = c[k]; A(q && !q.err && !q.skip, k + ': measured ' + JSON.stringify(q && (q.err || q.skip))); if (!q || q.err || q.skip) continue; if (KIT.includes(k)) kits++;
    console.log(k.padEnd(22), q.swing, 'off-hand gap', q.gap, 'most turn in 1% of the clip', q.turn, 'at', q.turnAt, 'head at the hit', q.tipHit, 'lowest', q.tipLow, 'fist from the head', q.headGap);
    A(q.gap <= 0.01, k + ': the off hand stays on its grip through the whole clip, the wind-up too (the goal was 0.03): ' + q.gap + ' of its height off it');
    A(q.turn <= 0.75, k + ': no upper arm or forearm snaps - the most any turns in a hundredth of the clip is what the blow itself does (0.71 at most in RS-987): ' + q.turn + ' at ' + q.turnAt);
    if (KIT.includes(k) && q.swing!=='thrust2') A(q.turn <= 0.65, k + ': nor faster than these figures\' arms turned before (0.62 at most; 0.641 the death knight since RS-991): ' + q.turn + ' at ' + q.turnAt);
    if (HEAD987[k]) A(q.headGap >= HEAD987[k] - 0.025, k + ': the arm that is turned in does not bring a fist nearer the head (' + HEAD987[k] + ' of the height from its middle in RS-987): ' + q.headGap);
    if (HIT987[k]) A(Math.abs(q.tipHit[0] - HIT987[k][0]) <= 0.005 && Math.abs(q.tipHit[1] - HIT987[k][1]) <= 0.005, k + ': the blow lands where it did in RS-987 (' + HIT987[k] + '): ' + q.tipHit);
    if (q.swing==='thrust2'){ thrusts++;
      A(q.tipLow > 0.3, k + ': the spearhead is never near the floor (it ended in it): lowest ' + q.tipLow + ' of the height');
      A(q.tipHit[1] > 0.45 && q.tipHit[1] < 0.8, k + ': the thrust lands between a foe\'s belly and its throat: ' + q.tipHit);
      A(q.tipHit[0] > 0.75, k + ': and well out before the figure: ' + q.tipHit);
      A(q.fist < 0.005 && q.shaft < 0.005, k + ': no fist and no point of the shaft behind the body\'s front in the thrust: ' + q.fist + ' ' + q.shaft);
      A(q.moved > 0.3, k + ': the thrust moves the spear: ' + q.moved); } }
  A(thrusts >= 14 && kits >= 33, 'the kit monsters are measured: ' + kits + ', thrusts ' + thrusts);
  // 3 and 4
  const r = await page.evaluate(async ()=>{ const T = THREE, out = {}, wait = ms=>new Promise(r=>setTimeout(r, ms));
    /* 3. an archer: the box of the figure as the death is prepared */
    { G.player.race = 'Human'; for (const k of ['weapon','offhand','ranged','cape','chest','legs','head','arms','feet']) G.gear[k] = newItem(); if (typeof rsSync==='function') rsSync();
      const mk = ()=>{ const pt = rsPlayerLook({ race:'Human' }), o = Object.assign({}, pt.o, { weapon:'bow', weaponBasis:'Shortbow', shield:null, tome:null, offWeapon:null }), e = m3dInstance({}, Object.assign({}, pt, { o })); e.holder.position.set(0, 0, 0); new T.Scene().add(e.holder); m3dPoseHumanoid(e.rig, 1, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true); return e; };
      const e = mk(); let hidden = 0; e.root.traverse(o=>{ if (o.isMesh){ for (let q = o; q && q!==e.root; q = q.parent) if (q.visible===false){ hidden++; break; } } }); out.hidden = hidden;
      e.blow = { x:0, z:1 }; m3dDeathPrep(e, { nm:'archer' }, { dmg:5, maxHp:10 }); const zs = e.dcorn.map(p=>p.z), ys = e.dcorn.map(p=>p.y); out.box = { z1:+Math.max(...zs).toFixed(3), y1:+Math.max(...ys).toFixed(3), y0:+Math.min(...ys).toFixed(3) }; out.fall = !!(e.chain || e.rd);
      /* a figure with nothing drawn is still measured, and still falls */
      const e2 = mk(); for (const ch of e2.root.children) ch.visible = false; e2.blow = { x:0, z:1 }; m3dDeathPrep(e2, { nm:'archer' }, { dmg:5, maxHp:10 }); out.unseen = { box:!!(e2.dcorn && e2.dcorn.length===8), fall:!!(e2.chain || e2.rd) }; }
    /* 4. the flame */
    { const R = new T.WebGLRenderer({ antialias:true, preserveDrawingBuffer:true }), W = 160; R.setSize(W, W, false); const errs = []; R.debug.onShaderError = (gl, prog, vs, fs)=>{ errs.push(String(gl.getShaderInfoLog(vs)) + ' | ' + String(gl.getShaderInfoLog(fs))); };
      const sc = new T.Scene(); sc.background = new T.Color(0x000000); const cam = new T.PerspectiveCamera(30, 1, 0.01, 10); cam.position.set(0, 0.14, 0.72); cam.lookAt(0, 0.13, 0);
      const par = new T.Group(); sc.add(par); const fl = dgkFlame(par, 1, 0, 0, 0), ms = []; fl.traverse(o=>{ if (o.isMesh) ms.push(o); });
      out.flame = { meshes:ms.length, basic:ms.every(m=>m.material.isMeshBasicMaterial), add:ms.every(m=>m.material.blending===T.AdditiveBlending && !m.material.depthWrite), warm:ms.every(m=>m.material.color.r > m.material.color.b), verts:ms[0].geometry.attributes.position.count, live:!!fl.userData.live };
      { const b = new T.Box3().setFromObject(fl); out.flame.h = +(b.max.y - b.min.y).toFixed(3); }
      const cl = ms[0].material.clone(); out.flame.clone = { basic:!!cl.isMeshBasicMaterial, shader:cl.onBeforeCompile===ms[0].material.onBeforeCompile && cl.customProgramCacheKey()===ms[0].material.customProgramCacheKey() && typeof cl.clone().onBeforeCompile==='function', key:cl.customProgramCacheKey() };
      const c2 = document.createElement('canvas'); c2.width = c2.height = W; const x2 = c2.getContext('2d', { willReadFrequently:true });
      const snap = ()=>{ R.render(sc, cam); x2.drawImage(R.domElement, 0, 0); return x2.getImageData(0, 0, W, W).data; };
      const stat = d=>{ let n = 0, r = 0, g = 0, b = 0, hot = 0, dim = 0, top = W, bot = 0; for (let i=0;i<d.length;i+=4){ const l = (d[i] + d[i+1] + d[i+2])/765; if (l < 0.04) continue; n++; r += d[i]; g += d[i+1]; b += d[i+2]; if (l > 0.6) hot++; if (l < 0.25) dim++; const y = (i/4/W)|0; if (y < top) top = y; if (y > bot) bot = y; } return { n, r:r/n/255, g:g/n/255, b:b/n/255, hot:hot/n, dim:dim/n, tall:(bot - top)/W }; };
      const d0 = Uint8ClampedArray.from(snap()); await wait(260); const d1 = Uint8ClampedArray.from(snap()); let diff = 0, lit = 0; for (let i=0;i<d0.length;i+=4){ const a = d0[i] + d0[i+1] + d0[i+2], b = d1[i] + d1[i+1] + d1[i+2]; if (a > 30 || b > 30){ lit++; if (Math.abs(a - b) > 36) diff++; } }
      out.flame.px = stat(d1); out.flame.moved = +(diff/Math.max(1, lit)).toFixed(3); out.flame.shot = R.domElement.toDataURL('image/png');
      /* recoloured cold, as AFK does it for its cold braziers: a clone with the colour swapped */
      for (const m of ms){ const k = m.material.clone(); k.color.setRGB(m.material.color.b*0.6, m.material.color.g*0.8, m.material.color.r); m.material = k; } await wait(60); out.flame.cold = stat(snap()); out.flame.coldShot = R.domElement.toDataURL('image/png');
      out.flame.errs = errs; out.flame.programs = R.info.programs.filter(p=>/dgkFlame/.test(p.cacheKey)).length;
      /* the brazier: a fire of several flames, and no light of its own */
      const g = new T.Group(), M = isoPropMat, add = (geo, mat, x, y, z)=>{ const m = new T.Mesh(geo, mat); m.position.set(x||0, y||0, z||0); g.add(m); return m; };
      const mats = { wood:M('wood', '#6a4424'), dwood:M('dwood', '#3a2414'), stone:M('stone', '#7a766e', { roughness:0.95, flatShading:true }), iron:M('iron', '#4a4e54', { metalness:0.6, roughness:0.45 }), gold:M('gold', '#e8b830', { metalness:0.8, roughness:0.3 }) };
      dgPropModel({ d:'brazier', rot:0, x:5, y:14 }, g, add, M, mats, i=>fpHash(5, 14, 600+i)); let lights = 0, flames = 0; g.traverse(o=>{ if (o.isLight) lights++; if (o.isMesh && o.material.customProgramCacheKey && o.material.customProgramCacheKey()==='dgkFlame') flames++; });
      const s0 = []; g.traverse(o=>{ if (o.userData.live && o.children.length===2) s0.push(o.scale.y); }); g.userData.anim(1.0, 0.7); const s1 = []; g.traverse(o=>{ if (o.userData.live && o.children.length===2) s1.push(o.scale.y); });
      out.brazier = { lights, flames, anim:typeof g.userData.anim==='function', beats:s1.filter((v, i)=>Math.abs(v - s0[i]) > 1e-4).length };
      const fl2 = new T.Mesh(new T.BoxGeometry(3, 0.02, 3), new T.MeshStandardMaterial({ color:0x2a2c30, roughness:1 })); fl2.position.y = -0.01; g.add(fl2);
      out.brazier.shots = __shot(g, { yaws:[0.4], w:480, h:480, bg:'#101114', span:0.75, focus:new T.Vector3(0, 0.82, 0), pitch:0.18 }).concat(__shot(g, { yaws:[0.4], w:480, h:480, bg:'#101114', span:3.2, focus:new T.Vector3(0, 0.6, 0), pitch:0.6 }));
      R.dispose(); }
    return out; });
  shotlib.save([r.flame.shot], 'rs988_flame'); shotlib.save([r.flame.coldShot], 'rs988_flame_cold'); shotlib.save(r.brazier.shots, 'rs988_brazier'); delete r.flame.shot; delete r.flame.coldShot; delete r.brazier.shots; console.log(JSON.stringify(r));
  // 3
  A(r.hidden > 0, 'the archer has parts that are switched off (the drawn string, the nocked arrow): ' + r.hidden);
  A(r.box.z1 < 0.45, 'the box of the figure does not reach out to the hidden arrow\'s point (it was 1.03 before the figure): ' + r.box.z1);
  A(r.box.y1 > 0.85 && r.box.y0 < 0.05, 'and still holds the whole figure, crown to sole: ' + JSON.stringify(r.box));
  A(r.fall, 'the archer falls as a body of joints');
  A(r.unseen.box && r.unseen.fall, 'a figure with nothing drawn is still measured and still falls: ' + JSON.stringify(r.unseen));
  // 4
  const f = r.flame;
  A(f.meshes===2 && f.basic && f.add && f.warm && f.live, 'the flame is still two additive MeshBasicMaterial shells in a warm colour, left out of the merge: ' + JSON.stringify(f));
  A(Math.abs(f.h - 0.22) < 0.01, 'and 0.22 high at scale 1: ' + f.h);
  A(f.verts >= 1200, 'its shell has rings enough to ripple: ' + f.verts + ' points');
  A(f.clone.basic && f.clone.shader && f.clone.key==='dgkFlame', 'a clone of its material keeps the shader (AFK recolours a clone for its cold braziers): ' + JSON.stringify(f.clone));
  A(f.errs.length===0 && f.programs===1, 'the shader compiles, one program for every flame: ' + f.programs + ' ' + f.errs.join(' / ').slice(0, 400));
  A(f.px.n > 300, 'the flame is drawn: ' + f.px.n + ' lit pixels');
  A(f.px.r > f.px.g*1.2 && f.px.g > f.px.b*1.4, 'it burns orange, not pale: mean colour ' + [f.px.r, f.px.g, f.px.b].map(v=>v.toFixed(2)));
  A(f.px.dim > 0.15 && f.px.hot > 0.02 && f.px.hot < 0.6, 'soft at its outline and hot only at its heart, not one flat shape: ' + (f.px.dim*100).toFixed(0) + '% dim, ' + (f.px.hot*100).toFixed(0) + '% hot');
  A(f.moved > 0.08, 'it moves by itself, with no loop driving it: ' + (f.moved*100).toFixed(0) + '% of its pixels changed in a quarter of a second');
  A(f.cold.n > 300 && f.cold.b > f.cold.r*1.5, 'recoloured cold it burns blue: ' + [f.cold.r, f.cold.g, f.cold.b].map(v=>v.toFixed(2)));
  A(r.brazier.lights===0, 'the brazier adds no light: ' + r.brazier.lights);
  A(r.brazier.flames===8 && r.brazier.anim && r.brazier.beats===4, 'the brazier burns as a fire of four flames, each on its own beat: ' + JSON.stringify(r.brazier));
  if (SOFT.length){ console.log('FAILED (' + SOFT.length + '):'); for (const m of SOFT) console.log('  ' + m); throw new Error(SOFT.length + ' failures'); }
};
