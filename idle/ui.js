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
  muted: '<svg viewBox="0 0 16 16"><path d="M2.5 6.2h2.3L8 3.4v9.2L4.8 9.8H2.5z"/><path d="M10.8 6l3.4 4M14.2 6l-3.4 4"/></svg>'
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
const ui = { muted: false, volume: 0.35, reduced: reducedMotionPref, buyMode: 1, tab: 'hero', recTab: 'ach', salvQ: 1, hintDone: false };
function applyUi(o) {
  if (!o || typeof o !== 'object') return;
  if (typeof o.muted === 'boolean') ui.muted = o.muted;
  if (typeof o.volume === 'number' && o.volume >= 0 && o.volume <= 1) ui.volume = o.volume;
  if (typeof o.reduced === 'boolean') ui.reduced = o.reduced || reducedMotionPref;
  if (o.buyMode === 1 || o.buyMode === 10 || o.buyMode === 'max') ui.buyMode = o.buyMode;
  if (TABS.some(t => t.id === o.tab)) ui.tab = o.tab;
  if (o.recTab === 'ach' || o.recTab === 'stats' || o.recTab === 'best') ui.recTab = o.recTab;
  if (o.salvQ >= 0 && o.salvQ <= 4) ui.salvQ = o.salvQ | 0;
  if (typeof o.hintDone === 'boolean') ui.hintDone = o.hintDone;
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
      state = K.load(D.ROSTERS, w.core);
      applyUi(w.ui);
      if (state.loadError) { sSet(SAVE_KEY + '-unreadable', raw); bootNote = state.loadError; }
      else if (typeof w.at === 'number') {
        const away = (Date.now() - w.at) / 1000;
        if (away > 5 && isFinite(away)) { const sum = K.applyOffline(state, away); if (away >= 60) bootOffline = sum; }
      }
    } else { sSet(SAVE_KEY + '-unreadable', raw); bootNote = 'the save was not valid'; }
  }
  if (!state) state = K.create(D.ROSTERS, { seed: newSeed() });
  K.drainEvents(state);
})();
function replaceState(s) { state = s; K.drainEvents(state); resetScene(); sel = null; lastWall = Date.now(); refreshAll(); }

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

function offlineDialog(s) {
  const lines = [];
  if (s.gold > 0) lines.push(['Gold earned', '+' + F(s.gold)]);
  if (s.xp > 0) lines.push(['Experience', '+' + F(s.xp)]);
  if (s.kills > 0) lines.push(['Monsters slain', F(s.kills)]);
  if (s.bosses > 0) lines.push(['Bosses defeated', F(s.bosses)]);
  if (s.levels > 0) lines.push(['Hero levels', '+' + s.levels]);
  if (s.depthGained > 0) lines.push(['Deepest depth', s.depthFrom + ' \u2192 ' + s.depthTo]);
  if (s.items > 0) lines.push(['Items found', F(s.items)]);
  if (s.deaths > 0) lines.push(['Deaths', F(s.deaths)]);
  const tl = s.tradeLevels || {};
  K.DEFS.trades.forEach((t) => { if (tl[t.id] > 0) lines.push([t.name, '+' + tl[t.id] + ' level' + (tl[t.id] > 1 ? 's' : '')]); });
  if (s.achievements && s.achievements.length) lines.push(['Achievements', '+' + s.achievements.length]);
  let sub = 'You were gone for ' + FT(s.requested) + '. The party fought on at ' + pct(s.efficiency) + ' pace';
  sub += s.capped ? ', for the first ' + FT(s.cap) + ' (the offline limit).' : '.';
  openDialog({ title: 'While you were away', sub, build: (b) => {
    if (!lines.length) b.appendChild(h('p.sub', { text: 'Nothing much happened down there.' }));
    lines.forEach((l) => b.appendChild(kvRow(l[0], l[1])));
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
        const s = K.load(D.ROSTERS, w.core);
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
          replaceState(K.create(D.ROSTERS, { seed: newSeed() })); ui.hintDone = false; sDel(SAVE_KEY); saveNow();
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
      list.appendChild(h('button.btn' + (p.depth >= bi.start && p.depth <= bi.end ? '.cur' : ''), { type: 'button', onclick: () => go(d) },
        bi.name + (bi.cycle ? ' ' + roman(bi.cycle + 1) : ''), h('span', { text: bi.start + (end > bi.start ? '\u2013' + end : '') })));
    }
    b.appendChild(list);
  }, buttons: [{ label: 'Stay here' }] });
}
function roman(n) { return ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] || String(n); }

