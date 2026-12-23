#!/usr/bin/env node
/* A set worn by the Shieldwarden in a fight: the files behind warden_helm, warden_sword ... of the shape the tier wears, in the light of the fight; the finish is the tier's.
 *   node worn.js outprefix warden4 [--fit='{"helm":{...}}'] [--body=path/warden4.js: a body not in the repository yet] [--nocape] [--shots=q,b,s,h,hs,hb,sw,f,g] [--tier=10] [--head=points.json] */
'use strict';
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url'), sleep = ms => new Promise(r => setTimeout(r, ms));
const { chromium } = require(path.join(process.env.USERPROFILE, 'c0nan666/tools/tests/node_modules/playwright'));
const argv = process.argv.slice(2), opt = n => { const a = argv.find(x => x.startsWith('--' + n + '=')); return a && a.slice(n.length + 3); }, pos = argv.filter(a => !a.startsWith('--')), [OUT, PRE] = pos;
const AFK = path.join(__dirname, '..', '..', '..', 'afk'), ART = path.join(AFK, 'art', 'heroes');
const SH = { q: [0.6, 2.0, 0.5], b: [Math.PI, 2.0, 0.5], s: [-1.45, 2.0, 0.5], f: [0, 2.0, 0.5], g: [Math.PI - 0.7, 2.0, 0.5], h: [0.5, 0.62, 'h'], hf: [0, 0.62, 'h'], hs: [1.5, 0.62, 'h'], hb: [2.7, 0.62, 'h'], sw: [-0.6, 0.5, 'w'] };
(async () => {
  const b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-position=-1608,228', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  const p = await b.newPage({ viewport: { width: 620, height: 800 } }); p.on('pageerror', e => console.log('pageerror', e.message)); p.on('console', m => { if (/AFKBody|AFKScene|Shader/.test(m.text())) console.log(m.text().slice(0, 300)); });
  if (opt('body')) await p.route('**/art/heroes/' + PRE + '.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(opt('body'), 'utf8') }));
  await p.goto(pathToFileURL(path.join(AFK, 'index.html')).href); await p.waitForFunction(() => window.__afk && __afk.scene && __afk.ui);
  await p.evaluate(([fit, nocape, tier]) => {
    const s = AFKBody.BODIES.warden.shapes.filter(q => q.from <= tier).pop().set; for (const k in fit) s.fit[k] = Object.assign(s.fit[k] || {}, fit[k]); if (nocape) delete s.cape;
    __afk.newGame({ name: 'Probe', cls: 'warden' }); AFK.guideHide(__afk.state, true); __afk.setLevel(Math.max(12, tier * 8)); __afk.grantGear(tier, 2); __afk.ui.refresh(); AFK.setTask(__afk.state, { type: 'fight', zone: 'bramblewood' }); __afk.timeScale = 1;
    const box = document.querySelector('canvas.scene3d').parentElement; box.style.cssText += ';position:fixed;left:0;top:0;width:' + innerWidth + 'px;height:' + innerHeight + 'px;z-index:9999'; const st = document.createElement('style'); st.textContent = '.scene-fx,#taskCard,#qTrack,.toasts,#toasts{display:none!important}'; document.head.appendChild(st);
  }, [JSON.parse(opt('fit') || '{}'), argv.includes('--nocape'), +(opt('tier') || { warden1: 2, warden: 4, warden3: 7, warden4: 10 }[PRE])]);
  await p.waitForFunction(() => { const i = __afk.scene.info(), g = i.heroGear; return i.sceneryReady && i.hero && i.hero.ready && !i.heroPending && g && g.helm && g.weapon && g.shield; }, null, { timeout: 60000 }); await sleep(1500);
  await p.evaluate(() => { const h = __afk.scene.heroFig.h, pl = h.play.bind(h); h.play = () => pl('idle'); pl('idle'); }); await sleep(900);
  console.log(JSON.stringify(await p.evaluate(() => __afk.scene.info().heroGear)));
  await p.evaluate(() => { const f = __afk.scene.foeFig || __afk.scene.foe; if (f && f.h) f.h.object3D.visible = false; }); const im = [];
  for (const k of (opt('shots') || 'q,b,s,h').split(',')) {
    await p.evaluate(([yaw, D, at]) => { const f = __afk.scene.heroFig, o = f.h.object3D, d = f.h.e.dcH, r = f.h.e.rig, v = new THREE.Vector3(); let c = { cx: o.position.x, cz: o.position.z, ly: o.position.y + d * 0.52, D: D * d, yaw: o.rotation.y + yaw }; if (typeof at === 'string') { (at === 'h' ? r.head : r.arms.find(a => a.s === -1).hand).getWorldPosition(v); c = { cx: v.x, cz: v.z, ly: v.y + (at === 'h' ? 0.05 * d : 0), D: D * d, yaw: o.rotation.y + yaw }; } __afk.scene.camHold = c; }, SH[k]); await sleep(1000); im.push((await p.screenshot({ type: 'jpeg', quality: 93 })).toString('base64'));
  }
  if (opt('head')) fs.writeFileSync(opt('head'), JSON.stringify(await p.evaluate(() => {   // (the head's points in the helm's own frame: what a chin strap must go round)
    const f = __afk.scene.heroFig, r = f.h.e.rig, out = [], v = new THREE.Vector3(); let helm; r.head.traverse(o => { if (o.isMesh && /_helm/.test(o.name)) helm = o; }); if (!helm) return r.head.children.map(o => o.name + ' ' + o.type); helm.updateWorldMatrix(true, false); const inv = helm.matrixWorld.clone().invert(), names = [];
    f.h.object3D.traverse(o => { if (!o.isSkinnedMesh || !o.visible || !(o.layers.mask & 1)) return; names.push(o.name); const n = o.geometry.attributes.position.count; for (let i = 0; i < n; i++) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (v.length() < 0.35) out.push([+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)]); } });
    return { names, out }; })));
  const s = await p.evaluate(async im => { const I = []; for (const s of im) { const i = new Image(); i.src = 'data:image/jpeg;base64,' + s; await i.decode(); I.push(i); } const c = document.createElement('canvas'); c.width = I.reduce((a, i) => a + i.width, 0); c.height = I[0].height; let x = 0; const g = c.getContext('2d'); I.forEach(i => { g.drawImage(i, x, 0); x += i.width; }); return c.toDataURL('image/jpeg', 0.93); }, im);
  fs.writeFileSync(OUT + '.jpg', Buffer.from(s.split(',')[1], 'base64')); console.log(OUT + '.jpg'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
