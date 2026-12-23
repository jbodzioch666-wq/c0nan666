#!/usr/bin/env node
/* Depthcrawl AFK - the pictures (icons) of the gear, taken of the 3D gear the heroes wear. Run it again when a look changes:
 *   node tools/afk-icons/shoot.js [--class=warden,vow] [--slot=weapon,offhand,head,chest,legs,hands,feet] [--tier=1-12] [--dry] [--sheet=DIR [--big]]
 * Writes afk/icons/g_<class>_<slot><tier>.webp (128 x 128; --dry: none). --sheet: a contact sheet a class there (rows slots, columns tiers; --big: at 256) and `mixed-48.png`
 * (every class at 48 px, as in the bag). The studio (light, camera, cutting) is page.js, where each body is cut is parts.js; names as in afk/src/icons.js.
 * Playwright, headed on the GPU, as afk/test/looks.js. About 0.3 s a picture. */
'use strict';
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
const argv = process.argv.slice(2), opt = (n, d) => { const a = argv.find((x) => x === '--' + n || x.startsWith('--' + n + '=')); return a ? (a.includes('=') ? a.slice(n.length + 3) : true) : d; };
const pw = require(path.join(process.env.USERPROFILE || '', 'c0nan666/tools/tests/node_modules/playwright')), D = require('../../afk/src/data.js');
const SLOTS = ['weapon', 'offhand', 'head', 'chest', 'legs', 'hands', 'feet'], classes = String(opt('class', Object.keys(D.CLASSES).join())).split(','), slots = String(opt('slot', SLOTS.join())).split(',');
const tiers = String(opt('tier', '1-12')).split(',').flatMap((s) => { const [a, b] = s.split('-').map(Number); return Array.from({ length: (b || a) - a + 1 }, (_, i) => a + i); });
const sheet = opt('sheet', null), out = path.join(__dirname, '../../afk/icons');
(async () => {
  const b = await pw.chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--window-position=' + (process.env.DC_TEST_POS || '-1608,228')] });
  let bad = 0, n = 0, bytes = 0; const t0 = Date.now(), all = {};
  try {
    const p = await b.newPage({ viewport: { width: 1200, height: 700 } });
    p.on('console', (m) => { if (/error|warn/.test(m.type()) && !/Failed to load|deprecated|three.min|GPU stall/.test(m.text())) console.log(m.type() + ': ' + m.text().slice(0, 900)); }); p.on('pageerror', (e) => console.log('pageerror: ' + e.message));
    await p.goto(pathToFileURL(path.join(__dirname, '../../afk/index.html')).href);
    await p.waitForFunction(() => window.AFKScene && window.AFKBody && window.DC3D && window.__afk);
    for (const f of ['parts.js', 'page.js']) await p.addScriptTag({ path: path.join(__dirname, f) });
    for (const c of classes) for (const t of tiers) for (const s of slots) {
      if (s === 'offhand' && !D.CLASSES[c].offhand) continue;
      const r = await p.evaluate(([c, t, s]) => IconStudio.make(c, t, s).catch((e) => ({ err: String(e && e.stack || e) })), [c, t, s]);
      if (r.err) { bad++; console.log(`${c} ${s} ${t}: ${r.err}`); continue; }
      const w = Buffer.from(r.webp.split(',')[1], 'base64'); n++; bytes += w.length; if (!opt('dry', false)) fs.writeFileSync(path.join(out, `g_${c}_${s}${t}.webp`), w);
      if (opt('notes', false)) console.log(c, s, t, r.note, w.length); if (sheet) all[c + s + t] = opt('big', false) ? r.big : r.webp;
    }
    if (sheet) {
      fs.mkdirSync(sheet, { recursive: true });
      const draw = async (name, rows, size) => { const u = await p.evaluate(async ([rows, size]) => { const W = Math.max(...rows.map((r) => r.length)), cv = document.createElement('canvas'); cv.width = W * (size + 4) + 4; cv.height = rows.length * (size + 4) + 4; const x = cv.getContext('2d'); x.fillStyle = '#2a2622'; x.fillRect(0, 0, cv.width, cv.height); x.imageSmoothingQuality = 'high'; for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) { if (!rows[j][i]) continue; const im = new Image(); im.src = rows[j][i]; await im.decode(); x.drawImage(im, 4 + i * (size + 4), 4 + j * (size + 4), size, size); } return cv.toDataURL('image/png'); }, [rows, size]); fs.writeFileSync(path.join(sheet, name), Buffer.from(u.split(',')[1], 'base64')); };
      for (const c of classes) await draw(c + '.png', slots.filter((s) => all[c + s + tiers[0]]).map((s) => tiers.map((t) => all[c + s + t])), opt('big', false) ? 256 : 128);
      await draw('mixed-48.png', classes.flatMap((c) => { const r = slots.flatMap((s) => tiers.filter((_, i) => i % Math.ceil(tiers.length / 4) === 0).map((t) => all[c + s + t])); return [r]; }), 48);
    }
  } finally { await b.close(); }
  console.log(`${n} pictures, ${(bytes / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(0)} s` + (bad ? `, ${bad} FAILED` : '')); if (bad) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exit(1); });
