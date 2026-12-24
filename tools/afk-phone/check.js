// node tools/afk-phone/check.js <outdir>: every packed shape of the hosted copy against afk/'s own, byte for byte, and how long the unpacking takes
const fs = require('fs'), path = require('path'), vm = require('vm'), out = process.argv[2], afk = path.join(__dirname, '..', '..', 'afk');
const plain = (s) => Buffer.from(s, 'base64');
const win = { atob: (s) => Buffer.from(s, 'base64').toString('latin1') }, ctx = vm.createContext({ window: win, Uint8Array: class extends Uint8Array {}, Uint16Array, Uint32Array, String, Math });
vm.runInContext(fs.readFileSync(path.join(out, 'src', 'unpack.js'), 'utf8').replace(/Uint8Array\.fromBase64/g, 'null').replace(/null = function/, 'window.f = function'), ctx);
const rx = /\b(\w+)"?\s*:\s*"([^"]{2000,}|~[^"]*)"/g; let n = 0, packed = 0, bad = 0, ms = 0, worst = 0, bytes = 0;
for (const f of fs.readdirSync(path.join(out, 'art'), { recursive: true })) {
  if (!f.endsWith('.js')) continue; const a = fs.readFileSync(path.join(afk, 'art', f), 'utf8'), b = fs.readFileSync(path.join(out, 'art', f), 'utf8'); if (a === b) continue;
  const A = [...a.matchAll(rx)], B = [...b.matchAll(rx)]; if (A.length !== B.length || a.replace(rx, '$1') !== b.replace(rx, '$1')) { bad++; console.log('differs outside the shapes', f); continue; }
  A.forEach((m, i) => { n++; const s = B[i][2]; if (s === m[2]) return; packed++; const t = performance.now(), g = Buffer.from(win.atob(s), 'latin1'), d = performance.now() - t; ms += d; worst = Math.max(worst, d); bytes += g.length;
    if (!g.equals(plain(m[2]))) { bad++; console.log('BAD', f, m[1]); } });
}
console.log(n, 'fields,', packed, 'packed,', bad, 'wrong;', (bytes / 1e6).toFixed(1), 'MB unpacked in', ms.toFixed(0), 'ms, longest', worst.toFixed(1), 'ms'); process.exit(bad || !packed ? 1 : 0);
