/* tools/afk-phone: the pictures, sounds and 3D shapes of the hosted copy are packed without loss (build.py `pack`, dense.js). window.atob and Uint8Array.fromBase64 unpack them where the game asks for
   them, to exactly the bytes (window.AFKUnpack: to the text) they were made from.
     "^<mode><length>,<packed length>,<x>:<text>"   bytes; mode "--" as they are, "00" deflated, "<w><n>" deflated differences (w bytes a number, n numbers a point), "h2" "h4" deflated steps
                                                   below the highest number so far (triangles), "J0" a figure's table of shapes (`table0`)
     "@<type>,<length>,<x>:<text>"                  a picture: "data:<type>;base64,..." (no type: only the base64)
   THE TEXT ("dense"): 93 characters of ASCII and 1885 of two bytes in UTF-8, each used as often as it is short (an rANS coder, read from the last character to the first): 6.78 bits a byte of the file,
   where base64 has 6. No control character, quote or backslash in it. x must come out as K at the end: `N.bad` counts the texts for which it did not. */
(function () {
  var A = window.atob.bind(window), F = Uint8Array.fromBase64 ? Uint8Array.fromBase64.bind(Uint8Array) : null;
  // ---- the dense text
  var imul = Math.imul, M = 93 * 128 + 1885, K = 2 * M, AT = new Int32Array(2048), N = { bad: 0, slices: 0, longest: 0 };
  (function () { var c, k = 0; for (c = 32; c < 127; c++) if (c !== 34 && c !== 92) AT[c] = 128 * k++; k = 93 * 128; for (c = 161; c < 2048; c++) if (c !== 173 && c !== 1564) AT[c] = k++; })();
  // a text on its way: s from its end down to `to`, the bytes from the end of u
  function open(s, from, n, x) { var m = n + 1 >> 1; return { s: s, to: from, i: s.length, x: x, n: n, w: m, u: new Uint16Array(m), t: null }; }
  function run(q, most) {   // -> true when all of it is there
    var s = q.s, i = q.i, x = q.x, w = q.w, u = q.u, to = Math.max(q.to, i - most), c;
    while (i > to) {
      c = s.charCodeAt(--i);
      if (c < 128) { if (x >= 16777216) { u[--w] = x; x >>>= 16; } x = imul(x >> 7, M) + (x & 127) + AT[c]; }
      else { if (x >= 131072) { u[--w] = x; x >>>= 16; } x = imul(x, M) + AT[c]; }
    }
    q.i = i; q.x = x; q.w = w; if (i > q.to) return false;
    if (x !== K || w) { N.bad++; console.warn('AFKUnpack: a packed text is damaged'); } q.s = null; return true;
  }
  function done(q) { return new Uint8Array(q.u.buffer, 0, q.n); }
  // ---- deflate
  var LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [], CO = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  for (var q = 0; q < 30; q++) DX.push(q < 2 ? 0 : (q >> 1) - 1);
  // (a table of all 2^max codes: the length in the low 4 bits, the symbol above)
  function table(len, from, n) {
    var max = 1, i, cnt = new Uint16Array(17), next = new Uint32Array(17), c = 0;
    for (i = 0; i < n; i++) { cnt[len[from + i]]++; if (len[from + i] > max) max = len[from + i]; }
    cnt[0] = 0; for (i = 1; i < 17; i++) { c = (c + cnt[i - 1]) << 1; next[i] = c; }
    var t = new Uint32Array(1 << max);
    for (i = 0; i < n; i++) { var l = len[from + i]; if (!l) continue; var k = next[l]++, r = 0; for (var b = 0; b < l; b++) { r = r << 1 | k & 1; k >>= 1; } for (; r < t.length; r += 1 << l) t[r] = i << 4 | l; }
    return { t: t, m: (1 << max) - 1 };
  }
  function inflate(s, n) {
    var o = new Uint8Array(n), w = 0, p = 0, hold = 0, bits = 0, last = 0;
    function need(k) { while (bits < k) { hold |= (s[p++] | 0) << bits; bits += 8; } }
    function get(k) { if (!k) return 0; need(k); var v = hold & (1 << k) - 1; hold >>>= k; bits -= k; return v; }
    function sym(T) { need(15); var e = T.t[hold & T.m], l = e & 15; hold >>>= l; bits -= l; return e >> 4; }
    while (!last) {
      last = get(1); var type = get(2), i;
      if (type === 0) { var d = bits & 7; hold >>>= d; bits -= d; var c = get(8) | get(8) << 8; get(8); get(8); while (c && bits) { o[w++] = get(8); c--; } o.set(s.subarray(p, p + c), w); w += c; p += c; continue; }
      var L, D, len;
      if (type === 1) { len = new Uint8Array(320); for (i = 0; i < 288; i++) len[i] = i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8; for (; i < 320; i++) len[i] = 5; L = table(len, 0, 288); D = table(len, 288, 32); }
      else {
        var hl = get(5) + 257, hd = get(5) + 1, hc = get(4) + 4, cl = new Uint8Array(19); for (i = 0; i < hc; i++) cl[CO[i]] = get(3);
        var C = table(cl, 0, 19); len = new Uint8Array(hl + hd);
        for (i = 0; i < hl + hd;) { var y = sym(C); if (y < 16) len[i++] = y; else { var v = y === 16 ? len[i - 1] : 0, z = y === 16 ? 3 + get(2) : y === 17 ? 3 + get(3) : 11 + get(7); while (z--) len[i++] = v; } }
        L = table(len, 0, hl); D = table(len, hl, hd);
      }
      for (;;) {
        var a = sym(L); if (a < 256) { o[w++] = a; continue; } if (a === 256) break;
        a -= 257; var m = LB[a] + get(LX[a]), g = sym(D), f = DB[g] + get(DX[g]), r = w - f;
        while (m--) o[w++] = o[r++];
      }
    }
    return o;
  }
  // ---- the filters: packed bytes b in the way `k` -> the N bytes they stand for
  function plain(k, b, N) {
    if (k === '--') return b; if (k === 'J0') return table0(b, N);
    var z = inflate(b, N), i, j, m; if (k === '00') return z;
    var o = new Uint8Array(N), w = +k[1], n = w;
    if (k[0] === 'h') { var top = -1, v = w === 2 ? new Uint16Array(o.buffer) : new Uint32Array(o.buffer), s = 0; m = N / w; for (i = 0; i < m; i++) { for (s = 0, j = w - 1; j >= 0; j--) s = s << 8 | z[j * m + i]; v[i] = s = top + 1 - s; if (s > top) top = s; } return o; }
    w = +k[0]; m = N / (w * n);
    if (w === 1) { for (j = 0; j < n; j++) { var a = 0, P = j * m; for (i = 0; i < m; i++) { a = a + z[P + i] & 255; o[i * n + j] = a; } } return o; }
    for (j = 0; j < n; j++) { var e = 0, lo = 2 * j * m, hi = lo + m; for (i = 0; i < m; i++) { var d = z[lo + i] | z[hi + i] << 8; e = e + (d >> 1 ^ -(d & 1)) & 65535; var q = 2 * (i * n + j); o[q] = e & 255; o[q + 1] = e >> 8; } }
    return o;
  }
  function chars(u) { var o = '', n = u.length; for (var i = 0; i < n; i += 8192) o += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return o; }
  function b64(u) { if (u.toBase64) return u.toBase64(); var o = '', n = u.length; for (var i = 0; i < n; i += 24573) o += btoa(chars(u.subarray(i, i + 24573))); return o; }
  // a figure's table (models/parts): a JSON text with its shapes taken out of it (each a character 1) and packed one by one. m3d.js unpacks what atob gives it itself: so the text goes back as deflate's
  // plain blocks. b: a number (4 bytes) of characters of JSON [[way, length, packed length], ...] (the first the text), then the packed parts
  function table0(b, N) {
    var h = b[0] | b[1] << 8 | b[2] << 16, L = JSON.parse(chars(b.subarray(4, 4 + h))), p = 4 + h, t = new Uint8Array(N), w = 0, i, j;
    var S = L.map(function (e) { var u = plain(e[0], b.subarray(p, p + e[2]), e[1]); p += e[2]; return u; }), T = S[0], k = 1;
    for (i = 0; i < T.length; i = j) { for (j = i; j < T.length && T[j] !== 1;) j++; t.set(T.subarray(i, j), w); w += j - i; if (j < T.length) { var s = b64(S[k++]); for (var c = 0; c < s.length; c++) t[w++] = s.charCodeAt(c); j++; } }
    var n = Math.max(1, Math.ceil(N / 65535)), o = new Uint8Array(N + 5 * n); w = 0;
    for (i = 0; i < n; i++) { var u = t.subarray(i * 65535, (i + 1) * 65535), l = u.length; o[w] = i === n - 1 ? 1 : 0; o[w + 1] = l & 255; o[w + 2] = l >> 8; o[w + 3] = ~l & 255; o[w + 4] = ~l >> 8 & 255; o.set(u, w + 5); w += 5 + l; }
    return o;
  }
  function raw(b) { if (F) return F(b); var s = A(b), n = s.length, u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = s.charCodeAt(i); return u; }
  function bytes(s) {
    if (s[0] === '~') { var d = s.indexOf(':'); return plain(s[1] === '0' ? '00' : s.slice(1, 3), raw(s.slice(d + 1)), +s.slice(3, d)); }   // ("~wn<length>:<base64>": files sent before 2026-12-24)
    var c = s.indexOf(':'), h = s.slice(3, c).split(','), q = open(s, c + 1, +h[1], +h[2]); run(q, Infinity); return plain(s.slice(1, 3), done(q), +h[0]);
  }
  window.atob = function (s) { return s[0] === '^' || s[0] === '~' ? chars(bytes(s)) : A(s); };
  if (F) Uint8Array.fromBase64 = function (s, o) { if (s[0] !== '^' && s[0] !== '~') return F(s, o); var u = bytes(s); return u.byteLength === u.buffer.byteLength ? u : u.slice(); };
  // ---- pictures: the game reads them as text (an address that carries its data), so each becomes one the first time it is read. Before that they are unpacked between a file's coming and its onload,
  // 4 ms at a time, so that no frame waits for them; a third of what the page was away for when it is busy with long work (else the files would queue up behind that)
  var JOBS = new Map(), LINE = [], on = 0, end = 0, now = function () { return performance.now(); };
  function lazy(o, k, s) {
    var c = s.indexOf(':'), h = s.slice(1, c).split(','), pre = h[0] ? 'data:' + h[0] + ';base64,' : '', q = open(s, c + 1, +h[1], +h[2]);
    function get() { if (q) { if (!q.t) { while (!run(q, Infinity)); q.t = pre + b64(done(q)); } var t = q.t; q = null; Object.defineProperty(o, k, { value: t, writable: true, enumerable: true, configurable: true }); } return o[k]; }
    Object.defineProperty(o, k, { get: get, set: function (v) { q = null; Object.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true }); }, enumerable: true, configurable: true });
    return function () { if (q && run(q, 40000)) get(); return !q; };   // (a slice of it: under a millisecond; true when done)
  }
  function tick() {
    var t = now(), most = Math.max(4, Math.min(40, (t - end) / 3)); on = 0;
    while (LINE.length && now() - t < most) { var e = LINE[0]; if (e.j.length) { if (e.j[0]()) e.j.shift(); } else { LINE.shift(); setTimeout(e.f, 0); } }
    end = now(); N.slices++; N.longest = Math.max(N.longest, end - t - most + 4); if (LINE.length) on = setTimeout(tick, 0);
  }
  window.AFKUnpack = function (o) {
    var s = document.currentScript, J = JOBS.get(s) || [];
    (function walk(o) { for (var k in o) { var v = o[k]; if (typeof v === 'string') { if (v[0] === '@' && /^@[\w\/.+-]*,\d+,\d+:/.test(v.slice(0, 80))) J.push(lazy(o, k, v)); } else if (v && typeof v === 'object') walk(v); } })(o);
    if (J.length && s) JOBS.set(s, J); return o;
  };
  window.AFKUnpack.stat = N;
  var H = document.head; if (!H) return; var add = H.appendChild;
  H.appendChild = function (s) {
    var f = s && s.tagName === 'SCRIPT' && s.onload;
    if (f) s.onload = function (e) { var J = JOBS.get(s); JOBS.delete(s); if (!J) return f.call(s, e); LINE.push({ j: J, f: function () { f.call(s, e); } }); if (!on) { end = now(); on = setTimeout(tick, 0); } };
    return add.call(H, s);
  };
})();
