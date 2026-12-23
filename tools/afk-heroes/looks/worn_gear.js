#!/usr/bin/env node
/* Pieces worn by a class in a fight, before its table in body3d.js knows them: <prefix>_<piece>.js put in the class's present set, on its present body, in the light of the fight; the finish is the tier's.
 *   node worn_gear.js outprefix vow4 [--cls=vow] [--pieces=helm,hammer:weapon,shield] [--fit='{"helm":{...}}': whole fits] [--shots=q,b,s,f,g,h,hf,hs,hb,sw,wl,sh] [--tier=10] [--dye=#8fb0c4: the dyed cloth, while finish3d.js has none for the class] */
'use strict';
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url'), sleep = ms => new Promise(r => setTimeout(r, ms));
const { chromium } = require(path.join(process.env.USERPROFILE, 'c0nan666/tools/tests/node_modules/playwright'));
const argv = process.argv.slice(2), opt = n => { const a = argv.find(x => x.startsWith('--' + n + '=')); return a && a.slice(n.length + 3); }, pos = argv.filter(a => !a.startsWith('--')), [OUT, PRE] = pos;
const AFK = path.join(__dirname, '..', '..', '..', 'afk'), ART = path.join(AFK, 'art', 'heroes');
const SH = { q: [0.6, 2.0, 0.5], b: [Math.PI, 2.0, 0.5], s: [-1.45, 2.0, 0.5], f: [0, 2.0, 0.5], g: [Math.PI - 0.7, 2.0, 0.5], h: [0.5, 0.62, 'h'], hq: [-0.6, 0.62, 'h'], hf: [0, 0.62, 'h'], hs: [1.5, 0.62, 'h'], hb: [2.7, 0.62, 'h'], sw: [-0.6, 0.5, 'w'], wl: [-1.2, 0.9, 'w'], sh: [0.35, 0.95, 'o'] };
(async () => {
  const b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-position=-1608,228', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  const p = await b.newPage({ viewport: { width: 620, height: 800 } }); p.on('pageerror', e => console.log('pageerror', e.message)); p.on('console', m => { if (/AFKBody|AFKScene|Shader/.test(m.text())) console.log(m.text().slice(0, 300)); });
  const CLS = opt('cls') || PRE.replace(/\d+$/, ''), PC = (opt('pieces') || 'helm,hammer:weapon,shield').split(',').map(q => q.split(':')), js = (f, a, b) => p.route('**/src/' + f + '*', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(AFK, 'src', f), 'utf8').replace(a, () => b) }));
  await js('body3d.js', 'tier, OWNER[nm.slice(5)])', "tier, OWNER[nm.slice(5)] || '" + CLS + "')");
  if (opt('dye')) await js('finish3d.js', 'var CLOTH = {', 'var CLOTH = { ' + CLS + ": Array(12).fill('" + opt('dye') + "'),");
  await p.goto(pathToFileURL(path.join(AFK, 'index.html')).href); await p.waitForFunction(() => window.__afk && __afk.scene && __afk.ui);
  await p.evaluate(([fit, PC, PRE, CLS, tier]) => {
    const s = AFKBody.BODIES[CLS].set; for (const [f, k] of PC) { s[k || f] = PRE + '_' + f; if (fit[k || f]) s.fit[k || f] = fit[k || f]; }
    __afk.newGame({ name: 'Probe', cls: CLS }); AFK.guideHide(__afk.state, true); __afk.setLevel(Math.max(12, tier * 8)); __afk.grantGear(tier, 2); __afk.ui.refresh(); AFK.setTask(__afk.state, { type: 'fight', zone: 'bramblewood' }); __afk.timeScale = 1;
    const box = document.querySelector('canvas.scene3d').parentElement; box.style.cssText += ';position:fixed;left:0;top:0;width:' + innerWidth + 'px;height:' + innerHeight + 'px;z-index:9999'; const st = document.createElement('style'); st.textContent = '.scene-fx,#taskCard,#qTrack,.toasts,#toasts{display:none!important}'; document.head.appendChild(st);
  }, [JSON.parse(opt('fit') || '{}'), PC, PRE, CLS, +(opt('tier') || { 1: 2, 3: 8, 4: 10 }[PRE.slice(-1)] || 5)]);
  await p.waitForFunction(() => { const i = __afk.scene.info(), g = i.heroGear, s_ = AFKBody.BODIES[__afk.state.cls].set; return i.sceneryReady && i.hero && i.hero.ready && !i.heroPending && g && (!s_.helm || g.helm) && (!s_.weapon || g.weapon) && (!s_.shield || g.shield); }, null, { timeout: 60000 }); await sleep(1500);
  await p.evaluate(() => { const h = __afk.scene.heroFig.h, pl = h.play.bind(h); h.play = () => pl('idle'); pl('idle'); }); await sleep(900);
  console.log(JSON.stringify(await p.evaluate(() => __afk.scene.info().heroGear)));
  await p.evaluate(() => { const f = __afk.scene.foeFig || __afk.scene.foe; if (f && f.h) f.h.object3D.visible = false; }); const im = [];
  for (const k of (opt('shots') || 'q,b,s,h').split(',')) {
    await p.evaluate(([yaw, D, at]) => { const f = __afk.scene.heroFig, o = f.h.object3D, d = f.h.e.dcH, r = f.h.e.rig, v = new THREE.Vector3(); let c = { cx: o.position.x, cz: o.position.z, ly: o.position.y + d * 0.52, D: D * d, yaw: o.rotation.y + yaw }; if (typeof at === 'string') { (at === 'h' ? r.head : at === 'o' ? r.arms.find(a => a.s !== -1).hand : r.arms.find(a => a.s === -1).hand).getWorldPosition(v); c = { cx: v.x, cz: v.z, ly: v.y + (at === 'h' ? 0.05 * d : 0), D: D * d, yaw: o.rotation.y + yaw }; } __afk.scene.camHold = c; }, SH[k]); await sleep(1000); im.push((await p.screenshot({ type: 'jpeg', quality: 93 })).toString('base64'));
  }
  const s = await p.evaluate(async im => { const I = []; for (const s of im) { const i = new Image(); i.src = 'data:image/jpeg;base64,' + s; await i.decode(); I.push(i); } const c = document.createElement('canvas'); c.width = I.reduce((a, i) => a + i.width, 0); c.height = I[0].height; let x = 0; const g = c.getContext('2d'); I.forEach(i => { g.drawImage(i, x, 0); x += i.width; }); return c.toDataURL('image/jpeg', 0.93); }, im);
  fs.writeFileSync(OUT + '.jpg', Buffer.from(s.split(',')[1], 'base64')); console.log(OUT + '.jpg'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
