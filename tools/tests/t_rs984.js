// RS-984: a crawling snake's strike is not a crawl. The strike's lunge and a blow's knock-back move a figure's holder (m3dPose); the snakes' trail (rig.crawl, RS-798) was laid from
// the holder, so each strike left a hairpin out and back in the trail at the neck's foot, the body was read back through it, and the fore-body stood rolled over - belly out, the
// head on its side or upside down - for as long as it stayed there. The trail is now laid from the creature's own spot (the holder less e.lungeX / e.lungeZ). And the head's roll was only
// what the line's bends left it (m3dSpineFrames carries an up along the line): 60 degrees over at rest, on its back when the fore-body left the coil one way and bent back to face the
// other; m3dSpineLevel now turns the head's frame level and twists the fore-body to it. In a real dungeon, for
// each snake on the crawl (python, cobra, asp, apep, forest wyrm): at rest its head is the right way up; through three strikes the holder does lunge, the tail end of the coil stays
// where it lay, no trail is laid; after them (and after a blow's knock-back) the head is level (its up within 45 degrees of the world's, it was 60 off at best); then it still crawls (a walk
// away lays its trail), turns back to you with its head level, and strikes again as well.
// The old figure (the kit's stand-in) lays no trail on a strike either. Shots shots/rs984_<kit>.png (after the strikes)
module.exports = async page=>{ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200))); page.setDefaultTimeout(0);
  const SNAKES = ['giant constrictor snake', 'poison wyrm', 'asp', 'apep', 'forest wyrm'];
  await page.evaluate(async SNAKES=>{ const wait = ms=>new Promise(res=>setTimeout(res, ms)); window.__noLock = true; window.__wait = wait;
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); saveCurrentGame = ()=>{}; weatherSync = ()=>{}; const p = G.player; p.hp = p.maxHp = 99999; G.gameMode = 0;
    let dx = -1, dy = -1; for (let x=0;x<OW_COLS && dx<0;x++) for (let y=0;y<OW_ROWS;y++) if (G.ow.map[x][y]===OW_DUNGEON){ dx = x; dy = y; break; } G.pendingDungeon = { x:dx, y:dy }; enterDungeonConfirm(); setUi('playing');
    const fl = (x, y)=>G.map[x] && G.map[x][y]===T_FLOOR; let best = null, bs = -1; for (let x=3;x<G.map.length-3;x++) for (let y=3;y<G.map[0].length-3;y++){ if (!fl(x, y)) continue; let n = 0; for (let i=-3;i<=3;i++) for (let j=-3;j<=3;j++) if (fl(x+i, y+j)) n++; if (n > bs){ bs = n; best = { x, y }; } }
    for (let i=-3;i<=3;i++) for (let j=-3;j<=3;j++) if (G.map[best.x+i] && G.map[best.x+i][best.y+j]!==undefined) G.map[best.x+i][best.y+j] = T_FLOOR;
    p.x = best.x; p.y = best.y; ISO.dist = 6; await mobkReady(SNAKES.map(k=>MONSTER_PORTRAITS[k].o.mobk));
    const T = THREE, q = new T.Quaternion(), v = new T.Vector3();
    window.__sn = {
      spawn:async (nm, old)=>{ G.mon = []; const m = Object.assign(newMonster(), { nm, alive:true, hp:50, maxHp:50, x:p.x + 1, y:p.y - 2, awake:false, mlevel:5 }); if (old) m.__old = 1; G.mon.push(m); let e = null; for (let i=0;i<80 && !(e = M3D.inst.get(m));i++) await wait(50); await wait(900); __sn.m = m; __sn.e = M3D.inst.get(m); return !!__sn.e; },
      up:()=>{ const e = __sn.e, r = e.rig; e.holder.updateMatrixWorld(true); if (!r.sb) return 1; r.sb[r.sb.length - 1].h.getWorldQuaternion(q); return v.set(0, 1, 0).applyQuaternion(q).y; },   /* (the head bone's own up against the world's: 1 upright, 0 on its side, -1 on its back) */
      tail:()=>{ const e = __sn.e, r = e.rig; e.holder.updateMatrixWorld(true); const w = new T.Vector3(); if (r.sb) r.sb[0].h.getWorldPosition(w); else if (r.livePts) e.root.localToWorld(w.copy(r.livePts[0])); return w; },
      trail:()=>{ const S = __sn.e.crawlS; return S ? { n:S.tr.length, laid:S.tr.filter(z=>z.w).length, d:S.d } : null; },
      watch:async ms=>{ let lo = 9, t0 = performance.now(); while (performance.now() - t0 < ms){ lo = Math.min(lo, __sn.up()); await wait(30); } return lo; },
      strikes:async n=>{ const e = __sn.e, t0 = __sn.tail(); let reach = 0, slip = 0; for (let i=0;i<n;i++){ __sn.m._atkT = FP.t; const s0 = performance.now(); while (performance.now() - s0 < 1100){ await wait(16); reach = Math.max(reach, Math.hypot(e.lungeX || 0, e.lungeZ || 0)); if (e.atk > 0) slip = Math.max(slip, __sn.tail().distanceTo(t0)); } } return { reach, slip }; } }; }, SNAKES);
  const out = {}, fails = [], fail = s=>fails.push(s);
  for (const nm of SNAKES){
    const o = await page.evaluate(async nm=>{ const S = __sn, o = { kit:MONSTER_PORTRAITS[nm].o.mobk }; if (!await S.spawn(nm)) return { none:1 }; o.serp = !!(S.e.rig && S.e.rig.mobkSerp && S.e.rig.crawl);
      o.up0 = await S.watch(1500); o.tr0 = S.trail(); o.st = await S.strikes(3); o.tr1 = S.trail(); o.up1 = await S.watch(2000);
      S.m.hp = 20; await __wait(700); o.tr2 = S.trail(); o.up2 = await S.watch(1200);   /* (a blow: the knock-back) */
      return o; }, nm);
    await page.screenshot({ path:SHOTS + '/rs984_' + (o.kit || 'x') + '.png' });
    const w = await page.evaluate(async ()=>{ const S = __sn, o = {}; for (let i=0;i<2;i++){ S.m.x -= 1; await __wait(450); } await __wait(1500); o.tr3 = S.trail(); o.up3 = await S.watch(1200); await S.strikes(2); o.tr4 = S.trail(); o.up4 = await S.watch(1500); return o; });
    Object.assign(o, w); for (const k of ['up0', 'up1', 'up2', 'up3', 'up4']) o[k] = +o[k].toFixed(2); o.st.reach = +o.st.reach.toFixed(3); o.st.slip = +o.st.slip.toFixed(3); out[nm] = o;
    if (o.none || !o.serp){ fail(nm + ': a serpent kit on the crawl'); continue; }
    if (!(o.up0 > 0.7)) fail(nm + ': at rest its head is level, the right way up ' + o.up0);
    if (!(o.st.reach > 0.1)) fail(nm + ': the holder lunges on the strike ' + o.st.reach);
    if (!(o.st.slip < 0.08)) fail(nm + ': the coil\'s tail end stays where it lay through the strikes ' + o.st.slip);
    if (!(o.tr1 && o.tr1.laid===0 && o.tr1.n===o.tr0.n && o.tr1.d===0)) fail(nm + ': three strikes lay no trail ' + JSON.stringify(o.tr1));
    if (!(o.up1 > 0.7)) fail(nm + ': after three strikes its head is level, the right way up ' + o.up0 + ' -> ' + o.up1);
    if (!(o.tr2 && o.tr2.laid===0)) fail(nm + ': a blow\'s knock-back lays no trail ' + JSON.stringify(o.tr2));
    if (!(o.up2 > 0.7)) fail(nm + ': after a blow its head is level, the right way up ' + o.up0 + ' -> ' + o.up2);
    if (!(o.tr3 && o.tr3.laid > 5 && o.tr3.d > 0.3)) fail(nm + ': it still crawls - a walk lays its trail ' + JSON.stringify(o.tr3));
    if (!(o.tr4 && o.tr4.d===o.tr3.d)) fail(nm + ': strikes after a walk lay no more trail ' + JSON.stringify([o.tr3, o.tr4]));
    if (!(o.up3 > 0.7 && o.up4 > 0.7)) fail(nm + ': crawled away and turned back to you, and after two strikes there, its head is level, the right way up ' + o.up3 + ' ' + o.up4);
  }
  /* the old figure, the stand-in: no trail from a strike either */
  out.old = await page.evaluate(async ()=>{ const S = __sn, nm = 'giant constrictor snake', pt = MONSTER_PORTRAITS[nm], keep = pt.o; pt.o = Object.assign({}, keep, { mobk:undefined }); try{ if (!await S.spawn(nm)) return { none:1 }; const o = { old:!S.e.rig.mobkSerp && !!S.e.rig.crawl }; await __wait(600); o.tr0 = S.trail(); o.st = await S.strikes(2); o.tr1 = S.trail(); return o; } finally { pt.o = keep; } });
  if (!(out.old.old && out.old.tr1 && out.old.tr1.laid===0 && out.old.st.reach > 0.1)) fail('the old snake figure lunges and lays no trail on a strike ' + JSON.stringify(out.old));
  console.log(JSON.stringify(out));
  if (errs.length) throw new Error('page errors: ' + errs.join(' | '));
  if (fails.length) throw new Error(fails.join('; '));
};
