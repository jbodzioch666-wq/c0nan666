/* ==========================================================================
 * DEPTHCRAWL AFK - main.js  (the loop: time, saves, offline catch-up; joins the rules, the scene and the UI)
 * ==========================================================================
 * requestAnimationFrame: real dt (clamped to 0.25 s) times the time scale goes into AFK.step; its events go to the scene
 * (AFKScene) and the log (AFKUI). The save sits in localStorage under 'depthcrawl-afk' as JSON { v, lastSeen (ms),
 * save (AFK.serialize) }, written every 10 s, when the tab is hidden and before unload. On load the time since lastSeen
 * runs through AFK.offline and the summary is shown; a tab that comes back after more than 30 s does the same for the gap
 * (a shorter gap is stepped at once, without the scene).
 *
 * Debug hook (tests): window.__afk = { state, view(), scene, ui, timeScale (get/set), advance(seconds) (steps the game
 *   in 0.05 s slices through the scene and the UI), save(), load(), awayFor(seconds) (moves lastSeen back and reloads
 *   the page), newGame(o), lastOffline, setLevel(n) (a hero of level n, full health), grantGear(tier, rar) (every slot
 *   in the class's own weapons and armour family, rings and amulet, and food of the tier) }
 * ========================================================================== */
(function () {
  'use strict';
  var A = window.AFK, D = window.AFK_DATA;
  var SND = window.AFKSound || null;   // (sound.js)
  var KEY = 'depthcrawl-afk';
  var S = null, ui = null, scene = null, timeScale = 1, lastWall = 0, saveT = 0, lastOffline = null, hiddenAt = 0;

  // ---- save ----------------------------------------------------------------------
  // the realm follows the real clock (daily tasks, "heroes active"): AFK.syncClock with the time and the time zone
  function clock(ms) { if (S && S.realm) A.syncClock(S, ms == null ? Date.now() : ms, new Date().getTimezoneOffset()); }
  function save() {
    if (!S) return;
    clock();
    try { localStorage.setItem(KEY, JSON.stringify({ v: 1, lastSeen: Date.now(), save: A.serialize(S) })); } catch (e) { /* storage refused */ }
    noteChar();
  }

  // ---- characters (2026-12-21) ------------------------------------------------------
  // several heroes in one browser: the one being played keeps its save under KEY (as before); the others wait under
  // CHAR_KEY + id with their own lastSeen, so a hero taken up again catches up on its time away like any return.
  // The roster (ROSTER_KEY) is { cur: id, list: [{ id, name, cls, people, lvl, seen }] }.
  var ROSTER_KEY = 'depthcrawl-afk-chars', CHAR_KEY = 'depthcrawl-afk-char:', MAX_CHARS = 8;
  function roster() {
    var r = null;
    try { r = JSON.parse(localStorage.getItem(ROSTER_KEY) || 'null'); } catch (e) { r = null; }
    if (!r || !r.list) r = { cur: null, list: [] };
    // an entry with no save behind it (not the one being played, nor waiting in its slot) is dropped
    // (people follows from the class: an entry written before the races went may name another)
    r.list.forEach(function (c) { if (D.CLASSES[c.cls]) c.people = D.CLASSES[c.cls].people; });
    r.list = r.list.filter(function (c) { if (c.id === r.cur) return true; try { return !!localStorage.getItem(CHAR_KEY + c.id); } catch (e) { return true; } });
    return r;
  }
  function putRoster(r) { try { localStorage.setItem(ROSTER_KEY, JSON.stringify(r)); } catch (e) { /* ignore */ } }
  function newCharId() { return 'h' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  // the hero being played, in the roster (a save from before characters existed joins it here)
  function noteChar() {
    if (!S) return;
    var r = roster();
    if (!r.cur || !r.list.some(function (c) { return c.id === r.cur; })) { r.cur = newCharId(); r.list.push({ id: r.cur }); }
    var c = r.list.filter(function (x) { return x.id === r.cur; })[0];
    c.name = S.name || 'Hero'; c.cls = S.cls; c.people = S.people; c.lvl = S.hero.lvl; c.seen = Date.now();
    putRoster(r);
  }
  // put the hero being played away in its own slot (KEY emptied); false when storage refused
  function shelve() {
    if (!S) return true;
    save();
    var r = roster(), raw = localStorage.getItem(KEY);
    try { if (raw && r.cur) localStorage.setItem(CHAR_KEY + r.cur, raw); localStorage.removeItem(KEY); } catch (e) { return false; }
    return true;
  }
  // stop saving this page's state and reload (boot reads KEY and runs the time away)
  function reloadAs() {
    window.removeEventListener('beforeunload', save); window.removeEventListener('pagehide', save);
    S = null; location.reload();
  }
  function charList() {
    var r = roster();
    return r.list.map(function (c) { return { id: c.id, name: c.name, cls: c.cls, people: c.people, lvl: c.lvl, seen: c.seen, cur: c.id === r.cur && !!S }; });
  }
  function switchChar(id) {
    var r = roster(); if (!r.list.some(function (c) { return c.id === id; })) return 'unknown';
    if (id === r.cur && S) return null;
    var raw = localStorage.getItem(CHAR_KEY + id); if (!raw) return 'missing';
    if (!shelve()) return 'storage';
    r = roster(); r.cur = id; putRoster(r);   // (before the slot is emptied: roster() drops entries with no save behind them)
    try { localStorage.setItem(KEY, raw); localStorage.removeItem(CHAR_KEY + id); } catch (e) { return 'storage'; }
    reloadAs(); return null;
  }
  function readSave() {
    try { var raw = localStorage.getItem(KEY); if (!raw) return null; var o = JSON.parse(raw); return { S: A.deserialize(o.save), lastSeen: o.lastSeen || Date.now() }; }
    catch (e) { console.warn('save unreadable: ' + (e && e.message)); return null; }
  }

  // ---- the scene's labels ----------------------------------------------------------
  function matName(k) { return D.MATS[k] ? D.MATS[k].name : k; }
  function text(e) {
    if (e.type === 'gather') return '+' + e.n + ' ' + matName(e.out) + (e.gem ? ', +1 ' + matName(e.gem) : '');
    if (e.type === 'craft') {
      if (e.burnt) return 'Burnt!';
      if (e.item) return e.item.name;
      var R = D.RECIPES[e.recipe];
      if (R.ench) return R.name.replace(/ \(.*\)$/, '');
      return R.tool ? R.name : '+' + (e.n || 1) + ' ' + matName(e.out);
    }
    if (e.type === 'lootGoods') {
      var l = (e.goodsList && e.goodsList.length ? e.goodsList : e.goods ? [e.goods] : []).map(function (g) { return '+' + g.n + ' ' + matName(g.key); });
      if (e.ess) l.push('+' + e.ess.n + ' ' + matName(e.ess.key));
      return l.length ? l.join(', ') : null;
    }
    if (e.type === 'tradeLevel') return D.TRADES[e.trade].name;
    if (e.type === 'buff') return matName(e.key);
    if (e.type === 'eat') return matName(e.food);
    if (e.type === 'drink') return matName(e.potion);
    if (e.type === 'collect') return D.COLLECTIBLES[e.key] ? D.COLLECTIBLES[e.key].name : e.name;
    return null;
  }
  function heroSpec() { var g = {}; D.SLOTS.forEach(function (s) { var it = S.gear[s]; g[s] = it ? { tier: it.tier, rar: it.rar, base: it.base, fam: it.fam || (D.BASES[it.base] && D.BASES[it.base].fam) || null } : null; }); 
    // (the tools the hero works with: their own gathering tools and tempering; for crafts the best metal they can smith)
    var sl = S.trades.smithing ? S.trades.smithing.lvl : 1, smith = 1; D.TIERS.forEach(function (T) { if (T.lvl <= sl) smith = Math.max(smith, T.t); });
    return { cls: S.cls, people: S.people, gear: g, headgear: S.settings.headgear, tools: Object.assign({}, S.tools), temper: Object.assign({}, S.temperTools || {}), smith: smith }; }
  function context() {
    var t = S.tasks[0];
    if (t && t.type === 'fight') return { mode: 'fight', zone: t.zone };
    if (t && t.type === 'gather') { var N = D.NODES[t.node]; return atHome({ mode: 'work', trade: N.trade, tier: N.tier, node: t.node }); }
    if (t && t.type === 'craft') { var R = D.RECIPES[t.recipe]; return atHome({ mode: 'work', trade: R.trade, tier: R.tier, slot: R.ench ? R.ench.slot : null, kind: R.trade === 'cooking' || R.trade === 'alchemy' ? String(R.out).replace(/\d+$/, '') : undefined }); }
    return null;   // no task: the place stays as it was
  }
  // the room of the hero's own house a trade is worked in (house3d.js says which), or null: no such room, not built, the house not open yet
  function homeRoom(trade) {
    var H = window.AFKPlaces && window.AFKPlaces.get('house'), r = S && H && H.workRoom ? H.workRoom[trade] : null;
    return r && S.hero.lvl >= D.CONST.houseLvl && S.house[r] >= 1 ? r : null;
  }
  // work is done at home where the house has the room for it: the house as a place, at that trade's station (work: the real thing, not a look round)
  function atHome(c) { return homeRoom(c.trade) ? { mode: 'place', id: 'house', focus: 'work:' + c.trade, trade: c.trade, tier: c.tier, node: c.node, slot: c.slot, kind: c.kind, work: true } : c; }
  // the coat or plumage bought at the Exchange for the companion of a kind (realm.unlocks), or null
  function coatOf(fam) { var u = (S.realm && S.realm.unlocks) || [], c = null; u.forEach(function (k) { if (D.UNLOCKS[k] && D.UNLOCKS[k].pet === fam) c = k; }); return c; }
  var ctxShown = null, viewNote = null;
  function sameCtx(a, b) { return !!(a && b && a.mode === b.mode && (a.mode === 'place' ? a.id === b.id && a.trade === b.trade : a.mode === 'fight' ? a.zone === b.zone : a.trade === b.trade)); }
  // a place picked in the left menu (a trade page, the Combat page's zone) shown for a while when the hero is not there (ui.viewPlace)
  function previewCtx() {
    var pv = ui.viewPlace ? ui.viewPlace() : null; if (pv && pv.mode === 'work') pv = atHome(pv);
    if (!pv || sameCtx(pv, context())) return null;
    pv.preview = true; return pv;
  }
  function noteView(pv) {
    if (!viewNote) { var st = document.getElementById('stage'); if (!st) return; viewNote = document.createElement('div'); viewNote.className = 'viewnote'; st.appendChild(viewNote); }
    var pd = pv && pv.mode === 'place' && !pv.trade && window.AFKPlaces ? window.AFKPlaces.get(pv.id) : null;
    var t = pv ? 'Viewing ' + (pd ? pd.name : pv.mode === 'fight' ? (A.zoneById(pv.zone) || {}).name : D.TRADES[pv.trade].name) : '';
    // (a 3D place stays as long as its page is open: a button goes back to the hero's own work - ui.placeLeave)
    // (over a showpiece of the hall only "Back": the banner is the piece's)
    var bare = pd && document.getElementById('stage').classList.contains('capped'), back = pd ? (S.tasks[0] && ui.taskName ? 'Back to ' + ui.taskName(S.tasks[0]) : 'Back to the hero') : '', k = t + '|' + back + (bare ? '|' : '');
    if (viewNote.getAttribute('data-k') !== k) {
      viewNote.setAttribute('data-k', k); viewNote.textContent = t;
      if (pd) { var b = document.createElement('button'); b.className = 'btn xs ghost'; b.textContent = bare ? 'Back' : back; b.title = back; b.addEventListener('click', function () { ui.placeLeave(); }); viewNote.appendChild(b); }
    }
    viewNote.classList.toggle('place', !!pd); viewNote.style.display = pv ? '' : 'none';
  }
  // the shown place's state, asked of the UI a few times a second and at once when the place or the save changes (ui.placeDirty)
  var pdAt = 0, pdId = null;
  function placeData(c) {
    var now = performance.now(), id = c.id + ':' + (c.trade || '') + ':' + (c.node || ''), d; if (id === pdId && now - pdAt < 300 && !ui.placeDirty) return;
    pdId = id; pdAt = now; ui.placeDirty = false;
    d = ui.placeData(c.id); if (d && c.trade) { d.work = c.trade; if (!c.preview) { d.node = c.node; d.tier = c.tier; d.kind = c.kind; } if (c.slot) d.slot = c.slot; }   // (what is worked there: its bench stands ready)
    scene.placeData(d);
  }
  function syncScene(v) {
    var pv = previewCtx();
    var c = pv || context() || (ctxShown && !ctxShown.preview ? ctxShown : null) || { mode: 'fight', zone: A.zoneForLevel(S.hero.lvl).id };
    if (SND) SND.ambience(c);
    if (!scene) return;
    scene.setHero(heroSpec());
    if (scene.setCompanion) scene.setCompanion(v.pet ? Object.assign({ coat: coatOf(v.pet.fam) }, v.pet) : null);
    if (scene.setMount && window.AFKMount) scene.setMount(window.AFKMount.chosen(S));
    noteView(pv);
    ctxShown = c;
    scene.setContext(c);
    if (c.mode === 'place') placeData(c);
    scene.sync(v);
  }

  // ---- stepping ------------------------------------------------------------------------
  function step(dt, toScene) {
    var E = A.step(S, dt);
    if (E.length) {
      // (while the scene shows a previewed place, the hero's real work is not drawn there: scene.sync puts it right on the way back)
      if (toScene && scene && !previewCtx()) { var c = context(); if (c) { ctxShown = c; scene.setContext(c); } scene.events(E); }
      ui.events(E);
      if (toScene && SND) SND.events(E);
    }
    return E;
  }
  function runOffline(secs, show) {
    if (!(secs > 1)) return null;
    var sum = A.offline(S, secs);
    clock();   // (the realm ran its clock on through the absence; now it is the real time again)
    lastOffline = { summary: sum, seconds: secs };
    if (show && (secs >= 60)) ui.showOffline(sum, secs);
    save();
    return sum;
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (!S) { lastWall = now; if (SND) SND.ambience(null); return; }
    var dt = lastWall ? (now - lastWall) / 1000 : 0; lastWall = now;
    if (document.hidden) return;
    if (dt > 0.25 && SND) SND.skip(dt > 2 ? 600 : 250);   // (what piled up in a slow frame or an absence is not heard)
    if (dt > 30) { runOffline(dt, true); dt = 0; }
    else if (dt > 2) { step(dt * timeScale, false); dt = 0; }
    else if (dt > 0.25) { step(dt * timeScale, true); dt = 0; }   // (a slow frame: the scene still hears of it)
    var gdt = Math.min(0.25, dt) * timeScale;
    if (gdt > 0) step(gdt, true);
    var v = A.view(S);
    syncScene(v);
    if (scene) scene.frame(gdt || 0.0001);
    ui.frame(v);
    saveT += dt; if (saveT > 10) { saveT = 0; save(); }
  }

  // ---- the game object the UI acts through --------------------------------------------------
  var game = {
    get state() { return S; }, homeRoom: homeRoom,
    // an action; then the realm's checks at once (achievements, realm firsts, milestones), not at the next realm minute
    act: function (fn) {
      if (!S) return null; var b4 = SND && SND.before(S), r = fn(S);
      if (SND) SND.after(b4, S);
      if (S && S.realm) { var E = A.realmChecks(S, []); if (E.length) ui.events(E); }
      ui.refresh(); save(); return r;
    },
    // food, a potion or an elixir from the bag: its events go to the scene and the log like the loop's
    use: function (key) {
      if (!S) return null; var r = A.useItem(S, key);
      if (r && r.events && r.events.length) { if (scene) scene.events(r.events); ui.events(r.events); }
      ui.refresh(); save(); return r;
    },
    start: function (o) {
      var S0 = S;
      S = A.newGame({ name: o.name, cls: o.cls, seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, now: Date.now(), tz: new Date().getTimezoneOffset() });
      A.setTask(S, { type: 'fight', zone: 'bramblewood' });
      // a new game over a hero being played (import, the debug hook) replaces that hero in its roster entry
      var r = roster(), had = S0 && r.cur && r.list.some(function (c) { return c.id === r.cur; });
      if (!had) { r.cur = newCharId(); r.list.push({ id: r.cur }); }
      delete r.back; putRoster(r);
      ctxShown = null; if (scene) scene.reset(); save(); ui.hideNewGame(); if (ui.newHero) ui.newHero(); ui.refresh();
    },
    save: function () { save(); },
    exportSave: function () { return S ? A.serialize(S) : ''; },
    importSave: function (txt) {
      try { var n = A.deserialize(String(txt).trim()); S = n; clock(); ctxShown = null; if (scene) scene.reset(); save(); ui.refresh(); return null; }
      catch (e) { return e.message || String(e); }
    },
    // characters: list, play another, make a new one (the one played now is kept), leave the new-game screen, delete
    characters: charList,
    maxCharacters: MAX_CHARS,
    switchTo: switchChar,
    createNew: function () {
      if (roster().list.length >= MAX_CHARS) return 'full';
      if (!shelve()) return 'storage';
      var r = roster(); r.back = r.cur; r.cur = null; putRoster(r);
      S = null; ctxShown = null; if (scene) scene.reset(); ui.showNewGame(); return null;
    },
    cancelNew: function () { var r = roster(); if (r.back) return switchChar(r.back); var o = r.list[0]; return o ? switchChar(o.id) : 'none'; },
    canCancelNew: function () { return !S && roster().list.length > 0; },
    deleteChar: function (id) {
      var r = roster();
      if (id && id !== r.cur) { try { localStorage.removeItem(CHAR_KEY + id); } catch (e) { /* ignore */ } r.list = r.list.filter(function (c) { return c.id !== id; }); putRoster(r); return null; }
      return game.reset();
    },
    // delete the hero being played; the next one on the roster is taken up, else a new game
    reset: function () {
      var r = roster(), was = r.cur;
      try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
      r.list = r.list.filter(function (c) { return c.id !== was; }); r.cur = null; putRoster(r);
      S = null;
      if (r.list.length) { var nx = r.list[0].id, raw = localStorage.getItem(CHAR_KEY + nx);
        if (raw) { try { localStorage.setItem(KEY, raw); localStorage.removeItem(CHAR_KEY + nx); } catch (e) { /* ignore */ } r.cur = nx; putRoster(r); reloadAs(); return null; } }
      ui.showNewGame(); return null;
    },
    // the new-game picture of a class in plain first gear of the class's own armour family; size [w, h] (the realistic
    // body drawn by AFKScene.portrait, DC3D.portrait when that fails)
    portrait: function (o, size) {
      if (!window.DC3D || !window.AFKScene || !window.AFKScene.available()) return Promise.resolve(null);
      // (every class shows its best-known look: `show` in body3d.js BODIES, tier 4 - the second of its four shapes)
      var K = D.CLASSES[o.cls], fam = K ? K.fam : 'metal', t = window.AFKBody ? window.AFKBody.showTier(o.cls) : 1, g = { weapon: { tier: t, rar: 0 } };
      if (K && K.offhand) g.offhand = { tier: t, rar: 0 };
      ['chest', 'legs', 'feet', 'hands'].forEach(function (s) { g[s] = { tier: t, rar: 0, fam: fam }; });
      var spec = { cls: o.cls, people: K && K.people, gear: g };
      return window.AFKScene.portrait(spec, size || [300, 380]).then(function (c) {
        return c || window.DC3D.portrait({ hero: window.AFKScene.heroLook(spec) }, size || [300, 380]);
      }).catch(function () { return null; });
    },
    // a foe card's picture: the roster entry (or the DC3D.EXTRAS name) drawn by DC3D's shared portrait renderer (cached there)
    foePortrait: function (zoneId, def) {
      var D3 = window.DC3D;
      if (!D3 || !window.AFKScene || !window.AFKScene.available() || !def) return Promise.resolve(null);
      var entry = def.nm, Z = A.zoneById(zoneId), list = def.src !== 'extras' && D3.ROSTERS && D3.ROSTERS[def.roster || (Z && Z.roster)];
      if (list) for (var i = 0; i < list.length; i++) if (list[i].nm === def.nm) { entry = list[i]; break; }
      // (a foe with a skin of our own, foeskin3d.js; else DC3D's shared portrait)
      return window.AFKScene.foePortrait(entry, def.nm, [240, 180]).then(function (c) { return c || D3.portrait(entry, [240, 180], { background: null }); }).catch(function () { return null; });
    }
  };

  // ---- start ------------------------------------------------------------------------------
  function boot() {
    ui = window.AFKUI.create(game);
    try { if (window.AFKScene && window.AFKScene.available()) scene = window.AFKScene.create({ container: document.getElementById('view'), text: text, free: function () { return ui.freeRect(); } }); } catch (e) { console.warn('scene: ' + (e && e.stack || e)); scene = null; }
    if (!scene) document.getElementById('view').classList.add('no3d');
    var got = readSave();
    if (got) {
      S = got.S;
      var away = (Date.now() - got.lastSeen) / 1000;
      // the realm's clock starts where the save left it (the catch-up runs it on to now; progress made away counts
      // toward the day it is checked on), then follows the real clock
      clock(got.lastSeen);
      if (away > 2) runOffline(away, true); else clock();
    } else ui.showNewGame();
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { hiddenAt = Date.now(); save(); }
      else if (hiddenAt && S) {
        var gap = (Date.now() - hiddenAt) / 1000; hiddenAt = 0; lastWall = 0;
        if (gap > 30) runOffline(gap, true); else if (gap > 0.25) step(gap, false);
      }
    });
    window.addEventListener('beforeunload', save);
    window.addEventListener('pagehide', save);
    requestAnimationFrame(frame);
  }

  window.__afk = {
    get state() { return S; },
    view: function () { return S ? A.view(S) : null; },
    get scene() { return scene; }, get ui() { return ui; },
    get timeScale() { return timeScale; }, set timeScale(v) { timeScale = Math.max(0, +v || 0); },
    advance: function (secs) { if (SND) SND.skip(250); var n = Math.ceil(secs / 0.05), E = []; for (var i = 0; i < n; i++) E = E.concat(step(0.05, true)); return E.length; },
    save: save, load: readSave, newGame: function (o) { game.start(o); },
    awayFor: function (secs) { save(); var o = JSON.parse(localStorage.getItem(KEY)); o.lastSeen = Date.now() - secs * 1000; localStorage.setItem(KEY, JSON.stringify(o)); window.removeEventListener('beforeunload', save); window.removeEventListener('pagehide', save); S = null; location.reload(); },
    get lastOffline() { return lastOffline; },
    // tests and screenshots: a hero of level n (XP 0, full health); gear of a tier in the class's own family (rings and amulet too)
    setLevel: function (n) { if (!S) return; S.hero.lvl = Math.max(1, Math.min(D.CONST.maxLevel, n | 0)); S.hero.xp = 0; var st = A.heroStats(S); S.hero.hp = st.maxHp; S.hero.mana = st.maxMana; ui.refresh(); },
    grantGear: function (tier, rar) {
      if (!S) return; var K = D.CLASSES[S.cls], F = D.FAMILIES[K.fam].bases, t = tier || D.tierFor(S.hero.lvl), r = rar == null ? 1 : rar, il = D.TIERS[t - 1].lvl;
      var b = { weapon: K.weapon, offhand: K.offhand, head: F.head, chest: F.chest, legs: F.legs, hands: F.hands, feet: F.feet, ring1: 'ring', ring2: 'ring', neck: 'amulet' };
      for (var sl in b) if (b[sl]) S.gear[sl] = A.makeItem(S, b[sl], t, sl === 'weapon' ? Math.max(r, 2) : r, il);
      S.bag['food' + t] = Math.max(S.bag['food' + t] || 0, 40);
      var st = A.heroStats(S); S.hero.hp = st.maxHp; S.hero.mana = st.maxMana; ui.refresh();
    },
    game: game, sound: SND
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