// =================================================================== scene
const HERO_CLASS = 'Fighter';
const PARTY = K.DEFS.party;
const PARTY_RACE = { fighter: 'dwarf', rogue: 'human', cleric: 'human', ranger: 'elf', wizard: 'elf', barbarian: 'orc', paladin: 'human', warlock: 'tiefling' };
const BOLT = { ranger: '#e8d5a8', wizard: '#8fd0ff', warlock: '#c98af0', cleric: '#ffe9a0' };
const cv = $('scene'), wrap = $('scenewrap');
const sc = {
  ctx: cv.getContext('2d'), w: 0, h: 0, dpr: 1, t: 0, S: 100, heroX: 0, monX: 0, groundY: 0, needSize: true,
  fx: new D.Fx(64), mob: null, corpses: [], drops: [], bolts: [], rings: [], banner: null,
  heroLunge: 0, heroStrike: false, hurt: 0, flashA: 0, flashCol: '255,255,255', trans: 0, partyLunge: {}, monLunge: 0,
  budget: 6, pend: 0, pendCrit: false, deadT: 0, biome: 'dungeon', frames: 0
};
function resetScene() { sc.mob = null; sc.corpses.length = 0; sc.drops.length = 0; sc.bolts.length = 0; sc.rings.length = 0; sc.banner = null; sc.fx = new D.Fx(Math.max(40, sc.S * 0.6)); sc.trans = 0; sc.pend = 0; }
function sizeScene() {
  sc.needSize = false;
  const w = wrap.clientWidth, hh = wrap.clientHeight;
  if (w < 2 || hh < 2) return;
  // full device resolution, but never more than ~2.4 megapixels of backing store (very large HiDPI windows)
  const k = Math.max(1, Math.min(DPR(), Math.sqrt(2.4e6 / (w * hh))));
  if (w === sc.w && hh === sc.h && k === sc.dpr) return;
  sc.w = w; sc.h = hh; sc.dpr = k;
  cv.width = Math.round(w * k); cv.height = Math.round(hh * k);
  sc.S = Math.round(Math.min(hh * 0.46, w * (w < 520 ? 0.34 : 0.29)));
  sc.heroX = Math.round(w * 0.39); sc.monX = Math.round(w * 0.73);
  sc.fx.unit = Math.max(40, sc.S * 0.6);
  if (sc.mob) sc.mob.size = 0;
}
if (window.ResizeObserver) new ResizeObserver(() => { sc.needSize = true; }).observe(wrap);
window.addEventListener('resize', () => { sc.needSize = true; });

