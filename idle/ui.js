/* ==========================================================================
   Depthcrawl Idle - ui.js
   Everything the player sees and touches: the battle scene canvas, the DOM
   panels, input, the frame loop and persistence. The simulation lives in
   core.js (DCCore), every picture and sound in art.js (DCArt); this file
   only reads views, calls actions and animates from the core's events.
   One IIFE; the only global is the debug handle window.DCIdle
   ({ state, core, ui, scene, save() }).
   ========================================================================== */
(function () {
'use strict';
const D = window.DCArt, K = window.DCCore;
if (!D || !K) { document.body.textContent = 'Depthcrawl Idle could not load its scripts (art.js / core.js).'; return; }
const A = K.actions, V = K.view, F = K.format, FT = K.formatTime;
// the 3D figures (m3d.js + scene3d.js): optional - without them, or without WebGL, the 2D scene is the game
const D3 = window.DC3D || null, S3M = window.DCScene3D || null;
// the bestiary: m3d.js's rosters (every creature in them has a 3D model; the same shape as DCArt's, and the core
// never stores rosters, so saves made with the old ones load into these)
const ROSTERS = (D3 && D3.ROSTERS) || D.ROSTERS;
const QUALITIES = [['high', 'High'], ['medium', 'Medium'], ['low', 'Low'], ['2d', '2D']];

// ================================================================ helpers
const $ = (id) => document.getElementById(id);
function h(sel, attrs) {
  const m = /^([a-z0-9]+)?(?:#([\w-]+))?((?:\.[\w-]+)*)$/i.exec(sel) || [];
  const el = document.createElement(m[1] || 'div');
  if (m[2]) el.id = m[2];
  if (m[3]) el.className = m[3].slice(1).replace(/\./g, ' ');
  let i = 1;
  if (attrs && typeof attrs === 'object' && !(attrs instanceof Node) && !Array.isArray(attrs)) {
    i = 2;
    for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') el.style.cssText = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (; i < arguments.length; i++) add(el, arguments[i]);
  return el;
}
function add(el) {
  for (let i = 1; i < arguments.length; i++) {
    const c = arguments[i];
    if (c == null || c === false) continue;
    if (Array.isArray(c)) { for (const x of c) add(el, x); continue; }
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}
// change-only setters: panels are updated in place, never rebuilt, so hover,
// focus and clicks survive every refresh
function T(el, s) { s = String(s); if (el.__t !== s) { el.__t = s; el.textContent = s; } }
function C(el, c, on) { on = !!on; const k = '__c' + c; if (el[k] !== on) { el[k] = on; el.classList.toggle(c, on); } }
function W(el, frac) { const v = (Math.max(0, Math.min(1, frac || 0)) * 100).toFixed(1) + '%'; if (el.__w !== v) { el.__w = v; el.style.width = v; } }
function AT(el, n, v) { v = String(v); const k = '__a' + n; if (el[k] !== v) { el[k] = v; el.setAttribute(n, v); } }
function OFF(el, off) { C(el, 'is-off', off); AT(el, 'aria-disabled', off ? 'true' : 'false'); }
function SHOW(el, on) { on = !!on; if (el.__s !== on) { el.__s = on; el.hidden = !on; } }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
function pct(x, signed) {
  const v = x * 100, a = Math.abs(v);
  const s = a >= 1000 ? F(Math.round(a)) : a >= 10 ? String(Math.round(a)) : String(Math.round(a * 10) / 10);
  return (signed ? (v < 0 ? '\u2212' : '+') : (v < 0 ? '\u2212' : '')) + s + '%';
}
const cap1 = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const DPR = () => Math.min(3, window.devicePixelRatio || 1);
function hidpi(cv, w, hh) { // size a small icon canvas for the device and return a CSS-pixel context
  const k = DPR();
  cv.width = Math.round(w * k); cv.height = Math.round(hh * k);
  const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, hh);
  return c;
}
const SVG = {
  up: '<svg viewBox="0 0 16 16"><path d="M3 10l5-5 5 5"/></svg>',
  down: '<svg viewBox="0 0 16 16"><path d="M3 6l5 5 5-5"/></svg>',
  gear: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="2.3"/><path d="M8 1.6v2M8 12.4v2M1.6 8h2M12.4 8h2M3.5 3.5l1.4 1.4M11.1 11.1l1.4 1.4M3.5 12.5l1.4-1.4M11.1 4.9l1.4-1.4"/></svg>',
  sound: '<svg viewBox="0 0 16 16"><path d="M2.5 6.2h2.3L8 3.4v9.2L4.8 9.8H2.5z"/><path d="M10.6 5.6a3.4 3.4 0 010 4.8M12.3 3.9a5.8 5.8 0 010 8.2"/></svg>',
  muted: '<svg viewBox="0 0 16 16"><path d="M2.5 6.2h2.3L8 3.4v9.2L4.8 9.8H2.5z"/><path d="M10.8 6l3.4 4M14.2 6l-3.4 4"/></svg>',
  expand: '<svg viewBox="0 0 16 16"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/></svg>',
  shrink: '<svg viewBox="0 0 16 16"><path d="M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5"/></svg>'
};
function icon(el, name) { if (el.__i !== name) { el.__i = name; el.innerHTML = SVG[name]; } } // static trusted markup only

// ============================================================ persistence
const SAVE_KEY = 'depthcrawl-idle-save-v1';
let storageOK = true, storageNoted = false;
function sGet(k) { try { return window.localStorage.getItem(k); } catch (e) { storageOK = false; return null; } }
function sSet(k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { storageOK = false; return false; } }
function sDel(k) { try { window.localStorage.removeItem(k); } catch (e) { storageOK = false; } }
try { const ls = window.localStorage; ls.setItem(SAVE_KEY + '-probe', '1'); ls.removeItem(SAVE_KEY + '-probe'); } catch (e) { storageOK = false; }

let reducedMotionPref = false;
try { reducedMotionPref = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { /* ignore */ }
const TABS = [
  { id: 'hero', name: 'Hero' }, { id: 'party', name: 'Party' }, { id: 'gear', name: 'Gear' },
  { id: 'trades', name: 'Trades' }, { id: 'ascend', name: 'Ascend' }, { id: 'records', name: 'Records' }
];
const ui = { muted: false, volume: 0.35, reduced: reducedMotionPref, buyMode: 1, tab: 'hero', recTab: 'ach', salvQ: 1, hintDone: false, quality: 'medium', tradeView: 'trades' };
function applyUi(o) {
  if (!o || typeof o !== 'object') return;
  if (typeof o.muted === 'boolean') ui.muted = o.muted;
  if (typeof o.volume === 'number' && o.volume >= 0 && o.volume <= 1) ui.volume = o.volume;
  if (typeof o.reduced === 'boolean') ui.reduced = o.reduced || reducedMotionPref;
  if (o.buyMode === 1 || o.buyMode === 10 || o.buyMode === 'max') ui.buyMode = o.buyMode;
  if (TABS.some(t => t.id === o.tab)) ui.tab = o.tab;
  if (o.recTab === 'ach' || o.recTab === 'stats' || o.recTab === 'best') ui.recTab = o.recTab;
  if (o.tradeView === 'trades' || o.tradeView === 'workshop') ui.tradeView = o.tradeView;
  if (o.salvQ >= 0 && o.salvQ <= 4) ui.salvQ = o.salvQ | 0;
  if (typeof o.hintDone === 'boolean') ui.hintDone = o.hintDone;
  if (QUALITIES.some(q => q[0] === o.quality)) ui.quality = o.quality;
}
let state = null;
const newSeed = () => (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0 || 1;
function pack() { return JSON.stringify({ app: 'depthcrawl-idle', v: 1, at: Date.now(), ui: ui, core: JSON.parse(K.save(state)) }); }
let lastSave = 0;
function saveNow() { lastSave = Date.now(); if (!state) return false; let s; try { s = pack(); } catch (e) { return false; } return sSet(SAVE_KEY, s); }
function b64e(s) { try { return btoa(unescape(encodeURIComponent(s))); } catch (e) { return s; } }
function b64d(s) { try { return decodeURIComponent(escape(atob(s))); } catch (e) { return null; } }
function parseSaveText(text) { // export string (base64), wrapper JSON or a bare core save -> {core, ui} | null
  text = String(text || '').trim();
  if (!text) return null;
  let obj = null;
  if (text.charAt(0) !== '{') { const d = b64d(text.replace(/\s+/g, '')); if (d) text = d; }
  try { obj = JSON.parse(text); } catch (e) { return null; }
  if (!obj || typeof obj !== 'object') return null;
  if (obj.core && typeof obj.core === 'object') return obj.core.hero && obj.core.training ? { core: obj.core, ui: obj.ui, at: obj.at } : null;
  if (obj.hero && obj.training) return { core: obj, ui: null, at: null };
  return null;
}

let bootOffline = null, bootNote = null;
(function boot() {
  const raw = sGet(SAVE_KEY);
  if (raw) {
    const w = parseSaveText(raw);
    if (w) {
      state = K.load(ROSTERS, w.core);
      applyUi(w.ui);
      if (state.loadError) { sSet(SAVE_KEY + '-unreadable', raw); bootNote = state.loadError; }
      else if (typeof w.at === 'number') {
        const away = (Date.now() - w.at) / 1000;
        if (away > 5 && isFinite(away)) { const sum = K.applyOffline(state, away); if (away >= 60) bootOffline = sum; }
      }
    } else { sSet(SAVE_KEY + '-unreadable', raw); bootNote = 'the save was not valid'; }
  }
  if (!state) state = K.create(ROSTERS, { seed: newSeed() });
  K.drainEvents(state);
})();
function replaceState(s) { state = s; K.drainEvents(state); resetScene(); sel = null; lastWall = Date.now(); refreshAll(); if (s3) { if (state.hero.dead) s3.heroDeath(); else s3.heroRevive(); } }

// =================================================================== sound
let audioOK = false; const sfxAt = {};
function sfx(name, minGap) {
  if (!audioOK || ui.muted) return;
  const now = performance.now();
  if (minGap && now - (sfxAt[name] || 0) < minGap * 1000) return;
  sfxAt[name] = now;
  D.sfx(name);
}
function applyAudio() { D.setMuted(ui.muted); D.setVolume(ui.volume); }
applyAudio();
function firstGesture() { audioOK = true; }
window.addEventListener('pointerdown', firstGesture, true);
window.addEventListener('keydown', firstGesture, true);

// ============================================================ toasts + log
const toastBox = $('toasts'); const toastQ = []; const toastShown = {}; let toastLive = 0;
function toast(title, line, cls, ms) {
  const key = title + '|' + (line || '');
  if (toastQ.some(t => t.key === key) || toastShown[key]) return; // never stack the same message twice
  if (toastQ.length > 5) toastQ.shift();
  toastQ.push({ key, title, line, cls, ms: ms || 3200 });
  pumpToasts();
}
function pumpToasts() {
  while (toastLive < 2 && toastQ.length) {
    const t = toastQ.shift(); toastShown[t.key] = true;
    const el = h('div.toast' + (t.cls ? '.' + t.cls.split(' ').join('.') : ''), h('div.qt-t', { text: t.title }), t.line ? h('div.qt-l', { text: t.line }) : null);
    toastBox.appendChild(el); toastLive++;
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => { el.remove(); toastLive--; delete toastShown[t.key]; pumpToasts(); }, 380); }, t.ms);
  }
}
const logBox = $('log');
function log(text, cls, color) {
  const line = h('div.line.cls-' + (cls || ''), { text: text });
  if (color) line.style.color = color;
  logBox.insertBefore(line, logBox.firstChild); // column-reverse: first child = newest, shown at the bottom
  while (logBox.childElementCount > 60) logBox.removeChild(logBox.lastChild);
}

// ================================================================ tooltip
const tipEl = $('tooltip'); const tips = new WeakMap(); let tipFor = null;
const canHover = (() => { try { return window.matchMedia('(hover: hover)').matches; } catch (e) { return true; } })();
function setTip(el, fn) { tips.set(el, fn); el.setAttribute('data-tip', ''); }
function showTip(el) {
  const fn = tips.get(el); if (!fn) return;
  const body = fn(); if (!body) { hideTip(); return; }
  tipEl.textContent = ''; add(tipEl, body); tipEl.hidden = false; tipFor = el;
  const r = el.getBoundingClientRect(), tw = tipEl.offsetWidth, th = tipEl.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
  let x = r.left + r.width / 2 - tw / 2, y = r.bottom + 8;
  if (y + th > vh - 6) y = r.top - th - 8;
  if (y < 6) y = 6;
  tipEl.style.left = clamp(x, 6, Math.max(6, vw - tw - 6)) + 'px'; tipEl.style.top = y + 'px';
}
function hideTip() { if (tipFor) { tipFor = null; tipEl.hidden = true; } }
document.addEventListener('mouseover', (e) => { if (!canHover) return; const t = e.target.closest && e.target.closest('[data-tip]'); if (t) { if (t !== tipFor) showTip(t); } else hideTip(); });
document.addEventListener('focusin', (e) => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t && t.matches(':focus-visible')) showTip(t); });
document.addEventListener('focusout', hideTip);
document.addEventListener('click', (e) => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t && !canHover) { if (tipFor === t) hideTip(); else showTip(t); } else if (!canHover) hideTip(); });
window.addEventListener('scroll', hideTip, true);

// ================================================================= dialogs
const modal = $('modal'); let dlg = null; const dlgQ = [];
function openDialog(spec) {
  if (dlg) { dlgQ.push(spec); return; }
  hideTip();
  const body = h('div.dlg-body');
  const box = h('div.dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-label': spec.title },
    h('h2.panel-title.display', { text: spec.title }), spec.sub ? h('p.sub', { text: spec.sub }) : null, body);
  dlg = { spec, box, prev: document.activeElement };
  if (spec.build) spec.build(body);
  const row = h('div.btnrow');
  (spec.buttons || [{ label: 'Close', primary: true }]).forEach((b) => {
    row.appendChild(h('button.btn' + (b.primary ? '.primary' : '') + (b.danger ? '.danger' : ''), { type: 'button', text: b.label,
      onclick: () => { if (!b.onClick || b.onClick() !== false) closeDialog(); } }));
  });
  box.appendChild(row);
  modal.textContent = ''; modal.appendChild(box); modal.hidden = false;
  const first = row.querySelector('.primary') || row.querySelector('button');
  if (first) first.focus({ preventScroll: true });
}
function closeDialog() {
  if (!dlg) return;
  const d = dlg; dlg = null; modal.hidden = true; modal.textContent = '';
  if (d.spec.onClose) d.spec.onClose();
  if (d.prev && d.prev.focus && document.contains(d.prev)) d.prev.focus({ preventScroll: true });
  if (dlgQ.length) openDialog(dlgQ.shift());
}
modal.addEventListener('mousedown', (e) => { if (e.target === modal && dlg && !dlg.spec.sticky) closeDialog(); });
modal.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || !dlg) return;
  const f = dlg.box.querySelectorAll('button, input, textarea, select'); if (!f.length) return;
  const a = f[0], z = f[f.length - 1];
  if (e.shiftKey && document.activeElement === a) { z.focus(); e.preventDefault(); }
  else if (!e.shiftKey && document.activeElement === z) { a.focus(); e.preventDefault(); }
});
function confirmDialog(title, sub, yes, fn, build, danger) {
  openDialog({ title, sub, build, buttons: [{ label: 'Cancel' }, { label: yes, primary: !danger, danger: !!danger, onClick: fn }] });
}
function kvRow(k, v) { return h('div.row', h('span.k', { text: k }), h('span.v', { text: v })); }
// materials are fractional in the core: whole numbers in the Workshop, one decimal below ten
function matAmt(n) { return n < 10 ? (Math.floor(n * 10) / 10).toFixed(1) : F(Math.floor(n)); }

function offlineDialog(s) {
  const lines = [];
  if (s.gold > 0) lines.push(['Gold earned', '+' + F(s.gold)]);
  if (s.xp > 0) lines.push(['Experience', '+' + F(s.xp)]);
  if (s.kills > 0) lines.push(['Monsters slain', F(s.kills)]);
  if (s.bosses > 0) lines.push(['Bosses defeated', F(s.bosses)]);
  if (s.elites >= 1) lines.push(['Elites slain', F(Math.floor(s.elites))]);
  if (s.levels > 0) lines.push(['Hero levels', '+' + s.levels]);
  if (s.depthGained > 0) lines.push(['Deepest depth', s.depthFrom + ' \u2192 ' + s.depthTo]);
  if (s.items > 0) lines.push(['Items found', F(s.items)]);
  if (s.deaths > 0) lines.push(['Deaths', F(s.deaths)]);
  const tl = s.tradeLevels || {};
  K.DEFS.trades.forEach((t) => { if (tl[t.id] > 0) lines.push([t.name, '+' + tl[t.id] + ' level' + (tl[t.id] > 1 ? 's' : '')]); });
  if (s.achievements && s.achievements.length) lines.push(['Achievements', '+' + s.achievements.length]);
  const mats = s.mats || {}, used = s.potionsUsed || {};
  const matLines = K.DEFS.materials.filter(m => mats[m.id] >= 0.1).map(m => [m.name, '+' + matAmt(mats[m.id])]);
  const potLines = K.DEFS.potions.filter(q => used[q.id] > 0).map(q => [q.name, used[q.id] + ' drunk']);
  let sub = 'You were gone for ' + FT(s.requested) + '. The party fought on at ' + pct(s.efficiency) + ' pace';
  sub += s.capped ? ', for the first ' + FT(s.cap) + ' (the offline limit).' : '.';
  openDialog({ title: 'While you were away', sub, build: (b) => {
    if (!lines.length) b.appendChild(h('p.sub', { text: 'Nothing much happened down there.' }));
    lines.forEach((l) => b.appendChild(kvRow(l[0], l[1])));
    if (matLines.length) { b.appendChild(h('h3.sub-h', { text: 'Materials gathered' })); matLines.forEach((l) => b.appendChild(kvRow(l[0], l[1]))); }
    if (potLines.length) { b.appendChild(h('h3.sub-h', { text: 'Potions used (auto-drink)' })); potLines.forEach((l) => b.appendChild(kvRow(l[0], l[1]))); }
    b.appendChild(h('p.note', { text: 'Void runes extend the offline limit and its pace.' }));
  }, buttons: [{ label: 'Back to the depths', primary: true }] });
}

