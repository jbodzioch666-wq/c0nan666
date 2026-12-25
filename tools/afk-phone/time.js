// Hosted copies side by side, cold (a new browser context each time, no cache), one after the other:
//   node tools/afk-phone/time.js <outdir> [<another outdir>] [--phone] [--rounds=3] [--fights=warden,pyro] [--shots=DIR]    start, new-game pictures, two fights at tier 12, longest frames; --phone: 390x844, processor 4 times slower
//   node tools/afk-phone/time.js <outdir> --serve [--port=8123]                                      only serves it at http://localhost:<port>/afk/index.html (browser.test.js --url=...)
const http = require('http'), fs = require('fs'), path = require('path'), argv = process.argv.slice(2), dirs = argv.filter((a) => a[0] !== '-').map((d) => path.resolve(d)), has = (n) => argv.includes('--' + n), opt = (n, d) => { const a = argv.find((x) => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; };
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' };
const serve = (dir, port) => new Promise((ok) => { const s = http.createServer((q, r) => { const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/^\/afk\//, '/')); if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); }).listen(port, '127.0.0.1', () => ok(s)); });
(async () => {
  if (has('serve')) { const port = +opt('port', 8123); await serve(dirs[0], port); console.log('http://localhost:' + port + '/afk/index.html'); return; }
  const pw = require(path.join(process.env.USERPROFILE, 'c0nan666/tools/tests/node_modules/playwright')), phone = has('phone'), res = dirs.map(() => []), S = [];
  for (let i = 0; i < dirs.length; i++) S.push(await serve(dirs[i], 0));
  const b = await pw.chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--mute-audio', '--enable-precise-memory-info', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--window-position=' + (process.env.DC_TEST_POS || '-1608,228')] });
  try {
    for (let r = 0; r < +opt('rounds', 3); r++) for (const i of r % 2 ? dirs.map((_, k) => dirs.length - 1 - k) : dirs.keys()) {
      const c = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: 1 }), p = await c.newPage(), bad = [], o = {}, url = `http://localhost:${S[i].address().port}/afk/index.html`;
      p.on('pageerror', (e) => bad.push(e.message)); p.on('console', (m) => { if (/error|warning/.test(m.type()) && !/GPU stall|GL Driver|build\/three|useLegacyLights/.test(m.text())) bad.push(m.text()); }); p.on('requestfailed', (q) => { if (!/ERR_ABORTED/.test(q.failure().errorText)) bad.push(q.url()); });
      const cdp = await c.newCDPSession(p); if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await p.addInitScript(() => { window.__f = { max: 0, over: 0 }; let l = 0; const f = (t) => { if (l) { __f.max = Math.max(__f.max, t - l); if (t - l > 50) __f.over++; } l = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
      const wait = (fn, a) => p.waitForFunction(fn, a, { timeout: 120000, polling: 30 }), t = (a) => Math.round(performance.now() - a), frames = async (k) => { const f = await p.evaluate(() => { const f = __f; window.__f = { max: 0, over: 0 }; return f; }); o[k + ' longest frame'] = Math.round(f.max); o[k + ' frames over 50'] = f.over; };
      let a = performance.now(); await p.goto(url); await wait(() => !!(window.__afk && __afk.ui)); o.start = t(a);
      await wait(() => { const q = document.querySelector('#ngPortrait'); return q && q.querySelector('img') && !q.classList.contains('loading'); }); o['first portrait'] = t(a);
      await wait(() => document.querySelectorAll('#newgame .cpic[data-body] img').length === 8); o['8 portraits'] = t(a); await frames('new game');
      for (const cls of opt('fights', 'warden,pyro').split(',')) {
        a = performance.now(); await p.goto('about:blank'); await p.goto(url); await wait(() => !!(window.__afk && __afk.ui)); a = performance.now();
        await p.evaluate((cls) => { __afk.newGame({ name: 'T', cls }); __afk.setLevel(95); __afk.grantGear(12, 2); AFK.setTask(__afk.state, { type: 'fight', zone: AFK_DATA.ZONES[0].id }); }, cls);
        await wait((cls) => { const i = __afk.scene.info(); return i.sceneryReady && i.hero && i.hero.ready && !i.heroPending && i.heroBody === cls + '4'; }, cls); o[cls + ' fight'] = t(a);
        await p.waitForTimeout(3000); await frames(cls); await cdp.send('HeapProfiler.collectGarbage'); o[cls + ' heap MB'] = await p.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1e6)); if (opt('shots') && !r) await p.screenshot({ path: path.join(opt('shots'), `${phone ? 'phone' : 'desk'}-${i}-${cls}.png`) });
        const u = await p.evaluate(() => window.AFKUnpack ? AFKUnpack.stat : null); if (u) { o['unpack slice'] = Math.max(o['unpack slice'] || 0, +u.longest.toFixed(1)); if (u.bad) bad.push('damaged texts: ' + u.bad); }
      }
      if (bad.length) console.log(dirs[i], [...new Set(bad)].slice(0, 8)); res[i].push(o); await c.close();
    }
  } finally { await b.close(); S.forEach((s) => s.close()); }
  const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1]; console.log((phone ? 'phone (4x slower)' : 'desktop') + ', middle (least-most) of ' + res[0].length + ': ' + dirs.join(' | '));
  for (const k of Object.keys(res[res.length - 1][0])) console.log(k.padEnd(28), res.map((l) => l[0][k] === undefined ? '-' : mid(l.map((o) => o[k])) + (l.length > 1 ? ' (' + Math.min(...l.map((o) => o[k])) + '-' + Math.max(...l.map((o) => o[k])) + ')' : '')).join(' | '));
  process.exit(0);
})();