function mobSize(m) {
  const base = sc.S * 1.08 * clamp(m.h, 0.5, 1.4) * (m.boss ? 1.32 : 1);
  // the art reaches ~0.93 of its size above the feet: keep its head out from under the nameplate
  const plate = $('mobplate'), top = plate ? plate.offsetTop + plate.offsetHeight : 0;
  const room = sc.groundY > top + 40 ? (sc.groundY - top + 6) / (0.93 + (m.lift || 0)) : Infinity;
  return Math.round(Math.min(base, sc.h * 0.8, sc.w * 0.5, room));
}
function makeMob(mv, fresh) {
  const roster = D.ROSTERS[mv.biome] || D.ROSTERS.dungeon;
  const entry = (roster && roster[mv.index]) || { nm: mv.nm, undead: mv.undead };
  const info = D.monsterInfo(entry) || {};
  return { entry, boss: mv.isBoss, depth: mv.depth, maxHp: mv.maxHp, nm: mv.nm, h: info.h || entry.h || 1, lift: info.lift || 0,
    color: entry.color || '#c8c8c8', t: fresh ? 0 : 1, flash: 0, recoil: 0, size: 0, dying: 0 };
}
function killMob(live) {
  const m = sc.mob; if (!m) return;
  sc.mob = null;
  if (!live) return;
  m.dying = 0.0001; sc.corpses.push(m);
  if (sc.corpses.length > 4) sc.corpses.shift();
}
function monPos(m) { // feet x/y and the body centre for effects
  const size = m.size || (m.size = mobSize(m));
  return { x: sc.monX, y: sc.groundY, size, cx: sc.monX, cy: sc.groundY - size * (0.42 + m.lift) };
}
function spendFloat(important) {
  if (sc.budget >= 1) { sc.budget -= 1; return true; }
  return !!important && !ui.reduced && sc.fx.floats.length < 24;
}
function sceneHit(e) {
  const m = sc.mob, small = sc.w < 520;
  if (e.src === 'hero' || e.src === 'strike') { sc.heroLunge = 1; sc.heroStrike = e.src === 'strike'; }
  else {
    sc.partyLunge[e.src] = 1;
    const col = BOLT[e.src];
    if (col && m && !ui.reduced && sc.bolts.length < 16) { const p = partyPos(e.src); if (p) sc.bolts.push({ x0: p.x + p.size * 0.2, y0: p.y - p.size * 0.5, col, t: 0 }); }
  }
  if (!m) return;
  const own = e.src === 'hero' || e.src === 'strike';
  m.flash = Math.max(m.flash, own ? 1 : 0.35); m.recoil = Math.max(m.recoil, own ? 1 : 0.4);
  const p = monPos(m), important = e.src === 'strike' || (e.crit && e.src === 'hero');
  sc.pend += e.dmg; if (e.crit) sc.pendCrit = true;
  if (spendFloat(important)) {
    const crit = sc.pendCrit, dmg = sc.pend; sc.pend = 0; sc.pendCrit = false;
    const fs = (crit ? 26 : e.src === 'strike' ? 21 : 17) * (small ? 0.8 : 1);
    sc.fx.float(p.cx + rnd(-0.34, 0.34) * p.size, p.cy - rnd(-0.12, 0.34) * p.size, F(Math.round(dmg)) + (crit ? '!' : ''), crit ? '#ffd24a' : e.src === 'strike' ? '#ffb86b' : '#f3f3f3', fs);
    if (!ui.reduced) sc.fx.burst(p.cx + rnd(-0.1, 0.1) * p.size, p.cy, crit ? '#ffd24a' : m.color, crit ? 9 : 4, crit ? 2 : 1.3, sc.groundY);
  }
}
function sceneKill(e) {
  const m = sc.mob; if (!m) return;
  const p = monPos(m);
  killMob(true);
  if (!ui.reduced) sc.fx.burst(p.cx, p.cy, m.color, e.boss ? 36 : 12, e.boss ? 2.6 : 1.8, sc.groundY);
  sc.fx.float(p.cx, p.cy - p.size * 0.42, '+' + F(e.gold), '#ffd98a', (e.boss ? 24 : 16) * (sc.w < 520 ? 0.85 : 1));
  const n = ui.reduced ? 1 : e.boss ? 8 : 2 + (Math.random() < 0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) addDrop('gold', null, p);
  if (e.boss) addDrop('chest', null, p);
}
function addDrop(kind, item, p) {
  if (sc.drops.length > 36) sc.drops.shift();
  const S = sc.S;
  sc.drops.push({ kind, item, x: p.cx + rnd(-0.1, 0.1) * p.size, y: p.cy, vx: rnd(-1.1, 0.5) * S, vy: -rnd(1.4, 2.6) * S,
    gy: sc.groundY + rnd(-0.02, 0.1) * S, landed: 0, hold: kind === 'gold' ? rnd(0.25, 0.5) : 0.9,
    size: Math.round(S * (kind === 'gold' ? 0.15 : kind === 'chest' ? 0.3 : 0.26)) });
}
function sceneLoot(e) {
  const p = sc.mob ? monPos(sc.mob) : sc.corpses.length ? monPos(sc.corpses[sc.corpses.length - 1]) : { cx: sc.monX, cy: sc.groundY - sc.S * 0.4, size: sc.S };
  const it = e.item || {};
  addDrop('item', { slot: it.s || it.slot, quality: it.q, name: it.n || it.name }, p);
  if (e.auto !== 'salvaged') sc.fx.float(p.cx, p.cy - p.size * 0.6, it.n || it.name || 'Loot', D.qualityColor(it.q || 0), sc.w < 520 ? 11 : 13);
}
function sceneHeroHurt(e) {
  sc.hurt = 1; sc.monLunge = 1;
  if (spendFloat(false)) sc.fx.float(sc.heroX + rnd(-0.15, 0.15) * sc.S, sc.groundY - sc.S * rnd(0.7, 0.9), '\u2212' + F(Math.round(e.dmg)), e.kind === 'hit' ? '#ff7a85' : '#d9a8ff', (e.kind === 'hit' ? 15 : 19) * (sc.w < 520 ? 0.85 : 1));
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
function partyPos(id) { return partyLayout.find(p => p.id === id) || null; }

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

function drawScene() {
  if (sc.needSize) sizeScene();
  const ctx = sc.ctx, w = sc.w, hh = sc.h; if (!w) return;
  const S = sc.S, t = sc.t, calm = ui.reduced;
  ctx.setTransform(sc.dpr, 0, 0, sc.dpr, 0, 0);
  const info = D.drawBackdrop(ctx, w, hh, sc.biome, calm ? undefined : t);
  sc.groundY = Math.round(info.groundY);
  const gy = sc.groundY;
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
    if (m.boss && !dying) { // a smouldering floor glow marks the boss
      const g = ctx.createRadialGradient(p.x, gy, 2, p.x, gy, size * 0.62);
      g.addColorStop(0, 'rgba(255,90,60,' + (0.34 + (calm ? 0 : Math.sin(t * 3) * 0.08)) + ')'); g.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.save(); ctx.translate(p.x, gy); ctx.scale(1, 0.3); ctx.translate(-p.x, -gy); ctx.fillStyle = g; ctx.fillRect(p.x - size, gy - size, size * 2, size * 2); ctx.restore();
    }
    shadow(ctx, p.x, gy + 3, size * 0.3 * (dying ? 1 + dying * 0.3 : 1), 0.5 * alpha * (m.lift ? 0.6 : 1));
    const hover = m.lift && !calm ? Math.sin(t * 1.7) * size * 0.015 : 0;
    fig(ctx, (x, y, s) => D.drawMonster(ctx, m.entry, x, y, s, { alpha, flash: calm ? 0 : m.flash * 0.45 }), p.x, gy - m.lift * size, size, {
      dx: (1 - inP) * S * 0.45 + m.recoil * S * 0.035 - lunge * S * 0.2, dy: hover + (dying ? dying * size * 0.05 : (calm ? 0 : Math.sin(t * 1.9 + 1) * 1.2)),
      sq: dying ? 1 + dying * 0.28 : 1 });
  };
  for (const c of sc.corpses) drawMob(c, c.dying);
  if (sc.mob) drawMob(sc.mob, 0);

  // ---- bolts from the casters and the ranger
  if (sc.bolts.length) {
    const tx = sc.monX, ty = sc.mob ? monPos(sc.mob).cy : gy - S * 0.45;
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
  // ---- gold, chests and loot on the floor
  for (const d of sc.drops) {
    let x = d.x, y = d.y, a = 1;
    if (d.landed > d.hold) { const p = clamp((d.landed - d.hold) / 0.4, 0, 1), e = p * p; x = lerp(d.x0, sc.heroX, e); y = lerp(d.y0, gy - S * 0.45, e); a = 1 - e; }
    const cy = Math.round(y - d.size * 0.5), o = { alpha: a, align: 'bottom' };
    if (d.kind === 'gold') D.drawObject(ctx, 'gold', Math.round(x), cy, d.size, o);
    else if (d.kind === 'chest') D.drawObject(ctx, 'chest-gold', Math.round(x), cy, d.size, o);
    else D.drawItem(ctx, d.item, Math.round(x), cy, d.size, o);
  }
  // ---- rings (level up, ascend)
  for (const r of sc.rings) {
    if (r.t <= 0) continue; // staggered rings wait their turn
    ctx.save(); ctx.globalAlpha = (1 - r.t) * 0.9; ctx.strokeStyle = r.col; ctx.lineWidth = Math.max(1.5, S * 0.03 * (1 - r.t));
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r * easeOut(r.t), r.r * easeOut(r.t) * 0.34, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  sc.fx.draw(ctx);
  ctx.restore();

  // ---- screen-space overlays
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
let lastKillLog = 0, packNoteAt = 0;
function onEvent(e, live) {
  switch (e.t) {
    case 'hit':
      if (live) { sceneHit(e); if (e.src === 'strike') sfx(e.crit ? 'crit' : 'hit', 0.07); else if (e.crit && e.src === 'hero') sfx('crit', 0.5); else if (e.src === 'hero') sfx('hit', 0.45); }
      break;
    case 'miss':
      if (live && sc.mob && spendFloat(false)) { const p = monPos(sc.mob); sc.fx.float(p.cx + rnd(-0.2, 0.2) * p.size, p.cy - p.size * 0.2, 'miss', '#8a97a1', 13); }
      if (live && e.src === 'strike') sfx('miss', 0.1);
      break;
    case 'heroHurt':
      if (live) { sceneHeroHurt(e); sfx('playerHurt', 0.7); }
      break;
    case 'spawn': break; // the scene picks the new monster up from the view
    case 'kill':
      if (live) { sceneKill(e); sfx(e.boss ? 'vault' : 'monsterDie', 0.35); if (!e.boss) sfx('gold', 0.9); } else killMob(false);
      if (!e.boss && performance.now() - lastKillLog > 1800) { lastKillLog = performance.now(); log('Slew ' + e.nm + '  +' + F(e.gold) + ' gold'); }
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
      if (live) { sc.trans = 1; sfx('stairs', 0.6); }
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
        sfx('levelUp', 1.2); sc.rings.push({ x: sc.heroX, y: sc.groundY, r: sc.S * 0.9, t: 0, dur: 0.7, col: '#ffd98a' });
        if (!ui.reduced) sc.fx.burst(sc.heroX, sc.groundY - sc.S * 0.5, '#ffd98a', 18, 2.2);
        sc.fx.float(sc.heroX, sc.groundY - sc.S * 1.02, 'LEVEL ' + e.level, '#ffd98a', sc.w < 520 ? 15 : 19);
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
      break;
    case 'revive': log('The hero rises again.', 'good'); break;
    case 'ascend':
      resetScene(); sc.flashCol = '200,170,255'; sc.flashA = 1; banner('Ascended', '+' + F(e.runes) + ' rune' + (e.runes === 1 ? '' : 's') + ' from depth ' + e.depth, '#e6d8ff', 3);
      for (let i = 0; i < 3; i++) sc.rings.push({ x: sc.heroX, y: sc.groundY, r: sc.S * (1 + i * 0.6), t: -i * 0.15, dur: 1, col: '#c9b3f5' });
      log('Ascended from depth ' + e.depth + ' with ' + F(e.runes) + ' rune' + (e.runes === 1 ? '' : 's') + '. The descent begins anew.', 'magic');
      toast('Ascended', '+' + F(e.runes) + ' rune' + (e.runes === 1 ? '' : 's'), 'rune', 4200); sfx('vault'); sel = null; dirtyGear = true;
      break;
    case 'catchup': {
      const bits = [];
      if (e.gold > 0) bits.push('+' + F(e.gold) + ' gold');
      if (e.kills > 0) bits.push(F(e.kills) + ' kills');
      if (e.depthGained > 0) bits.push('depth ' + e.depthTo);
      toast('Caught up ' + FT(e.seconds || e.requested || 0), bits.join(' \u00b7 ') || null, 'small');
      resetScene(); dirtyGear = true;
      break;
    }
  }
}

// ============================================================ static chrome
icon($('btnUp'), 'up'); icon($('btnDown'), 'down'); icon($('btnSettings'), 'gear');
(function () { const c = hidpi($('icoGold'), 18, 18); D.drawObject(c, 'gold', 9, 9, 18); const e = hidpi($('heroEmblem'), 38, 38); D.drawHero(e, HERO_CLASS, 19, 38, 76); })();
const R = {}; ['cGold', 'cShards', 'cRunes', 'chipRunes', 'cDps', 'cGps', 'dDepth', 'dBiome', 'dDesc', 'dKills', 'dKillsK', 'dKillBar', 'dBoss', 'btnAuto', 'btnUp', 'btnDown', 'btnDepth',
  'mobplate', 'mpName', 'mpLv', 'mpHpBar', 'mpHp', 'mpTimer', 'mpTimerBar', 'mpTimerTxt', 'mpAbil', 'hint', 'hLv', 'hHpBar', 'hHp', 'hXpBar', 'hXp', 'btnStrike', 'btnMute', 'btnSettings', 'tabs', 'panels']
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

// ---------------------------------------------------------------- HUD parts
let heroView = null, abilKey = null;
function fastHud() {
  const mv = V.monster(state), m = sc.mob;
  // keep the scene's monster in step with the simulation (covers travel, catch-up and outside ticks)
  if (mv.alive) { if (!m || m.depth !== mv.depth || m.boss !== mv.isBoss || m.maxHp !== mv.maxHp || m.nm !== mv.nm) { sc.mob = makeMob(mv, true); } }
  else if (m) killMob(false);
  const bk = V.biome(mv.depth).key; if (D.ROSTERS[bk] && sc.biome !== bk) sc.biome = bk;
  T(R.mpName, mv.name); T(R.mpLv, 'Lv ' + mv.lvl + (mv.undead ? ' \u00b7 undead' : ''));
  C(R.mobplate, 'boss', mv.isBoss); C(R.mobplate, 'dim', !mv.alive);
  W(R.mpHpBar, mv.alive ? mv.hp / mv.maxHp : 0); T(R.mpHp, mv.alive ? F(Math.ceil(mv.hp)) + ' / ' + F(mv.maxHp) : '\u2026');
  if (mv.isBoss) { W(R.mpTimerBar, mv.bossTimeLeft / mv.bossTime); T(R.mpTimerTxt, mv.bossTimeLeft.toFixed(1) + 's'); C(R.mpTimer, 'low', mv.bossTimeLeft < mv.bossTime * 0.25); }
  const key = mv.abilities.map(a => a.id).join(',');
  if (key !== abilKey) {
    abilKey = key; if (tipFor && R.mpAbil.contains(tipFor)) hideTip();
    R.mpAbil.textContent = '';
    mv.abilities.forEach((a) => { const b = h('button.abil', { type: 'button', 'aria-label': a.name + ': ' + a.desc, text: a.name }); setTip(b, () => [h('div.tt-name', { text: a.name }), h('div', { text: a.desc })]); R.mpAbil.appendChild(b); });
  }
  if (heroView) { const hp = state.hero.dead ? 0 : state.hero.hp; W(R.hHpBar, hp / heroView.maxHp); T(R.hHp, state.hero.dead ? 'Fallen' : F(Math.ceil(hp)) + ' / ' + F(heroView.maxHp)); C(R.hHpBar.parentNode, 'dead', state.hero.dead); }
}
function updHeader() {
  const hv = heroView, rates = V.rates(state);
  T(R.cGold, F(Math.floor(state.gold))); T(R.cShards, F(state.shards)); T(R.cRunes, F(state.runes));
  SHOW(R.chipRunes, state.runes > 0 || state.stats.runes > 0);
  T(R.cDps, F(hv.totalDps)); T(R.cGps, F(rates.goldPerSec));
  T(R.hLv, hv.level); W(R.hXpBar, hv.xp / hv.xpNext); T(R.hXp, F(Math.floor(hv.xp)) + ' / ' + F(hv.xpNext) + ' xp');
  const p = V.progress(state);
  T(R.dDepth, p.depth); T(R.dBiome, p.biome.name + (p.biome.cycle ? ' ' + roman(p.biome.cycle + 1) : '')); T(R.dDesc, p.biome.desc);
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
    ['armor', 'Armour'], ['gold', 'Gold find'], ['xp', 'Experience'], ['drop', 'Item find'], ['kill', 'Time per kill'], ['boss', 'Next boss']].forEach((s) => {
    st[s[0]] = h('span.v'); kv.appendChild(h('div.row', h('span.k', { text: s[1] }), st[s[0]]));
  });
  P.el.appendChild(kv);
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
  };
})();

