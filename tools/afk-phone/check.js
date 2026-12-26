// node tools/afk-phone/check.js <outdir>: the hosted copy against afk/, with the page's own unpack.js: every file is run as the page runs it, beside its source, and every field of what it sets
// (pictures, sounds, shapes, icons) must be the same to the byte; files that are not packed the same to the byte as files. Then how long the unpacking takes, a file.
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib'), out = path.resolve(process.argv[2]), afk = path.join(__dirname, '..', '..', 'afk');
function page(native) {   // a page of its own; native: with fromBase64 / toBase64 or without (older browsers)
  const w = { atob: (s) => Buffer.from(s, 'base64').toString('latin1') }, kits = [], log = [];
  const c = vm.createContext({ window: w, performance, setTimeout, console: { warn: (m) => log.push(m) }, btoa: (s) => Buffer.from(s, 'latin1').toString('base64'), document: { currentScript: null, head: null }, mobkLoaded: (...a) => kits.push(a) });
  w.window = w; w.kits = kits; w.log = log; c.AFKUnpack = null; const U = vm.runInContext('Uint8Array', c);
  if (native) { U.fromBase64 = (s) => { const b = Buffer.from(s, 'base64'), u = new U(b.length); u.set(b); return u; }; U.prototype.toBase64 = function () { return Buffer.from(this.buffer, this.byteOffset, this.length).toString('base64'); }; } else { delete U.fromBase64; delete U.prototype.toBase64; }
  w.U = U; w.run = (f) => { vm.runInContext(typeof f === 'string' ? fs.readFileSync(f, 'utf8') : f.t, c, { filename: String(f) }); if (w.AFKUnpack) c.AFKUnpack = w.AFKUnpack; }; return w;
}
let n = 0, packed = 0, bad = 0, bytes = 0; const T = [], wrong = (...a) => { bad++; if (bad < 40) console.log('BAD', ...a); };
const raw = (w, s) => { if (!w.U.fromBase64) return Buffer.from(w.atob(s), 'latin1'); const u = w.U.fromBase64(s); return Buffer.from(u.buffer, u.byteOffset, u.length); };
function same(w, a, b, at) {   // a: the source's value, b: the copy's
  if (typeof a === 'string') {
    n++; if (typeof b !== 'string') return wrong(at, typeof b); if (b === a) return; if (b[0] !== '^' && b[0] !== '~') return wrong(at, b.slice(0, 30)); packed++;
    let g = raw(w, b), s = Buffer.from(a, 'base64'); if (b.startsWith('^J0')) { g = zlib.inflateRawSync(g); s = zlib.inflateRawSync(s); } bytes += g.length; return g.equals(s) || wrong(at);
  }
  if (a && typeof a === 'object') { const k = Object.keys(a), l = b && typeof b === 'object' ? Object.keys(b) : []; if (k.join() !== l.join()) return wrong(at, 'other fields'); return k.forEach((x) => same(w, a[x], b[x], at + '.' + x)); }
  n++; if (a !== b) wrong(at, a, b);
}
const all = (d) => fs.readdirSync(d, { recursive: true }).filter((f) => fs.statSync(path.join(d, f)).isFile()).map((f) => f.replace(/\\/g, '/')), have = all(out), src = all(afk), unpack = path.join(out, 'src', 'unpack.js');
const made = /^(index\.html|src\/(iconpack\d+|iconshim|unpack|townpack|housepack|foepack)\.js)$/, joined = ['town', 'house', 'foe'].map((x) => fs.readFileSync(path.join(out, 'src', x + 'pack.js'), 'utf8')).join('');
for (const f of have) {
  const b = fs.readFileSync(path.join(out, f)); if (f.endsWith('.js') && (!Buffer.from(b.toString('utf8')).equals(b) || /^(art|models)|iconpack/.test(f) && /[\0-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(b.toString('utf8')))) wrong(f, 'not clean text');
  if (f === 'src/motion3d.js') { const k = b.toString('utf8').replace("(/^(fight|foe)_/.test(name) ? 'fights' : 'trades')", 'name'); if (k !== fs.readFileSync(path.join(afk, f), 'utf8').replace(/\r\n/g, '\n')) wrong(f, 'changed'); continue; }
  if (/^art\/motion\/(fights|trades)\.js$/.test(f)) {   // (the clips of a kind in one file: every one there, each as its own file sets it; loaded twice it counts once)
    const A = page(true), B = page(true); src.filter((x) => /^art\/motion\/.*\.js$/.test(x) && /\/(fight|foe)_/.test(x) === /fights/.test(f)).forEach((x) => A.run(path.join(afk, x)));
    B.run(path.join(out, f)); const first = B.AFKMotionData && Object.values(B.AFKMotionData)[0]; B.run(path.join(out, f)); if (first !== Object.values(B.AFKMotionData)[0]) wrong(f, 'loaded twice'); same(B, A.AFKMotionData, B.AFKMotionData, f); continue;
  }
  if (made.test(f)) continue; if (!src.includes(f)) { wrong(f, 'not in afk/'); continue; } const a = fs.readFileSync(path.join(afk, f)); if (a.equals(b) || /\.(js|css|html)$/.test(f) && a.toString('latin1').replace(/\r\n/g, '\n') === b.toString('latin1')) continue;
  if (!/^(art|models)\//.test(f)) { wrong(f, 'changed'); continue; }
  for (const native of [true, false]) {   // (both ways an old and a new browser go)
    const A = page(native), B = page(native); A.run(path.join(afk, f)); B.run(unpack); const t0 = performance.now(); B.run(path.join(out, f)); const S = Object.keys(A).filter((k) => !['U', 'run', 'atob', 'window', 'log'].includes(k));
    if (!S.some((k) => k !== 'kits' || A.kits.length)) wrong(f, 'sets nothing'); for (const k of S) same(B, A[k], B[k], f + ':' + k);
    if (B.AFKUnpack.stat.bad || B.log.length) wrong(f, B.log.join()); if (native) T.push([performance.now() - t0, f]);
  }
}
for (const f of src) if (!have.includes(f) && !/^(test|icons)\/|\.md$/.test(f)) { const m = /^src\/(\w+)\.js$/.exec(f); if (!m) console.log('left out:', f); else if (!joined.includes(fs.readFileSync(path.join(afk, f), 'utf8').replace(/\r\n/g, '\n'))) wrong(f, 'not in a pack'); }
const I = page(true); I.run(unpack); have.filter((f) => /iconpack/.test(f)).forEach((f) => I.run(path.join(out, f))); const P = I.AFK_ICON_PACK, icons = src.filter((f) => /^icons\/.*\.webp$/.test(f));
for (const f of icons) { n++; packed++; const s = P[f.slice(6, -5)]; if (!s || !raw(I, s).equals(fs.readFileSync(path.join(afk, f)))) wrong(f); } if (icons.length !== Object.keys(P).length) wrong('icons', icons.length);
T.sort((a, b) => b[0] - a[0]); console.log(n, 'fields,', packed, 'packed,', icons.length, 'icons,', bad, 'wrong;', (bytes / 1e6).toFixed(0), 'MB of shapes and sounds; slowest files (ms, all fields read and compared):', T.slice(0, 5).map((t) => t[1] + ' ' + t[0].toFixed(0)).join(', '));
process.exit(bad || !packed ? 1 : 0);
