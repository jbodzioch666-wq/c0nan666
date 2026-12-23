#!/usr/bin/env node
/* A class's blow in stills, one picture: the clock stopped, the attack clip stepped by hand to each time.
 *   node blow.js outprefix reaver4 [--tier=10] [--times=0,0.2,0.35,0.45,0.55,0.7] [--yaw=0.6] [--notwist] [--head=1|0: hood or helm up, down] [--clip=attack|walk|hurt|death] [--far=1.9: the picture's height in figures] */
'use strict';
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url'), sleep = ms => new Promise(r => setTimeout(r, ms));
const { chromium } = require(path.join(process.env.USERPROFILE, 'c0nan666/tools/tests/node_modules/playwright'));
const argv = process.argv.slice(2), opt = n => { const a = argv.find(x => x.startsWith('--' + n + '=')); return a && a.slice(n.length + 3); }, pos = argv.filter(a => !a.startsWith('--')), [OUT, PRE] = pos;
const AFK = path.join(__dirname, '..', '..', '..', 'afk'), ART = path.join(AFK, 'art', 'heroes');
(async () => {
  const b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-position=-1608,228', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  const p = await b.newPage({ viewport: { width: 620, height: 800 } }); p.on('pageerror', e => console.log('pageerror', e.message)); p.on('console', m => { if (/AFKBody|AFKScene|Shader/.test(m.text())) console.log(m.text().slice(0, 300)); });
  if (argv.includes('--notwist')) await p.addInitScript(() => { window.__afkNoTwist = true; });
  const CLS = opt('cls') || PRE.replace(/\d+$/, ''), js = (f, a, b) => p.route('**/src/' + f + '*', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(AFK, 'src', f), 'utf8').replace(a, () => b) }));
  await js('body3d.js', 'var NEWFIT = {};', 'var NEWFIT = ' + JSON.stringify({ [PRE]: { fit: JSON.parse(opt('fit') || '{}') } }) + ';');
  if (opt('dye')) await js('finish3d.js', 'var CLOTH = {', 'var CLOTH = { ' + CLS + ": Array(12).fill('" + opt('dye') + "'),");
  await p.goto(pathToFileURL(path.join(AFK, 'index.html')).href); await p.waitForFunction(() => window.__afk && __afk.scene && __afk.ui);
  await p.evaluate(([CLS, tier, head]) => {
    __afk.newGame({ name: 'Probe', cls: CLS }); AFK.guideHide(__afk.state, true); if (head != null) __afk.state.settings.headgear = head === '1'; __afk.setLevel(Math.max(12, tier * 8)); __afk.grantGear(tier, 2); __afk.ui.refresh(); AFK.setTask(__afk.state, { type: 'fight', zone: 'bramblewood' }); __afk.timeScale = 1;
    const box = document.querySelector('canvas.scene3d').parentElement; box.style.cssText += ';position:fixed;left:0;top:0;width:' + innerWidth + 'px;height:' + innerHeight + 'px;z-index:9999'; const st = document.createElement('style'); st.textContent = '.scene-fx,#taskCard,#qTrack,.toasts,#toasts{display:none!important}'; document.head.appendChild(st);
  }, [CLS, +(opt('tier') || { 1: 2, 3: 8, 4: 10 }[PRE.slice(-1)] || 5), opt('head')]);
  await p.waitForFunction(() => { const i = __afk.scene.info(), g = i.heroGear, s_ = AFKBody.BODIES[__afk.state.cls].set; return i.sceneryReady && i.hero && i.hero.ready && !i.heroPending && g && (!s_.helm || g.helm) && (!s_.weapon || g.weapon) && (!s_.shield || g.shield); }, null, { timeout: 60000 }); await sleep(1500);
  const im = [], yaw = +(opt('yaw') || 0.6);
  for (const t of (opt('times') || '0,0.2,0.35,0.45,0.55,0.7').split(',').map(Number)) {
    await p.evaluate(([t, yaw, clip, far]) => { const s = __afk.scene, f = s.heroFig, o = f.h.object3D, d = f.h.e.dcH; __afk.timeScale = 0; if (s.foeFig && s.foeFig.h) s.foeFig.h.object3D.visible = false; f.h.play('idle'); for (let i = 0; i < 20; i++) s.frame(0.02); f.h.play(clip); for (let u = 0; u < t; u += 0.02) s.frame(0.02);
      s.camHold = { cx: o.position.x, cz: o.position.z, ly: o.position.y + d * 0.6, D: far * d, yaw: o.rotation.y + yaw }; }, [t, yaw, opt('clip') || 'attack', +(opt('far') || 1.9)]); await sleep(500); im.push((await p.screenshot({ type: 'jpeg', quality: 93 })).toString('base64'));
  }
  const s = await p.evaluate(async im => { const I = []; for (const s of im) { const i = new Image(); i.src = 'data:image/jpeg;base64,' + s; await i.decode(); I.push(i); } const c = document.createElement('canvas'); c.width = I.reduce((a, i) => a + i.width, 0); c.height = I[0].height; let x = 0; const g = c.getContext('2d'); I.forEach(i => { g.drawImage(i, x, 0); x += i.width; }); return c.toDataURL('image/jpeg', 0.93); }, im);
  fs.writeFileSync(OUT + '.jpg', Buffer.from(s.split(',')[1], 'base64')); console.log(OUT + '.jpg'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