function settingsDialog() {
  openDialog({ title: 'Settings', build: (b) => {
    const tog = (label, small, get, set) => {
      const btn = h('button.btn.toggle', { type: 'button', 'aria-pressed': String(get()) }, h('i.led'), get() ? 'On' : 'Off');
      btn.addEventListener('click', () => { set(!get()); btn.setAttribute('aria-pressed', String(get())); btn.lastChild.nodeValue = get() ? 'On' : 'Off'; });
      return h('div.set-row', h('div.lab', label, small ? h('small', { text: small }) : null), btn);
    };
    b.appendChild(h('h3.sub-h', { text: 'Sound' }));
    b.appendChild(tog('Sound effects', 'M toggles this anywhere.', () => !ui.muted, (v) => setMuted(!v)));
    const vol = h('input', { type: 'range', min: '0', max: '100', value: String(Math.round(ui.volume * 100)), 'aria-label': 'Volume' });
    vol.addEventListener('input', () => { ui.volume = clamp(vol.value / 100, 0, 1); applyAudio(); });
    vol.addEventListener('change', () => sfx('hit'));
    b.appendChild(h('div.set-row', h('div.lab', 'Volume'), vol));
    b.appendChild(h('h3.sub-h', { text: 'Display' }));
    b.appendChild(tog('Reduced effects', 'Fewer floating numbers, no screen shake or flashes.' + (reducedMotionPref ? ' Your system asks for reduced motion, so this stays on.' : ''),
      () => ui.reduced, (v) => { ui.reduced = v || reducedMotionPref; }));
    const can3d = !!(S3M && S3M.available());
    const qseg = h('div.seg', { role: 'group', 'aria-label': 'Scene quality' });
    const qnote = h('small');
    const qupd = () => {
      for (const b2 of qseg.children) { AT(b2, 'aria-pressed', b2.__q === ui.quality); b2.disabled = !can3d && b2.__q !== '2d'; }
      qnote.textContent = !can3d ? 'This browser cannot draw WebGL, so the scene is painted in 2D.'
        : s3Off ? 'The 3D view failed here, so the 2D scene is shown until the page is reloaded.'
        : ui.quality === '2d' ? 'The painted 2D scene: lightest on the machine.'
        : ui.quality === 'high' ? 'Full-detail figures, real shadows, sharp on high-density screens.'
        : ui.quality === 'low' ? 'Coarser figures, no antialiasing, companions animated less often.'
        : 'Lighter figures and soft blob shadows. The default.';
    };
    QUALITIES.forEach((q) => {
      const b2 = h('button', { type: 'button', text: q[1] }); b2.__q = q[0];
      b2.addEventListener('click', () => { if (ui.quality === q[0]) return; ui.quality = q[0]; s3Auto.stepped = true; syncMode(); qupd(); saveNow(); });
      qseg.appendChild(b2);
    });
    qupd();
    b.appendChild(h('div.set-row', h('div.lab', 'Scene quality', qnote), qseg));
    b.appendChild(h('h3.sub-h', { text: 'Saved game' }));
    b.appendChild(h('p.note', { text: storageOK ? 'The game saves itself in this browser every 15 seconds and when you leave.'
      : 'This page cannot reach browser storage, so progress only lasts until the tab closes. Use Export to keep it.' }));
    const out = h('textarea', { readonly: true, 'aria-label': 'Exported save', spellcheck: 'false' });
    const msg = h('div.msg');
    const say = (t, bad) => { msg.textContent = t; msg.className = 'msg ' + (bad ? 'neg' : 'pos'); };
    const inp = h('textarea', { 'aria-label': 'Save text to import', placeholder: 'Paste an exported save here, then press Import.', spellcheck: 'false' });
    b.appendChild(h('div.set-row', h('div.lab', 'Export', h('small', { text: 'Copy this text somewhere safe.' })),
      h('div', { style: 'display:flex;gap:6px' },
        h('button.btn.small', { type: 'button', text: 'Export', onclick: () => { out.value = b64e(pack()); out.focus(); out.select(); say('Save text ready (' + F(out.value.length) + ' characters).'); } }),
        h('button.btn.small', { type: 'button', text: 'Copy', onclick: () => {
          if (!out.value) out.value = b64e(pack());
          out.focus(); out.select();
          let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
          if (ok) say('Copied to the clipboard.');
          else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(out.value).then(() => say('Copied to the clipboard.'), () => say('Select the text and copy it by hand.', true));
          else say('Select the text and copy it by hand.', true);
        } }))));
    b.appendChild(out);
    b.appendChild(h('div.set-row', h('div.lab', 'Import', h('small', { text: 'Replaces the current game.' })),
      h('button.btn.small', { type: 'button', text: 'Import', onclick: () => {
        const w = parseSaveText(inp.value);
        if (!w) { say('That text is not a Depthcrawl Idle save.', true); sfx('error'); return; }
        const s = K.load(ROSTERS, w.core);
        if (s.loadError) { say('That save could not be read: ' + s.loadError, true); sfx('error'); return; }
        applyUi(w.ui); applyAudio(); replaceState(s); saveNow();
        closeDialog(); toast('Save imported', 'Depth ' + state.depth + ', hero level ' + state.hero.lvl + '.', 'small'); log('Imported a saved game.', 'magic'); sfx('vault');
      } })));
    b.appendChild(inp);
    b.appendChild(msg);
    b.appendChild(h('div.set-row', h('div.lab', 'Hard reset', h('small', { text: 'Erase everything, runes and achievements included.' })),
      h('button.btn.small.danger', { type: 'button', text: 'Erase save\u2026', onclick: () => {
        closeDialog();
        confirmDialog('Erase everything?', 'This deletes the whole saved game: hero, gear, trades, runes, achievements and records. It cannot be undone.', 'Erase and start over', () => {
          replaceState(K.create(ROSTERS, { seed: newSeed() })); ui.hintDone = false; sDel(SAVE_KEY); saveNow();
          logBox.textContent = ''; log('A new descent begins.', 'new'); toast('A new descent begins', null, 'small');
        }, null, true);
      } })));
    b.appendChild(h('h3.sub-h', { text: 'Keys' }));
    b.appendChild(h('div.helplist', h('kbd', { text: 'Space' }), ' strike \u00a0 ', h('kbd', { text: '1' }), '\u2013', h('kbd', { text: '6' }), ' panels \u00a0 ',
      h('kbd', { text: '\u2191' }), h('kbd', { text: '\u2193' }), ' or ', h('kbd', { text: '[' }), h('kbd', { text: ']' }), ' stairs \u00a0 ', h('kbd', { text: 'M' }), ' mute'));
    b.appendChild(h('p.note', { text: 'Depthcrawl Idle \u00b7 save format ' + K.VERSION + ' \u00b7 art ' + (D.VERSION || '') }));
  }, buttons: [{ label: 'Done', primary: true }], onClose: saveNow });
}

function travelDialog() {
  const p = V.progress(state);
  openDialog({ title: 'Travel', sub: 'Walk to any depth you have unlocked (1\u2013' + p.maxDepth + '). With auto-descend on, the party heads back down after each quota of kills.', build: (b) => {
    const num = h('input', { type: 'number', min: '1', max: String(p.maxDepth), value: String(p.depth), 'aria-label': 'Depth', inputmode: 'numeric' });
    const go = (d) => { // an empty or non-numeric box leaves the party where it is
      const n = typeof d === 'string' && d.trim() === '' ? NaN : Math.round(Number(d));
      if (n === n && A.setDepth(state, clamp(n, 1, V.progress(state).maxDepth))) sfx('stairs');
      closeDialog();
    };
    num.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(num.value); } });
    b.appendChild(h('div.travel-go', num,
      h('button.btn.primary', { type: 'button', text: 'Go', onclick: () => go(num.value) }),
      h('button.btn', { type: 'button', text: 'Deepest (' + p.maxDepth + ')', onclick: () => go(p.maxDepth) }),
      h('button.btn', { type: 'button', text: 'Surface (1)', onclick: () => go(1) })));
    b.appendChild(h('h3.sub-h', { text: 'Regions reached' }));
    const list = h('div.biome-list');
    for (let d = 1; d <= p.maxDepth; d += 20) {
      const bi = V.biome(d), end = Math.min(bi.end, p.maxDepth);
      const hz = V.hazard(state, d);
      const lb = h('button.btn' + (p.depth >= bi.start && p.depth <= bi.end ? '.cur' : ''), { type: 'button', onclick: () => go(d) },
        h('div.bl-n', bi.name + (bi.cycle ? ' ' + roman(bi.cycle + 1) : ''), hz ? h('small.haz-t', { text: hz.name + (hz.res ? ' \u00b7 ' + pct(hz.resistance) + ' ' + hz.resName.toLowerCase() + ' res.' : '') }) : null),
        h('span', { text: bi.start + (end > bi.start ? '\u2013' + end : '') }));
      if (hz) setTip(lb, () => hazardTip(hz));
      list.appendChild(lb);
    }
    b.appendChild(list);
  }, buttons: [{ label: 'Stay here' }] });
}
function roman(n) { return ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] || String(n); }

// =================================================================== scene
// Two ways to draw the battle, behind one switch (ui.quality): '2d' paints DCArt's figures on #scene as it always
// has; the 3D levels keep #scene for the painted backdrop and the floor (rings, the boss glow, stand-ins for figures
// still being built), lay the WebGL figures (scene3d.js) over it and draw every 2D overlay (numbers, gold, bolts,
// banners) on #sceneFx above them, at the figures' projected positions.
const HERO_CLASS = 'Fighter', HERO_3D = 'Hero'; // the hero's 2D painting, the hero's 3D look
const PARTY = K.DEFS.party;
const PARTY_RACE = { fighter: 'dwarf', rogue: 'human', cleric: 'human', ranger: 'elf', wizard: 'elf', barbarian: 'orc', paladin: 'human', warlock: 'tiefling' };
const BOLT = { ranger: '#e8d5a8', wizard: '#8fd0ff', warlock: '#c98af0', cleric: '#ffe9a0' };
const cv = $('scene'), fxCv = $('sceneFx'), wrap = $('scenewrap');
const sc = {
  ctx: cv.getContext('2d'), fxCtx: fxCv.getContext('2d'), w: 0, h: 0, dpr: 1, t: 0, S: 100, heroX: 0, monX: 0, groundY: 0, needSize: true,
  fx: new D.Fx(64), mob: null, corpses: [], drops: [], bolts: [], rings: [], banner: null, later: [],
  heroLunge: 0, heroStrike: false, hurt: 0, flashA: 0, flashCol: '255,255,255', trans: 0, partyLunge: {}, monLunge: 0,
  budget: 6, pend: 0, pendCrit: false, deadT: 0, biome: 'dungeon', frames: 0, onScreen: true
};
function resetScene() {
  sc.mob = null; sc.corpses.length = 0; sc.drops.length = 0; sc.bolts.length = 0; sc.rings.length = 0; sc.banner = null; sc.later.length = 0;
  sc.fx = new D.Fx(Math.max(40, sc.S * 0.6)); sc.trans = 0; sc.pend = 0;
  if (s3) s3.setMonster(null);
}
function sizeScene() {
  sc.needSize = false;
  const w = wrap.clientWidth, hh = wrap.clientHeight;
  if (w < 2 || hh < 2) return;
  // full device resolution, but never more than ~2.4 megapixels of backing store (very large HiDPI windows)
  const k = Math.max(1, Math.min(DPR(), Math.sqrt(2.4e6 / (w * hh))));
  if (w === sc.w && hh === sc.h && k === sc.dpr) return;
  sc.w = w; sc.h = hh; sc.dpr = k;
  cv.width = Math.round(w * k); cv.height = Math.round(hh * k);
  fxCv.width = cv.width; fxCv.height = cv.height;
  sc.S = Math.round(Math.min(hh * 0.46, w * (w < 520 ? 0.34 : 0.29)));
  sc.heroX = Math.round(w * 0.39); sc.monX = Math.round(w * 0.73);
  sc.fx.unit = Math.max(40, sc.S * 0.6);
  if (sc.mob) sc.mob.size = 0;
}
if (window.ResizeObserver) new ResizeObserver(() => { sc.needSize = true; }).observe(wrap);
window.addEventListener('resize', () => { sc.needSize = true; });
// nothing is drawn while the scene is scrolled out of sight (phones: the panels sit under it)
if (window.IntersectionObserver) new IntersectionObserver((es) => { for (const e of es) sc.onScreen = e.isIntersecting; }).observe(wrap);
// a blow lands a moment after its event when a 3D figure has to swing first: the number, the flash and the
// sparks wait for it (presentation only - the simulation never waits)
function later(d, fn) {
  if (!(d > 0.004)) { fn(); return; }
  if (sc.later.length > 80) { const x = sc.later.shift(); try { x.fn(); } catch (e) { /* ignore */ } }
  sc.later.push({ at: sc.t + d, fn });
}

// ------------------------------------------------------------ the 3D scene
let s3 = null, s3Off = false, s3LostAt = 0, portraitGen = 1;
const s3Auto = { on: true, stepped: false, ema: 16, slowFor: 0 };
const s3on = () => !!s3 && !s3LostAt;
function want3d() { return ui.quality !== '2d' && !s3Off && !!S3M && S3M.available(); }
function syncMode() {
  if (want3d()) {
    if (!s3) {
      try { s3 = S3M.create({ under: cv, quality: ui.quality, heroClass: HERO_3D, onLost: s3Lost, onRestored: s3Restored }); } catch (e) { console.error(e); s3 = null; }
      if (!s3) { s3Off = true; toast('3D view unavailable', 'The scene is painted in 2D instead.', 'small'); }
      else { s3LostAt = 0; s3Sync(true); }
    } else if (s3.quality !== ui.quality) s3.setQuality(ui.quality);
  } else if (s3) {
    s3.dispose(); s3 = null; s3LostAt = 0;
    if (D3 && !pq.busy) { try { D3.dispose(); } catch (e) { /* ignore */ } } // 2D: let every GPU resource go
  }
  fxCv.hidden = !s3;
  if (!s3) { const c = sc.fxCtx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, fxCv.width, fxCv.height); }
  portraitGen++; pq.q.length = 0;
}
function s3Spec(m) { return { key: m.key, entry: m.entry, boss: m.boss, scale: m.scale, ring: m.ring }; }
function s3Sync(all) { // the scene's figures follow the game: party, region, monster
  if (!s3) return;
  s3.setParty(hiredIds().map(id => ({ id, cls: PARTY.find(p => p.id === id).cls })));
  s3.setBiome(sc.biome);
  // the core can raise (ascend, a long catch-up) or fell the hero without an event of its own: the figure follows the state
  if (!all && s3.downed !== (state.hero.dead > 0)) { if (state.hero.dead > 0) s3.heroDeath(); else s3.heroRevive(); }
  if (all) { s3.setMonster(sc.mob ? s3Spec(sc.mob) : null, false); if (state.hero.dead) s3.heroDeath(); }
}
function s3Lost() { // the GPU took the context back: paint in 2D meanwhile; give up on 3D if it does not come back
  s3LostAt = performance.now(); fxCv.hidden = true;
  setTimeout(() => { if (s3 && s3LostAt && performance.now() - s3LostAt >= 3900) { s3.dispose(); s3 = null; s3LostAt = 0; s3Off = true; toast('3D view lost', 'The graphics driver reset. Showing the 2D scene until the page is reloaded.', 'small'); } }, 4000);
}
function s3Restored() { // three.js uploads everything again by itself on the new context: just carry on
  if (!s3) return; s3LostAt = 0; if (s3on()) fxCv.hidden = false; s3Sync(true);
}
function preloadNext() { // the next depth's creature: its kit fetched and its template built before it is needed
  if (!s3 || !D3 || s3.busy()) return;
  const d = state.depth + 1, bi = V.biome(d), roster = ROSTERS[bi.key] || ROSTERS.dungeon, e = roster && roster[(d - 1) % 20];
  if (!e || preloadNext.last === e.nm) return; preloadNext.last = e.nm;
  const cz = S3M.QUALITY[ui.quality] ? S3M.QUALITY[ui.quality].monCoarse : 0;
  D3.preload([e]).then(() => D3.warm([e], cz ? { coarse: cz } : {})).catch(() => { /* a missing kit shows its stand-in */ });
}