// -------------------------------------------------------------- Party panel
function drawPortrait(cvs, cls, race, locked) {
  const c = hidpi(cvs, 52, 52);
  if (locked) {
    const sp = D.heroSprite(cls, race);
    if (sp && sp.shade) { const hh2 = 46, ww = hh2 * sp.aspect; c.globalAlpha = 0.85; c.drawImage(sp.shade, 26 - ww / 2, 4, ww, hh2); c.globalAlpha = 1; return; }
    D.drawHero(c, cls, 26, 26, 50, { race, alpha: 0.15 }); return;
  }
  D.drawHero(c, cls, 26, 52, 104, { race });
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
      const r = rows[m.id], ps = m.hired ? 'h' : 'l';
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
  out.push(h('div.tt-stats', it.stats.map(s => h('div', { text: s.text }))));
  if (it.compare) { out.push(h('hr')); out.push(cmpNode(it.compare)); }
  return out;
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
  add(P.el, h('div.gear-top', doll, detail));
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
    const key = it ? [it.id, it.up, it.equipped, it.reforgeCost, state.shards >= (it.reforgeCost || 0), it.compare ? [it.compare.dDps, it.compare.dHp, it.compare.dArmor].join('/') : ''].join('|') : 'none:' + (slotDef ? slotDef.id : '');
    if (key === detKey) return; detKey = key;
    const hadFocus = detail.contains(document.activeElement) ? document.activeElement.getAttribute('data-act') : null;
    detail.textContent = '';
    if (!it) { add(detail, h('div.d-empty', { text: slotDef ? 'Nothing worn on the ' + slotDef.name.toLowerCase() + ' slot yet.' : 'Select a slot or a pack item to inspect it.' })); return; }
    add(detail, h('div.d-name', { text: it.name + (it.up ? ' +' + it.up : ''), style: 'color:' + D.qualityColor(it.q) }),
      h('div.d-sub', { text: it.quality + ' ' + it.slot + ' \u00b7 item level ' + it.il + (it.equipped ? ' \u00b7 worn' : '') + ' \u00b7 reforged ' + it.up + '/' + it.maxUp }),
      h('div.d-stats', it.stats.map(s => h('div', { text: s.text }))));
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
    if (hadFocus) { const again = detail.querySelector('[data-act="' + hadFocus + '"]'); if (again) again.focus({ preventScroll: true }); }
  }
  let dollDrawn = false;
  P.update = () => {
    if (!dollDrawn) { dollDrawn = true; const c = hidpi(dh, 150, 150); D.drawHero(c, HERO_CLASS, 75, 72, 150); }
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
  add(P.el, h('div.sec-h', h('h2.display', { text: 'Trades' })), h('p.sec-sub', { text: 'The party works one trade between fights. Levels are permanent: they survive Ascension.' }));
  K.DEFS.trades.forEach((d) => {
    const c = h('canvas', { 'aria-hidden': 'true' });
    const r = rows[d.id] = { lv: h('span.sklv'), st: h('span.t-state'), bar: h('i'), bonus: h('span.t-bonus'), xp: h('span'), c, drawn: false };
    r.b = h('button.skcard.trade', { type: 'button', 'aria-pressed': 'false', onclick: () => { act(A.setTrade(state, d.id), 'potion'); } }, c,
      h('div.skbody', h('div', h('span.t-name', { text: d.name }), r.lv, r.st), h('div.skbar', r.bar), h('div.t-line', r.bonus, r.xp), h('div.t-desc', { text: d.desc })));
    r.icon = ICON[d.id] || 'ore';
    P.el.appendChild(r.b);
  });
  P.update = () => {
    V.trades(state).rows.forEach((t) => {
      const r = rows[t.id];
      if (!r.drawn) { r.drawn = true; const c = hidpi(r.c, 46, 46); D.drawObject(c, r.icon, 23, 23, 30); }
      T(r.lv, 'Lv ' + t.level); T(r.st, t.active ? 'Working' : 'Idle'); C(r.b, 'active', t.active); AT(r.b, 'aria-pressed', t.active);
      W(r.bar, t.progress); T(r.bonus, t.bonusText);
      T(r.xp, t.level >= 99 ? 'mastered' : F(Math.floor(t.xpIntoLevel)) + ' / ' + F(t.xpForLevel) + ' xp' + (t.active ? ' \u00b7 ' + F(t.xpPerSec) + '/s' : ''));
    });
  };
})();

