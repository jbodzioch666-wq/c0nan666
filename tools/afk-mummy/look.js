#!/usr/bin/env node
/* Depthcrawl AFK - tools/afk-mummy/look.js: the three mummies looked at in their own fights.
 *   node look.js OUTDIR [--ranks=barrows:2,barrows:e,necropolis:4] [--parts=round,close,game,phone,card,ms] [--old=1 (DC3D's kit)] [--day=1 (an extra even look: no fog)]
 * round: the whole figure from eight sides; close: head, breast, hands, feet; game / phone: the game's own camera; card: the foe card's picture; ms: a frame's time, triangles, lights */
'use strict';
const fs = require('fs'), path = require('path'), H = require('../afk-motion/harness.js'), argv = process.argv.slice(2), OUT = argv[0], opt = (n, d) => { const a = argv.find((x) => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; };
const RANKS = opt('ranks', 'barrows:2,barrows:e,necropolis:4').split(','), PARTS = opt('parts', 'round,close,game,phone,card,ms').split(','), OLD = !!opt('old');
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const { browser, page, errors } = await H.open({ w: 1600, h: 900 }), tag = OLD ? 'old_' : '';
  const save = (f, u) => { fs.writeFileSync(path.join(OUT, tag + f), Buffer.from(u.split(',')[1], 'base64')); console.log(path.join(OUT, tag + f)); };
  const setup = async (id) => {
    const [zone, q] = id.split(':');
    await page.evaluate(([zone, q, off]) => { if (window.AFKFoeSkin) AFKFoeSkin.off = off; const z = AFK_DATA.ZONES.find((z) => z.id === zone); __afk.newGame({ name: 'M', cls: 'warden', seed: 7 }); AFK.guideHide(__afk.state, true); __afk.setLevel(Math.max(5, z.min)); __afk.timeScale = 1;
      const r = AFK.setTask(__afk.state, q === 'e' ? { type: 'fight', zone, elite: 'only' } : { type: 'fight', zone, foe: +q, elite: 'never' }); if (!r.ok) throw new Error(r.why); }, [zone, q, OLD]);
    await page.waitForFunction(() => { const s = __afk.scene.info(), F = __afk.scene.foeFig, a = __afk.state.act; if (a && a.foe) a.foe.hp = a.foe.maxHp = 1e6; __afk.state.hero.hp = 1e5; return s.sceneryReady && s.hero && s.hero.ready && !s.heroPending && F && F.ready && !F.walk && F.h.object3D.visible && (!window.AFKFoeSkin || AFKFoeSkin.off || (F.skin && F.skin.on)); }, null, { timeout: 60000 });
    await page.waitForTimeout(400);
  };
  try {
    for (const id of RANKS) {
      const n = id.replace(':', '_'); await setup(id);
      if (PARTS.includes('game')) { await page.screenshot({ path: path.join(OUT, tag + 'game_' + n + '.png') }); await page.locator('canvas.scene3d').first().screenshot({ path: path.join(OUT, tag + 'banner_' + n + '.png') }); }
      if (PARTS.includes('ms')) console.log(id, JSON.stringify(await page.evaluate(() => { const s = __afk.scene, gl = s.renderer.getContext(), px = new Uint8Array(4), all = []; __afk.timeScale = 0; for (let r = 0; r < 3; r++) { const t = []; let dt = 0.004, last = 0; for (let k = 0; k < 400; k++) { const t0 = performance.now(); if (k) dt = Math.max(0.001, (t0 - last) / 1000); last = t0; s.frame(dt); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - t0); } all.push(+t.slice(100).sort((a, b) => a - b)[150].toFixed(2)); }
        let tri = 0, li = 0; s.foeFig.h.object3D.traverse((m) => { if (m.isMesh && m.visible && m.layers.mask === 1) tri += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); s.scene.traverse((o) => { if (o.isLight) li++; }); return { ms: all, tri, lights: li, programs: s.renderer.info.programs.length }; })));
      if (PARTS.includes('round') || PARTS.includes('close')) {
        await H.hold(page); const o = await page.evaluate(([parts]) => {
          __afk.timeScale = 0; const b = document.querySelector('canvas.scene3d').parentElement, css = b.style.cssText; b.style.cssText += ';position:fixed;left:0;top:0;width:' + innerWidth + 'px;height:' + innerHeight + 'px;z-index:9999'; dispatchEvent(new Event('resize'));
          const S = __afk.scene, F = S.foeFig, O = F.h.object3D, out = {}; for (let i = 0; i < 90; i++) S.frame(1 / 60); O.updateMatrixWorld(true);
          const r = F.h.e.rig, at = (j) => j.getWorldPosition(new THREE.Vector3()), p = O.position, h = F.h.height, look = (c, yaw, D) => { S.camHold = { cx: c.x, cz: c.z, ly: c.y, D: D * 1.35, yaw: yaw + O.rotation.y }; };
          const shot = (w, h) => { S.frame(0); const cv = S.renderer.domElement, c = document.createElement('canvas'), sw = cv.height * w / h; c.width = w; c.height = h; c.getContext('2d').drawImage(cv, (cv.width - sw) / 2, 0, sw, cv.height, 0, 0, w, h); return c; };
          const sheet = (l, cols, w, h) => { const c = document.createElement('canvas'); c.width = cols * w; c.height = Math.ceil(l.length / cols) * h; const g = c.getContext('2d'); l.forEach((f, i) => { f(); g.drawImage(shot(w, h), (i % cols) * w, Math.floor(i / cols) * h); }); return c.toDataURL('image/jpeg', 0.92); };
          if (parts.includes('round')) { const c = new THREE.Vector3(p.x, h * 0.5, p.z); out.round = sheet([0, 1, 2, 3, 4, 5, 6, 7].map((k) => () => look(c, k * Math.PI / 4, h * 2.6, 0.05)), 4, 420, 560); }
          if (parts.includes('close')) { const hd = at(r.head).add(new THREE.Vector3(0, h * 0.09, 0)), ch = at(r.torso).add(new THREE.Vector3(0, h * 0.12, 0)), A = r.arms.map((a) => at(a.hand)), ft = at(r.legs ? (r.legs[0].ankle || r.hips) : r.hips); ft.y = h * 0.1; ft.x = p.x; ft.z = p.z;
            out.close = sheet([() => look(hd, 0, h * 0.62), () => look(hd, 0.8, h * 0.62), () => look(hd, Math.PI, h * 0.7), () => look(ch, 0.2, h * 0.95), () => look(A[0], -0.7, h * 0.6), () => look(A[1], 0.7, h * 0.6), () => look(ft, 0.4, h * 0.95, h * 0.2), () => look(ch, 2.6, h * 0.95)], 4, 420, 420); }
          S.camHold = null; b.style.cssText = css; window.__held = false; window.__frame(0.016); __afk.timeScale = 1; return out;
        }, [PARTS]); for (const k in o) save(k + '_' + n + '.jpg', o[k]);
      }
      if (PARTS.includes('phone')) { await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(3500); await page.screenshot({ path: path.join(OUT, tag + 'phone_' + n + '.png') }); await page.setViewportSize({ width: 1600, height: 900 }); await page.waitForTimeout(500); }
      if (PARTS.includes('card')) { const [zone, q] = id.split(':'); await page.evaluate(([zone]) => { __afk.ui.page('combat'); }, [zone]); await page.waitForTimeout(2500); const u = await page.evaluate(async ([zone, q]) => { const z = AFK_DATA.ZONES.find((z) => z.id === zone), d = q === 'e' ? z.elite : z.foes[+q], g = __afk.game || __afk; const c = await g.foePortrait(zone, d); return c ? c.toDataURL('image/png') : null; }, [zone, q]); if (u) save('card_' + n + '.png', u); await page.screenshot({ path: path.join(OUT, tag + 'cards_' + n + '.png') }); }
    }
  } finally { if (errors.length) console.log('ERRORS', errors.slice(0, 5)); await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
