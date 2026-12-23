// probe (RS-986): the two-handed blows, frame by frame: how far the fists and the weapon's shaft pass behind the body's front.
// Each figure (the hero looks of every race, the monsters that carry a great axe) is put through its blow (m3dAtkCurve, the follow-through too);
// at each moment each fist and each point of the shaft from the butt to the head is set against the body's front (the skin the hips, the trunk and the legs carry,
// in each joint's own frame): how far behind that front the worst point lies, in the figure's heights (0: before the body all through), in the blow (from 0.42 of the
// clip) and in the wind-up (where the shaft is over the head and behind the back, as it should be).
// (RS-988) also: gap, how far the off fist is from its grip on the weapon at worst (through the whole clip; gapBlow from 0.42 on); turn, the most an upper arm or a
// forearm turns in one hundredth of the clip; headGap, the least distance of a fist from the middle of the head; and every monster that holds a weapon in both hands.
// ZSHOT=1 (or ZSHOT='Human greataxe,orc': those cases only) writes a sheet per case (side and front) to shots/zchop2_<case>_<n>.png; ZOUT=file writes the numbers as JSON
const fs = require('fs'), shotlib = require('./shotlib');
/* run(page, { shot, only:[case names] }) -> { case: numbers }: t_rs986 measures with it too */
const run = async (page, opt)=>{ opt = opt || {}; await shotlib.install(page); if (opt.kw) await page.evaluate(kw=>{ window.__KW = kw; Object.assign(M3D_KITW, kw); }, opt.kw); if (process.env.ZPATCH) await page.evaluate(c=>{ (0, eval)(c); }, process.env.ZPATCH);   /* (ZKW: trial wind-up tables, by blow) */
  await page.evaluate(()=>typeof mobkReady==='function' ? mobkReady(Object.keys(MOBK_LIST)) : 0);
  return await page.evaluate(async ([SHOT, ONLY])=>{ goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); saveCurrentGame = ()=>{};
    for (let i=0;i<200 && !(sk3Init() && SK3.ok);i++) await new Promise(r=>setTimeout(r, 50));
    const T = THREE, out = {}; if (window.__KW && typeof M3D_KITW!=='undefined') for (const k in window.__KW) M3D_KITW[k] = window.__KW[k];   /* (ZKW: a wind-up to try) */
    const WPN = { greataxe:['greataxe', ''], halberd:['spear', 'Halberd'], greatsword:['greatsword', 'Greatsword'], spear:['spear', 'Spear'], staff:['staff', 'Quarterstaff'] };
    const hero = (race, w, heavy)=>{ G.player.race = race; for (const k of ['weapon','offhand','ranged','cape','chest','legs','head','arms','feet']) G.gear[k] = newItem(); G.gear.chest = rsMakeArmour('hide', 2, 'chest'); G.gear.legs = rsMakeArmour('hide', 2, 'legs'); if (typeof rsSync==='function') rsSync();
      const pt = rsPlayerLook({ race }), o = Object.assign({}, pt.o, { weapon:WPN[w][0], weaponBasis:WPN[w][1], shield:null, swing:null, tome:null, offWeapon:null, openHand:0 }, heavy ? { bodyFat:1, bulk:(pt.o.bulk || 1)*1.15, hipW:1.15, waistW:1.17 } : {}); return m3dInstance({}, Object.assign({}, pt, { o })); };
    const mon = nm=>MONSTER_PORTRAITS[nm] ? m3dInstance({ nm }, MONSTER_PORTRAITS[nm]) : m3dInstance({ nm, undead:true }, m3dPortrait({ nm, undead:true }));   /* (RS-988: the undead's portraits are made, not listed) */
    const measure = (name, e)=>{ const r = e.rig, hold = e.holder; hold.position.set(0, 0, 0); hold.rotation.set(0, 0, 0); const sc = new T.Scene(); sc.add(hold);
      const [R, L] = r.arms, P = new T.Vector3(), v = new T.Vector3(); let H = 1;
      { m3dPoseHumanoid(r, 1, 0, 0, 0, 0, e); hold.updateMatrixWorld(true); H = r.head.getWorldPosition(v).y*1.08; }
      /* the shaft's line in the right hand's frame: through the grip along the weapon's long axis, butt to head */
      if (!r.g2) m3dGrip2Init(r); const g0 = new T.Vector3(...m3dGrip(r.bw || 1)), box = new T.Box3(), inv = new T.Matrix4().copy(R.hand.matrixWorld).invert();
      r.weapon.traverse(o=>{ if (!o.isMesh || !o.geometry) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; for (let i=0;i<8;i++){ v.set(i&1 ? b.max.x : b.min.x, i&2 ? b.max.y : b.min.y, i&4 ? b.max.z : b.min.z).applyMatrix4(o.matrixWorld).applyMatrix4(inv); box.expandByPoint(v); } });
      const sz = box.getSize(new T.Vector3()), ax = sz.x >= sz.y && sz.x >= sz.z ? 'x' : sz.y >= sz.z ? 'y' : 'z', pts = []; for (let k=0;k<=12;k++){ const p = g0.clone(); p[ax] = box.min[ax] + (box.max[ax] - box.min[ax])*k/12; pts.push(p); }
      const tipUp = Math.abs(box.max[ax] - g0[ax]) >= Math.abs(box.min[ax] - g0[ax]) ? 1 : -1, tipL = g0.clone(); tipL[ax] = tipUp > 0 ? box.max[ax] : box.min[ax];
      /* the body's front, joint by joint: every point of the skin that the hips, the trunk, a thigh or a shin carries (by its heaviest bone), in that joint's own frame as
         the figure stands at guard, as a grid of the farthest-forward point in each 2% of the height. A fist or a point of the shaft is behind the body's front by how far it
         lies behind that grid's cell in the joint's frame now (so a trunk bent over the blow still has the hands before it); beside the body, or below it, it is not behind */
      const JS = [r.hips, r.torso]; for (const Lg of r.legs){ JS.push(Lg.hip); if (Lg.knee) JS.push(Lg.knee); } const stop = new Set(r.arms.map(A=>A.sh)); if (r.head) stop.add(r.head); if (r.neck) stop.add(r.neck);
      const jOf = b=>{ for (let q = b; q && q!==hold; q = q.parent){ if (stop.has(q)) return -1; const i = JS.indexOf(q); if (i >= 0) return i; } return -1; }, CELL = 0.02*H, grids = JS.map(()=>new Map()); let nSkin = 0;
      hold.traverse(o=>{ if (!o.isSkinnedMesh || !o.visible) return; o.skeleton.update(); const jb = o.skeleton.bones.map(jOf), si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, n = o.geometry.attributes.position.count, inv = JS.map(J=>new T.Matrix4().copy(J.matrixWorld).invert());
        for (let k=0;k<n;k++){ let bw = 0, bi = 0; for (let c=0;c<4;c++){ const w = sw.getComponent(k, c); if (w > bw){ bw = w; bi = si.getComponent(k, c); } } const j = jb[bi]; if (j < 0) continue; o.getVertexPosition(k, v); v.applyMatrix4(o.matrixWorld).applyMatrix4(inv[j]); const ws = JS[j].getWorldScale(P).x;
          const key = Math.round(v.x*ws/CELL)*4096 + Math.round(v.y*ws/CELL), g = grids[j], z = v.z*ws; if (!(g.get(key) >= z)) g.set(key, z); nSkin++; } });
      const behind = p=>{ let b = 0; for (let j=0;j<JS.length;j++){ const J = JS[j], ws = J.getWorldScale(P).x, q = J.worldToLocal(v.copy(p)).multiplyScalar(ws), cx = Math.round(q.x/CELL), cy = Math.round(q.y/CELL); let zf = -Infinity, n = 0;
          for (let dx=-1;dx<=1;dx++) for (let dy=-1;dy<=1;dy++){ const z = grids[j].get((cx + dx)*4096 + cy + dy); if (z!==undefined){ n++; if (z > zf) zf = z; } } if (n >= 5 && zf > q.z) b = Math.max(b, (zf - q.z)/H); } return b; };
      const res = { swing:r.swing, skin:nSkin, H:+H.toFixed(3), fist:0, shaft:0, at:0, fistW:0, shaftW:0, atW:0, guard:0, gap:0, gapBlow:0, moved:0, rows:[], tipHit:null, tipLow:null, fistHit:null, turn:0, turnAt:0, headGap:9, armGap:9, headAt:0 }, tip0 = new T.Vector3(), D0 = [], D1 = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()], w2 = new T.Vector3();
      for (let i=0;i<=100;i++){ const a = i/100, C = m3dAtkCurve(a); e.fol = C.fol; m3dPoseHumanoid(r, 1, 0, C.wind, C.strike, 0, e); hold.updateMatrixWorld(true);
        const sy = R.sh.getWorldPosition(v).y, fR = R.hand.localToWorld(P.set(0, -0.04, 0)).clone(), fL = L.hand.localToWorld(r.g2c ? P.copy(r.g2c) : P.set(0, -0.04, 0)).clone();   /* (RS-991: a kit's closed fist has its own middle) */
        let bf = 0, bs = 0; for (const f of [fR, fL]) bf = Math.max(bf, behind(f));
        for (const p of pts){ const w = R.hand.localToWorld(p.clone()); bs = Math.max(bs, behind(w)); }
        const tip = R.hand.localToWorld(P.copy(tipL)).clone(), hz = r.hips.getWorldPosition(v).z;
        { const g = r.g2 ? fL.distanceTo(R.hand.localToWorld(P.copy(r.g2)))/H : 0; res.gap = Math.max(res.gap, g); if (a >= 0.42) res.gapBlow = Math.max(res.gapBlow, g); } if (i===0) tip0.copy(tip); else res.moved = Math.max(res.moved, tip.distanceTo(tip0)/H);
        /* (RS-988) how fast the arms turn: the most either upper arm or forearm turns in one hundredth of the clip (radians), and where - a snap of the elbow or the shoulder shows as a step many times the blow's own */
        { const seg = [[R.sh, R.el], [R.el, R.hand], [L.sh, L.el], [L.el, L.hand]]; for (let s=0;s<4;s++){ D1[s].copy(seg[s][1].getWorldPosition(v)).sub(seg[s][0].getWorldPosition(w2)).normalize(); if (i > 0){ const an = D1[s].angleTo(D0[s]); if (an > res.turn){ res.turn = an; res.turnAt = a; res.turnSeg = s; } if (an > 0.3) (res.turns || (res.turns = [])).push([a, s, +an.toFixed(3)]); } (D0[s] || (D0[s] = new T.Vector3())).copy(D1[s]); } }
        if (r.head){ r.head.getWorldPosition(w2); w2.y += 0.06*H; { const hg = Math.min(fR.distanceTo(w2), fL.distanceTo(w2))/H; if (hg < res.headGap){ res.headGap = hg; res.headAt = a; } }
          /* (RS-989) and of a forearm (elbow to fist) from it: an arm across the face */ for (const [A, f] of [[R, fR], [L, fL]]){ const el = A.el.getWorldPosition(v), d = P.copy(f).sub(el), t = Math.max(0, Math.min(1, w2.clone().sub(el).dot(d)/Math.max(1e-9, d.lengthSq()))); res.armGap = Math.min(res.armGap, el.addScaledVector(d, t).distanceTo(w2)/H); } }   /* (RS-988: the least distance of a fist from the middle of the head, in heights) */
        if (i===0) res.guard = Math.max(bf, bs); if (a < 0.42){ if (Math.max(bf, bs) > Math.max(res.fistW, res.shaftW)) res.atW = a; res.fistW = Math.max(res.fistW, bf); res.shaftW = Math.max(res.shaftW, bs); } else { if (Math.max(bf, bs) > Math.max(res.fist, res.shaft)) res.at = a; res.fist = Math.max(res.fist, bf); res.shaft = Math.max(res.shaft, bs); }
        if (i % 4===0) res.rows.push([a, +bf.toFixed(3), +bs.toFixed(3), +((fR.z - hz)/H).toFixed(3), +(fR.y/H).toFixed(3), +((fL.z - hz)/H).toFixed(3), +(tip.z/H).toFixed(3), +(tip.y/H).toFixed(3)]);
        if (i===52){ res.tipHit = [+(tip.z/H).toFixed(3), +(tip.y/H).toFixed(3)]; res.fistHit = [+((fR.z - hz)/H).toFixed(3), +(fR.y/H).toFixed(3), +(sy/H).toFixed(3)]; } res.tipLow = res.tipLow===null ? tip.y/H : Math.min(res.tipLow, tip.y/H); }
      for (const k of ['fist', 'shaft', 'fistW', 'shaftW', 'guard', 'gap', 'gapBlow', 'moved', 'tipLow', 'turn', 'headGap', 'armGap']) res[k] = +res[k].toFixed(3);
      if (SHOT){ const A = [0, 0.2, 0.38, 0.44, 0.48, 0.52, 0.58, 0.66, 0.76, 0.9]; res.shots = [];
        for (const a of A){ const C = m3dAtkCurve(a); e.fol = C.fol; m3dPoseHumanoid(r, 1, 0, C.wind, C.strike, 0, e); hold.updateMatrixWorld(true); res.shots.push(__shot(hold, { yaws:[1.5708, 0.0], w:300, h:380, pitch:0.08, span:H*1.75, focus:new T.Vector3(0, H*0.55, 0.1*H) })); } res.A = A; }
      sc.remove(hold); return res; };
    /* (RS-988) every other monster that holds its weapon in both hands: the rest of the choppers, the greatswords (cleave2) and the spears (thrust2) */
    const MONS2 = ['orc champion', 'orc overlord', 'warlord commander', 'frost giant jarl', "castellan's blade", 'royal champion', 'the usurper king', 'castellan usurper', "king's champion", 'iron golem', 'tomb colossus', 'frost giant warlord',
      'kobold', 'gnoll', 'merfolk raider', 'merrow', 'sahuagin raider', 'castle guard', 'royal guard', 'castle warden', 'tide cultist', 'deep one elder', 'lizardfolk', 'ushabti', 'anubis warden', 'death knight', 'dharok', 'guthan', 'verac', 'torag'];
    const cases = {}; for (const race of ['Human', 'Dwarf', 'Halfling', 'Gnome', 'Wood Elf', 'High Elf', 'Half-Orc', 'Dragonborn', 'Tiefling']) cases[race + ' greataxe'] = ()=>hero(race, 'greataxe'); cases['Human heavy greataxe'] = ()=>hero('Human', 'greataxe', 1); cases['Dwarf heavy greataxe'] = ()=>hero('Dwarf', 'greataxe', 1);
    for (const w of ['halberd', 'greatsword', 'spear', 'staff']) for (const race of ['Human', 'Dwarf', 'Dragonborn']) cases[race + ' ' + w] = ()=>hero(race, w);
    for (const nm of ['orc', 'orc warlord', 'goblin warlord', 'warlord', 'lizardfolk chieftain', 'frost giant'].concat(MONS2)) if (MONSTER_PORTRAITS[nm] || UNDEAD_PORTRAITS[nm]) cases[nm] = ()=>mon(nm);
    for (const k in cases){ if (ONLY && ONLY.indexOf(k) < 0) continue; try{ const e = cases[k](); if (!e.rig || !e.rig.grip2 || !e.rig.weapon){ out[k] = { skip:'not two-handed', swing:e.rig && e.rig.swing }; continue; } out[k] = measure(k, e); }catch(err){ out[k] = { err:String(err && err.stack || err).slice(0, 300) }; } }
    return out; }, [!!opt.shot, opt.only || null]); };
