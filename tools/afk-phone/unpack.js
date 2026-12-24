/* tools/afk-phone: the 3D shapes of the hosted copy are packed (build.py `pack`): "~", the filter as two digits (bytes a number, numbers a point; 00 none), then base64 of the deflated bytes.
   atob and Uint8Array.fromBase64 unpack them where the game asks for them, to exactly the bytes they were made from. */
(function () {
  var A = window.atob.bind(window), F = Uint8Array.fromBase64 ? Uint8Array.fromBase64.bind(Uint8Array) : null;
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
  function raw(b) { if (F) return F(b); var s = A(b), n = s.length, u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = s.charCodeAt(i); return u; }
  function bytes(s) {   // "~wn<length>:<base64>"
    var c = s.indexOf(':'), w = +s[1], n = +s[2], N = +s.slice(3, c), z = inflate(raw(s.slice(c + 1)), N); if (!w) return z;
    var k = w * n, m = N / k, o = new Uint8Array(N), i, j;
    if (w === 1) { for (j = 0; j < n; j++) { var a = 0, P = j * m; for (i = 0; i < m; i++) { a = a + z[P + i] & 255; o[i * n + j] = a; } } return o; }
    for (j = 0; j < n; j++) { var b = 0, lo = 2 * j * m, hi = lo + m; for (i = 0; i < m; i++) { var d = z[lo + i] | z[hi + i] << 8; b = b + (d >> 1 ^ -(d & 1)) & 65535; var q = 2 * (i * n + j); o[q] = b & 255; o[q + 1] = b >> 8; } }
    return o;
  }
  window.atob = function (s) {
    if (s[0] !== '~') return A(s);
    var u = bytes(s), o = '', n = u.length; for (var i = 0; i < n; i += 8192) o += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return o;
  };
  if (F) Uint8Array.fromBase64 = function (s, o) { return s[0] === '~' ? bytes(s) : F(s, o); };
})();
