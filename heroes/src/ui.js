/* Depthcrawl Heroes - src/ui.js : small DOM helpers shared by the screens (window.DHUI).
   el(tag, attrs, children), resource icons as inline SVG, cached creature/hero portraits as data URLs, dialogs,
   toasts, banners, the tooltip. No game rules here. */
(function (root) {
  'use strict';
  var UI = root.DHUI = {};

  /* el('div.cls#id', {onclick, style, ...}, [children | 'text']) */
  function el(spec, attrs, kids) {
    if (Array.isArray(attrs) || typeof attrs === 'string') { kids = attrs; attrs = null; }
    var m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(spec) || [], tag = m[1] || 'div', n = document.createElement(tag);
    (m[2] || '').replace(/([.#])([\w-]+)/g, function (_, k, v) { if (k === '.') n.classList.add(v); else n.id = v; });
    if (attrs) for (var k in attrs) {
      var v = attrs[k]; if (v == null || v === false) continue;
      if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') for (var s in v) n.style.setProperty(s, v[s]);
      else if (k === 'html') n.innerHTML = v;
      else if (k === 'text') n.textContent = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    add(n, kids);
    return n;
  }
  function add(n, kids) {
    if (kids == null) return n;
    if (!Array.isArray(kids)) kids = [kids];
    kids.forEach(function (c) { if (c == null || c === false) return; n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); });
    return n;
  }
  UI.el = el; UI.add = add;
  UI.clear = function (n) { while (n.firstChild) n.removeChild(n.firstChild); return n; };
  UI.$ = function (s, r) { return (r || document).querySelector(s); };
  UI.fmt = function (n) { n = Math.round(n || 0); return n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(n); };
  UI.fmtFull = function (n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
  UI.esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  // ---------------------------------------------------------------- resource icons (inline SVG)
  var ICONS = {
    gold: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="17" rx="9" ry="3.2" fill="#7a5512"/><ellipse cx="12" cy="15.5" rx="9" ry="3.2" fill="#e2b445"/>' +
      '<ellipse cx="10" cy="11" rx="7" ry="2.6" fill="#8a6216"/><ellipse cx="10" cy="9.8" rx="7" ry="2.6" fill="#f2c95a"/><ellipse cx="15" cy="7" rx="5.5" ry="2" fill="#8a6216"/>' +
      '<ellipse cx="15" cy="6" rx="5.5" ry="2" fill="#ffe08a"/></svg>',
    wood: '<svg viewBox="0 0 24 24"><rect x="2" y="13" width="20" height="6" rx="3" fill="#6b4524"/><circle cx="19" cy="16" r="3" fill="#c49a62"/><circle cx="19" cy="16" r="1.3" fill="#8a6234"/>' +
      '<rect x="3" y="6" width="18" height="6" rx="3" fill="#7d522b"/><circle cx="18" cy="9" r="3" fill="#d4aa70"/><circle cx="18" cy="9" r="1.3" fill="#94693a"/></svg>',
    ore: '<svg viewBox="0 0 24 24"><path d="M3 18 L6 9 L12 5 L19 8 L22 17 L15 21 Z" fill="#5a5856"/><path d="M6 9 L12 5 L19 8 L13 11 Z" fill="#8f8c88"/>' +
      '<path d="M13 11 L19 8 L22 17 L15 21 Z" fill="#474542"/><circle cx="9" cy="14" r="1.3" fill="#c0a070"/><circle cx="16" cy="15" r="1" fill="#c0a070"/></svg>',
    crystal: '<svg viewBox="0 0 24 24"><path d="M12 2 L17 9 L12 22 L7 9 Z" fill="#c25ad8"/><path d="M12 2 L17 9 L12 11 Z" fill="#f0b4ff"/><path d="M12 2 L7 9 L12 11 Z" fill="#e08af2"/>' +
      '<path d="M5 11 L8 14 L6 21 L3 15 Z" fill="#9a3cb0"/><path d="M19 11 L21 15 L18 21 L16 14 Z" fill="#9a3cb0"/></svg>',
    xp: '<svg viewBox="0 0 24 24"><path d="M12 2 L14.6 9 L22 9.3 L16.2 14 L18.3 21.3 L12 17 L5.7 21.3 L7.8 14 L2 9.3 L9.4 9 Z" fill="#f0cd78" stroke="#8a6526"/></svg>',
    mp: '<svg viewBox="0 0 24 24"><path d="M7 21 C7 16 10 15 10 11 L8 11 L12 3 L16 11 L14 11 C14 15 17 16 17 21 Z" fill="#9ad06a"/></svg>'
  };
  UI.icon = function (k) { var s = el('span', { html: ICONS[k] || '' }); return s.firstChild || s; };
  UI.iconHtml = function (k) { return ICONS[k] || ''; };
  UI.costRow = function (cost, res) {
    var row = el('div.bc');
    ['gold', 'wood', 'ore', 'crystal'].forEach(function (r) {
      if (!cost[r]) return;
      var short = res && (res[r] || 0) < cost[r];
      row.appendChild(el('span' + (short ? '.bad' : ''), [UI.icon(r), UI.fmtFull(cost[r])]));
    });
    if (!row.firstChild) row.appendChild(el('span.dim', 'free'));
    return row;
  };

  // ---------------------------------------------------------------- portraits (DC3D.portrait, cached as data URLs)
  var PCACHE = {}, PWAIT = {};
  function pkey(what, size) { return (what && what.hero ? 'H:' + what.hero : 'M:' + what) + '|' + size; }
  /* UI.portrait(modelName | {hero:cls}, size) -> Promise<dataURL | null> */
  UI.portrait = function (what, size) {
    size = size || 128; var k = pkey(what, size);
    if (PCACHE[k] !== undefined) return Promise.resolve(PCACHE[k]);
    if (PWAIT[k]) return PWAIT[k];
    if (!root.DC3D || !DC3D.portrait) return Promise.resolve(null);
    return (PWAIT[k] = DC3D.portrait(what, size).then(function (c) {
      var url = null; try { url = c ? c.toDataURL('image/png') : null; } catch (e) { url = null; }
      PCACHE[k] = url; delete PWAIT[k]; return url;
    }, function () { PCACHE[k] = null; delete PWAIT[k]; return null; }));
  };
  UI.portraitNow = function (what, size) { var v = PCACHE[pkey(what, size || 128)]; return v || null; };
  /* an <img> that fills in when the portrait is ready */
  UI.pimg = function (what, size, cls) {
    var img = el('img' + (cls ? '.' + cls : ''), { alt: '', draggable: 'false' });
    var now = UI.portraitNow(what, size);
    if (now) img.src = now;
    else { img.style.visibility = 'hidden'; UI.portrait(what, size).then(function (u) { if (u) { img.src = u; img.style.visibility = ''; } }); }
    return img;
  };

  // ---------------------------------------------------------------- dialogs, toasts, banners
  /* UI.dialog({title, body (node|string), buttons:[{label, cls, value}], cls, dismiss}) -> Promise<value> */
  UI.dialog = function (o) {
    return new Promise(function (resolve) {
      var host = document.getElementById('dialogs');
      var wrap = el('div.dlg-wrap'), box = el('div.dlg.panel' + (o.cls ? '.' + o.cls : ''));
      function done(v) { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); resolve(v); }
      if (o.title) box.appendChild(el('h2', o.title));
      if (o.body) box.appendChild(el('div.body', [typeof o.body === 'string' ? el('div', { html: o.body }) : o.body]));
      var btns = el('div.btns');
      (o.buttons || [{ label: 'OK', cls: 'gold', value: true }]).forEach(function (b) {
        btns.appendChild(el('button.btn' + (b.cls ? '.' + b.cls : ''), { onclick: function () { done(b.value); }, 'data-v': String(b.value) }, b.label));
      });
      box.appendChild(btns);
      wrap.appendChild(box);
      if (o.dismiss !== false) wrap.addEventListener('click', function (e) { if (e.target === wrap) done(o.dismissValue); });
      host.appendChild(wrap);
      if (o.onOpen) o.onOpen(box, done);
    });
  };
  UI.anyDialog = function () { return !!document.querySelector('#dialogs .dlg-wrap'); };
  UI.toast = function (html) {
    var host = document.getElementById('toasts'), t = el('div.toast', { html: html });
    host.appendChild(t); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 3300);
    while (host.children.length > 4) host.removeChild(host.firstChild);
  };
  UI.banner = function (big, small, ms) {
    return new Promise(function (resolve) {
      var b = el('div.banner', [el('div.big', big), small ? el('div.small', small) : null]);
      document.getElementById('app').appendChild(b);
      setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); resolve(); }, ms || 2400);
    });
  };
  var tip = null;
  UI.tooltip = function (html, x, y) {
    tip = tip || document.getElementById('tooltip');
    if (!html) { tip.classList.add('hidden'); return; }
    tip.innerHTML = html; tip.classList.remove('hidden');
    var w = tip.offsetWidth, h = tip.offsetHeight, W = innerWidth, H = innerHeight;
    var px = x + 16, py = y + 16; if (px + w > W - 6) px = x - w - 12; if (py + h > H - 6) py = y - h - 12;
    tip.style.left = Math.max(4, px) + 'px'; tip.style.top = Math.max(4, py) + 'px';
  };
  UI.floater = function (text, x, y, color) {
    var f = el('div.floater', { style: { left: x + 'px', top: y + 'px', color: color || '' } }, text);
    document.getElementById('app').appendChild(f);
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 1900);
  };
  UI.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  UI.isPhone = function () { return innerWidth <= 720; };
})(window);
