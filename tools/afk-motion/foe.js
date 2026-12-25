#!/usr/bin/env node
/* Depthcrawl AFK - tools/afk-motion/foe.js: a foe looked at and measured in a real fight (frames by hand, performance.now with them, so DC3D's stride keeps time).
 *   node foe.js strips OUTDIR zone:foe[,zone:foe...] [--off=1 (DC3D's own motion)] [--n=12] [--parts=walk,idle,strike,hit] [--yaw=0.25] [--cls=warden]    a sheet a foe: a row a part, n moments (foe: 0..5, e the elite, r or r1 a rare beast)
 *   node foe.js measure OUTDIR zone:foe[,...] [--off=1]      for the walk-in: how far the lowest point of the skin slides while it stands (cm of a man), the longest leap of the skin in a frame, ms a frame
 *   node foe.js video OUTDIR zone:foe [--secs=8]             frames old_###.jpg and new_###.jpg of the game's own camera
 * About 12 s a foe: run several at the same time (up to four). */
'use strict';
const fs = require('fs'), path = require('path'), H = require('./harness.js'), argv = process.argv.slice(2), opt = (n, d) => { const a = argv.find((x) => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; }, [MODE, OUT, LIST] = argv.filter((a) => !a.startsWith('--'));
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const { browser, page, errors } = await H.open({ w: 1000, h: 620 });
  try {
    await page.evaluate(() => { const real = performance.now.bind(performance); window.__clock = null; performance.now = () => window.__clock == null ? real() : window.__clock; });
    for (const id of LIST.split(',')) {
      const [zone, q] = id.split(':'), name = id.replace(':', '_');
      const setup = async (off) => {
        await page.evaluate(([zone, q, off, cls]) => {
          window.__clock = null; if (window.__held) { window.__held = false; window.__frame(0.016); } if (window.AFKFoe) AFKFoe.off = !!off;
          const z = AFK_DATA.ZONES.find((z) => z.id === zone); if (/^r\d?$/.test(q)) { z.elite0 = z.elite0 || z.elite; z.elite = z.rares[+q.slice(1) || 0]; q = 'e'; } else if (z.elite0) z.elite = z.elite0; __afk.newGame({ name: 'M', cls, seed: 7 }); __afk.setLevel(Math.max(5, z.min)); AFK.guideHide(__afk.state, true); __afk.scene.camHold = null; __afk.timeScale = 1; AFK.clearTasks(__afk.state);
          const r = AFK.setTask(__afk.state, q === 'e' ? { type: 'fight', zone, elite: 'only' } : { type: 'fight', zone, foe: +q, elite: 'never' }); if (!r.ok) throw new Error(r.why);
          const b = document.querySelector('canvas.scene3d').parentElement; b.style.cssText += ';position:fixed;left:0;top:0;width:' + innerWidth + 'px;height:' + innerHeight + 'px;z-index:9999'; if (!window.__sty) { const st = window.__sty = document.createElement('style'); st.textContent = '.scene-fx,#taskCard,#qTrack,.toasts,#toasts{display:none!important}'; document.head.appendChild(st); }
        }, [zone, q, off, opt('cls', 'warden')]);
        await page.waitForFunction(() => { const s = __afk.scene.info(), F = __afk.scene.foeFig; return s.sceneryReady && s.hero && s.hero.ready && !s.heroPending && F && F.ready && F.h.kit !== undefined && !F.walk; }, null, { timeout: 40000 });
        await page.waitForTimeout(300); await H.hold(page);
        await page.evaluate(() => {
          __afk.timeScale = 0; window.__clock = performance.now(); const S = __afk.scene, W = window.__M = { f: S.foeFig };
          W.step = (dt) => { window.__clock += dt * 1000; S.frame(dt); };
          // the skin as it stands: a few hundred of its points, world
          W.skin = () => { const out = []; W.f.h.object3D.updateMatrixWorld(true); W.f.h.object3D.traverse((m) => { if (!m.isMesh || !m.visible || !m.geometry.attributes.position) return; const p = m.geometry.attributes.position, n = p.count, st = Math.max(1, Math.floor(n / 700)); if (m.skeleton) m.skeleton.update(); for (let i = 0; i < n; i += st) { const v = new THREE.Vector3(); m.getVertexPosition(i, v); m.localToWorld(v); out.push(v); } }); return out; };
          W.look = (yaw, D) => { const o = W.f.h.object3D.position, h = Math.max(0.35, W.f.h.height || 0.8), b = new THREE.Box3().setFromPoints(W.skin()), c = b.getCenter(new THREE.Vector3()), w = Math.max(b.max.y, (b.max.x - b.min.x) * 0.8); S.camera.clearViewOffset(); S.camHold = { cx: c.x, cz: c.z, ly: Math.max(0.1, c.y), D: Math.max(1, w * (D || 2.4)), yaw }; };
          // (S.frame draws; the picture is cut from the middle)
          W.shot = (w, h) => { S.frame(0); const cv = S.renderer.domElement, c = document.createElement('canvas'), sw = cv.height * w / h; c.width = w; c.height = h; c.getContext('2d').drawImage(cv, (cv.width - sw) / 2, 0, sw, cv.height, 0, 0, w, h); return c; };
          W.walk = () => { const f = W.f, k = S.now ? S.now() : null; W.f.walk = { t0: S.time, dur: 2.3 }; W.f.h.play('walk'); };
        });
      };
      const off = !!opt('off');
      if (MODE === 'strips') {
        await setup(off);
        const u = await page.evaluate(([parts, n, yaw]) => {
          const S = __afk.scene, W = __M, w = 190, h = 190, c = document.createElement('canvas'); c.width = w * n; c.height = h * parts.length; const g = c.getContext('2d');
          parts.forEach((part, r) => {
            for (let i = 0; i < 60; i++) W.step(1 / 60); W.f.busyTo = 0; let d = null; W.look(yaw);
            if (part === 'walk') W.walk(); else if (part === 'strike') { S.events([{ type: 'swing', who: 'foe', t: r }]); } else if (part === 'hit') { S.events([{ type: 'swing', who: 'hero', hand: 'main', t: r + 0.5 }, { type: 'hit', who: 'hero', target: 'foe', amount: Math.ceil((W.f.v.maxHp || 50) * 0.2), t: r + 0.5 }]); }
            const T = part === 'walk' ? 2.3 : part === 'idle' ? 2.4 : 1.2;
            for (let i = 0; i < n; i++) { if (part === 'walk') W.look(yaw); g.drawImage(W.shot(w, h), i * w, r * h); g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.fillText(part + ' ' + (T * i / n).toFixed(2), i * w + 4, r * h + 13); const k = Math.round(T / n * 60); for (let j = 0; j < k; j++) W.step(1 / 60); }
          }); S.camHold = null; return c.toDataURL('image/jpeg', 0.9);
        }, [opt('parts', 'walk,idle,strike,hit').split(','), +opt('n', 12), +opt('yaw', 0.25)]);
        const f = path.join(OUT, name + (off ? '_old' : '') + '.jpg'); fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); console.log(f);
      } else if (MODE === 'measure') {
        for (const o of off ? [true] : [true, false]) {
          await setup(o);
          console.log(id, o ? 'old' : 'new', JSON.stringify(await page.evaluate(() => {
            const W = __M, U = 175 / 0.86; W.walk(); let was = null, slide = [], leap = 0, way = 0, ox = W.f.h.object3D.position.x, up = [];
            for (let i = 0; i < 132; i++) { W.step(1 / 60); const P = W.skin(), x = W.f.h.object3D.position.x; let lo = 9; for (const p of P) lo = Math.min(lo, p.y); up.push(lo * U);
              if (was && was.length === P.length) { let s = 9, near = 0; for (let k = 0; k < P.length; k++) { const d = P[k].distanceTo(was[k]); leap = Math.max(leap, d); if (P[k].y < lo + 0.012 && was[k].y < lo + 0.02) { near++; s = Math.min(s, Math.hypot(P[k].x - was[k].x, P[k].z - was[k].z)); } } if (near) slide.push(s); } was = P; way += Math.abs(x - ox); ox = x; }
            const tot = slide.reduce((a, b) => a + b, 0); up.sort((a, b) => a - b); const t0 = performance.timeOrigin + Date.now(); return { kit: W.f.h.kit, height: +(W.f.h.height * U).toFixed(0), slidPerMetre: +(tot / Math.max(0.01, way)).toFixed(3), leapCm: +(leap * U).toFixed(1), lowest: [up[0], up[up.length >> 1], up[up.length - 1]].map((q) => +q.toFixed(1)), info: window.AFKFoe ? AFKFoe.info(W.f) : null };
          })));
        }
      } else if (MODE === 'video') {
        for (const o of [true, false]) {
          await setup(o); const N = Math.round(+opt('secs', 8) * 30);
          for (let i = 0; i < N; i += 15) { const L = await page.evaluate(([m, first]) => { const S = __afk.scene, W = __M, st = __afk.state; if (first) W.walk(); const o = []; for (let i = 0; i < m; i++) { W.step(1 / 60); W.step(1 / 60); if (!W.f.walk) { if (st.act && st.act.foe) st.act.foe.hp = st.act.foe.maxHp = 1e6; st.hero.hp = Math.max(st.hero.hp, 60); __afk.advance(1 / 30); W.f = S.foeFig || W.f; } o.push(W.shot(700, 434).toDataURL('image/jpeg', 0.88)); } return o; }, [Math.min(15, N - i), i === 0]); L.forEach((u, j) => fs.writeFileSync(path.join(OUT, (o ? 'old_' : 'new_') + String(i + j).padStart(3, '0') + '.jpg'), Buffer.from(u.split(',')[1], 'base64'))); }
        }
      }
    }
    if (errors.length) console.log('errors', errors.slice(0, 4));
  } finally { await browser.close(); }
})();
