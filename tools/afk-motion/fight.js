#!/usr/bin/env node
/* Depthcrawl AFK - tools/afk-motion/fight.js: a real fight (the rules' own events, 60 steps a second by hand) looked at and measured.
 *   node fight.js strips OUTDIR [--cls=warden] [--tiers=2,5,8,11] [--takes=cut,back,over,bash,guard,block,hurt] [--n=12] [--foe=0]
 *       a sheet a take and tier: n moments; from the game's own camera, from the foe's side, from the hero's back quarter; the blade tip's way drawn over it
 *   node fight.js measure OUTDIR [--cls --tiers --secs=24 --haste=1 --dry=1 (a caster out of mana) --trace=1 (the wrist through each take)]   numbers over whole fights (JSON on the console)
 *   node fight.js video OUTDIR [--cls --tier=5 --secs=9 --low=1 (before: no foe is low)]   frames ff_old_###.jpg, ff_new_###.jpg of the game's camera (DC3D's swing against fight3d.js), and with python sheet.py fvideo OUTDIR OUT.webp side by side
 *   node fight.js close OUTDIR [--tiers --at=-0.3,0,0.2 (seconds round the impact, a row each)]    held poses near: the guard, each blow's impact, the block, from three sides */
'use strict';
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url'), sleep = ms => new Promise(r => setTimeout(r, ms));
const { chromium } = require(path.join(process.env.USERPROFILE, 'c0nan666/tools/tests/node_modules/playwright'));
const { SETUP, MEASURE } = require('./fightmeasure.js');
const argv = process.argv.slice(2), opt = (n, d) => { const a = argv.find(x => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; }, [MODE, OUT] = argv.filter(a => !a.startsWith('--'));
const AFK = path.join(__dirname, '..', '..', 'afk'), CLS = opt('cls', 'warden'), TIERS = opt('tiers', opt('tier', MODE === 'video' ? '5' : '2,5,8,11')).split(',').map(Number);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-position=-1608,228', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  try {
    const p = await b.newPage({ viewport: { width: 900, height: 620 } }); p.on('pageerror', e => console.log('pageerror', e.message)); p.on('console', m => { if (/AFKBody|AFKScene|Shader|scene event|scene frame/.test(m.text())) console.log(m.text().slice(0, 300)); });
    await p.goto(pathToFileURL(path.join(AFK, 'index.html')).href); await p.waitForFunction(() => window.__afk && __afk.scene && __afk.ui);
    for (const tier of TIERS) {
      await p.evaluate(([CLS, tier, foe]) => {
        __afk.newGame({ name: 'Probe', cls: CLS, seed: 7 }); AFK.guideHide(__afk.state, true); __afk.setLevel(Math.max(12, tier * 8)); __afk.grantGear(tier, 2); __afk.ui.refresh(); AFK.setTask(__afk.state, { type: 'fight', zone: 'bramblewood', foe: foe, elite: 'never' }); __afk.timeScale = 1;
        const box = document.querySelector('canvas.scene3d').parentElement; box.style.cssText += ';position:fixed;left:0;top:0;width:' + innerWidth + 'px;height:' + innerHeight + 'px;z-index:9999'; if (!window.__sty) { const st = window.__sty = document.createElement('style'); st.textContent = '.scene-fx,#taskCard,#qTrack,.toasts,#toasts{display:none!important}'; document.head.appendChild(st); }
      }, [CLS, tier, +opt('foe', 0)]);
      await p.waitForFunction(() => { if(__afk.state.act&&__afk.state.act.foe)__afk.state.act.foe.hp=__afk.state.act.foe.maxHp=1e6; const i = __afk.scene.info(), g = i.heroGear, s_ = AFKBody.BODIES[__afk.state.cls].set; return i.sceneryReady && i.hero && i.hero.ready && !i.heroPending && i.foe && i.foe.ready && g && (!s_.weapon || g.weapon) && (!s_.shield || g.shield) && (!s_.bow || g.bow) && (!AFKFight.ROWS[__afk.state.cls] || AFKFight.info(__afk.scene.heroFig) && AFKFight.info(__afk.scene.heroFig).ready); }, null, { timeout: 60000 }); await sleep(1200);
      await p.evaluate(SETUP); if (opt('dry')) await p.evaluate(() => { __F.dry = true; }); if (opt('high')) await p.evaluate(() => { AFKFightLow.off = true; for (let i = 0; i < 90; i++) __F.step(); });
      const save = async (name, url) => { fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64')); console.log(path.join(OUT, name)); };
      if (MODE === 'strips' || MODE === 'close') {
        const takes = opt('takes', MODE === 'close' ? 'guard,cut,back,over,bash,block' : 'cut,back,over,bash,guard,block').split(',');
        const r = await p.evaluate(async ([takes, n, close, from, to, at]) => {
          const s = __afk.scene, W = __F, CLOSE_BOW = at.length ? at : [-0.02], out = {}, at0 = close && from !== -0.36 ? [from] : [0], want = takes.slice(), C = AFKMotion.clip(AFKFight.ROWS[__afk.state.cls].clip), wide = !!AFKFight.ROWS[__afk.state.cls].casts, w = close ? 420 : wide ? 260 : 235, h = close ? 520 : 290;
          const views = close ? [[0.5, 1.5, 0.55, 0.1], [-0.55, 1.5, 0.55, 0.1], [-1.5, 1.6, 0.55, 0.15], [2.6, 1.6, 0.55, 0.1]] : wide ? [[null], [0.35, 2.7, 0.62, 0.1], [-1.57, 2.7, 0.62, 0.3]] : [[null], [0.35, 2.5, 0.6, 0.3], [-1.57, 2.5, 0.6, 0.35]];
          W.follow = close; for (let i = 0; i < 120; i++) W.step();
          for (let guard = 0; guard < 4000 && want.length; guard++) {
            if (want.includes('dash') && __afk.state.act.f) __afk.state.act.f.first = true;   // (each blow an opening one until it is caught)
            W.dry = want.every(k => k === 'jab' || k === 'swat'); W.step(); const I = AFKFight.info(s.heroFig); if (!I) continue; let name = I.take, times = null, S = s.heroFig.fight, t;
            const re = S.re.length && S.re[S.re.length - 1];
            if (I.bow && name !== 'guard' && want.includes(name) && I.w > 0.99 && I.t < C.by[name].first + 0.06) { const K = C.by[name], a = K.first + 0.06, z = K.free + 0.2; t = () => AFKFight.info(s.heroFig).take === name ? AFKFight.info(s.heroFig).t : 9; times = close ? CLOSE_BOW.slice() : Array.from({ length: n }, (x, i) => i < 4 ? a + (-0.02 - a) * i / 3 : 0.05 + (z - 0.05) * (i - 4) / (n - 5)); }
            else if (!I.bow && name !== 'guard' && want.includes(name) && I.w > 0.99 && I.t < Math.max(Math.min(from, -0.34), C.by[name].first + 0.04)) { const T = C.by[name]; t = () => AFKFight.info(s.heroFig).take === name ? AFKFight.info(s.heroFig).t : 9; W.off = T.kind === 'off'; const a = Math.max(from + 0.02, T.first + 0.04); times = close ? at.length ? at : at0 : Array.from({ length: n }, (x, i) => a + i * (to - a) / (n - 1)); }
            else if (name === 'guard' && re && want.includes(re.kind) && re.t < 0) { name = re.kind; t = () => re.t; times = close ? [0.0] : Array.from({ length: n }, (x, i) => -0.15 + i * 0.6 / (n - 1)); }
            else if (name === 'guard' && want.includes('guard') && !re && S.since > 1.3) { let u = 0; name = 'guard'; t = () => (u += 1 / 60); times = close ? [0.05] : Array.from({ length: n }, (x, i) => 0.05 + i * 0.06); }
            if (!times) continue; if (I.take === 'guard') W.off = false; want.splice(want.indexOf(name), 1);
            const c = document.createElement('canvas'); c.width = w * (close ? views.length : times.length); c.height = h * (close ? times.length : views.length); const g = c.getContext('2d'), way = [];
            for (let i = 0; i < times.length; i++) { let k = 0; while (t() < times[i] && k++ < 60) { way.push(W.tip()); W.step(); } way.push(W.tip());
              views.forEach((v, j) => { W.view(v[0], v[1], v[2], v[3]); const im = W.shot(w, h, v[0] == null ? wide ? [0.62, 0.2, 0.42] : [0.8, 0.45] : null, close ? null : way); g.drawImage(im, close ? j * w : i * w, close ? i * h : j * h); }); g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(name + ' ' + times[i].toFixed(2), close ? 6 : i * w + 6, close ? i * h + 16 : 16); }
            out[name] = c.toDataURL('image/jpeg', 0.9); await new Promise(r => setTimeout(r, 0));
          }
          return out;
        }, [takes, +opt('n', 12), MODE === 'close', +opt('from', -0.36), +opt('to', 0.64), opt('at', '') ? opt('at', '').split(',').map(Number) : []]);
        for (const k in r) await save(MODE + '_' + k + '_T' + tier + '.jpg', r[k]);
      } else if (MODE === 'video') {
        for (const k of ['old', 'new']) {
          await p.evaluate(([k, low]) => { if (low) AFKFightLow.off = k === 'old'; else AFKFight.off = k === 'old'; for (let i = 0; i < 90; i++) __F.step(); }, [k, !!opt('low')]);
          for (let i = 0; i < 60 && !await p.evaluate(() => { for (let i = 0; i < 20; i++) { __F.step(); if (/attack|cast/.test(__afk.scene.heroFig.h.state) && __afk.scene.foeFig && __afk.scene.foeFig.ready) return true; } return false; }); i++) await sleep(50);   // (the foe there and the fight on)
          const N = Math.round(+opt('secs', 9) * 30); for (let i = 0; i < N; i += 15) { const L = await p.evaluate(m => { const o = []; for (let i = 0; i < m; i++) { __F.step(); __F.step(); o.push(__F.shot(620, 420, [0.8, 0.45]).toDataURL('image/jpeg', 0.88)); } return o; }, Math.min(15, N - i)); L.forEach((u, j) => fs.writeFileSync(path.join(OUT, 'ff_' + k + '_' + String(i + j).padStart(3, '0') + '.jpg'), Buffer.from(u.split(',')[1], 'base64'))); }
        }
        await p.evaluate(() => { AFKFight.off = AFKFightLow.off = false; });
      } else if (MODE === 'measure') console.log('T' + tier, JSON.stringify(await p.evaluate(MEASURE, [+opt('secs', 24), +opt('haste', 1), !!opt('trace')])));
    }
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
