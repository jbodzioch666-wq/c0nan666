// The dense text of the hosted copy (what it is: unpack.js). node tools/afk-phone/dense.js <list>: rewrites the files named in <list> (a JSON file) in place, called by build.py. As a module: { enc, file }
//   "~<way><length>:<base64>" (build.py's packed shapes)   -> "^<way><length>,<packed>,<x>:<text>"
//   "data:<type>;base64,<base64>"                          -> "@<type>,<length>,<x>:<text>", and the file ends in AFKUnpack(<its table>)
//   any other base64 of 400 characters or more             -> "^--<length>,<length>,<x>:<text>"
const fs = require('fs'), M = 93 * 128 + 1885, K = 2 * M, SYM = [];
for (let c = 32; c < 127; c++) if (c !== 34 && c !== 92) SYM.push(c); for (let c = 161; c < 2048; c++) if (c !== 173 && c !== 1564) SYM.push(c);
if (SYM.length !== 93 + 1885) throw new Error('alphabet');
function enc(b) {   // -> [x, text]
  const o = Buffer.allocUnsafe(b.length * 2 + 16); let w = 0, x = K, i = 0; const n = b.length + (b.length & 1);
  const put = () => { let r = x % M; x = (x - r) / M; if (r < 11904) { o[w++] = SYM[r >> 7]; x = x * 128 + (r & 127); } else { const c = SYM[93 + r - 11904]; o[w++] = 192 | c >> 6; o[w++] = 128 | c & 63; } };
  while (i < n) { put(); if (x < K) { x = x * 65536 + (b[i] | (b[i + 1] | 0) << 8); i += 2; } }
  return [x, o.toString('utf8', 0, w)];
}
const RX = /(["'])(?:(~\w\w\d+:)([A-Za-z0-9+\/]+={0,2})|(data:[\w\/.+-]+;base64,)?([A-Za-z0-9+\/]{400,}={0,2}))\1/g;
function file(p) {
  const kind = /[\\\/]models[\\\/]/.test(p) ? 'kit' : 'art'; let t = fs.readFileSync(p, 'utf8'), pics = 0, left = 0; const names = [...new Set([...t.matchAll(/AFKArt(?:\s*\|\|\s*\{\s*\}\s*\))?(?:\[\s*["'](\w+)["']\s*\]|\.(\w+))\s*=(?!=)/g)].map((m) => m[1] || m[2]))];
  const o = t.replace(RX, (all, q, way, sw, data, sd, at) => {
    const pre = way || data, s = way ? sw : sd;
    const b = Buffer.from(s, 'base64'); if (b.toString('base64') !== s) { left += s.length; return all; }
    const lz = pre && pre[0] === 'd' ? pre.slice(5, -8) : kind === 'kit' && /"(face|stex)"\s*:\s*$/.test(t.slice(at - 12, at)) ? '' : null; if (pre && pre[0] === 'd' && !names.length) { left += s.length; return all; }
    const [x, d] = enc(b); if (lz !== null) { pics++; return `"@${lz},${b.length},${x}:${d}"`; }
    return pre ? `"^${pre.slice(1, 3)}${pre.slice(3, -1)},${b.length},${x}:${d}"` : `"^--${b.length},${b.length},${x}:${d}"`;
  });
  if (o === t) return left;
  t = pics ? kind === 'kit' ? o.replace(/^mobkLoaded\((.*)\);?\s*$/s, (m, a) => { const i = a.lastIndexOf('",{'); if (i < 0) throw new Error(p); return `mobkLoaded(${a.slice(0, i + 2)}AFKUnpack(${a.slice(i + 2)}));\n`; }) : o + names.map((n) => `\n;AFKUnpack(window.AFKArt[${JSON.stringify(n)}]);\n`).join('') : o;
  if (pics && !t.includes('AFKUnpack(')) throw new Error('no place for AFKUnpack in ' + p);
  fs.writeFileSync(p, t); return left;
}
module.exports = { enc, file };
if (require.main === module) for (const p of JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))) { const left = file(p); if (left) console.log('left as base64:', p, left); }