// ------------------------------------------------------------- Ascend panel
function ascendConfirm() {
  const p = V.prestige(state);
  if (!p.available) { sfx('error', 0.4); return; }
  confirmDialog('Ascend?', 'Climb back to the surface and begin the descent again, stronger.', 'Ascend for ' + F(p.runesNow) + ' rune' + (p.runesNow === 1 ? '' : 's'), () => { if (!A.ascend(state)) sfx('error'); else saveNow(); slowUpdate(); },
    (b) => {
      add(b, h('h3.sub-h', { text: 'You gain' }), h('ul.plain', h('li', { text: F(p.runesNow) + ' rune' + (p.runesNow === 1 ? '' : 's') + ' to spend on permanent rune tracks' })),
        h('h3.sub-h', { text: 'You lose' }), h('ul.plain', h('li', { text: 'Gold, shards, depth progress and hero level' }), h('li', { text: 'Training, the hired party, all gear and the pack' })),
        h('h3.sub-h', { text: 'You keep' }), h('ul.plain', h('li', { text: 'Trades, runes and rune tracks, achievements, records and settings' })));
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
  const beasts = []; let bestBuilt = false;
  function buildBest() {
    bestBuilt = true;
    K.DEFS.biomes.forEach((bi, bIdx) => {
      const metN = h('span'), g = h('div.best-grid');
      add(subs.best, h('div.best-biome', bi.name, metN), g);
      const roster = D.ROSTERS[bi.key] || [];
      for (let i = 0; i < 20; i++) {
        const entry = roster[i], c = h('canvas', { 'aria-hidden': 'true' });
        const b = h('button.beast.unseen', { type: 'button', 'aria-label': 'Unknown creature' }, c);
        const rec = { b, c, entry, n: bIdx * 20 + i, seen: false, drawn: false, metN, bi };
        setTip(b, () => rec.seen && entry ? [h('div.tt-name', { text: cap1(entry.nm) }), h('div.tt-sub', { text: bi.name + ' \u00b7 depth ' + (rec.n + 1) + ' \u00b7 level ' + entry.lvl + (entry.undead ? ' \u00b7 undead' : '') }),
          entry.abilities && entry.abilities.length ? h('div.tt-stats', { text: entry.abilities.map(a => (K.DEFS.abilities[a] || {}).name || a).join(', ') }) : null] : [h('div.tt-sub', { text: 'Not yet met (depth ' + (rec.n + 1) + ').' })]);
        beasts.push(rec); g.appendChild(b);
      }
    });
  }
  P.paintSome = () => { // called from the frame loop while the bestiary is open
    if (!bestBuilt || ui.tab !== 'records' || ui.recTab !== 'best') return;
    let n = 0;
    for (const r of beasts) { if (r.seen && !r.drawn) { r.drawn = true; if (r.entry) { const c = hidpi(r.c, 58, 58); D.drawMonster(c, r.entry, 29, 29, 56); } if (++n >= 4) break; } }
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
    drawScene();
    if (nowPerf - lastSlow > 210) { lastSlow = nowPerf; slowUpdate(); }
    panels.records.paintSome();
    if (wall - lastSave > 15000) { saveNow(); noteStorage(); }
  } catch (err) { if (loopErr++ < 3) console.error(err); }
  const cost = performance.now() - t0; perf.n++; perf.sum += cost; if (cost > perf.max) perf.max = cost;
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
Object.defineProperty(handle, 'state', { get: () => state, enumerable: true });
window.DCIdle = handle;

refreshAll();
log(state.stats.time > 1 ? 'The descent continues on depth ' + state.depth + '.' : 'The stairs lead down into the dark. Depth 1.', 'new');
if (bootNote) { toast('Saved game unreadable', 'A new descent has begun (' + bootNote + '). The old data was set aside.', 'bad', 6000); log('The saved game could not be read: ' + bootNote + '.', 'hit'); }
if (bootOffline) offlineDialog(bootOffline);
noteStorage();
saveNow();
requestAnimationFrame((t) => { lastPerf = t; lastWall = Date.now(); frame(t); });
})();
