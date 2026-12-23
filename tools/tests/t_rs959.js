// RS-959: the image-to-3D creature kits live beside the page in models/<kit>.js and load on demand. The html holds none of their data
// (under 23.5 MB); a goblin built before its kit is here is a stand-in that builds without errors; when the kit comes, that same live
// copy is rebuilt in place as the kit figure (one SkinnedMesh, part 'mobk') in its own holder, and the stand-in's template is let go;
// a kit with no file settles as failed, keeps its stand-in and throws nothing; a dungeon floor asks for its creatures' kits as it's made;
// every kit in MOBK_LIST has its file and loads
const fs = require('fs'), path = require('path');
module.exports = async page=>{ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const ROOT = path.resolve(__dirname, '../..'), html = fs.readFileSync(path.join(ROOT, 'depthcrawl.html'), 'utf8');
  if (!(html.length < 23.5e6)) throw new Error('the html is under 23.5 MB: ' + html.length);
  if (/mobkData\('[A-Za-z0-9+\/=]{200}/.test(html) || /mobkLoaded\('\w+','/.test(html)) throw new Error('the html holds no kit data');
  const files = fs.readdirSync(path.join(ROOT, 'models')).filter(f=>/^\w+\.js$/.test(f)).map(f=>f.slice(0, -3)).sort();
  for (const k of files){ const t = fs.readFileSync(path.join(ROOT, 'models', k + '.js'), 'latin1'); if (!t.startsWith("mobkLoaded('" + k + "','") || /[^\x00-\x7f]/.test(t) || t.includes('\r')) throw new Error(k + '.js: one ASCII line, mobkLoaded'); }

  const a = await page.evaluate(()=>{ const out = { st0:Object.keys(MOBK_ST), list:Object.keys(MOBK_LIST).sort() };
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); G.player.wildWarned = 1; saveCurrentGame = ()=>{};
    out.st1 = MOBK_ST.goblin || null;   /* (no frame has run yet: nothing has asked for the goblin) */
    const kitOf = e=>{ const sk = []; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') sk.push(q); }); return sk.length; };
    const meshes = e=>{ let n = 0; e.holder.traverse(q=>{ if (q.isMesh) n++; }); return n; };
    /* a goblin built now, before its kit: the stand-in, live in the scene */
    const m = { nm:'goblin', x:0, y:0, alive:1, hp:5, maxHp:5 }, pt = m3dPortrait(m), e = m3dInstance(m, pt); e.pt = pt; M3D.inst.set(m, e);
    const sc = (typeof O3!=='undefined' && O3.scene) || (typeof FPD!=='undefined' && FPD.scene); if (sc) sc.add(e.holder);
    window.__g = { m, e, holder:e.holder, root0:e.root, H:e.H };
    out.names = mobkNames(pt); out.stand = { kit:kitOf(e), meshes:meshes(e), wait:MOBK_WAIT.has(e), st:MOBK_ST.goblin, tplStand:[...M3D.tpl.keys()].some(k=>k.includes(':goblin-')) };
    try{ m3dPoseHumanoid(e.rig, 1.3, 1, 0, 0, 0, e); e.holder.updateMatrixWorld(true); out.stand.posed = true; }catch(err){ out.stand.posed = String(err); }
    /* a kit with no file: asked for like any other */
    MOBK_LIST.zznokit = '00000000'; const pz = HUM({mobk:'zznokit', outfit:'none', leafDress:1, legWear:'skin', openHand:1, head:'orc', skin:'#5f8a45', weapon:'axe'}, 0.8), ez = m3dInstance({ nm:'zz' }, pz);
    window.__z = { e:ez, root0:ez.root }; out.miss = { meshes:meshes(ez), wait:MOBK_WAIT.has(ez), st:MOBK_ST.zznokit };
    return out; });
  console.log(JSON.stringify(a));
  if (a.st0.length) throw new Error('no kit asked for on the title screen: ' + a.st0);
  if (JSON.stringify(a.list) !== JSON.stringify(files)) throw new Error('MOBK_LIST is the files in models/: ' + a.list + ' / ' + files);
  if (a.st1) throw new Error('the goblin kit not asked for before the test builds one: ' + a.st1);
  if (a.names.join()!=='goblin') throw new Error('the goblin portrait names its kit: ' + a.names);
  if (a.stand.kit || !(a.stand.meshes > 5) || !a.stand.wait || a.stand.st!=='load' || !a.stand.tplStand || a.stand.posed!==true) throw new Error('a goblin built before its kit is a stand-in, waiting for it: ' + JSON.stringify(a.stand));
  if (!(a.miss.meshes > 5) || !a.miss.wait || a.miss.st!=='load') throw new Error('a missing kit is asked for, its creature a stand-in: ' + JSON.stringify(a.miss));

  const b = await page.evaluate(async ()=>{ const out = {};
    out.ready = await mobkReady(['goblin']);
    const g = window.__g, e = M3D.inst.get(g.m), sk = []; g.e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') sk.push(q); });
    out.same = e===g.e && g.e.holder===g.holder; out.newRoot = g.e.root!==g.root0 && g.e.root.parent===g.holder && !g.root0.parent; out.kit = sk.length; out.bones = sk[0] ? sk[0].skeleton.bones.length : 0;
    out.mobk = g.e.rig.mobk; out.weapon = !!g.e.rig.weapon; out.H = g.e.H===g.H; out.wait = MOBK_WAIT.has(g.e); out.swapped = g.e.mkSwapped;
    out.tplStand = [...M3D.tpl.keys()].some(k=>k.includes(':goblin-')); out.tplKit = [...M3D.tpl.keys()].some(k=>k.includes(':goblin+'));
    try{ m3dPoseHumanoid(g.e.rig, 1.3, 1, 0.5, 0, 0, g.e); g.e.holder.updateMatrixWorld(true); sk[0].skeleton.update(); out.posed = true; }catch(err){ out.posed = String(err); }
    { const e2 = m3dInstance({ nm:'goblin' }, m3dPortrait({ nm:'goblin' })); let n = 0; e2.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') n++; }); out.fresh = n; out.freshWait = MOBK_WAIT.has(e2); }
    /* the missing kit */
    let thrown = null; try{ out.miss = await mobkReady(['zznokit', 'zz_never_listed']); }catch(err){ thrown = String(err); } out.thrown = thrown;
    const z = window.__z; out.missKeep = z.e.root===z.root0 && !z.e.mkSwapped && !MOBK_WAIT.has(z.e); out.missSt = MOBK_ST.zznokit; out.missKit = mobKit('zznokit');
    delete MOBK_LIST.zznokit;
    return out; });
  console.log(JSON.stringify(b));
  if (b.ready.goblin!=='ok') throw new Error('the goblin kit loads: ' + JSON.stringify(b.ready));
  if (!b.same || !b.newRoot || b.kit!==1 || b.bones!==17 || b.mobk!=='goblin' || !b.weapon || !b.H || b.wait || b.swapped!==1) throw new Error('the live goblin was rebuilt in place as the kit figure: ' + JSON.stringify(b));
  if (b.tplStand || !b.tplKit) throw new Error('the stand-in template let go, the kit one kept: ' + b.tplStand + ' ' + b.tplKit);
  if (b.posed!==true) throw new Error('the swapped figure poses: ' + b.posed);
  if (b.fresh!==1 || b.freshWait) throw new Error('a goblin built now is the kit figure at once: ' + b.fresh);
  if (b.thrown || !b.miss || b.miss.zznokit!=='fail' || b.miss.zz_never_listed!=='fail' || !b.missKeep || b.missSt!=='fail' || b.missKit!==null) throw new Error('a missing kit settles as failed and keeps its stand-in: ' + JSON.stringify(b));

  /* a dungeon floor asks for its creatures' kits as it's made: floors until one holds a kit creature whose kit nothing had asked for */
  const c = await page.evaluate(async ()=>{ const out = { floors:0, fresh:0, missed:[] };
    let dx=-1, dy=-1; for (let x=0;x<OW_COLS && dx<0;x++) for (let y=0;y<OW_ROWS;y++) if (G.ow.map[x][y]===OW_DUNGEON){ dx=x; dy=y; break; }
    G.pendingDungeon = {x:dx, y:dy}; enterDungeonConfirm(); setUi('playing'); tickMonsters = ()=>{};
    for (let i=0;i<16 && out.fresh < 2;i++){ const before = new Set(Object.keys(MOBK_ST)); G.dgCache = {}; loadLevel(1 + (i % 8), false, false); out.floors++;
      for (const m of G.mon){ const pt = m3dPortrait(m); if (!pt) continue; for (const n of mobkNames(pt)){ if (MOBK_LIST[n]===undefined) continue; if (!MOBK_ST[n]) out.missed.push(m.nm + ':' + n); else if (!before.has(n)){ out.fresh++; (out.kinds = out.kinds || []).push(m.nm); } } } }
    setUi('playing');
    /* and those floor creatures, once their kits are here, are drawn as the kits */
    const want = [...new Set(G.mon.flatMap(m=>{ const pt = m3dPortrait(m); return pt ? mobkNames(pt) : []; }))];
    out.want = await mobkReady(want);
    for (const m of G.mon) G.dungeonSeen && G.dungeonSeen[m.x] && (G.dungeonSeen[m.x][m.y] = true);
    for (let i=0;i<3;i++){ renderGame(); await new Promise(r=>setTimeout(r, 120)); }
    out.drawn = 0; out.drawnKit = 0;
    for (const m of G.mon){ const pt = m3dPortrait(m), e = M3D.inst.get(m); if (!pt || !e || !mobkNames(pt).length) continue; out.drawn++; let n = 0; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') n++; }); if (n) out.drawnKit++; }
    out.all = await mobkReady(Object.keys(MOBK_LIST));
    return out; });
  console.log(JSON.stringify(c));
  if (c.missed.length) throw new Error('a floor\'s kit creatures had their kits asked for as it was made: ' + c.missed.join(', '));
  if (!c.fresh) throw new Error('no floor of ' + c.floors + ' held a kit creature whose kit was new');
  if (c.drawnKit!==c.drawn) throw new Error('the floor\'s kit creatures are drawn as kits once loaded: ' + c.drawnKit + ' of ' + c.drawn);
  for (const k in c.all) if (c.all[k]!=='ok') throw new Error('every kit in MOBK_LIST loads: ' + k + ' ' + c.all[k]);
  if (errs.length) throw new Error(errs.join(' | '));
};
