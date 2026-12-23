// RS-981: creatures' cards show their 3D figure, and spent arrows and bolts are models.
//   The boss card ("THE DUNGEON'S MASTER AWAITS") draws the boss's current 3D figure (mthDraw, not the 2D routine): non-blank, framed whole and
//   filling the box; drawn first as the stand-in while its kit loads and again when the kit has come; opened again it is copied from the cache
//   (no new render). Four other bosses' cards (a serpent, a dragon, an upright humanoid, a small creature) the same. The target frame and the
//   Last Foe panel draw the 3D figure too.
//   Stuck missiles (bow and crossbow) on a kit crocodile, a kit wolf, a kit bandit and an old-figure spider: each lies on its skin (the entry
//   point within a small distance of the posed skin), is thin against the creature, follows it when it moves and when it dies, and no more
//   than six stay. Ground missiles: models on the floor (tip under it, nock over it) at a shallow angle or lying flat; walking over them
//   still picks them up and they go from the floor.
module.exports = async page=>{ page.setDefaultTimeout(0); const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 300)));
  const r = await page.evaluate(async ()=>{ const T = THREE, out = { cards:{}, stuck:{}, ground:{} }, wait = ms=>new Promise(res=>setTimeout(res, ms)), fr = n=>new Promise(res=>{ let i = 0; const f = ()=>++i >= n ? res() : requestAnimationFrame(f); requestAnimationFrame(f); });
    const A = (c, m)=>{ if (!c) throw new Error('assert: ' + m + ' ' + JSON.stringify(out).slice(0, 1500)); };
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); saveCurrentGame = ()=>{}; G.player.wildWarned = 1; G.player.hp = G.player.maxHp = 99999;
    let flat2d = 0; const rm0 = renderMiniMonsterArt; renderMiniMonsterArt = function(id){ if (id==='bossPreviewArt') flat2d++; return rm0.apply(this, arguments); };
    const ink = cv=>{ const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, W = cv.width, H = cv.height; let n = 0, x0 = W, x1 = -1, y0 = H, y1 = -1;
      for (let y=0;y<H;y++) for (let x=0;x<W;x++) if (d[(y*W + x)*4 + 3] > 40){ n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      return { fill:+(n/(W*H)).toFixed(3), w:+((x1 - x0 + 1)/W).toFixed(2), h:+((y1 - y0 + 1)/H).toFixed(2), edge:x0 <= 0 || y0 <= 0 || x1 >= W - 1 || y1 >= H - 1 }; };
    const card = async (nm, base)=>{ const e = bestEntryFor(base) || MONSTER_LEVELS[3], m = newMonster(), p = G.player;
      Object.assign(m, { alive:1, x:p.x + 2, y:p.y, hp:400, maxHp:400, ac:40, atkBonus:20, dmg1:4, dmg2:8, sym:e.sym || 'C', nm, baseNm:e.nm || base, col:monsterCol(e), undead:false, art:e.art, abilities:(e.abilities || []).slice() });
      G.mon = [m]; G.bossIdx = 0; G.isBossFloor = true; setUi('bossPreview'); return m; };
    const settle = async ()=>{ for (let i=0;i<200 && !MTH.idle();i++) await wait(50); await wait(60); };
    /* Ammit: the crocodile kit, not here yet when its card opens */
    out.crocBefore = MOBK_ST.croc || 'none'; const made0 = MTH.made;
    const am = await card('Ammit', 'giant crocodile'); const cv = document.getElementById('bossPreviewArt');
    out.cards.first = { key0:cv.dataset.mth, pend:mobkPend(m3dPortrait(am)) };
    await mobkReady(['croc']); for (let i=0;i<100 && !(cv.isConnected && /croc\+/.test(cv.dataset.mth || '') && MTH.cache.has(cv.dataset.mth));i++) await wait(50); await settle();
    const c1 = document.getElementById('bossPreviewArt'); out.cards.Ammit = Object.assign({ key:c1.dataset.mth, made:MTH.made - made0, flat2d }, ink(c1));
    A(flat2d===0, 'the boss card is not drawn by the 2D routine');
    A(/croc\+/.test(out.cards.Ammit.key), 'the card ends up drawn with the crocodile kit');
    if (out.crocBefore==='none') A(/croc-/.test(out.cards.first.key0) && out.cards.Ammit.made >= 2, 'a kit still on its way: the stand-in first, then drawn again when the kit came');
    A(out.cards.Ammit.fill > 0.04 && !out.cards.Ammit.edge && Math.max(out.cards.Ammit.w, out.cards.Ammit.h) > 0.7, 'the crocodile fills its box, whole: ' + JSON.stringify(out.cards.Ammit));
    /* opened again: copied from the cache at once */
    setUi('playing'); const made1 = MTH.made, hits1 = MTH.hits; setUi('bossPreview'); const c2 = document.getElementById('bossPreviewArt'), again = ink(c2);
    out.cards.again = { made:MTH.made - made1, hits:MTH.hits - hits1, fill:again.fill }; A(out.cards.again.made===0 && out.cards.again.hits >= 1 && again.fill > 0.04, 'the second open is drawn from the cache, at once');
    for (const [nm, base] of [['Apep', 'giant snake'], ['King Black Dragon', 'red dragon'], ['orc overlord', 'orc overlord'], ['giant rat', 'giant rat']]){
      const m = await card(nm, base); await mobkReady(mobkNames(m3dPortrait(m))); await settle(); const c = document.getElementById('bossPreviewArt'); for (let i=0;i<60 && !MTH.cache.has(c.dataset.mth);i++){ await wait(50); await settle(); }
      out.cards[nm] = Object.assign({ key:c.dataset.mth }, ink(c)); A(out.cards[nm].fill > 0.05 && !out.cards[nm].edge && Math.max(out.cards[nm].w, out.cards[nm].h) > 0.7, nm + ': drawn whole, filling its box ' + JSON.stringify(out.cards[nm])); }
    A(flat2d===0, 'no card fell back to the 2D picture');
    out.cachePx = MTH.px; A(MTH.cache.size <= MTH.MAX && MTH.px <= MTH.MAXPX, 'the cache is held to its limits');
    setUi('playing');
    /* into a dungeon: the stuck missiles */
    { const s = questNearbySites(G.owPos.x, G.owPos.y, 1, 60, ['dungeon'])[0]; G.gameMode = 0; G.pendingDungeon = { x:s.x, y:s.y }; enterDungeonConfirm(); setUi('playing'); }
    await fr(60); G.isBossFloor = false; G.bossIdx = -1;
    const p = G.player, free = (x, y)=>G.map[x] && G.map[x][y]===T_FLOOR && !(x===p.x && y===p.y);
    const spots = []; { const seen = new Set([p.x + ',' + p.y]), q = [[p.x, p.y, 0]]; while (q.length && spots.length < 5){ const [x, y, d] = q.shift(); if (d >= 2 && !spots.some(s=>Math.abs(s[0]-x) + Math.abs(s[1]-y) < 3)) spots.push([x, y]); for (const [a, b] of [[1,0],[-1,0],[0,1],[0,-1]]){ const k = (x+a) + ',' + (y+b); if (!seen.has(k) && free(x+a, y+b)){ seen.add(k); q.push([x+a, y+b, d+1]); } } } }
    A(spots.length >= 5, 'room for the test: ' + spots.length);
    const kinds = ['giant crocodile', 'wolf', 'bandit', 'giant spider'];
    G.mon = []; const mons = kinds.map((k, i)=>{ const m = wevMon(bestEntryFor(k), cbLvl()); m.x = spots[i][0]; m.y = spots[i][1]; m.hp = m.maxHp = 99999; m.engaged = false; return m; });
    await mobkReady([...new Set(mons.flatMap(m=>mobkNames(m3dPortrait(m))))]); await fr(60);
    const allSkin = e=>{ const P = [], v = new T.Vector3(); e.holder.updateMatrixWorld(true); e.root.traverseVisible(o=>{ if (!o.isMesh || o.userData.arw || !o.geometry || !o.geometry.attributes.position) return; const mt = [].concat(o.material || [])[0]; if (mt && mt.transparent) return; const pa = o.geometry.attributes.position, st = Math.max(1, Math.floor(pa.count/40000)); for (let i=0;i<pa.count;i+=st){ o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); P.push(v.x, v.y, v.z); } }); return P; };
    const near = (P, q)=>{ let b = Infinity; for (let i=0;i<P.length;i+=3){ const d = (P[i]-q.x)**2 + (P[i+1]-q.y)**2 + (P[i+2]-q.z)**2; if (d < b) b = d; } return Math.sqrt(b); };
    const entry = g=>g.localToWorld(new T.Vector3(0, 0, g.userData.bury || 0));
    const check = (m, tag)=>{ const e = M3D.inst.get(m), P = allSkin(e); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i=0;i<P.length;i+=3){ x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i+1]); y1 = Math.max(y1, P[i+1]); z0 = Math.min(z0, P[i+2]); z1 = Math.max(z1, P[i+2]); }
      const size = Math.max(x1 - x0, y1 - y0, z1 - z0), live = (e.arws || []).filter(g=>g.parent), ds = live.map(g=>near(P, entry(g))), sc = live.map(g=>g.getWorldScale(new T.Vector3()).x);
      return { n:live.length, size:+size.toFixed(2), far:+Math.max(0, ...ds).toFixed(3), sc:[+Math.min(...sc).toFixed(2), +Math.max(...sc).toFixed(2)], thin:+(AMMO3D_DIM.bolt.r*2/size).toFixed(4), held:live.every(g=>{ let q = g; while (q && q!==e.holder) q = q.parent; return q===e.holder; }), at:live.length ? entry(live[0]) : null }; };
    for (const m of mons){ const k = m.nm; for (let i=0;i<9;i++) isoShot(m, i%2 ? 'arrow' : 'bolt', ammoCol(3), i*0.12); }
    await wait(2600); await fr(5);
    for (const m of mons){ const c = check(m, 'alive'); out.stuck[m.nm] = { alive:Object.assign({}, c, { at:undefined }) };
      A(c.n===6, m.nm + ': six stay of nine, the oldest pulled ' + c.n);
      A(c.far < Math.max(0.03, 0.05*c.size), m.nm + ': each goes in at its skin ' + JSON.stringify(c));
      A(c.sc[0] > 0.9 && c.sc[1] < 1.1, m.nm + ': at its own size, whatever the bone ' + c.sc);
      A(c.thin < 0.03 && AMMO3D_DIM.arrow.r*2 < 0.01, m.nm + ': thin against the creature ' + c.thin); A(c.held, m.nm + ': hung in the creature'); }
    /* it moves: they go with it */
    { const m = mons[1], c0 = check(m), x0 = m.x; if (free(m.x + 1, m.y) || G.map[m.x + 1][m.y]===T_FLOOR){ m.x += 1; } else m.x -= 1; await wait(1500); await fr(10); const c1 = check(m);
      out.moved = { dx:+(c1.at.x - c0.at.x).toFixed(2), far:c1.far }; A(Math.abs(Math.abs(c1.at.x - c0.at.x) - 1) < 0.35 && c1.far < Math.max(0.03, 0.05*c1.size), 'the wolf walked a tile and its arrows went with it ' + JSON.stringify(out.moved)); }
    /* it dies: they go down with the body */
    window.__corpseTime = false;
    for (const m of mons){ m.hp = 0; monsterDies(G.mon.indexOf(m)); } await wait(3500); await fr(5);
    for (const m of mons){ const e = M3D.inst.get(m); if (!e || !e.holder.parent){ out.stuck[m.nm].dead = 'gone'; continue; } const c = check(m); out.stuck[m.nm].dead = Object.assign({}, c, { at:undefined });
      A(c.n===6 && c.held && c.far < Math.max(0.035, 0.06*c.size), m.nm + ': dead, its arrows still in it ' + JSON.stringify(c)); }
    /* the floor */
    const gt = spots[4]; if (G.dungeonSeen && G.dungeonSeen[gt[0]]) G.dungeonSeen[gt[0]][gt[1]] = true;   /* (a dungeon's floor shows what you have seen) */
    const c0 = chn; chn = ()=>true; try{ for (let i=0;i<5;i++) ammoDropMaybe({ x:gt[0], y:gt[1] }, 'bolt', { nm:'x' }, 3); for (let i=0;i<5;i++) ammoDropMaybe({ x:gt[0], y:gt[1] }, 'arrow', { nm:'x' }, 2); } finally { chn = c0; }
    await fr(10); const F = ISO.fx, groups = [...F.ammo].filter(([d])=>d.x===gt[0] && d.y===gt[1]);
    A(groups.length===2, 'both drops are on the floor as models: ' + groups.length);
    const ang = [], bad = [];
    for (const [d, o] of groups){ A(o.g.visible && o.g.parent===F.g && F.g.parent===FPD.scene, 'shown in the scene'); for (const md of o.g.children){ md.updateMatrixWorld(true); const D = AMMO3D_DIM[d.bolt ? 'bolt' : 'arrow'], tip = md.localToWorld(new T.Vector3()), nock = md.localToWorld(new T.Vector3(0, 0, D.L)), a = Math.asin(Math.max(-1, Math.min(1, (nock.y - tip.y)/D.L)))*180/Math.PI, fy = ammoFloorY(tip.x, tip.z);
      ang.push(+a.toFixed(0)); if (a > 50 || a < -1 || tip.y > fy + 0.01 || nock.y < fy - 0.001 || Math.floor(tip.x)!==d.x || Math.floor(tip.z)!==d.y) bad.push([+a.toFixed(0), +tip.y.toFixed(3), +nock.y.toFixed(3)]); } }
    out.ground = { ang, bad }; A(!bad.length && ang.length===10, 'each on the floor in its tile, tip at or under it, at a shallow angle (under 50 degrees) or flat ' + JSON.stringify(out.ground));
    /* picked up by walking over them */
    const ar0 = arrowCount(2), bo0 = arrowCount(3); p.x = gt[0]; p.y = gt[1]; ammoPickup(); await fr(5);
    out.pick = { arrows:arrowCount(2) - ar0, bolts:arrowCount(3) - bo0, left:AMMO_DROPS.filter(d=>d.x===gt[0] && d.y===gt[1]).length, shown:[...F.ammo.keys()].filter(d=>d.x===gt[0] && d.y===gt[1]).length };
    A(out.pick.arrows===5 && out.pick.bolts===5 && !out.pick.left && !out.pick.shown, 'walking over them picks them up, and they go from the floor ' + JSON.stringify(out.pick));
    /* the target frame and the Last Foe panel: the 3D figure */
    { const m = wevMon(bestEntryFor('giant crocodile'), cbLvl()); m.x = spots[0][0]; m.y = spots[0][1]; m.hp = m.maxHp = 999; noteFoe(G.mon.indexOf(m)); m.engaged = true; renderHud(); renderImmersiveHud();
      for (let i=0;i<60;i++){ await settle(); renderImmersiveHud(); const a = document.getElementById('dhFoeArt'); if (a && a.dataset.mth && MTH.cache.has(a.dataset.mth)) break; await wait(50); }
      const a = document.getElementById('dhFoeArt'), b = document.getElementById('lastFoeArt'); out.hud = { target:a ? !!a.dataset.mth : 'none', last:b ? b.tagName + ' ' + !!b.dataset.mth : 'none', ink:a && a.dataset.mth ? ink(a).fill : 0 };
      A(out.hud.target===true && out.hud.ink > 0.05, 'the target frame shows the 3D figure ' + JSON.stringify(out.hud)); A(!b || /^CANVAS true/.test(out.hud.last), 'and the Last Foe panel ' + out.hud.last); }
    return out; });
  console.log(JSON.stringify(r));
  if (errs.length) throw new Error('page errors: ' + errs.join(' | '));
};