function mobSize(m) {
  const base = sc.S * 1.08 * clamp(m.h, 0.5, 1.4) * (m.boss ? 1.32 : m.scale || 1);
  // the art reaches ~0.93 of its size above the feet: keep its head out from under the nameplate
  const plate = $('mobplate'), top = plate ? plate.offsetTop + plate.offsetHeight : 0;
  const room = sc.groundY > top + 40 ? (sc.groundY - top + 6) / (0.93 + (m.lift || 0)) : Infinity;
  return Math.round(Math.min(base, sc.h * 0.8, sc.w * 0.5, room));
}
function makeMob(mv, fresh) {
  const roster = ROSTERS[mv.biome] || ROSTERS.dungeon;
  const entry = (roster && roster[mv.index]) || { nm: mv.nm, undead: mv.undead };
  const info = D.monsterInfo(entry) || {};
  // an elite is a size larger and stands in a ring; a split copy is smaller
  const scale = mv.isElite ? 1.12 : mv.isCopy ? 0.8 : 0;
  return { entry, boss: mv.isBoss, depth: mv.depth, maxHp: mv.maxHp, nm: mv.nm, h: info.h || entry.h || 1, lift: info.lift || 0,
    elite: mv.isElite, copy: mv.isCopy, scale, ring: mv.isElite ? ELITE_RING : null, name: mv.name,
    key: mv.biome + ':' + mv.index + (mv.isBoss ? ':boss' : mv.isElite ? ':elite' : mv.isCopy ? ':copy' : ''),
    color: entry.color || '#c8c8c8', t: fresh ? 0 : 1, flash: 0, recoil: 0, size: 0, dying: 0, landAt: 0 };
}
function setMob(m, fresh) { sc.mob = m; if (s3) s3.setMonster(m ? s3Spec(m) : null, fresh); }
function killMob(live) {
  const m = sc.mob; if (!m) return;
  sc.mob = null;
  if (!live) { if (s3) s3.setMonster(null); return; }
  m.dying = 0.0001; sc.corpses.push(m);
  if (sc.corpses.length > 4) sc.corpses.shift();
}
function monPos(m) { // feet x/y and the body centre for effects
  if (s3on()) {
    const a = m === sc.mob ? s3.anchor('mon') : m.anchor;
    if (a) return { x: a.x, y: a.y, size: a.size, cx: a.cx, cy: a.cy, hw: a.hw || a.size * 0.35 };
  }
  const size = m.size || (m.size = mobSize(m));
  return { x: sc.monX, y: sc.groundY, size, cx: sc.monX, cy: sc.groundY - size * (0.42 + m.lift), hw: size * 0.36 };
}
// damage numbers rise to the right of the monster, in a few lanes, so they never hide it (kept inside the scene: on a
// narrow screen or beside a huge boss the last lane may touch its edge)
let sideLane = 0;
function sideFloat(p, txt, col, fs) {
  const tw = txt.length * fs * 0.62, lanes = 4, lane = sideLane++ % lanes;
  const x = Math.min(p.cx + p.hw + 8 + tw / 2 + rnd(0, 6), sc.w - 6 - tw / 2);
  const top = p.cy - p.size * 0.32, y = top + lane * Math.max(fs * 1.08, p.size * 0.16);
  sc.fx.float(x, y, txt, col, fs);
}
function heroPos() { // feet and height of the hero (2D: the painting's box)
  if (s3on()) { const a = s3.anchor('hero'); if (a) return { x: a.x, y: a.y, size: a.size / 0.9 }; }
  return { x: sc.heroX, y: sc.groundY, size: sc.S };
}
function spendFloat(important) {
  // 3D: a late-game party lands ~10 blows a second on one monster, so keep fewer numbers up at once (the skipped
  // damage is added to the next number shown, see hitLands)
  if (!important && s3on() && sc.fx.floats.length >= 6) return false;
  if (sc.budget >= 1) { sc.budget -= 1; return true; }
  return !!important && !ui.reduced && sc.fx.floats.length < 24;
}
function sceneHit(e) {
  const m = sc.mob, own = e.src === 'hero' || e.src === 'strike', col = BOLT[e.src];
  if (s3on()) {
    // the figure swings (unless it is mid-swing: then this blow rides on that one) and the number waits for it
    let d = s3.attack(own ? 'hero' : e.src);
    if (col && m && !ui.reduced) { const d0 = d; d += 0.14; later(d0, () => { if (sc.mob === m) bolt(e.src, col); }); }
    if (m) m.landAt = Math.max(m.landAt || 0, sc.t + d);
    later(d, () => hitLands(e, m));
    return;
  }
  if (own) { sc.heroLunge = 1; sc.heroStrike = e.src === 'strike'; }
  else { sc.partyLunge[e.src] = 1; if (col && m && !ui.reduced) bolt(e.src, col); }
  hitLands(e, m);
}
function bolt(src, col) {
  if (sc.bolts.length >= 16) return;
  const p = partyPos(src); if (p) sc.bolts.push({ x0: p.x + p.size * 0.2, y0: p.y - p.size * 0.5, col, t: 0 });
}
function hitLands(e, m) {
  if (!m) return;
  const small = sc.w < 520, own = e.src === 'hero' || e.src === 'strike';
  if (m === sc.mob) {
    m.flash = Math.max(m.flash, own ? 1 : 0.35); m.recoil = Math.max(m.recoil, own ? 1 : 0.4);
    if (s3on() && !ui.reduced && own) s3.hurt('mon', e.crit ? 0.6 : 0.32); // (the party's many small blows do not flash: it would never stop)
  }
  const p = monPos(m), important = e.src === 'strike' || (e.crit && e.src === 'hero');
  sc.pend += e.dmg; if (e.crit) sc.pendCrit = true;
  if (spendFloat(important)) {
    const crit = sc.pendCrit, dmg = sc.pend; sc.pend = 0; sc.pendCrit = false;
    const fs = (crit ? 26 : e.src === 'strike' ? 21 : 17) * (small ? 0.8 : 1);
    sideFloat(p, F(Math.round(dmg)) + (crit ? '!' : ''), crit ? '#ffd24a' : e.src === 'strike' ? '#ffb86b' : '#f3f3f3', fs);
    if (!ui.reduced) sc.fx.burst(p.cx + rnd(-0.1, 0.1) * p.size, p.cy, crit ? '#ffd24a' : m.color, crit ? 9 : 4, crit ? 2 : 1.3, sc.groundY);
  }
}
function sceneKill(e) {
  const m = sc.mob; if (!m) return;
  // in 3D the monster falls when the killing blow lands, not before
  const d = s3on() ? Math.max(0, (m.landAt || 0) - sc.t) : 0;
  if (s3on()) { m.anchor = s3.anchor('mon'); s3.killMonster(d, { boss: e.boss }); }
  killMob(true);
  later(d, () => {
    const p = monPos(m);
    if (!ui.reduced) sc.fx.burst(p.cx, p.cy, m.color, e.boss ? 36 : 12, e.boss ? 2.6 : 1.8, sc.groundY);
    sc.fx.float(p.cx, p.cy - p.size * 0.42, '+' + F(e.gold), '#ffd98a', (e.boss ? 24 : 16) * (sc.w < 520 ? 0.85 : 1));
    const n = ui.reduced ? 1 : e.boss ? 8 : 2 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) addDrop('gold', null, p);
    if (e.boss) addDrop('chest', null, p);
  });
}
function addDrop(kind, item, p) {
  if (sc.drops.length > 36) sc.drops.shift();
  const S = sc.S, sz = Math.min(p.size, S * 1.4);
  sc.drops.push({ kind, item, x: p.cx + rnd(-0.1, 0.1) * sz, y: p.cy, vx: rnd(-1.1, 0.5) * S, vy: -rnd(1.4, 2.6) * S,
    gy: sc.groundY + rnd(-0.02, 0.1) * S, landed: 0, hold: kind === 'gold' ? rnd(0.25, 0.5) : 0.9,
    size: Math.round(S * (kind === 'gold' ? 0.15 : kind === 'chest' ? 0.3 : 0.26)) });
}
function sceneLoot(e) {
  const p = sc.mob ? monPos(sc.mob) : sc.corpses.length ? monPos(sc.corpses[sc.corpses.length - 1]) : { cx: sc.monX, cy: sc.groundY - sc.S * 0.4, size: sc.S };
  const it = e.item || {};
  addDrop('item', { slot: it.s || it.slot, quality: it.q, name: it.n || it.name }, p);
  if (e.auto !== 'salvaged') sc.fx.float(p.cx, p.cy - Math.min(p.size, sc.S * 1.3) * 0.6, it.n || it.name || 'Loot', D.qualityColor(it.q || 0), sc.w < 520 ? 11 : 13);
}
function sceneHeroHurt(e) {
  const d = s3on() ? s3.attack('mon', e.kind) : 0;
  if (!s3on()) sc.monLunge = 1;
  later(d, () => {
    sc.hurt = 1;
    if (s3on() && !ui.reduced) s3.hurt('hero', e.kind === 'hit' ? 0.55 : 0.9);
    const hp = heroPos();
    if (spendFloat(false)) sc.fx.float(hp.x + rnd(-0.15, 0.15) * hp.size, hp.y - hp.size * rnd(0.7, 0.9), '\u2212' + F(Math.round(e.dmg)), e.kind === 'hit' ? '#ff7a85' : '#d9a8ff', (e.kind === 'hit' ? 15 : 19) * (sc.w < 520 ? 0.85 : 1));
  });
}
function banner(text, sub, col, dur) { sc.banner = { text, sub, col: col || '#ffd98a', t: 0, dur: dur || 1.6 }; }
function hiredIds() { const o = []; for (const p of PARTY) if (state.party[p.id] > 0) o.push(p.id); return o; }
let partyLayout = [];
function layoutParty() {
  const ids = hiredIds(), S = sc.S, n = ids.length, ps = Math.round(S * 0.84);
  const first = sc.heroX - S * 0.4, room = first - ps * 0.22;
  const step = n > 1 ? Math.min(S * 0.3, room / (n - 1)) : 0;
  partyLayout = ids.map((id, i) => ({ id, x: Math.round(first - i * step), y: Math.round(sc.groundY + (i % 2 ? S * 0.045 : -S * 0.06)), size: ps, row: i % 2, cls: PARTY.find(p => p.id === id).cls }));
}
function partyPos(id) {
  if (s3on()) { const a = s3.anchor(id); if (a) return { id, x: a.x, y: a.y, size: a.size / 0.9 }; }
  return partyLayout.find(p => p.id === id) || null;
}