module.exports = async page=>{ page.setDefaultTimeout(0); const Z = process.env.ZSHOT, r = await run(page, { shot:!!Z, only:Z && Z!=='1' ? Z.split(',') : process.env.ZONLY ? process.env.ZONLY.split(',') : null, kw:process.env.ZKW ? JSON.parse(process.env.ZKW) : null }), sheets = [];
  for (const k in r){ if (k==='shots') continue; const q = r[k]; if (q.shots){ q.shots.forEach((u, i)=>sheets.push(...shotlib.save(u, 'zchop2_' + k.replace(/\W+/g, '_') + '_' + String(q.A[i]).replace('.', '')))); delete q.shots; }
    console.log(k.padEnd(24), q.skip || q.err || (q.swing + ' blow: fist ' + q.fist + ' shaft ' + q.shaft + ' at ' + q.at + '  wind-up: fist ' + q.fistW + ' shaft ' + q.shaftW + ' at ' + q.atW + '  guard ' + q.guard + ' gap ' + q.gap + ' (blow ' + q.gapBlow + ') tipHit ' + q.tipHit + ' tipLow ' + q.tipLow + ' turn ' + q.turn + ' at ' + q.turnAt + (q.skin ? '' : ' NO SKIN'))); }
  if (process.env.ZROWS) for (const k of process.env.ZROWS.split(',')) if (r[k]) for (const row of r[k].rows) console.log(k, row.join('\t'));
  if (process.env.ZOUT) fs.writeFileSync(process.env.ZOUT, JSON.stringify(r));
};
module.exports.run = run;