function fig(ctx, draw, x, feetY, size, o) { // squash only ever uses area-preserving scales, so art.js's sprite cache keeps hitting
  ctx.save();
  ctx.translate(Math.round(x + (o.dx || 0)), Math.round(feetY + (o.dy || 0)));
  if (o.rot) ctx.rotate(o.rot);
  if (o.sq && o.sq !== 1) ctx.scale(o.sq, 1 / o.sq);
  draw(0, -Math.round(size * 0.43), size);
  ctx.restore();
}
function shadow(ctx, x, y, rx, a) {
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#000';
  ctx.beginPath(); ctx.ellipse(x, y, rx, rx * 0.22, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
const easeOut = (p) => 1 - (1 - p) * (1 - p);

function updateScene(dt) {
  sc.t += dt;
  const dec = (v, rate) => Math.max(0, v - dt * rate);
  sc.heroLunge = dec(sc.heroLunge, 5); sc.hurt = dec(sc.hurt, 4); sc.monLunge = dec(sc.monLunge, 4.5);
  sc.flashA = dec(sc.flashA, 1.1); sc.trans = dec(sc.trans, 1.5);
  for (const k in sc.partyLunge) { sc.partyLunge[k] = dec(sc.partyLunge[k], 5); }
  sc.budget = Math.min(ui.reduced ? 2 : 5, sc.budget + dt * (ui.reduced ? 2.5 : 9));
  if (sc.later.length) { // blows that have landed
    const due = []; for (let i = sc.later.length - 1; i >= 0; i--) if (sc.later[i].at <= sc.t) due.push(sc.later.splice(i, 1)[0]);
    for (let i = due.length - 1; i >= 0; i--) due[i].fn();
  }
  const m = sc.mob;
  if (m) { m.t = Math.min(1, m.t + dt * 4); m.flash = dec(m.flash, 10); m.recoil = dec(m.recoil, 7); }
  for (let i = sc.corpses.length - 1; i >= 0; i--) { const c = sc.corpses[i]; c.dying += dt * 2.3; c.flash = dec(c.flash, 8); if (c.dying >= 1) sc.corpses.splice(i, 1); }
  for (let i = sc.drops.length - 1; i >= 0; i--) {
    const d = sc.drops[i];
    if (!d.landed) { d.vy += sc.S * 9 * dt; d.x += d.vx * dt; d.y += d.vy * dt; if (d.y >= d.gy && d.vy > 0) { d.y = d.gy; d.landed = 0.0001; d.x0 = d.x; d.y0 = d.y; } }
    else { d.landed += dt; if (d.landed > d.hold + 0.4) sc.drops.splice(i, 1); }
  }
  for (let i = sc.bolts.length - 1; i >= 0; i--) { sc.bolts[i].t += dt * 7; if (sc.bolts[i].t >= 1) sc.bolts.splice(i, 1); }
  for (let i = sc.rings.length - 1; i >= 0; i--) { sc.rings[i].t += dt / sc.rings[i].dur; if (sc.rings[i].t >= 1) sc.rings.splice(i, 1); }
  if (sc.banner) { sc.banner.t += dt; if (sc.banner.t >= sc.banner.dur) sc.banner = null; }
  sc.deadT = state.hero.dead ? Math.min(1, sc.deadT + dt * 4) : Math.max(0, sc.deadT - dt * 4);
  sc.fx.update(dt);
}

function drawScene(dt) {
  if (sc.needSize) sizeScene();
  const ctx = sc.ctx, w = sc.w, hh = sc.h; if (!w) return;
  const S = sc.S, t = sc.t, calm = ui.reduced, three = s3on();
  ctx.setTransform(sc.dpr, 0, 0, sc.dpr, 0, 0);
  // (under the region's opaque 3D place the painting does not show: it is painted once for its layout - where the floor is - and
  // that is kept while the region and the size stay)
  const bk = sc.biome + '|' + w + '|' + hh;
  const info = three && s3.opaque && sc.bdInfo && sc.bdKey === bk ? sc.bdInfo : D.drawBackdrop(ctx, w, hh, sc.biome, calm ? undefined : t);
  sc.bdInfo = info; sc.bdKey = bk;
  sc.groundY = Math.round(info.groundY);
  const gy = sc.groundY;
  if (three) { drawScene3d(dt, info); return; }
  layoutParty();
  ctx.save();
  if (!calm && sc.hurt > 0.3) ctx.translate(Math.round(rnd(-1, 1) * sc.hurt * 4), Math.round(rnd(-1, 1) * sc.hurt * 3));
  const walk = calm ? 0 : sc.trans * sc.trans * S * 0.5; // the party strides in after a depth change

  // ---- party (back row first), then the hero
  const order = partyLayout.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  for (const p of order) {
    const l = sc.partyLunge[p.id] || 0, k = Math.sin(Math.PI * (1 - l));
    const bob = calm ? 0 : Math.sin(t * 2.1 + p.x * 0.05) * 1.2;
    shadow(ctx, p.x - walk, p.y + 2, p.size * 0.22, 0.4);
    fig(ctx, (x, y, s) => D.drawHero(ctx, p.cls, x, y, s, { race: PARTY_RACE[p.id] }), p.x - walk, p.y, p.size,
      { dx: l > 0 ? k * S * 0.09 : 0, dy: (l > 0 ? -k * S * 0.05 : 0) + bob });
  }
  const dead = sc.deadT, hl = sc.heroLunge, hk = hl > 0 ? Math.sin(Math.PI * (1 - hl)) : 0;
  shadow(ctx, sc.heroX - walk, gy + 3, S * 0.27, 0.5);
  fig(ctx, (x, y, s) => D.drawHero(ctx, HERO_CLASS, x, y, s, { flash: calm ? 0 : sc.hurt * 0.3, alpha: 1 - dead * 0.35 }), sc.heroX - walk, gy + S * 0.02, S, {
    dx: hk * S * (sc.heroStrike ? 0.26 : 0.17) - sc.hurt * S * 0.04, dy: (calm || dead ? 0 : Math.sin(t * 2.3) * 1.4) - hk * S * 0.03 + dead * S * 0.02,
    rot: -dead * Math.PI * 0.47, sq: hl > 0 ? 1 + hk * 0.05 : 1 });

  // ---- monster
  const drawMob = (m, dying) => {
    const p = monPos(m), size = p.size;
    const inP = easeOut(m.t), alpha = dying ? Math.max(0, 1 - dying) : inP;
    const lunge = dying ? 0 : Math.sin(Math.PI * (1 - sc.monLunge)) * (sc.monLunge > 0 ? 1 : 0);
    if (m.boss && !dying) bossGlow(ctx, p.x, gy, size);
    if (m.ring && !dying) eliteRing(ctx, p.x, gy, size, m.ring);
    shadow(ctx, p.x, gy + 3, size * 0.3 * (dying ? 1 + dying * 0.3 : 1), 0.5 * alpha * (m.lift ? 0.6 : 1));
    const hover = m.lift && !calm ? Math.sin(t * 1.7) * size * 0.015 : 0;
    fig(ctx, (x, y, s) => D.drawMonster(ctx, m.entry, x, y, s, { alpha, flash: calm ? 0 : m.flash * 0.45 }), p.x, gy - m.lift * size, size, {
      dx: (1 - inP) * S * 0.45 + m.recoil * S * 0.035 - lunge * S * 0.2, dy: hover + (dying ? dying * size * 0.05 : (calm ? 0 : Math.sin(t * 1.9 + 1) * 1.2)),
      sq: dying ? 1 + dying * 0.28 : 1 });
  };
  for (const c of sc.corpses) drawMob(c, c.dying);
  if (sc.mob) drawMob(sc.mob, 0);
  drawBolts(ctx);
  drawDrops(ctx);
  drawRings(ctx);
  sc.fx.draw(ctx);
  ctx.restore();
  drawScreen(ctx);
  sc.frames++;
}
const ELITE_RING = '#5ab8ff';
function eliteRing(ctx, x, gy, size, col) { // a bright ring on the floor marks an elite
  const r = size * 0.46, a = 0.8 + (ui.reduced ? 0 : Math.sin(sc.t * 2.2) * 0.15);
  ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 10; ctx.lineWidth = Math.max(2, size * 0.025);
  ctx.beginPath(); ctx.ellipse(x, gy, r, r * 0.3, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
}
function bossGlow(ctx, x, gy, size) { // a smouldering floor glow marks the boss
  const g = ctx.createRadialGradient(x, gy, 2, x, gy, size * 0.62);
  g.addColorStop(0, 'rgba(255,90,60,' + (0.34 + (ui.reduced ? 0 : Math.sin(sc.t * 3) * 0.08)) + ')'); g.addColorStop(1, 'rgba(255,60,40,0)');
  ctx.save(); ctx.translate(x, gy); ctx.scale(1, 0.3); ctx.translate(-x, -gy); ctx.fillStyle = g; ctx.fillRect(x - size, gy - size, size * 2, size * 2); ctx.restore();
}
function drawBolts(ctx) { // bolts from the casters and the ranger
  if (!sc.bolts.length) return;
  const S = sc.S, mp = sc.mob ? monPos(sc.mob) : null, tx = mp ? mp.cx : sc.monX, ty = mp ? mp.cy : sc.groundY - S * 0.45;
  ctx.save(); ctx.lineCap = 'round';
  for (const b of sc.bolts) {
    const a = Math.max(0, b.t - 0.1), z = b.t, r = Math.max(2, S * 0.022);
    const x = lerp(b.x0, tx, z), y = lerp(b.y0, ty, z) - Math.sin(Math.PI * z) * S * 0.08;
    ctx.strokeStyle = b.col; ctx.globalAlpha = 0.45; ctx.lineWidth = r;
    ctx.beginPath(); ctx.moveTo(lerp(b.x0, tx, a), lerp(b.y0, ty, a) - Math.sin(Math.PI * a) * S * 0.08); ctx.lineTo(x, y); ctx.stroke();
    ctx.globalAlpha = 0.95; ctx.fillStyle = b.col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
function drawDrops(ctx) { // gold, chests and loot on the floor
  const S = sc.S, gy = sc.groundY, hp = heroPos();
  for (const d of sc.drops) {
    let x = d.x, y = d.y, a = 1;
    if (d.landed > d.hold) { const p = clamp((d.landed - d.hold) / 0.4, 0, 1), e = p * p; x = lerp(d.x0, hp.x, e); y = lerp(d.y0, gy - S * 0.45, e); a = 1 - e; }
    const cy = Math.round(y - d.size * 0.5), o = { alpha: a, align: 'bottom' };
    if (d.kind === 'gold') D.drawObject(ctx, 'gold', Math.round(x), cy, d.size, o);
    else if (d.kind === 'chest') D.drawObject(ctx, 'chest-gold', Math.round(x), cy, d.size, o);
    else D.drawItem(ctx, d.item, Math.round(x), cy, d.size, o);
  }
}
function drawRings(ctx) { // rings on the floor (level up, ascend)
  for (const r of sc.rings) {
    if (r.t <= 0) continue; // staggered rings wait their turn
    const hp = r.hero ? heroPos() : null, x = hp ? hp.x : r.x, y = hp ? hp.y : r.y, rr = hp ? hp.size * r.k : r.r;
    ctx.save(); ctx.globalAlpha = (1 - r.t) * 0.9; ctx.strokeStyle = r.col; ctx.lineWidth = Math.max(1.5, sc.S * 0.03 * (1 - r.t));
    ctx.beginPath(); ctx.ellipse(x, y, rr * easeOut(r.t), rr * easeOut(r.t) * 0.34, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
}
function heroRing(k, delay, dur, col) { sc.rings.push({ hero: true, k, t: -delay, dur, col }); }
function drawScreen(ctx) { // screen-space overlays
  const w = sc.w, hh = sc.h, t = sc.t, calm = ui.reduced, dead = sc.deadT;
  if (sc.mob && sc.mob.boss) { // closing dark-red edges while a boss stands
    const g = ctx.createRadialGradient(w / 2, hh / 2, Math.min(w, hh) * 0.45, w / 2, hh / 2, Math.hypot(w, hh) * 0.62);
    g.addColorStop(0, 'rgba(120,10,20,0)'); g.addColorStop(1, 'rgba(120,10,20,' + (0.3 + (calm ? 0 : Math.sin(t * 2.4) * 0.07)) + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, hh);
  }
  if (sc.hurt > 0 && !calm) { ctx.fillStyle = 'rgba(190,20,30,' + (sc.hurt * 0.13).toFixed(3) + ')'; ctx.fillRect(0, 0, w, hh); }
  if (sc.trans > 0 && !calm) { ctx.fillStyle = 'rgba(0,0,0,' + (Math.pow(sc.trans, 1.6) * 0.9).toFixed(3) + ')'; ctx.fillRect(0, 0, w, hh); }
  if (sc.flashA > 0 && !calm) { ctx.fillStyle = 'rgba(' + sc.flashCol + ',' + (sc.flashA * sc.flashA * 0.8).toFixed(3) + ')'; ctx.fillRect(0, 0, w, hh); }
  if (dead > 0) {
    ctx.fillStyle = 'rgba(8,4,6,' + (dead * 0.5).toFixed(3) + ')'; ctx.fillRect(0, 0, w, hh);
    sceneText(ctx, 'Fallen', 'Rising again in ' + Math.max(0, state.hero.dead ? V.hero(state).reviveIn : 0).toFixed(1) + 's', '#ffb3bd', dead, hh * 0.5);
  } else if (sc.banner) {
    const b = sc.banner, a = Math.min(1, b.t * 5, (b.dur - b.t) * 2.5);
    sceneText(ctx, b.text, b.sub, b.col, a, hh * 0.47);
  }
}
function drawScene3d(dt, info) {
  // the backdrop is on #scene already; the floor's own marks go there too, under the figures
  const ctx = sc.ctx, w = sc.w, hh = sc.h, calm = ui.reduced, plate = R.mobplate;
  const pb = plate && !plate.hidden ? plate.offsetTop + plate.offsetHeight : 0;
  s3.layout({ w, h: hh, groundY: sc.groundY, horizon: info.horizon, plateBottom: pb });
  if (!calm && sc.hurt > 0.3) s3.shake(sc.hurt * 3);
  // while the 3D place covers the backdrop its floor carries the rings itself, under the figures
  if (s3.floorRings) s3.floorRings(s3.opaque && sc.rings.length ? sc.rings.filter(r => r.t > 0).map(r => ({ k: r.k * easeOut(r.t), a: (1 - r.t) * 0.9, w: 1 - r.t, col: r.col })) : []);
  const drawn = s3.frame(dt, true);
  if (!drawn) return;
  const ha = s3.anchor('hero'), ma = s3.anchor('mon');
  if (ha) sc.heroX = ha.x; if (ma) sc.monX = ma.x;
  const f = sc.fxCtx;
  f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, fxCv.width, fxCv.height);
  f.setTransform(sc.dpr, 0, 0, sc.dpr, 0, 0);
  // the floor's marks go on the backdrop, under the figures - or, while the 3D place covers it, on its floor (the boss's glow
  // and the rings are then the scene's own); a stand-in painting goes over the place
  const under = s3.opaque ? f : ctx;
  if (!s3.opaque && sc.mob && sc.mob.boss && ma) bossGlow(ctx, ma.x, ma.y, Math.max(ma.size, sc.S * 0.8));
  if (!s3.opaque && sc.mob && sc.mob.ring && ma) eliteRing(ctx, ma.x, ma.y, Math.max(ma.size, sc.S * 0.7), sc.mob.ring);
  if (!s3.opaque || !s3.floorRings) drawRings(under);
  // figures still being built: their 2D painting stands in, on the floor where the figure will appear
  for (const p of s3.pending()) {
    const box = p.size * 1.12;
    if (p.who === 'mon') { if (sc.mob) fig(under, (x, y, s) => D.drawMonster(under, sc.mob.entry, x, y, s, { alpha: 0.9 }), p.x, p.y, box, {}); }
    else if (p.who === 'hero') fig(under, (x, y, s) => D.drawHero(under, HERO_CLASS, x, y, s, { alpha: 0.9 }), p.x, p.y, box, {});
    else { const d = PARTY.find(q => q.id === p.who); if (d) fig(under, (x, y, s) => D.drawHero(under, d.cls, x, y, s, { race: PARTY_RACE[p.who], alpha: 0.9 }), p.x, p.y, box, {}); }
  }
  // everything that floats goes over the figures
  f.save();
  if (!calm && sc.hurt > 0.3) f.translate(Math.round(rnd(-1, 1) * sc.hurt * 3), Math.round(rnd(-1, 1) * sc.hurt * 2));
  drawBolts(f); drawDrops(f); sc.fx.draw(f);
  f.restore();
  drawScreen(f);
  sc.frames++;
}
function sceneText(ctx, text, sub, col, a, y) {
  const w = sc.w, fs = Math.round(clamp(w * 0.052, 19, 40));
  ctx.save(); ctx.globalAlpha = clamp(a, 0, 1); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = "700 " + fs + "px Cinzel, Georgia, 'Times New Roman', serif";
  ctx.lineWidth = Math.max(3, fs * 0.16); ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineJoin = 'round';
  let tw = ctx.measureText(text).width; if (tw > w - 24) { ctx.font = "700 " + Math.floor(fs * (w - 24) / tw) + "px Cinzel, Georgia, 'Times New Roman', serif"; }
  ctx.strokeText(text, w / 2, y); ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 18; ctx.fillText(text, w / 2, y); ctx.shadowBlur = 0;
  if (sub) {
    ctx.font = "600 " + Math.round(clamp(fs * 0.36, 11, 14)) + "px 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace";
    ctx.lineWidth = 3; ctx.strokeText(sub, w / 2, y + fs * 0.86, w - 16); ctx.fillStyle = '#e8dcc0'; ctx.fillText(sub, w / 2, y + fs * 0.86, w - 16);
  }
  ctx.restore();
}

// ============================================================= core events
let lastKillLog = 0, lastEliteLog = 0, packNoteAt = 0;
function onEvent(e, live) {
  switch (e.t) {
    case 'hit':
      if (live) { sceneHit(e); if (e.src === 'strike') sfx(e.crit ? 'crit' : 'hit', 0.07); else if (e.crit && e.src === 'hero') sfx('crit', 0.5); else if (e.src === 'hero') sfx('hit', 0.45); }
      break;
    case 'miss':
      if (live && sc.mob && spendFloat(false)) { const p = monPos(sc.mob); sideFloat(p, 'miss', '#ffffff', 13); }
      if (live && e.src === 'strike') sfx('miss', 0.1);
      break;
    case 'heroHurt':
      if (live) { sceneHeroHurt(e); sfx('playerHurt', 0.7); }
      break;
    case 'spawn': // the scene picks the new monster up from the view
      if (e.elite && performance.now() - lastEliteLog > 4000) { lastEliteLog = performance.now(); log('An elite steps up: ' + e.nm + '.', 'magic'); }
      break;
    case 'split': log(cap1(e.nm) + ' splits: ' + e.n + ' lesser copies follow.', 'magic'); break;
    case 'flee': log(cap1(e.nm) + ' slips away before it can be slain.', 'hit'); break;
    case 'shieldBreak':
      if (live && sc.mob) { const p = monPos(sc.mob); sc.fx.float(p.cx, p.cy - p.size * 0.5, 'Shield broken', '#9fd8ff', sc.w < 520 ? 13 : 16); sfx('crit', 0.5); }
      break;
    case 'potion': log((e.auto ? 'Auto-drank ' : 'Drank ') + e.name + '.', 'good'); if (live && !e.auto) sfx('potion', 0.3); break;
    case 'buffEnd': {
      const st = state.potions[e.id] || 0, out = state.autoDrink[e.id] && st === 0;
      log(e.name + ' wears off' + (out ? ': none left to drink.' : '.'), out ? 'hit' : '');
      if (out) toast(e.name + ' ran out', 'Brew more in the Workshop (Trades panel).', 'small');
      break;
    }
    case 'craft': log('Crafted ' + (e.n > 1 ? e.n + ' \u00d7 ' : '') + e.name + '.', 'loot'); break;
    case 'kill':
      if (live) { sceneKill(e); sfx(e.boss ? 'vault' : 'monsterDie', 0.35); if (!e.boss) sfx('gold', 0.9); } else killMob(false);
      if (e.elite) log('Slew the elite ' + e.nm + '  +' + F(e.gold) + ' gold', 'loot');
      else if (!e.boss && !e.copy && performance.now() - lastKillLog > 1800) { lastKillLog = performance.now(); log('Slew ' + e.nm + '  +' + F(e.gold) + ' gold'); }
      break;
    case 'bossStart':
      log('A boss bars the way: ' + e.nm + '. ' + Math.round(e.time) + ' seconds to bring it down.', 'hit');
      if (live) { banner(e.nm, 'Boss of depth ' + e.depth, '#ff9a7a', 2); sfx('spell', 1); }
      break;
    case 'bossKill':
      log('Boss slain: ' + e.nm + '. The stairs to depth ' + (e.depth + 1) + ' are open.', 'new');
      toast('Boss slain', e.nm); if (live) { sc.flashCol = '255,220,150'; sc.flashA = 0.6; }
      break;
    case 'bossFail':
      log('The boss of depth ' + e.depth + ' outlasted the party. Driven back a floor.', 'hit');
      toast('The boss endures', 'Out of time on depth ' + e.depth + '. Grow stronger and return.', 'bad'); sfx('error', 1);
      break;
    case 'depth': {
      const bi = V.biome(e.depth), was = e.from ? V.biome(e.from) : null;
      sc.banner = null;
      if (live) { sc.trans = 1; sfx('stairs', 0.6); if (s3on()) s3.walkIn(); }
      if (!was || was.key !== bi.key || was.cycle !== bi.cycle) { log('Entering ' + bi.name + ' (depth ' + e.depth + '). ' + bi.desc, 'new'); if (live) banner(bi.name, 'Depth ' + e.depth, '#ffd98a', 2); }
      else if (live && (e.from == null || Math.abs(e.depth - e.from) >= 1)) { log((e.from != null && e.depth < e.from ? 'Climbed to depth ' : 'Descended to depth ') + e.depth + '.'); }
      break;
    }
    case 'loot': {
      const it = e.item || {};
      if (e.auto !== 'salvaged') log('Found ' + (it.n || 'an item') + (e.auto === 'equipped' ? ' (equipped)' : ''), 'loot', D.qualityColor(it.q || 0));
      else if (!((it.q || 0) < state.auto.salvage) && Date.now() - packNoteAt > 60000) { packNoteAt = Date.now(); log('The pack is full: new finds are salvaged on the spot.', 'hit'); toast('The pack is full', 'New finds are being salvaged. Make room on the Gear panel.', 'small'); }
      if (live) { sceneLoot(e); if (e.auto !== 'salvaged') sfx('loot', 0.5); }
      dirtyGear = true;
      break;
    }
    case 'levelUp':
      log('The hero reaches level ' + e.level + '.', 'good');
      if (live) {
        const hp = heroPos();
        sfx('levelUp', 1.2); heroRing(0.9, 0, 0.7, '#ffd98a');
        if (!ui.reduced) sc.fx.burst(hp.x, hp.y - hp.size * 0.5, '#ffd98a', 18, 2.2);
        sc.fx.float(hp.x, hp.y - hp.size * 1.02, 'LEVEL ' + e.level, '#ffd98a', sc.w < 520 ? 15 : 19);
        if (s3on()) s3.cheer();
      }
      break;
    case 'tradeLevel': {
      const def = K.DEFS.trades.find(t => t.id === e.trade);
      log((def ? def.name : cap1(e.trade)) + ' reaches level ' + e.level + '.', 'loot');
      if (e.level % 10 === 0) toast((def ? def.name : 'Trade') + ' ' + e.level, 'Milestone: the bonus grows by a tenth.', 'small');
      break;
    }
    case 'achievement': {
      const def = K.DEFS.achievements.find(a => a.id === e.id);
      log('Achievement: ' + e.name + (def ? ' (' + def.bonusText + ')' : ''), 'magic');
      toast('Achievement: ' + e.name, def ? def.bonusText : null); sfx('achievement', 0.8);
      break;
    }
    case 'death':
      log('The hero falls on depth ' + e.depth + '. Auto-descend is switched off.', 'hit');
      toast('The hero has fallen', 'Carried back a floor to recover. Auto-descend is off.', 'bad'); sfx('death', 1);
      if (s3) s3.heroDeath();
      break;
    case 'revive': log('The hero rises again.', 'good'); if (s3) s3.heroRevive(); break;
    case 'ascend':
      resetScene(); sc.flashCol = '200,170,255'; sc.flashA = 1; banner('Ascended', '+' + F(e.runes) + ' rune' + (e.runes === 1 ? '' : 's') + ' from depth ' + e.depth, '#e6d8ff', 3);
      for (let i = 0; i < 3; i++) heroRing(1 + i * 0.6, i * 0.15, 1, '#c9b3f5');
      if (s3on()) { const was = s3.downed; s3.walkIn(); s3Sync(); if (!was) s3.cheer(); } // (a fallen hero is raised by s3Sync: ascending sends no 'revive' event)
      log('Ascended from depth ' + e.depth + ' with ' + F(e.runes) + ' rune' + (e.runes === 1 ? '' : 's') + '. The descent begins anew.', 'magic');
      toast('Ascended', '+' + F(e.runes) + ' rune' + (e.runes === 1 ? '' : 's'), 'rune', 4200); sfx('vault'); sel = null; dirtyGear = true;
      break;
    case 'catchup': {
      const bits = [];
      if (e.gold > 0) bits.push('+' + F(e.gold) + ' gold');
      if (e.kills > 0) bits.push(F(e.kills) + ' kills');
      if (e.depthGained > 0) bits.push('depth ' + e.depthTo);
      const mg = e.mats ? Object.keys(e.mats).reduce((a, k) => a + e.mats[k], 0) : 0;
      if (mg >= 1) bits.push('+' + F(Math.floor(mg)) + ' materials');
      toast('Caught up ' + FT(e.seconds || e.requested || 0), bits.join(' \u00b7 ') || null, 'small');
      resetScene(); dirtyGear = true;
      break;
    }
  }
}

// ============================================================== portraits
// With a 3D scene the creature and hero pictures (party cards, the hero bar, the gear doll, the bestiary, the boss
// plate) are DC3D.portrait bitmaps; in 2D they are DCArt's paintings. 3D pictures are asked for one at a time (each
// builds its figure first, in the same queue as the scene's figures), never while the scene's hero or monster is
// still being built, and are dropped when their canvas has left the page or scrolled out of view. Until a picture
// comes its canvas keeps the plain card background. portraitGen changes with the scene mode: every user redraws.
const pq = { q: [], busy: false };
function portraits3d() { return !!s3 && !s3LostAt && !!D3; }
function portrait(cvs, w, hh, what, o) {
  o = o || {};
  for (let i = pq.q.length - 1; i >= 0; i--) if (pq.q[i].cvs === cvs) pq.q.splice(i, 1);
  const c = hidpi(cvs, w, hh);
  if (!portraits3d()) { if (o.draw2d) o.draw2d(c); if (o.post) o.post(c, w, hh); return; }
  const job = { cvs, w, hh, what, o, gen: portraitGen };
  if (o.front) pq.q.unshift(job); else pq.q.push(job);
}
function pumpPortraits() {
  while (!pq.busy && pq.q.length && portraits3d() && !s3.busy()) {
    const job = pq.q.shift();
    if (job.gen !== portraitGen || !job.cvs.isConnected || (job.o.alive && !job.o.alive())) { if (job.o.skipped) job.o.skipped(); continue; }
    pq.busy = true;
    const k = Math.min(2, DPR()), Q = S3M.QUALITY[ui.quality] || {}, cz = job.what && job.what.hero ? Q.heroCoarse : Q.monCoarse;
    const opts = cz ? { coarse: cz } : {};
    // a bust: the whole figure framed in a frame twice as tall, its top square shown
    const pw = Math.round(job.w * k), ph = Math.round(job.hh * k * (job.o.bust ? 2.1 : 1));
    D3.portrait(job.what, [pw, ph], opts).then((pic) => {
      pq.busy = false;
      if (job.gen !== portraitGen || !pic || !job.cvs.isConnected) return;
      const c = hidpi(job.cvs, job.w, job.hh);
      if (job.o.bust) c.drawImage(pic, 0, 0, pw, Math.round(pw * job.hh / job.w), 0, 0, job.w, job.hh); else c.drawImage(pic, 0, 0, job.w, job.hh);
      if (job.o.post) job.o.post(c, job.w, job.hh);
    }, () => { pq.busy = false; });
  }
}
function silhouette(c, w, hh) { c.save(); c.globalCompositeOperation = 'source-in'; c.fillStyle = 'rgba(6,8,11,0.88)'; c.fillRect(0, 0, w, hh); c.restore(); }
let emblemGen = 0;
function drawEmblem() { emblemGen = portraitGen; portrait($('heroEmblem'), 38, 38, { hero: HERO_3D }, { bust: true, front: true, draw2d: (c) => D.drawHero(c, HERO_CLASS, 19, 38, 76) }); }

// ============================================================ static chrome
icon($('btnUp'), 'up'); icon($('btnDown'), 'down'); icon($('btnSettings'), 'gear');
(function () { const c = hidpi($('icoGold'), 18, 18); D.drawObject(c, 'gold', 9, 9, 18); })();
const R = {}; ['cGold', 'cShards', 'cRunes', 'chipRunes', 'cDps', 'cGps', 'dDepth', 'dBiome', 'dDesc', 'dKills', 'dKillsK', 'dKillBar', 'dBoss', 'btnAuto', 'btnUp', 'btnDown', 'btnDepth',
  'mobplate', 'mpPic', 'mpTag', 'mpName', 'mpLv', 'mpHpBar', 'mpShBar', 'mpHp', 'mpTimer', 'mpTimerBar', 'mpTimerTxt', 'mpAbil', 'hint', 'dHaz', 'hBuffs', 'hLv', 'hHpBar', 'hHp', 'hXpBar', 'hXp', 'btnStrike', 'btnMute', 'btnSettings', 'tabs', 'panels']
  .forEach((id) => { R[id] = $(id); });

function setMuted(m) { ui.muted = !!m; applyAudio(); updMute(); if (!ui.muted) sfx('hit'); }
function updMute() { icon(R.btnMute, ui.muted ? 'muted' : 'sound'); AT(R.btnMute, 'aria-pressed', ui.muted); AT(R.btnMute, 'aria-label', ui.muted ? 'Unmute sound' : 'Mute sound'); AT(R.btnMute, 'title', ui.muted ? 'Sound is off (M)' : 'Sound is on (M)'); }
R.btnMute.addEventListener('click', () => { setMuted(!ui.muted); saveNow(); });
R.btnSettings.addEventListener('click', settingsDialog);
R.btnDepth.addEventListener('click', travelDialog);
function stairs(dir) {
  const ok = dir > 0 ? A.descend(state) : A.ascendStairs(state);
  if (ok) sfx('stairs', 0.2); else sfx('error', 0.4);
  return ok;
}
R.btnUp.addEventListener('click', () => stairs(-1));
R.btnDown.addEventListener('click', () => stairs(1));
R.btnAuto.addEventListener('click', () => { A.toggleAuto(state, 'descend'); slowUpdate(); });
function strike() { A.strike(state); }
R.btnStrike.addEventListener('click', strike);
cv.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); strike(); });
// the battle alone, full screen (hidden where the browser cannot do it for an element, e.g. Safari on iPhone)
const fsBtn = $('btnFull');
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
const fsCan = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) && !!(wrap.requestFullscreen || wrap.webkitRequestFullscreen);
function fsSync() {
  const on = fsEl() === wrap; icon(fsBtn, on ? 'shrink' : 'expand');
  AT(fsBtn, 'aria-label', on ? 'Leave full screen' : 'Full screen'); fsBtn.title = on ? 'Leave full screen (F)' : 'Full screen (F)';
  sc.needSize = true;
}
function toggleFull() {
  if (!fsCan) return;
  try {
    if (fsEl()) { const p = (document.exitFullscreen || document.webkitExitFullscreen).call(document); if (p && p.catch) p.catch(() => {}); }
    else { const p = (wrap.requestFullscreen || wrap.webkitRequestFullscreen).call(wrap, { navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}); }
  } catch (e) { /* refused: nothing to do */ }
}
SHOW(fsBtn, fsCan); fsSync();
fsBtn.addEventListener('click', toggleFull);
document.addEventListener('fullscreenchange', fsSync); document.addEventListener('webkitfullscreenchange', fsSync);

// ---------------------------------------------------------------- HUD parts
let heroView = null, abilKey = null;
function fastHud() {
  const mv = V.monster(state), m = sc.mob;
  // keep the scene's monster in step with the simulation (covers travel, catch-up and outside ticks)
  if (mv.alive) { if (!m || m.depth !== mv.depth || m.boss !== mv.isBoss || m.maxHp !== mv.maxHp || m.nm !== mv.nm || m.name !== mv.name) { setMob(makeMob(mv, true), true); } }
  else if (m) killMob(false);
  const bk = V.biome(mv.depth).key; if (ROSTERS[bk] && sc.biome !== bk) { sc.biome = bk; if (s3) s3.setBiome(bk); }
  if (s3) s3.setEnraged(mv.alive && ((mv.isBoss && mv.bossTimeLeft < mv.bossTime * 0.25) || mv.enraged));
  if (mv.isBoss && sc.mob) { // the boss's picture on its plate
    const pk = sc.mob.key + '|' + portraitGen, e = sc.mob.entry;
    if (R.mpPic.__k !== pk) { R.mpPic.__k = pk; portrait(R.mpPic, 46, 46, e, { front: true, draw2d: (c) => D.drawMonster(c, e, 23, 23, 44) }); }
  }
  T(R.mpName, mv.name); T(R.mpLv, 'Lv ' + mv.lvl + (mv.undead ? ' \u00b7 undead' : ''));
  C(R.mobplate, 'boss', mv.isBoss); C(R.mobplate, 'elite', mv.isElite); C(R.mobplate, 'copy', mv.isCopy); C(R.mobplate, 'dim', !mv.alive);
  T(R.mpTag, mv.isBoss ? 'Boss' : 'Elite');
  // the shield is a second segment after the health: the bar spans health and shield together while a shield stands
  const sh = mv.alive ? mv.shield || 0 : 0, span = Math.max(mv.maxHp, (mv.alive ? mv.hp : 0) + sh);
  W(R.mpHpBar, mv.alive ? mv.hp / span : 0);
  if (sh > 0) { R.mpShBar.style.left = (mv.hp / span * 100).toFixed(1) + '%'; } W(R.mpShBar, sh / span); SHOW(R.mpShBar, sh > 0);
  T(R.mpHp, mv.alive ? F(Math.ceil(mv.hp)) + ' / ' + F(mv.maxHp) + (sh > 0 ? ' + ' + F(Math.ceil(sh)) + ' shield' : '') : '\u2026');
  if (mv.isBoss) { W(R.mpTimerBar, mv.bossTimeLeft / mv.bossTime); T(R.mpTimerTxt, mv.bossTimeLeft.toFixed(1) + 's'); C(R.mpTimer, 'low', mv.bossTimeLeft < mv.bossTime * 0.25); }
  else if (mv.fleeTime > 0) { W(R.mpTimerBar, mv.fleeIn / mv.fleeTime); T(R.mpTimerTxt, 'slips away in ' + Math.ceil(mv.fleeIn) + 's'); C(R.mpTimer, 'low', mv.fleeIn < mv.fleeTime * 0.25); }
  C(R.mpTimer, 'flee', !mv.isBoss && mv.fleeTime > 0);
  const key = (mv.elite || []).map(a => 'e' + a.id).concat(mv.abilities.map(a => a.id)).join(',') + (mv.enraged ? '!' : '');
  if (key !== abilKey) {
    abilKey = key; if (tipFor && R.mpAbil.contains(tipFor)) hideTip();
    R.mpAbil.textContent = '';
    (mv.elite || []).forEach((a) => {
      const on = a.id === 'enraged' && mv.enraged;
      const b = h('button.abil.elite' + (on ? '.on' : ''), { type: 'button', 'aria-label': 'Elite: ' + a.name + ': ' + a.desc, text: a.name + (on ? '!' : '') });
      setTip(b, () => [h('div.tt-name', { text: 'Elite: ' + a.name }), h('div', { text: a.desc }), h('div.muted', { text: 'Elites have three times the health and pay four times the gold and experience. Not slain in ' + K.DEFS.balance.eliteFlee + ' s, they slip away.' })]);
      R.mpAbil.appendChild(b);
    });
    mv.abilities.forEach((a) => { const b = h('button.abil', { type: 'button', 'aria-label': a.name + ': ' + a.desc, text: a.name }); setTip(b, () => [h('div.tt-name', { text: a.name }), h('div', { text: a.desc })]); R.mpAbil.appendChild(b); });
  }
  if (heroView) { const hp = state.hero.dead ? 0 : state.hero.hp; W(R.hHpBar, hp / heroView.maxHp); T(R.hHp, state.hero.dead ? 'Fallen' : F(Math.ceil(hp)) + ' / ' + F(heroView.maxHp)); C(R.hHpBar.parentNode, 'dead', state.hero.dead); }
}
let hazNow = null;
function hazardTip(hz) {
  return [h('div.tt-name', { text: 'Hazard: ' + hz.name }),
    h('div', { text: hz.effectText }),
    hz.res ? h('div.tt-sub', { text: hz.resName + ' resistance ' + pct(hz.resistance) + (hz.resistance > 0 && hz.resistance < 1 ? ' (with none: ' + hz.fullText.replace(/\.$/, '').toLowerCase() + ')' : '') }) : null,
    h('div.tt-stats', { text: hz.counter }),
    hz.cycle ? h('div.tt-sub', { text: 'Cycle ' + roman(hz.cycle + 1) + ': stronger than on the first descent.' }) : null].filter(Boolean);
}
R.dHazN = h('span.hz-n'); R.dHazR = h('span.hz-r'); R.dHazE = h('span.hz-e'); R.dHaz.append(h('span.hz-k', { text: 'Hazard' }), R.dHazN, R.dHazR, R.dHazE);
setTip(R.dHaz, () => hazNow ? hazardTip(hazNow) : null); // (a tap shows it too: the page's own tooltip handling)
const POTION_COL = { might: '#e0525f', vigour: '#74bf7e', fortune: '#ffd24a', insight: '#7fb4ff', antivenom: '#8fd36a', warming: '#ff9a4a', cooling: '#7fe0e8', blessed: '#f3ecd0' };
const buffChips = {};
function updBuffs() {
  const list = V.buffs(state), seen = {};
  for (const b of list) {
    seen[b.id] = 1;
    let c = buffChips[b.id];
    if (!c) {
      c = buffChips[b.id] = { el: h('button.buff', { type: 'button' }), n: h('span.bf-n', { text: b.short }), t: h('span.bf-t'), view: b };
      c.el.append(h('i.bf-dot', { style: 'background:' + POTION_COL[b.id] }), c.n, c.t);
      setTip(c.el, () => { const v = c.view; return [h('div.tt-name', { text: v.name }), h('div.tt-stats', { text: v.effectText }), h('div', { text: FT(Math.ceil(v.timeLeft)) + ' left \u00b7 ' + v.stock + ' in stock' + (v.autoDrink ? ' \u00b7 auto-drink on' : '') })]; });
      c.el.addEventListener('click', () => { ui.tradeView = 'workshop'; showTab('trades'); });
    }
    c.view = b;
    T(c.t, b.timeLeft >= 60 ? Math.floor(b.timeLeft / 60) + 'm' : Math.ceil(b.timeLeft) + 's');
    C(c.el, 'low', b.timeLeft < 60 && !(b.autoDrink && b.stock > 0));
    AT(c.el, 'aria-label', b.name + ', ' + Math.ceil(b.timeLeft) + ' seconds left');
    if (c.el.parentNode !== R.hBuffs) R.hBuffs.appendChild(c.el);
  }
  for (const id in buffChips) if (!seen[id] && buffChips[id].el.parentNode) buffChips[id].el.remove();
  SHOW(R.hBuffs, list.length > 0);
}
function updHeader() {
  const hv = heroView, rates = V.rates(state);
  T(R.cGold, F(Math.floor(state.gold))); T(R.cShards, F(state.shards)); T(R.cRunes, F(state.runes));
  SHOW(R.chipRunes, state.runes > 0 || state.stats.runes > 0);
  T(R.cDps, F(hv.totalDps)); T(R.cGps, F(rates.goldPerSec));
  T(R.hLv, hv.level); W(R.hXpBar, hv.xp / hv.xpNext); T(R.hXp, F(Math.floor(hv.xp)) + ' / ' + F(hv.xpNext) + ' xp');
  const p = V.progress(state);
  T(R.dDepth, p.depth); T(R.dBiome, p.biome.name + (p.biome.cycle ? ' ' + roman(p.biome.cycle + 1) : '')); T(R.dDesc, p.biome.desc);
  const hz = p.hazard; hazNow = hz; SHOW(R.dHaz, !!hz);
  if (hz) {
    T(R.dHazN, hz.name); T(R.dHazR, hz.res ? pct(hz.resistance) + ' res.' : 'no counter'); T(R.dHazE, hz.effectText);
    C(R.dHaz, 'warded', hz.res && hz.resistance >= 1); C(R.dHaz, 'open', !hz.res);
    AT(R.dHaz, 'aria-label', 'Hazard: ' + hz.name + '. ' + hz.effectText);
    if (tipFor === R.dHaz) showTip(R.dHaz);
  }
  updBuffs();
  const bossNow = p.isBossDepth && p.bossPending;
  T(R.dKillsK, bossNow ? 'Boss' : 'Kills'); T(R.dKills, bossNow ? (p.kills >= p.quota ? 'slain' : 'alive') : Math.min(p.kills, p.quota) + ' / ' + p.quota);
  W(R.dKillBar, bossNow ? (p.kills >= p.quota ? 1 : 0) : p.kills / p.quota); C(R.dKillBar.parentNode, 'boss', bossNow);
  const nb = p.isBossDepth && !bossNow ? p.depth + K.DEFS.balance.bossEvery : p.nextBossDepth;
  T(R.dBoss, bossNow ? 'Boss floor' : 'Boss at ' + nb); C(R.dBoss, 'now', bossNow); C(R.dBoss, 'next', !bossNow && nb - p.depth <= 1);
  AT(R.btnAuto, 'aria-pressed', p.autoDescend);
  OFF(R.btnDown, !p.canDescend); OFF(R.btnUp, !p.canGoUp); C(R.btnDown, 'ready', p.canDescend && !p.autoDescend && p.depth === p.maxDepth - 1);
  AT(R.btnDown, 'title', p.canDescend ? 'Stairs down (\u2193 or ])' : p.depth < p.maxDepth ? 'Stairs down' : 'Locked: ' + (bossNow ? 'defeat the boss' : 'slay ' + Math.max(0, p.quota - p.kills) + ' more'));
  AT(R.btnUp, 'title', 'Stairs up (\u2191 or [)');
  if (!ui.hintDone) {
    const bought = K.DEFS.training.some(t => state.training[t.id] > 0) || hiredIds().length > 0;
    if ((state.stats.strikes > 0 && bought) || state.maxDepth > 3 || state.stats.ascensions > 0) { ui.hintDone = true; R.hint.classList.add('fade'); setTimeout(() => { if (ui.hintDone) SHOW(R.hint, false); }, 900); }
    else { R.hint.classList.remove('fade'); SHOW(R.hint, true); }
  }
}

// ==================================================================== tabs
const panels = {}; const tabBtns = {};
TABS.forEach((t, i) => {
  const b = h('button.tab', { type: 'button', role: 'tab', id: 'tab-' + t.id, 'aria-controls': 'panel-' + t.id, 'aria-selected': 'false', title: t.name + ' (' + (i + 1) + ')' }, t.name, h('i.pip', { 'aria-hidden': 'true' }));
  b.addEventListener('click', () => showTab(t.id));
  R.tabs.appendChild(b); tabBtns[t.id] = b;
  const p = h('section.tabpanel', { id: 'panel-' + t.id, role: 'tabpanel', 'aria-labelledby': 'tab-' + t.id });
  R.panels.appendChild(p); panels[t.id] = { el: p, update: null };
});
function showTab(id) {
  if (!panels[id]) return;
  ui.tab = id; hideTip();
  TABS.forEach((t) => { AT(tabBtns[t.id], 'aria-selected', t.id === id); C(panels[t.id].el, 'on', t.id === id); });
  if (panels[id].update) panels[id].update();
}
function buyModeSeg() {
  const seg = h('div.seg', { role: 'group', 'aria-label': 'Buy amount' });
  [[1, '\u00d71'], [10, '\u00d710'], ['max', 'Max']].forEach((m) => {
    const b = h('button', { type: 'button', text: m[1] }); b.__mode = m[0];
    b.addEventListener('click', () => { ui.buyMode = m[0]; slowUpdate(); });
    seg.appendChild(b);
  });
  seg.__upd = () => { for (const b of seg.children) AT(b, 'aria-pressed', b.__mode === ui.buyMode); };
  return seg;
}
function gainText(r) {
  const bits = [];
  if (r.dDps > 0.0005) bits.push(pct(r.dDps, true) + ' DPS');
  if (r.dHp > 0.0005) bits.push(pct(r.dHp, true) + ' health');
  if (r.dGold > 0.0005) bits.push(pct(r.dGold, true) + ' gold');
  return bits.join(' \u00b7 ');
}
function upRow(o) { // one upgrade row; returns refs for in-place updates
  const r = { name: h('span.up-name', { text: o.name }), cls: o.cls ? h('span.up-cls', { text: o.cls }) : null, lv: h('span.up-lv'), best: h('span.tag.best', { text: 'Best buy' }),
    cur: h('span'), arrow: h('span.arrow', { text: ' \u2192 ' }), next: h('span.next'), hint: h('span'), gain: h('span.gain'),
    bn: h('span.b-n'), bc: h('span.b-c') };
  r.buy = h('button.buy' + (o.rune ? '.rune' : ''), { type: 'button', onclick: o.onBuy }, r.bn, r.bc);
  r.row = h('div.up-row', o.left || null,
    h('div.up-main', h('div.up-title', r.name, r.cls, r.lv, r.best), h('div.up-eff', r.cur, r.arrow, r.next), h('div.up-hint', r.hint, r.gain)), r.buy);
  if (o.desc) r.row.title = o.desc;
  return r;
}
function setBuy(r, b, maxed, unit, verb) {
  if (maxed) { T(r.bn, 'Maxed'); T(r.bc, '\u2014'); OFF(r.buy, true); return; }
  const n = Math.max(1, b.count);
  T(r.bn, (verb || 'Train') + (n > 1 || ui.buyMode !== 1 ? ' \u00d7' + n : '')); T(r.bc, F(b.cost) + (typeof unit === 'function' ? unit(b.cost) : unit || ''));
  OFF(r.buy, !b.affordable);
}
let bestBuy = null;
function computeBest(tr, pa) {
  let best = null;
  const see = (kind, r) => {
    if (r.maxed || !r.unlocked || !(r.cost > 0)) return;
    const v = (Math.log(1 + r.dDps) + 0.5 * Math.log(1 + r.dGold) + 0.3 * Math.log(1 + r.dHp)) / r.cost;
    if (v > 0 && (!best || v > best.v)) best = { v, key: kind + ':' + r.id };
  };
  tr.forEach(r => see('t', r)); pa.forEach(r => see('p', r));
  bestBuy = best ? best.key : null;
}
const act = (ok, good) => { if (ok) sfx(good || 'potion', 0.08); else sfx('error', 0.4); slowUpdate(); return ok; };

// --------------------------------------------------------------- Hero panel
(function buildHero() {
  const P = panels.hero, seg = buyModeSeg(), rows = {};
  add(P.el, h('div.sec-h', h('h2.display', { text: 'Training' }), seg));
  K.DEFS.training.forEach((d) => {
    const r = rows[d.id] = upRow({ name: d.name, desc: d.desc, onBuy: () => act(A.buyTraining(state, d.id, ui.buyMode), 'potion') });
    P.el.appendChild(r.row);
  });
  add(P.el, h('h3.sub-h', { text: 'Damage per second' }));
  const bd = []; const bdBox = h('div');
  for (let i = 0; i < PARTY.length + 1; i++) { const r = { n: h('span'), bar: h('i'), d: h('span.n'), p: h('span.p') }; r.row = h('div.bd-row', r.n, h('div.bar', r.bar), r.d, r.p); bd.push(r); bdBox.appendChild(r.row); }
  P.el.appendChild(bdBox);
  add(P.el, h('h3.sub-h', { text: 'Hero' }));
  const kv = h('div.kv'); const st = {};
  [['dmg', 'Damage'], ['spd', 'Attacks / s'], ['crit', 'Critical chance'], ['critm', 'Critical damage'], ['strike', 'Strike damage'], ['regen', 'Regeneration / s'],
    ['armor', 'Armour'], ['gold', 'Gold find'], ['xp', 'Experience'], ['drop', 'Item find'], ['kill', 'Time per kill'], ['boss', 'Next boss'], ['res', 'Resistances']].forEach((s) => {
    st[s[0]] = h('span.v'); kv.appendChild(h('div.row', h('span.k', { text: s[1] }), st[s[0]]));
  });
  P.el.appendChild(kv);
  st.res.parentNode.classList.add('wide'); // four resistances need the whole row
  P.update = () => {
    const tr = V.training(state), hv = heroView, rates = V.rates(state);
    seg.__upd();
    tr.forEach((t) => {
      const r = rows[t.id];
      T(r.lv, 'Lv ' + t.level + (t.maxLevel ? ' / ' + t.maxLevel : ''));
      T(r.cur, t.effectText); SHOW(r.arrow, !t.maxed); T(r.next, t.maxed ? '' : t.nextText);
      T(r.hint, t.maxed ? 'Fully trained.' : (t.nextMilestone && t.nextMilestone !== t.maxLevel ? 'Milestone at Lv ' + t.nextMilestone + '. ' : ''));
      T(r.gain, t.maxed ? '' : gainText(t));
      C(r.row, 'best', bestBuy === 't:' + t.id);
      setBuy(r, V.bulk(state, 'training', t.id, ui.buyMode), t.maxed);
    });
    bd.forEach((r, i) => {
      const b = hv.breakdown[i]; SHOW(r.row, !!b); if (!b) return;
      T(r.n, b.name); W(r.bar, b.share); T(r.d, F(b.dps)); T(r.p, pct(b.share));
    });
    T(st.dmg, F(hv.damage)); T(st.spd, hv.attackSpeed.toFixed(2)); T(st.crit, pct(hv.critChance)); T(st.critm, '\u00d7' + hv.critMult.toFixed(2));
    T(st.strike, F(hv.strikeDamage)); T(st.regen, F(hv.regenPerSec)); T(st.armor, F(hv.armor) + ' (' + pct(hv.damageReduction) + ' blocked)');
    T(st.gold, '\u00d7' + F(hv.goldMult)); T(st.xp, '\u00d7' + F(hv.xpMult)); T(st.drop, pct(hv.dropChance));
    T(st.kill, isFinite(rates.killTime) ? (rates.killTime < 10 ? rates.killTime.toFixed(1) + 's' : FT(rates.killTime)) : 'never');
    T(st.boss, !rates.bossWinnable ? 'too strong yet' : !rates.bossSafe ? 'deadly' : 'beatable in ' + rates.bossKillTime.toFixed(1) + 's');
    C(st.boss, 'neg', !rates.bossWinnable || !rates.bossSafe); C(st.boss, 'pos', rates.bossWinnable && rates.bossSafe);
    T(st.res, K.DEFS.resTypes.map(r => r.name + ' ' + pct(hv.resist[r.id] || 0)).join(' \u00b7 '));
  };
})();

// -------------------------------------------------------------- Party panel
function drawPortrait(cvs, cls, race, locked) {
  portrait(cvs, 52, 52, { hero: cls }, { bust: !locked, post: locked && portraits3d() ? silhouette : null, draw2d: (c) => {
    if (locked) {
      const sp = D.heroSprite(cls, race);
      if (sp && sp.shade) { const hh2 = 46, ww = hh2 * sp.aspect; c.globalAlpha = 0.85; c.drawImage(sp.shade, 26 - ww / 2, 4, ww, hh2); c.globalAlpha = 1; return; }
      D.drawHero(c, cls, 26, 26, 50, { race, alpha: 0.15 }); return;
    }
    D.drawHero(c, cls, 26, 52, 104, { race });
  } });
}
(function buildParty() {
  const P = panels.party, seg = buyModeSeg(), rows = {};
  add(P.el, h('div.sec-h', h('h2.display', { text: 'The Party' }), seg));
  add(P.el, h('p.sec-sub', { text: 'Hire companions in order. Each fights on their own and lends the hero a boon.' }));
  PARTY.forEach((d) => {
    const pc = h('canvas.portrait', { 'aria-hidden': 'true' });
    const r = rows[d.id] = upRow({ name: d.name, cls: d.cls, desc: d.desc + ' ' + d.support, left: pc, onBuy: () => act(A.levelParty(state, d.id, state.party[d.id] > 0 ? ui.buyMode : 1), state.party[d.id] > 0 ? 'potion' : 'achievement') });
    r.pc = pc; r.pstate = null;
    P.el.appendChild(r.row);
  });
  P.update = () => {
    const pa = V.party(state);
    seg.__upd();
    pa.forEach((m) => {
      const r = rows[m.id], ps = (m.hired ? 'h' : 'l') + portraitGen;
      if (r.pstate !== ps) { r.pstate = ps; drawPortrait(r.pc, m.cls, PARTY_RACE[m.id], !m.hired); }
      C(r.row, 'locked', !m.hired);
      T(r.lv, m.hired ? 'Lv ' + m.level : m.unlocked ? 'for hire' : 'locked');
      if (m.hired) { T(r.cur, F(m.dps) + ' dps'); SHOW(r.arrow, true); T(r.next, F(m.nextDps)); const g = gainText(m); T(r.hint, m.supportText + (m.nextMilestone ? ' \u00b7 milestone at Lv ' + m.nextMilestone : '') + (g ? ' \u00b7 ' : '')); T(r.gain, g); }
      else { T(r.cur, m.desc); SHOW(r.arrow, false); T(r.next, ''); T(r.hint, m.unlocked ? m.support + ' ' : 'Hire the companion above first.'); T(r.gain, m.unlocked ? gainText(m) : ''); }
      C(r.row, 'best', bestBuy === 'p:' + m.id);
      if (m.hired) setBuy(r, V.bulk(state, 'party', m.id, ui.buyMode), false, '', 'Level');
      else { T(r.bn, 'Hire'); T(r.bc, F(m.cost)); OFF(r.buy, !m.affordable || !m.unlocked); }
    });
  };
})();

// --------------------------------------------------------------- Gear panel
let sel = null, dirtyGear = true; // sel = {inv:id} | {slot:key}
const QN = K.DEFS.qualities;
const qcol = (q) => q > 0 ? D.qualityColor(q) : 'rgba(205,214,217,0.3)';
function itemIcon(cvs, it, px, slotKey) {
  const c = hidpi(cvs, px, px);
  if (it) D.drawItem(c, { slot: it.slot, quality: it.q, name: it.name }, px / 2, px / 2, px * 0.92);
  else D.drawGearIcon(c, slotKey === 'ring1' || slotKey === 'ring2' ? 'ring1' : slotKey, null, px / 2, px / 2 - 3, px * 0.9, { alpha: 0.55 });
}
function itemTip(it) {
  if (!it) return null;
  const out = [h('div.tt-name', { text: it.name + (it.up ? ' +' + it.up : ''), style: 'color:' + D.qualityColor(it.q) }),
    h('div.tt-sub', { text: it.quality + ' ' + it.slot + ' \u00b7 item level ' + it.il })];
  // a reforged item: each stat the reforges raised also shows what it was before them
  out.push(h('div.tt-stats', it.stats.map(s => it.up && s.baseText !== s.text
    ? h('div', s.text + ' ', h('span.muted', { text: '(base ' + s.baseText.replace(' ' + s.label, '') + ')' }))
    : h('div', { text: s.text }))));
  if (it.sockets > 0) out.push(socketList(it));
  if (it.compare) { out.push(h('hr')); out.push(cmpNode(it.compare)); }
  return out;
}
function gemDot(col, empty) { return h('i.sock' + (empty ? '.empty' : ''), { style: empty ? '' : '--gc:' + col }); }
function socketList(it) {
  const box = h('div.socks');
  for (let i = 0; i < it.sockets; i++) {
    const g = it.gems[i];
    box.appendChild(h('div.sock-row', gemDot(g && g.color, !g), g ? h('span', { text: g.name + ': ' + g.text, style: 'color:' + g.color }) : h('span.muted', { text: 'Empty socket' })));
  }
  if (it.punched) box.appendChild(h('div.muted', { style: 'font-size:10.5px', text: 'Socket punched' }));
  return box;
}
function cmpNode(c) {
  const box = h('div.d-cmp'); const bits = [['DPS', c.dDps, 1], ['Health', c.dHp, 1], ['Gold', c.dGold, 1], ['XP', c.dXp, 1], ['Armour', c.dArmor, 0]];
  add(box, h('span', { text: 'If equipped: ' }));
  let any = false;
  bits.forEach((b) => { const v = b[1]; if (!v || Math.abs(v) < (b[2] ? 0.0005 : 0.05)) return;
    add(box, any ? ' \u00b7 ' : '', h('span.nw', b[0] + ' ', h('span.' + (v > 0 ? 'pos' : 'neg'), { text: b[2] ? pct(v, true) : (v > 0 ? '+' : '\u2212') + F(Math.abs(Math.round(v * 10) / 10)) }))); any = true; });
  if (!any) add(box, h('span.muted', { text: 'no change' }));
  return box;
}
(function buildGear() {
  const P = panels.gear;
  const POS = { head: [80, 8], necklace: [148, 28], weapon: [12, 92], chest: [80, 80], arms: [148, 100], ring1: [12, 164], ring2: [148, 172], legs: [80, 152] };
  const doll = h('div.doll'), dh = h('canvas.doll-hero', { 'aria-hidden': 'true' }); doll.appendChild(dh);
  const slots = {};
  K.DEFS.slots.forEach((s) => {
    const c = h('canvas'), up = h('span.up'), sl = h('span.sl', { text: s.name });
    const b = h('button.doll-slot', { type: 'button', style: 'left:' + POS[s.id][0] + 'px;top:' + POS[s.id][1] + 'px', onclick: () => { sel = { slot: s.id }; dirtyGear = true; P.update(); } }, c, up, sl);
    slots[s.id] = { b, c, up, sl, key: null, view: null };
    setTip(b, () => itemTip(slots[s.id].view));
    doll.appendChild(b);
  });
  const detail = h('div.detail', { 'aria-live': 'polite' });
  add(P.el, h('div.sec-h', h('h2.display', { text: 'Equipment' }), h('button.btn.small', { type: 'button', text: 'Equip best', title: 'Equip every upgrade in the pack', onclick: () => act(A.equipBest(state), 'loot') })));
  // sockets and reagents for the selected item: a strip under the doll and its detail (the detail box has no room for them)
  const work = h('div.gear-work', { hidden: true });
  add(P.el, h('div.gear-top', doll, detail), work);
  const autoEq = h('button.btn.small.toggle', { type: 'button', title: 'Put on upgrades as they drop', onclick: () => { A.toggleAuto(state, 'equip'); P.update(); } }, h('i.led'), 'Auto-equip');
  const autoSal = h('select.sel', { 'aria-label': 'Auto-salvage drops', title: 'Break down lesser drops the moment they fall' },
    h('option', { value: '0', text: 'Keep all drops' }), [1, 2, 3, 4].map(q => h('option', { value: String(q), text: 'Auto-salvage ' + (q > 1 ? '\u2264 ' : '') + QN[q - 1].name })));
  autoSal.addEventListener('change', () => { A.setAutoSalvage(state, Number(autoSal.value)); });
  const salQ = h('select.sel', { 'aria-label': 'Salvage-all quality limit' }, [0, 1, 2, 3, 4].map(q => h('option', { value: String(q), text: (q ? '\u2264 ' : '') + QN[q].name })));
  salQ.addEventListener('change', () => { ui.salvQ = Number(salQ.value); });
  const salAll = h('button.btn.small', { type: 'button', text: 'Salvage all', title: 'Salvage every pack item up to the chosen quality', onclick: () => act(A.salvageAll(state, ui.salvQ), 'gold') });
  add(P.el, h('div.gear-tools', autoEq, autoSal, h('span.grow'), h('span.pair', salAll, salQ)));
  const invCount = h('b'), invH = h('div.inv-h', h('span', { text: 'Pack' }), h('span', invCount));
  const inv = h('div.inv'); const cells = [];
  for (let i = 0; i < K.DEFS.balance.invCap; i++) {
    const c = h('canvas'), arr = h('span.arr'), il = h('span.il');
    const b = h('button.cell.empty', { type: 'button', 'aria-label': 'Empty pack slot' }, c, arr, il);
    const cell = { b, c, arr, il, key: '', view: null };
    b.addEventListener('click', () => { if (cell.view) { sel = { inv: cell.view.id }; dirtyGear = true; P.update(); } });
    b.addEventListener('dblclick', () => { if (cell.view) act(A.equip(state, cell.view.id), 'loot'); });
    setTip(b, () => itemTip(cell.view));
    cells.push(cell); inv.appendChild(b);
  }
  add(P.el, invH, inv, h('p.sec-sub', { style: 'margin-top:8px', text: 'Two or more Set pieces: +6% damage and health for each. Salvage yields gold and shards; shards reforge equipped gear.' }));
  let detKey = null;
  function renderDetail(it, slotDef) {
    const key = it ? [it.id, it.up, it.equipped, it.reforgeCost, state.shards >= (it.reforgeCost || 0), it.compare ? [it.compare.dDps, it.compare.dHp, it.compare.dArmor].join('/') : '',
      it.sockets, it.gems.map(g => g.id).join(','), it.affixes.map(a => a.k).join(','), JSON.stringify(state.gems), state.reagents.chisel, state.reagents.punch, Math.min(state.shards, 99)].join('|') : 'none:' + (slotDef ? slotDef.id : '');
    if (key === detKey) return; detKey = key;
    const hadFocus = detail.contains(document.activeElement) ? document.activeElement.getAttribute('data-act') : null;
    detail.textContent = ''; work.textContent = ''; SHOW(work, false);
    if (!it) { add(detail, h('div.d-empty', { text: slotDef ? 'Nothing worn on the ' + slotDef.name.toLowerCase() + ' slot yet.' : 'Select a slot or a pack item to inspect it.' })); return; }
    add(detail, h('div.d-name', { text: it.name + (it.up ? ' +' + it.up : ''), style: 'color:' + D.qualityColor(it.q) }),
      h('div.d-sub', { text: it.quality + ' ' + it.slot + ' \u00b7 item level ' + it.il + (it.equipped ? ' \u00b7 worn' : '') + ' \u00b7 reforged ' + it.up + '/' + it.maxUp }),
      h('div.d-stats', it.stats.map(s => h('div', { text: s.text }))));
    if (it.sockets > 0 || it.canPunch) { add(work, h('div.gw-h', { text: 'Sockets \u00b7 ' + it.name }), socketDetail(it)); SHOW(work, true); }
    if (it.affixes.length && state.reagents.chisel > 0) {
      const ch = h('div.d-chisel', h('span.muted', { text: 'Chisel an affix (' + state.reagents.chisel + ' held):' }));
      it.affixes.forEach((a) => add(ch, h('button.btn.small', { type: 'button', 'data-act': 'chisel' + a.index, text: a.label, title: 'Reroll this affix into a new random one (uses a Chisel)',
        onclick: () => act(A.chisel(state, it.id, a.index), 'spell') })));
      add(work, ch); SHOW(work, true);
    }
    if (it.sockets > 0) add(detail, socketList(it));
    if (it.compare) add(detail, cmpNode(it.compare));
    if (!it.equipped) add(detail, h('div.d-sal', { text: 'Salvage: +' + F(it.salvage.gold) + ' gold, +' + F(it.salvage.shards) + (it.salvage.shards === 1 ? ' shard' : ' shards') }));
    const btns = h('div.d-btns');
    if (it.equipped) {
      const can = it.reforgeCost != null && state.shards >= it.reforgeCost;
      const rf = h('button.btn.small.primary' + (can ? '' : '.is-off'), { type: 'button', 'data-act': 'reforge', text: it.reforgeCost == null ? 'Fully reforged' : 'Reforge \u00b7 ' + F(it.reforgeCost) + ' shards', title: '+10% to this item per reforge',
        onclick: () => act(A.reforge(state, sel.slot), 'spell') });
      add(btns, rf, h('button.btn.small', { type: 'button', 'data-act': 'unequip', text: 'Unequip', onclick: () => { if (!act(A.unequip(state, sel.slot), 'loot') && state.inv.length >= K.DEFS.balance.invCap) toast('The pack is full', 'Salvage something to make room.', 'small'); } }));
    } else {
      add(btns, h('button.btn.small.primary', { type: 'button', 'data-act': 'equip', text: 'Equip', onclick: () => { const id = it.id; if (act(A.equip(state, id), 'loot')) { sel = null; dirtyGear = true; P.update(); } } }),
        h('button.btn.small', { type: 'button', 'data-act': 'salvage', text: 'Salvage', title: 'Break it down for gold and shards', onclick: () => { if (act(A.salvage(state, it.id), 'gold')) { sel = null; dirtyGear = true; P.update(); } } }));
    }
    add(detail, btns);
    if (hadFocus) { const again = detail.querySelector('[data-act="' + hadFocus + '"]') || work.querySelector('[data-act="' + hadFocus + '"]'); if (again) again.focus({ preventScroll: true }); }
  }
  function socketDetail(it) {
    const box = h('div.d-socks');
    for (let i = 0; i < it.sockets; i++) {
      const g = it.gems[i];
      if (g) add(box, h('div.sock-row', gemDot(g.color), h('span', { text: g.name + ': ' + g.text, style: 'color:' + g.color }),
        h('button.btn.small.sk-x' + (state.shards >= g.unsocketCost ? '' : '.is-off'), { type: 'button', 'data-act': 'unsock' + i, text: 'Remove \u00b7 ' + g.unsocketCost + ' shards', title: 'Take the gem out, back to the Workshop',
          onclick: () => act(A.unsocket(state, it.id, i), 'loot') })));
      else {
        const have = [];
        K.DEFS.gems.forEach((gd) => { for (let t = 3; t >= 1; t--) if ((state.gems[gd.id] || [])[t - 1] > 0) have.push({ id: gd.id + t, gd, t, n: state.gems[gd.id][t - 1] }); });
        const row = h('div.sock-row.wrap', gemDot(null, true), h('span.muted', { text: have.length ? 'Empty socket:' : 'Empty socket. Cut gems in the Workshop.' }));
        have.forEach((x) => add(row, h('button.btn.small.gem-b', { type: 'button', 'data-act': 'sock' + x.id, title: K.DEFS.gemTiers[x.t - 1] + ' ' + x.gd.name + ' (' + x.n + ' held): +' + Math.round(x.gd.vals[x.t - 1] * 100) + '% ' + x.gd.label,
          onclick: () => act(A.socket(state, it.id, x.id), 'loot') }, gemDot(x.gd.color), K.DEFS.gemTiers[x.t - 1] + ' ' + x.gd.name + ' \u00d7' + x.n)));
        add(box, row);
        break; // one empty socket offered at a time
      }
    }
    if (it.canPunch) add(box, h('div.sock-row', h('button.btn.small' + (state.reagents.punch > 0 ? '' : '.is-off'), { type: 'button', 'data-act': 'punch', text: 'Punch a socket (' + state.reagents.punch + ' held)',
      title: state.reagents.punch > 0 ? 'Use a Socket Punch: +1 socket on this item' : 'Make a Socket Punch in the Workshop', onclick: () => act(A.punch(state, it.id), 'spell') })));
    return box;
  }
  let dollGen = 0;
  P.update = () => {
    if (dollGen !== portraitGen) { dollGen = portraitGen; portrait(dh, 150, 150, { hero: HERO_3D }, { draw2d: (c) => D.drawHero(c, HERO_CLASS, 75, 72, 150) }); }
    const gear = V.gear(state), invv = V.inventory(state);
    let selView = null, selSlot = null;
    gear.forEach((g) => {
      const s = slots[g.slot], it = g.item, key = it ? it.id + '|' + it.q : 'x';
      s.view = it;
      if (s.key !== key) { s.key = key; itemIcon(s.c, it, 44, g.slot); s.b.style.setProperty('--qc', it ? qcol(it.q) : ''); }
      T(s.up, it && it.up ? '+' + it.up : ''); SHOW(s.sl, !it);
      AT(s.b, 'aria-label', g.slotName + ': ' + (it ? it.name : 'empty'));
      const on = !!(sel && sel.slot === g.slot); C(s.b, 'sel', on);
      if (on) { selView = it; selSlot = K.DEFS.slots.find(d => d.id === g.slot); }
    });
    if (sel && sel.inv != null && !invv.items.some(i => i.id === sel.inv)) sel = null;
    cells.forEach((cell, i) => {
      const it = invv.items[i] || null, key = it ? it.id + '|' + it.q : '';
      cell.view = it;
      if (cell.key !== key) {
        cell.key = key; C(cell.b, 'empty', !it);
        if (it) { itemIcon(cell.c, it, 44); cell.b.style.setProperty('--qc', qcol(it.q)); }
        else { const c = cell.c.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cell.c.width, cell.c.height); cell.b.style.removeProperty('--qc'); }
        AT(cell.b, 'aria-label', it ? it.name + ', ' + it.quality + ' ' + it.slot : 'Empty pack slot');
      }
      const up = it && it.compare && it.compare.upgrade;
      T(cell.arr, it ? (up ? '\u25b2' : '') : ''); C(cell.arr, 'up', up);
      T(cell.il, it ? it.il : '');
      const on = !!(it && sel && sel.inv === it.id); C(cell.b, 'sel', on);
      if (on) selView = it;
    });
    T(invCount, invv.count + ' / ' + invv.cap);
    AT(autoEq, 'aria-pressed', invv.autoEquip);
    if (document.activeElement !== autoSal && autoSal.value !== String(invv.autoSalvage)) autoSal.value = String(invv.autoSalvage);
    if (document.activeElement !== salQ && salQ.value !== String(ui.salvQ)) salQ.value = String(ui.salvQ);
    OFF(salAll, !invv.items.some(i => i.q <= ui.salvQ));
    renderDetail(selView, selSlot);
    if (tipFor && tips.get(tipFor) && (inv.contains(tipFor) || doll.contains(tipFor))) showTip(tipFor);
  };
})();

// ------------------------------------------------------------- Trades panel
(function buildTrades() {
  const P = panels.trades, rows = {};
  const ICON = { mining: 'ore', fishing: 'weapon-trident', woodcutting: 'weapon-axe', foraging: 'potion-food' };
  // a switch between the trades themselves and the Workshop that turns their materials into potions, gems and reagents
  const view = h('div.seg.tw-seg', { role: 'group', 'aria-label': 'Trades or Workshop' });
  [['trades', 'Trades'], ['workshop', 'Workshop']].forEach((m) => {
    const b = h('button', { type: 'button', text: m[1] }); b.__v = m[0];
    b.addEventListener('click', () => { ui.tradeView = m[0]; hideTip(); P.update(); });
    view.appendChild(b);
  });
  const tradeBox = h('div'), wsBox = h('div');
  const seg = buyModeSeg();
  add(P.el, h('div.sec-h', view, seg), tradeBox, wsBox);
  add(tradeBox, h('p.sec-sub', { text: 'The party works one trade between fights. Levels are permanent: they survive Ascension. The active trade also gathers its material for the Workshop.' }));
  K.DEFS.trades.forEach((d) => {
    const c = h('canvas', { 'aria-hidden': 'true' });
    const r = rows[d.id] = { lv: h('span.sklv'), st: h('span.t-state'), bar: h('i'), bonus: h('span.t-bonus'), xp: h('span'), mat: h('span.t-mat'), c, drawn: false };
    r.b = h('button.skcard.trade', { type: 'button', 'aria-pressed': 'false', onclick: () => { act(A.setTrade(state, d.id), 'potion'); } }, c,
      h('div.skbody', h('div', h('span.t-name', { text: d.name }), r.lv, r.st), h('div.skbar', r.bar), h('div.t-line', r.bonus, r.xp), h('div.t-line', r.mat), h('div.t-desc', { text: d.desc })));
    r.icon = ICON[d.id] || 'ore';
    tradeBox.appendChild(r.b);
  });
  const ws = buildWorkshop(wsBox);
  P.update = () => {
    const isWs = ui.tradeView === 'workshop';
    for (const b of view.children) AT(b, 'aria-pressed', b.__v === ui.tradeView);
    SHOW(tradeBox, !isWs); SHOW(wsBox, isWs); seg.style.visibility = isWs ? '' : 'hidden';
    if (isWs) { seg.__upd(); ws.update(); return; }
    V.trades(state).rows.forEach((t) => {
      const r = rows[t.id];
      if (!r.drawn) { r.drawn = true; const c = hidpi(r.c, 46, 46); D.drawObject(c, r.icon, 23, 23, 30); }
      T(r.lv, 'Lv ' + t.level); T(r.st, t.active ? 'Working' : 'Idle'); C(r.b, 'active', t.active); AT(r.b, 'aria-pressed', t.active);
      W(r.bar, t.progress); T(r.bonus, t.bonusText);
      T(r.xp, t.level >= 99 ? 'mastered' : F(Math.floor(t.xpIntoLevel)) + ' / ' + F(t.xpForLevel) + ' xp' + (t.active ? ' \u00b7 ' + F(t.xpPerSec) + '/s' : ''));
      T(r.mat, (t.active ? '+' + t.matPerMin.toFixed(t.matPerMin < 10 ? 2 : 1) + ' ' + t.matName + ' / min' : 'Gathers ' + t.matName) + ' \u00b7 ' + matAmt(state.mats[t.mat]) + ' held');
      C(r.mat, 'on', t.active);
    });
  };
})();

// the Workshop: materials -> potions, gems and reagents
function buildWorkshop(box) {
  const matCells = {}, rows = {}, gemRows = {};
  const mats = h('div.ws-mats');
  K.DEFS.materials.forEach((m) => {
    const c = matCells[m.id] = { n: h('b'), r: h('small') };
    c.el = h('div.ws-mat', h('span.ws-mk', { text: m.name }), c.n, c.r);
    mats.appendChild(c.el);
  });
  const shardCell = { n: h('b'), r: h('small', { text: 'salvage' }) };
  mats.appendChild(h('div.ws-mat', h('span.ws-mk', { text: 'Shards' }), shardCell.n, shardCell.r));
  add(box, h('p.sec-sub', { text: 'The active trade gathers its material; elites and bosses drop them too. Everything here survives Ascension.' }), mats);
  const costNode = (r) => h('span.ws-cost', r.cost.map((c, i) => h('span' + (c.ok ? '' : '.neg'), { text: (i ? ' \u00b7 ' : '') + c.n + ' ' + c.name })));
  const costKey = (r) => r.cost.map(c => c.ok ? 1 : 0).join('');
  function craftBtn(id, good) {
    const b = { bn: h('span.b-n'), bc: h('span.b-c') };
    b.el = h('button.buy.ws-buy', { type: 'button', onclick: () => act(A.craft(state, id, ui.buyMode), good || 'potion') }, b.bn, b.bc);
    return b;
  }
  // potions
  add(box, h('h3.sub-h', { text: 'Potions' }), h('p.sec-sub', { text: 'One of each kind works at a time, for ' + FT(K.DEFS.balance.potionTime) + ' of play; Foraging makes them stronger. Auto-drink keeps one going, also while you are away, as long as the stock lasts.' }));
  K.DEFS.potions.forEach((d) => {
    const r = rows[d.id] = { name: h('span.up-name', { text: d.name }), have: h('span.up-lv'), timer: h('span.ws-timer'), eff: h('div.up-eff'), cost: h('div.up-hint'), buy: craftBtn(d.id) };
    r.drink = h('button.btn.small', { type: 'button', text: 'Drink', onclick: () => act(A.drink(state, d.id), 'potion') });
    r.auto = h('button.btn.small.toggle', { type: 'button', title: 'Drink another whenever it runs out', onclick: () => { A.setAutoDrink(state, d.id); slowUpdate(); } }, h('i.led'), 'Auto-drink');
    r.row = h('div.up-row.ws-row', h('i.ws-dot', { style: 'background:' + POTION_COL[d.id] }),
      h('div.up-main', h('div.up-title', r.name, r.have, r.timer), r.eff, r.cost, h('div.ws-acts', r.drink, r.auto)), r.buy.el);
    box.appendChild(r.row);
  });
  // gems
  add(box, h('h3.sub-h', { text: 'Gems' }), h('p.sec-sub', { text: 'Cut from ore; three of a tier and some logs make one of the next. Socket them on the Gear panel: Magic and Rare items have one socket, Set and Unique two.' }));
  K.DEFS.gems.forEach((gd) => {
    const g = gemRows[gd.id] = { counts: h('div.up-hint'), btns: [] };
    const acts = h('div.ws-gacts');
    for (let t = 1; t <= 3; t++) {
      const id = gd.id + t, b = craftBtn(id, 'loot'); b.el.classList.add('ws-gbuy');
      b.id = id; g.btns.push(b); acts.appendChild(b.el);
    }
    g.row = h('div.up-row.ws-row.ws-gem', h('i.ws-dot.gemd', { style: 'background:' + gd.color }),
      h('div.up-main', h('div.up-title', h('span.up-name', { text: gd.name, style: 'color:' + gd.color }), h('span.up-cls', { text: '+' + gd.vals.map(v => Math.round(v * 100)).join(' / ') + '% ' + gd.label })), g.counts, acts));
    box.appendChild(g.row);
  });
  // reagents
  add(box, h('h3.sub-h', { text: 'Reagents' }), h('p.sec-sub', { text: 'Used on the Gear panel: select an item to chisel one of its affixes or punch a socket.' }));
  K.DEFS.reagents.forEach((d) => {
    const r = rows[d.id] = { name: h('span.up-name', { text: d.name }), have: h('span.up-lv'), eff: h('div.up-eff', { text: d.desc }), cost: h('div.up-hint'), buy: craftBtn(d.id, 'spell') };
    r.row = h('div.up-row.ws-row', h('i.ws-dot.tool'), h('div.up-main', h('div.up-title', r.name, r.have), r.eff, r.cost), r.buy.el);
    box.appendChild(r.row);
  });
  const setCraft = (b, rec, label, cost) => {
    const bk = V.bulk(state, 'craft', rec.id, ui.buyMode), n = Math.max(1, bk.count);
    T(b.bn, label + (n > 1 || ui.buyMode !== 1 ? ' \u00d7' + n : '')); T(b.bc, cost || (rec.max > 0 ? F(rec.max) + ' possible' : 'need more'));
    OFF(b.el, !bk.affordable);
  };
  return { update() {
    const W0 = V.workshop(state), byId = {};
    W0.recipes.forEach((r) => { byId[r.id] = r; });
    W0.mats.forEach((m) => { const c = matCells[m.id]; T(c.n, matAmt(m.count)); T(c.r, m.perMin > 0 ? '+' + m.perMin.toFixed(2) + ' / min' : '\u2014'); C(c.el, 'on', m.perMin > 0); });
    T(shardCell.n, F(state.shards));
    W0.potions.forEach((p) => {
      const r = rows[p.id], rec = byId[p.id];
      T(r.have, p.stock + ' in stock'); T(r.timer, p.active ? FT(Math.ceil(p.timeLeft)) + ' left' : ''); C(r.row, 'best', p.active);
      T(r.eff, p.effectText + ' for ' + FT(p.duration));
      if (r.cost.__k !== costKey(rec)) { r.cost.__k = costKey(rec); r.cost.textContent = ''; r.cost.appendChild(costNode(rec)); }
      setCraft(r.buy, rec, 'Brew');
      OFF(r.drink, p.active || p.stock < 1); AT(r.auto, 'aria-pressed', p.autoDrink);
    });
    W0.gems.forEach((gv) => {
      const g = gemRows[gv.id];
      T(g.counts, 'Held: ' + gv.tiers.map(t => t.name.split(' ')[0] + ' ' + t.count).join(' \u00b7 '));
      g.btns.forEach((b, i) => {
        const rec = byId[b.id];
        setCraft(b, rec, K.DEFS.gemTiers[i], rec.cost.map(c => c.n + ' ' + (c.k.length > 4 && /\d$/.test(c.k) ? K.DEFS.gemTiers[Number(c.k.slice(-1)) - 1].toLowerCase() : c.name)).join(' + '));
        AT(b.el, 'title', rec.name + '. ' + rec.desc + ' Cost: ' + rec.cost.map(c => c.n + ' ' + c.name).join(', ') + '.');
      });
    });
    W0.reagents.forEach((rv) => {
      const r = rows[rv.id], rec = byId[rv.id];
      T(r.have, rv.count + ' held');
      if (r.cost.__k !== costKey(rec)) { r.cost.__k = costKey(rec); r.cost.textContent = ''; r.cost.appendChild(costNode(rec)); }
      setCraft(r.buy, rec, 'Make');
    });
  } };
}

// ------------------------------------------------------------- Ascend panel
function ascendConfirm() {
  const p = V.prestige(state);
  if (!p.available) { sfx('error', 0.4); return; }
  confirmDialog('Ascend?', 'Climb back to the surface and begin the descent again, stronger.', 'Ascend for ' + F(p.runesNow) + ' rune' + (p.runesNow === 1 ? '' : 's'), () => { if (!A.ascend(state)) sfx('error'); else saveNow(); slowUpdate(); },
    (b) => {
      add(b, h('h3.sub-h', { text: 'You gain' }), h('ul.plain', h('li', { text: F(p.runesNow) + ' rune' + (p.runesNow === 1 ? '' : 's') + ' to spend on permanent rune tracks' })),
        h('h3.sub-h', { text: 'You lose' }), h('ul.plain', h('li', { text: 'Gold, shards, depth progress and hero level' }), h('li', { text: 'Training, the hired party, all gear and the pack' })),
        h('h3.sub-h', { text: 'You keep' }), h('ul.plain', h('li', { text: 'Trades, runes and rune tracks, achievements, records and settings' }), h('li', { text: 'The Workshop: materials, potions, gems (socketed ones come back) and reagents' })));
    });
}
(function buildAscend() {
  const P = panels.ascend, seg = buyModeSeg(), rows = {};
  const n = h('div.asc-n'), l = h('div.asc-l', { text: 'runes if you ascend now' }), t = h('div.asc-t'), bar = h('i.chgfill'), have = h('b');
  const btn = h('button.btn.asc-btn', { type: 'button', text: 'Ascend', onclick: ascendConfirm });
  add(P.el, h('div.sec-h', h('h2.display', { text: 'Ascension' }), h('span.muted', { style: 'font-size:12px' }, 'Runes: ', have)));
  add(P.el, h('div.asc-box', n, l, h('div.bar', bar), t, btn));
  add(P.el, h('div.sec-h', h('h2.display', { text: 'Rune tracks' }), seg));
  K.DEFS.runes.forEach((d) => {
    const left = h('div.rune-glyph', { style: '--rc:' + (D.runeColor(d.name) || d.color) }, h('i'));
    const r = rows[d.id] = upRow({ name: d.name, desc: d.desc, left, rune: true, onBuy: () => act(A.buyRune(state, d.id, ui.buyMode), 'spell') });
    P.el.appendChild(r.row);
  });
  P.update = () => {
    const p = V.prestige(state), ru = V.runes(state);
    seg.__upd(); T(have, F(ru.runes));
    T(n, F(p.runesNow));
    if (!p.available) { W(bar, p.cleared / p.requiredDepth); T(t, 'Clear depth ' + p.requiredDepth + ' to earn the right to ascend. Cleared this run: ' + p.cleared + '.'); }
    else { W(bar, 1); T(t, 'Clearing depth ' + p.nextAt + ' would raise this to ' + F(p.runesNext) + '. Ascensions so far: ' + p.ascensions + '.'); }
    OFF(btn, !p.available || p.runesNow < 1);
    ru.rows.forEach((x) => {
      const r = rows[x.id];
      T(r.lv, 'Lv ' + x.level + (x.maxLevel ? ' / ' + x.maxLevel : ''));
      T(r.cur, x.effectText); SHOW(r.arrow, !x.maxed); T(r.next, x.maxed ? '' : x.nextText); T(r.hint, x.desc); T(r.gain, '');
      setBuy(r, V.bulk(state, 'rune', x.id, ui.buyMode), x.maxed, x.maxed ? '' : (c) => c === 1 ? ' rune' : ' runes', 'Carve');
    });
  };
})();

// ------------------------------------------------------------ Records panel
(function buildRecords() {
  const P = panels.records;
  const seg = h('div.seg', { role: 'group', 'aria-label': 'Records section' }); const subs = {};
  [['ach', 'Feats'], ['stats', 'Statistics'], ['best', 'Bestiary']].forEach((m) => {
    const b = h('button', { type: 'button', text: m[1], onclick: () => { ui.recTab = m[0]; P.update(); } }); b.__id = m[0]; seg.appendChild(b);
    subs[m[0]] = h('div'); 
  });
  const count = h('span.muted', { style: 'font-size:12px' });
  add(P.el, h('div.sec-h', h('h2.display', { text: 'Records' }), seg), h('div.sec-sub', count), subs.ach, subs.stats, subs.best);
  // feats
  const grid = h('div.ach-grid'), ach = {};
  K.DEFS.achievements.forEach((d) => {
    const r = ach[d.id] = { bar: h('i.xpfill') };
    r.el = h('div.ach', h('div.a-n', { text: d.name }), h('div.a-d', { text: d.desc }), h('div.bar', r.bar), h('div.a-b', { text: d.bonusText }));
    grid.appendChild(r.el);
  });
  subs.ach.appendChild(grid);
  // statistics
  const sg = h('div.stats-grid'), st = {};
  V.stats(state).forEach((s) => { st[s.id] = h('span.v'); sg.appendChild(h('div.row', h('span.k', { text: s.label }), st[s.id])); });
  subs.stats.appendChild(sg);
  // bestiary: 10 regions x 20 creatures, painted a few per frame the first time it is opened
  const beasts = []; let bestBuilt = false, bestGen = 0;
  // 3D pictures are asked for only as cells scroll into view
  const bestIO = window.IntersectionObserver ? new IntersectionObserver((es) => { for (const e of es) { const r = e.target.__rec; if (r) r.vis = e.isIntersecting; } }, { rootMargin: '80px' }) : null;
  function buildBest() {
    bestBuilt = true;
    K.DEFS.biomes.forEach((bi, bIdx) => {
      const metN = h('span'), g = h('div.best-grid');
      add(subs.best, h('div.best-biome', bi.name, metN), g);
      const roster = ROSTERS[bi.key] || [];
      for (let i = 0; i < 20; i++) {
        const entry = roster[i], c = h('canvas', { 'aria-hidden': 'true' });
        const b = h('button.beast.unseen', { type: 'button', 'aria-label': 'Unknown creature' }, c);
        const rec = { b, c, entry, n: bIdx * 20 + i, seen: false, drawn: false, metN, bi, vis: !bestIO };
        b.__rec = rec; if (bestIO) bestIO.observe(b);
        setTip(b, () => rec.seen && entry ? [h('div.tt-name', { text: cap1(entry.nm) }), h('div.tt-sub', { text: bi.name + ' \u00b7 depth ' + (rec.n + 1) + ' \u00b7 level ' + entry.lvl + (entry.undead ? ' \u00b7 undead' : '') }),
          entry.abilities && entry.abilities.length ? h('div.tt-stats', { text: entry.abilities.map(a => (K.DEFS.abilities[a] || {}).name || a).join(', ') }) : null] : [h('div.tt-sub', { text: 'Not yet met (depth ' + (rec.n + 1) + ').' })]);
        beasts.push(rec); g.appendChild(b);
      }
    });
  }
  P.paintSome = () => { // called from the frame loop while the bestiary is open
    if (!bestBuilt || ui.tab !== 'records' || ui.recTab !== 'best') return;
    if (bestGen !== portraitGen) { bestGen = portraitGen; for (const r of beasts) if (r.drawn) { r.drawn = false; hidpi(r.c, 58, 58); } }
    let n = 0;
    const live = () => ui.tab === 'records' && ui.recTab === 'best';
    for (const r of beasts) {
      if (!r.seen || r.drawn || !r.entry) continue;
      if (portraits3d()) { // queued while in view; a cell scrolled away before its turn asks again later
        if (!r.vis) continue;
        r.drawn = true; portrait(r.c, 58, 58, r.entry, { alive: () => r.vis && live(), skipped: () => { r.drawn = false; }, draw2d: (c) => D.drawMonster(c, r.entry, 29, 29, 56) });
        if (++n >= 12) break;
      } else { r.drawn = true; const c = hidpi(r.c, 58, 58); D.drawMonster(c, r.entry, 29, 29, 56); if (++n >= 4) break; }
    }
  };
  P.update = () => {
    for (const b of seg.children) AT(b, 'aria-pressed', b.__id === ui.recTab);
    SHOW(subs.ach, ui.recTab === 'ach'); SHOW(subs.stats, ui.recTab === 'stats'); SHOW(subs.best, ui.recTab === 'best');
    const met = Math.min(200, Math.max(state.stats.bestDepth || 1, state.maxDepth, state.depth));
    if (ui.recTab === 'ach') {
      const list = V.achievements(state); let done = 0;
      list.forEach((a) => { const r = ach[a.id]; if (!r) return; C(r.el, 'done', a.done); W(r.bar, a.progress); if (a.done) done++; });
      T(count, done + ' of ' + list.length + ' feats accomplished. Each grants a permanent bonus.');
    } else if (ui.recTab === 'stats') {
      V.stats(state).forEach((s) => { if (st[s.id]) T(st[s.id], s.text); });
      T(count, 'Totals across every descent.');
    } else {
      if (!bestBuilt) buildBest();
      const per = {};
      beasts.forEach((r) => { const seen = r.n < met; if (seen) per[r.bi.key] = (per[r.bi.key] || 0) + 1;
        if (seen !== r.seen) { r.seen = seen; C(r.b, 'unseen', !seen); AT(r.b, 'aria-label', seen && r.entry ? cap1(r.entry.nm) : 'Unknown creature'); } });
      K.DEFS.biomes.forEach((bi, i) => T(beasts[i * 20].metN, (per[bi.key] || 0) + ' / 20'));
      T(count, met + ' of 200 creatures met. One new face on every depth.');
    }
  };
})();

// ============================================================ update cycle
let tick5 = 0;
function slowUpdate() {
  heroView = V.hero(state);
  updHeader();
  const tr = V.training(state), pa = V.party(state);
  computeBest(tr, pa);
  C(tabBtns.hero, 'has-buy', tr.some(r => r.affordable && !r.maxed));
  C(tabBtns.party, 'has-buy', pa.some(r => r.affordable && r.unlocked));
  if ((tick5++ & 1) === 0 || dirtyGear) {
    C(tabBtns.gear, 'has-buy', V.inventory(state).items.some(i => i.compare && i.compare.upgrade));
    const p = V.prestige(state);
    C(tabBtns.ascend, 'has-buy', (p.available && p.runesNow >= 1) || V.runes(state).rows.some(r => r.affordable));
  }
  dirtyGear = false;
  const P = panels[ui.tab]; if (P && P.update) P.update();
  if (emblemGen !== portraitGen) drawEmblem();
  if (s3) { s3Sync(); preloadNext(); }
}
function refreshAll() { abilKey = null; heroView = V.hero(state); updMute(); showTab(ui.tab); slowUpdate(); fastHud(); }

let lastWall = Date.now(), lastPerf = performance.now(), lastSlow = 0, loopErr = 0;
const perf = { n: 0, sum: 0, max: 0 }; // frame cost of our own work, for the QA handle
function frame(nowPerf) {
  requestAnimationFrame(frame);
  const t0 = performance.now();
  try {
    const wall = Date.now(); let dt = (wall - lastWall) / 1000; lastWall = wall;
    if (!(dt > 0)) dt = 0;
    const pdt = (nowPerf - lastPerf) / 1000; lastPerf = nowPerf;
    if (dt < 0.5 && pdt > 0 && pdt < 0.5) dt = pdt; // regular frames: the smooth clock; after a pause: wall time
    K.tick(state, dt);
    const ev = K.drainEvents(state), live = dt < 1 && !document.hidden;
    for (let i = 0; i < ev.length; i++) onEvent(ev[i], live);
    fastHud();
    updateScene(Math.min(dt, 0.1));
    if (sc.onScreen) drawScene(Math.min(dt, 0.1));
    if (nowPerf - lastSlow > 210) { lastSlow = nowPerf; slowUpdate(); }
    panels.records.paintSome();
    pumpPortraits();
    if (s3) autoStep(pdt);
    if (wall - lastSave > 15000) { saveNow(); noteStorage(); }
  } catch (err) { if (loopErr++ < 3) console.error(err); }
  const cost = performance.now() - t0; perf.n++; perf.sum += cost; if (cost > perf.max) perf.max = cost;
}
// the 3D scene steps down one quality level, once, if frames keep taking longer than ~28 ms (not while figures build)
function autoStep(pdt) {
  const a = s3Auto;
  if (!a.on || a.stepped || !s3on() || document.hidden || !sc.onScreen || !(pdt > 0 && pdt < 0.5)) { a.slowFor = 0; return; }
  if (s3.busy()) { a.slowFor = 0; return; }
  a.ema += (pdt * 1000 - a.ema) * 0.1;
  a.slowFor = a.ema > 28 ? a.slowFor + pdt : 0;
  if (a.slowFor < 4) return;
  const order = ['high', 'medium', 'low'], i = order.indexOf(ui.quality);
  a.stepped = true; if (i < 0 || i >= order.length - 1) return;
  ui.quality = order[i + 1]; syncMode(); saveNow();
  toast('Scene quality: ' + S3M.QUALITY[ui.quality].name, 'Lowered to keep the game smooth. Settings can change it back.', 'small', 4200);
}
function noteStorage() { if (!storageOK && !storageNoted) { storageNoted = true; log('Browser storage is unavailable here: progress will last until this tab closes. Settings has an export.', ''); } }

// =================================================================== input
// was the focused control reached with the keyboard (Tab) or with the pointer? (:focus-visible cannot tell us: Chromium
// switches it on for a mouse-focused button as soon as any key goes down)
let kbFocus = false;
window.addEventListener('pointerdown', () => { kbFocus = false; }, true);
window.addEventListener('keydown', (e) => { if (e.key === 'Tab') kbFocus = true; }, true);
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (dlg) { if (e.key === 'Escape') { e.preventDefault(); closeDialog(); } return; }
  const el = e.target, tag = el && el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  const k = e.key;
  if (k === ' ' || k === 'Spacebar') {
    // Space strikes, except when a control was focused with the keyboard: then it presses that control as usual
    if (tag === 'BUTTON' && kbFocus && el !== cv) return;
    e.preventDefault(); strike(); return;
  }
  if (k >= '1' && k <= '6') { showTab(TABS[Number(k) - 1].id); return; }
  if (k === 'ArrowDown' || k === ']') { e.preventDefault(); stairs(1); slowUpdate(); return; }
  if (k === 'ArrowUp' || k === '[') { e.preventDefault(); stairs(-1); slowUpdate(); return; }
  if (k === 'm' || k === 'M') { setMuted(!ui.muted); return; }
  if (k === 'f' || k === 'F') { toggleFull(); return; }
  if (k === 'Escape') hideTip();
});
document.addEventListener('keyup', (e) => { // a Space keyup must not also click a mouse-focused button
  if ((e.key === ' ' || e.key === 'Spacebar') && !dlg && e.target && e.target.tagName === 'BUTTON' && !kbFocus) e.preventDefault();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
window.addEventListener('pagehide', saveNow);
window.addEventListener('beforeunload', saveNow);

// ==================================================================== boot
const handle = { core: K, ui: ui, scene: sc, perf: perf, save: saveNow };
handle.scene3d = { // QA: the 3D scene (null in 2D), its figures and renderer.info, the quality switch
  get s3() { return s3; }, get mode() { return s3on() ? '3d' : '2d'; }, get quality() { return ui.quality; }, get off() { return s3Off; },
  setQuality(q) { if (!QUALITIES.some(x => x[0] === q)) return false; ui.quality = q; syncMode(); return true; },
  info() { return s3 ? Object.assign({ mode: s3on() ? '3d' : '2d (lost)' }, s3.info()) : { mode: '2d', quality: ui.quality, off: s3Off }; },
  auto: s3Auto, portraits: pq, get portraitGen() { return portraitGen; }
};
Object.defineProperty(handle, 'state', { get: () => state, enumerable: true });
window.DCIdle = handle;

syncMode();
refreshAll();
log(state.stats.time > 1 ? 'The descent continues on depth ' + state.depth + '.' : 'The stairs lead down into the dark. Depth 1.', 'new');
if (bootNote) { toast('Saved game unreadable', 'A new descent has begun (' + bootNote + '). The old data was set aside.', 'bad', 6000); log('The saved game could not be read: ' + bootNote + '.', 'hit'); }
if (bootOffline) offlineDialog(bootOffline);
noteStorage();
saveNow();
requestAnimationFrame((t) => { lastPerf = t; lastWall = Date.now(); frame(t); });
})();
