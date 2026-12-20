/* Depthcrawl Heroes - src/app.js : the game page (window.DHApp).
   The main menu (new skirmish, load, settings), the adventure map's HUD and input, the town, hero and exchange
   screens, the turn flow with the AI rivals, battles (the 3D view from src/battle3d.js when it is there, quick
   combat otherwise), and saving in localStorage. Rules come from DH.rules (src/README.md); the 3D map from
   DHMap3D (src/map3d.js). */
(function (root) {
  'use strict';
  var D = DH.data, R = DH.rules, B = DH.battle, AI = DH.ai, UI = root.DHUI, el = UI.el;
  var STAT_LABEL = { atk: 'Attack', def: 'Defense', pow: 'Power', kno: 'Knowledge' };
  var RES = ['gold', 'wood', 'ore', 'crystal'];

  var S = { st: null, view: null, me: 0, sel: null, pend: null, busy: false, screen: null, hud: null, mmTimer: 0, dayNews: [], settings: null };
  root.DHApp = S;

  // ---------------------------------------------------------------- settings and saves
  var SET_KEY = 'dh_settings', SLOT_KEY = 'dh_slots';
  function loadSettings() {
    var s = {}; try { s = JSON.parse(localStorage.getItem(SET_KEY) || '{}') || {}; } catch (e) { s = {}; }
    return { battleSpeed: [1, 2, 4].indexOf(s.battleSpeed) >= 0 ? s.battleSpeed : 1, aiMoves: s.aiMoves || 'animate', aiBattles: s.aiBattles || 'ask', walkSpeed: s.walkSpeed || 1 };
  }
  function saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify(S.settings)); } catch (e) { } }
  function slots() { try { return JSON.parse(localStorage.getItem(SLOT_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function writeSlot(id) {
    var st = S.st; if (!st || st.pending) return false;
    var me = st.players[S.me], idx = slots();
    try {
      localStorage.setItem('dh_slot_' + id, R.serialize(st));
      idx[id] = { label: id === 'auto' ? 'Autosave' : 'Slot ' + id, day: st.day, faction: me.faction, size: st.size, rivals: st.players.length - 1, time: Date.now(), seed: st.seed, difficulty: st.difficulty };
      localStorage.setItem(SLOT_KEY, JSON.stringify(idx));
      return true;
    } catch (e) { UI.toast('<span class="bad">Could not save: ' + UI.esc(e.message) + '</span>'); return false; }
  }
  function readSlot(id) { var j = localStorage.getItem('dh_slot_' + id); return j ? R.deserialize(j) : null; }
  function deleteSlot(id) { var idx = slots(); delete idx[id]; localStorage.removeItem('dh_slot_' + id); localStorage.setItem(SLOT_KEY, JSON.stringify(idx)); }
  function latestSlot() { var idx = slots(), best = null; for (var k in idx) if (!best || idx[k].time > idx[best].time) best = k; return best; }
  function dateStr(t) { var d = new Date(t); return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
  function weekDay(day) { return { week: Math.floor((day - 1) / 7) + 1, dow: (day - 1) % 7 + 1 }; }

  // ---------------------------------------------------------------- words
  function countWord(n) { return n < 5 ? 'A few' : n < 10 ? 'Several' : n < 20 ? 'A pack of' : n < 50 ? 'Lots of' : n < 100 ? 'A horde of' : n < 250 ? 'A throng of' : 'A legion of'; }
  function plural(name, n) { return n === 1 ? name : /(s|x|ch|sh)$/i.test(name) ? name + 'es' : /[^aeiou]y$/i.test(name) ? name.slice(0, -1) + 'ies' : /f$/i.test(name) && !/ff$/i.test(name) ? name.slice(0, -1) + 'ves' : name + 's'; }
  function topStack(army) { var t = null; R.armyStacks(army).forEach(function (s) { if (!t || D.UNITS[s.unit].tier > D.UNITS[t.unit].tier) t = s; }); return t; }
  function armyWord(army) {
    var st = R.armyStacks(army); if (!st.length) return 'nobody';
    var total = 0; st.forEach(function (s) { total += s.count; });
    var t = topStack(army); return countWord(total) + ' ' + plural(D.UNITS[t.unit].name, 2).toLowerCase();
  }
  function threatWord(army) {
    var h = S.sel != null && R.hero(S.st, S.sel); if (!h) return '';
    var a = R.armyStrength(h.army, h), b = R.armyStrength(army, null), r = b / Math.max(1, a);
    var w = r < 0.35 ? ['Trivial', 'good'] : r < 0.7 ? ['Easy', 'good'] : r < 1.1 ? ['Even', 'goldt'] : r < 1.8 ? ['Risky', 'bad'] : ['Deadly', 'bad'];
    return '<br><span class="' + w[1] + '">' + w[0] + '</span> <span class="dim">for ' + UI.esc(h.name) + '</span>';
  }
  function resName(r) { return { gold: 'gold', wood: 'wood', ore: 'ore', crystal: 'crystal' }[r]; }
  function playerName(pid) { var p = pid != null && S.st.players[pid]; return p ? (p.human ? 'you' : D.FACTIONS[p.faction].name) : 'nobody'; }
  function colorDot(pid) { var p = pid != null && S.st.players[pid]; return '<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + (p ? p.color : '#888') + ';margin-right:4px"></span>'; }

  // ---------------------------------------------------------------- boot
  function boot() {
    S.settings = loadSettings();
    if (!root.DC3D || !DC3D.supported()) {
      document.getElementById('screens').appendChild(el('div.screen', [el('div.panel.dlg', [el('h2', 'Depthcrawl Heroes'), el('p', 'This game needs WebGL (3D graphics), which this browser could not start.')])]));
      return;
    }
    S.view = DHMap3D.create(document.getElementById('mapview'), {
      onClick: onMapClick, onHover: onMapHover,
      onDragStart: function () { UI.tooltip(null); }
    });
    S.view.setPaused(true);
    showMenu('main');
    addEventListener('keydown', function (e) {
      if (!S.st || S.screen || UI.anyDialog() || e.target.tagName === 'INPUT') return;
      if (e.key === 'q' || e.key === 'Q') S.view.rotate(-1);
      if (e.key === 'e' || e.key === 'E') S.view.rotate(1);
      if (e.key === 'Escape') { S.pend = null; S.view.clearPath(); }
    });
  }

  // ---------------------------------------------------------------- main menu
  var menuEl = null, NG = { size: 'M', seed: '', faction: 'kingdom', rivals: 2, rivalF: ['random', 'random', 'random'], difficulty: 'normal' };
  function showMenu(page) {
    if (!menuEl) { menuEl = el('div#menu'); document.getElementById('app').appendChild(menuEl); }
    menuEl.classList.remove('hidden'); UI.clear(menuEl);
    var inner = el('div.menu-inner'); menuEl.appendChild(inner);
    inner.appendChild(el('div.title', [el('h1', 'Depthcrawl Heroes'), el('div.sub', 'Armies of the deep, the dead and the wild'), el('div.rule')]));
    if (page === 'main') menuMain(inner);
    else if (page === 'new') menuNew(inner);
    else if (page === 'load') menuLoad(inner);
    else if (page === 'settings') menuSettings(inner, function () { showMenu(S.st ? 'main' : 'main'); });
  }
  function hideMenu() { if (menuEl) menuEl.classList.add('hidden'); }
  function menuMain(inner) {
    var box = el('div.menu-main');
    var latest = latestSlot();
    if (S.st && !S.st.over) box.appendChild(el('button.btn.gold', { onclick: function () { hideMenu(); S.view.setPaused(false); } }, 'Return to the game'));
    box.appendChild(el('button.btn' + (S.st ? '' : '.gold') + '#btn-new', { onclick: function () { showMenu('new'); } }, 'New Skirmish'));
    if (latest) box.appendChild(el('button.btn#btn-continue', { onclick: function () { loadSlot(latest); } }, 'Continue'));
    box.appendChild(el('button.btn#btn-load', { onclick: function () { showMenu('load'); } }, 'Load Game'));
    box.appendChild(el('button.btn#btn-settings', { onclick: function () { showMenu('settings'); } }, 'Settings'));
    inner.appendChild(box);
    // a row of the factions' champions under the buttons
    var strip = el('div.row', { style: { 'justify-content': 'center', 'margin-top': '34px', gap: '4px', opacity: '0.9' } });
    D.FACTION_KEYS.forEach(function (f) { var u = D.UNITS[D.FACTIONS[f].units[6]]; var im = UI.pimg(u.model, 96); im.style.width = '96px'; im.style.height = '96px'; im.title = u.name; strip.appendChild(im); });
    inner.appendChild(strip);
    inner.appendChild(el('p.dim', { style: { 'text-align': 'center', 'margin-top': '26px', 'font-size': '12px' } }, 'Made with the creatures of Depthcrawl ' + (DC3D.VERSION || '')));
  }
  var FDESC = {
    kingdom: 'Steady, armoured knights and a fine shooter.', undead: 'Slow and tough; they drain the living.', inferno: 'Hits hardest, breaks easily.',
    horde: 'Many, cheap and brutal.', wilds: 'Fast hunters of the forest.', sands: 'Patient and very hard to kill.', deep: 'Stubborn diggers with the best top tier.',
    peaks: 'Big frost-bitten brutes.'
  };
  function menuNew(inner) {
    var card = el('div.panel.menu-card');
    card.appendChild(el('h2', 'New Skirmish'));
    // size and seed
    var seg = el('div.seg');
    [['S', 'Small 28'], ['M', 'Medium 36'], ['L', 'Large 48']].forEach(function (z) {
      seg.appendChild(el('button' + (NG.size === z[0] ? '.on' : ''), { 'data-size': z[0], onclick: function () { NG.size = z[0]; showMenu('new'); } }, z[1]));
    });
    var seed = el('input#ng-seed', { type: 'text', placeholder: 'random', value: NG.seed, style: { width: '130px' }, oninput: function () { NG.seed = seed.value.replace(/\D/g, '').slice(0, 9); } });
    card.appendChild(el('div.row', [el('span.dim', 'Map'), seg, el('span.dim', { style: { 'margin-left': '12px' } }, 'Seed'), seed,
      el('button.btn.small', { onclick: function () { NG.seed = String(Math.floor(Math.random() * 1e8)); seed.value = NG.seed; } }, 'Roll')]));
    // your faction
    card.appendChild(el('h3', 'Your faction'));
    var grid = el('div.fgrid');
    D.FACTION_KEYS.forEach(function (f) {
      var F = D.FACTIONS[f], u7 = D.UNITS[F.units[6]];
      var c = el('div.fcard' + (NG.faction === f ? '.on' : ''), { 'data-faction': f, style: { '--fc': F.color }, onclick: function () { NG.faction = f; showMenu('new'); } }, [
        el('div.pics', [UI.pimg(u7.model, 128, 'p7'), UI.pimg({ hero: F.heroClass }, 96, 'ph')]),
        el('div.nm', F.name), el('div.ds', F.heroClass + ' heroes &middot; '.replace('&middot;', '\u00b7') + D.TERRAIN[F.terrain].name), el('div.ds', FDESC[f])
      ]);
      grid.appendChild(c);
    });
    card.appendChild(grid);
    // rivals
    card.appendChild(el('h3', 'Rivals'));
    var rs = el('div.seg');
    [1, 2, 3].forEach(function (n) { rs.appendChild(el('button' + (NG.rivals === n ? '.on' : ''), { 'data-rivals': n, onclick: function () { NG.rivals = n; showMenu('new'); } }, String(n))); });
    card.appendChild(el('div.row', [el('span.dim', 'Computer rivals'), rs]));
    var rv = el('div.rivals');
    for (var i = 0; i < NG.rivals; i++) (function (i) {
      var sel = el('select', { onchange: function () { NG.rivalF[i] = sel.value; } });
      sel.appendChild(el('option', { value: 'random' }, 'Random faction'));
      D.FACTION_KEYS.forEach(function (f) { sel.appendChild(el('option', { value: f }, D.FACTIONS[f].name)); });
      sel.value = NG.rivalF[i];
      rv.appendChild(el('div.rival', [el('span.dim', { style: { width: '70px' } }, 'Rival ' + (i + 1)), sel]));
    })(i);
    card.appendChild(rv);
    // difficulty
    card.appendChild(el('h3', 'Difficulty'));
    var ds = el('div.seg');
    D.DIFFICULTY_KEYS.forEach(function (k) {
      ds.appendChild(el('button' + (NG.difficulty === k ? '.on' : ''), { 'data-difficulty': k, onclick: function () { NG.difficulty = k; showMenu('new'); } }, D.DIFFICULTY[k].name));
    });
    card.appendChild(el('div.row', [ds, el('span.dim#ng-difficulty-text', { style: { 'font-size': '13px', flex: '1 1 200px' } }, D.DIFFICULTY[NG.difficulty].text)]));
    card.appendChild(el('div.row', { style: { 'margin-top': '14px', 'justify-content': 'flex-end' } }, [
      el('button.btn', { onclick: function () { showMenu('main'); } }, 'Back'),
      el('button.btn.gold#btn-start', { onclick: startNew }, 'Begin')
    ]));
    inner.appendChild(card);
  }
  function startNew() {
    var used = [NG.faction], players = [{ faction: NG.faction, human: true, name: 'You' }];
    for (var i = 0; i < NG.rivals; i++) {
      var f = NG.rivalF[i];
      if (f === 'random') { var pool = D.FACTION_KEYS.filter(function (k) { return used.indexOf(k) < 0; }); f = pool[Math.floor(Math.random() * pool.length)]; }
      used.push(f); players.push({ faction: f });
    }
    var seed = NG.seed ? parseInt(NG.seed, 10) : Math.floor(Math.random() * 1e9);
    var st = R.newGame({ seed: seed, size: NG.size, difficulty: NG.difficulty, players: players });
    startGame(st, true);
  }
  function menuLoad(inner) {
    var card = el('div.panel.menu-card'); card.appendChild(el('h2', 'Load Game'));
    var list = el('div.slots'), idx = slots(), keys = Object.keys(idx).sort(function (a, b) { return idx[b].time - idx[a].time; });
    if (!keys.length) list.appendChild(el('p.dim', 'No saved games yet.'));
    keys.forEach(function (k) {
      var s = idx[k], F = D.FACTIONS[s.faction] || { name: '?' };
      list.appendChild(el('div.slot-row', [
        el('div.info', [el('div.serif.goldt', s.label + ' \u2014 ' + F.name), el('div.dim', 'Day ' + s.day + ' (week ' + weekDay(s.day).week + ') \u00b7 map ' + s.size + ' \u00b7 ' + s.rivals + ' rival' + (s.rivals > 1 ? 's' : '') + ' \u00b7 ' + R.diff(s).name + ' \u00b7 ' + dateStr(s.time))]),
        el('button.btn.gold.small', { 'data-load': k, onclick: function () { loadSlot(k); } }, 'Load'),
        el('button.btn.small', { onclick: function () { UI.dialog({ title: 'Delete save?', body: s.label + ', day ' + s.day, buttons: [{ label: 'Delete', value: true }, { label: 'Keep', cls: 'gold', value: false }] }).then(function (v) { if (v) { deleteSlot(k); showMenu('load'); } }); } }, 'Delete')
      ]));
    });
    card.appendChild(list);
    card.appendChild(el('div.row', { style: { 'margin-top': '14px', 'justify-content': 'flex-end' } }, [el('button.btn', { onclick: function () { showMenu('main'); } }, 'Back')]));
    inner.appendChild(card);
  }
  function segOf(key, choices, onChange) {
    var seg = el('div.seg');
    choices.forEach(function (c) {
      seg.appendChild(el('button' + (S.settings[key] === c[0] ? '.on' : ''), { 'data-set': key + ':' + c[0], onclick: function () { S.settings[key] = c[0]; saveSettings(); onChange(); } }, c[1]));
    });
    return seg;
  }
  function menuSettings(inner, back, inGame) {
    var card = el('div.panel.menu-card'); card.appendChild(el('h2', 'Settings'));
    var redraw = function () { if (inGame) openSettingsScreen(); else showMenu('settings'); };
    var rows = [
      ['Battle speed', segOf('battleSpeed', [[1, 'Normal'], [2, 'Fast'], [4, 'Fastest']], redraw), 'How fast the 3D battles play.'],
      ['Walking speed', segOf('walkSpeed', [[0.6, 'Slow'], [1, 'Normal'], [2, 'Fast']], redraw), 'How fast heroes walk on the map.'],
      ['Rivals\' moves', segOf('aiMoves', [['animate', 'Show them'], ['instant', 'Instant']], redraw), 'Watch the computer heroes walk, or skip straight to your turn.'],
      ['Rivals\' attacks', segOf('aiBattles', [['ask', 'Ask me'], ['quick', 'Always quick']], redraw), 'When a rival attacks you: choose how to fight, or resolve it at once.']
    ];
    rows.forEach(function (r) { card.appendChild(el('div', { style: { margin: '10px 0' } }, [el('div.row', [el('span', { style: { width: '150px' } }, r[0]), r[1]]), el('div.dim', { style: { 'font-size': '12px', 'margin-top': '3px' } }, r[2])])); });
    card.appendChild(el('div.row', { style: { 'margin-top': '14px', 'justify-content': 'flex-end' } }, [el('button.btn.gold', { onclick: back }, 'Done')]));
    inner.appendChild(card);
  }
  function loadSlot(k) {
    var st; try { st = readSlot(k); } catch (e) { UI.dialog({ title: 'Cannot load', body: UI.esc(e.message) }); return; }
    if (!st) { UI.dialog({ title: 'Cannot load', body: 'That save is empty.' }); return; }
    startGame(st, false);
  }

  // ---------------------------------------------------------------- starting a game
  function startGame(st, fresh) {
    S.st = st; S.sel = null; S.pend = null; S.busy = true; S.dayNews = [];
    S.me = 0; st.players.forEach(function (p) { if (p.human) S.me = p.id; });
    closeScreen();
    hideMenu();
    var wait = el('div.screen#loading', [el('div.panel.dlg', [el('h2', 'Raising the land\u2026'), el('div.dim', st.map.w + ' \u00d7 ' + st.map.h + ' tiles, ' + st.players.length + ' players')])]);
    document.getElementById('screens').appendChild(wait);
    if (st.pending) R.quickBattle(st);   // a save made mid-battle: settle it
    return S.view.load(st).then(function () {
      if (wait.parentNode) wait.parentNode.removeChild(wait);
      S.view.setPaused(false);
      buildHud();
      var h = R.heroesOf(st, S.me)[0], t = R.towns(st, S.me)[0];
      if (h) selectHero(h.id, true); else if (t) S.view.focus(t.x, t.y, true);
      S.busy = false;
      refresh();
      if (fresh) { writeSlot('auto'); UI.banner('Day 1', 'Week 1 \u2014 your rivals: ' + st.players.filter(function (p) { return !p.human; }).map(function (p) { return D.FACTIONS[p.faction].name; }).join(', ')); }
      if (!st.players[st.current].human) runRivals();
    });
  }

  // ---------------------------------------------------------------- HUD
  function buildHud() {
    var hud = document.getElementById('hud'); UI.clear(hud); hud.classList.remove('hidden');
    var H = S.hud = {};
    H.top = el('div.topbar'); hud.appendChild(H.top);
    H.res = {}; RES.forEach(function (r) { var n = el('span.v'), inc = el('span.inc'); H.res[r] = { v: n, inc: inc }; H.top.appendChild(el('div.res', { title: r }, [UI.icon(r), n, inc])); });
    H.day = el('div.day'); H.top.appendChild(H.day);
    H.top.appendChild(el('button.btn.small.menu-btn#btn-menu', { onclick: openGameMenu, title: 'Menu' }, '\u2630 Menu'));
    H.side = el('div.sidebar'); hud.appendChild(H.side);
    H.ctl = el('div.mapctl', [
      el('button.btn', { title: 'Turn left (Q)', onclick: function () { S.view.rotate(-1); } }, '\u21b6'),
      el('button.btn', { title: 'Turn right (E)', onclick: function () { S.view.rotate(1); } }, '\u21b7'),
      el('button.btn', { title: 'Zoom in', onclick: function () { S.view.zoomBy(1 / 1.3); } }, '+'),
      el('button.btn', { title: 'Zoom out', onclick: function () { S.view.zoomBy(1.3); } }, '\u2212'),
      el('button.btn', { title: 'Centre on the hero', onclick: function () { var h = S.sel != null && R.hero(S.st, S.sel); if (h) { S.view.follow = true; S.view.focus(h.x, h.y); } } }, '\u25ce')
    ]);
    hud.appendChild(H.ctl);
    var mmSize = UI.isPhone() ? 112 : 168;
    H.mm = el('canvas.minimap#minimap', { width: S.st.map.w * 4, height: S.st.map.h * 4, style: { width: mmSize + 'px', height: mmSize + 'px' } });
    H.mm.addEventListener('pointerdown', function (e) { var t = S.view.minimapTile(H.mm, e); S.view.follow = false; S.view.focus(t.x, t.y); });
    hud.appendChild(H.mm);
    H.sel = el('div.selinfo'); hud.appendChild(H.sel);
    H.end = el('button.btn.gold.endturn#btn-endturn', { onclick: endTurn }, 'End Turn');
    hud.appendChild(el('div.bottombar', [H.end]));
    H.info = el('div.infobox.hidden'); hud.appendChild(H.info);
    clearInterval(S.mmTimer); S.mmTimer = setInterval(function () { if (S.st && !S.view.paused) S.view.drawMinimap(H.mm); }, 400);
  }
  function refresh() {
    var st = S.st, H = S.hud; if (!st || !H) return;
    S.view.sync(st);
    var p = st.players[S.me], inc = R.income(st, S.me);
    RES.forEach(function (r) { H.res[r].v.textContent = UI.fmtFull(p.res[r]); H.res[r].inc.textContent = inc[r] ? '+' + UI.fmt(inc[r]) : ''; });
    var wd = weekDay(st.day); H.day.textContent = 'Day ' + wd.dow + ', Week ' + wd.week;
    // heroes and towns
    UI.clear(H.side);
    R.heroesOf(st, S.me).forEach(function (h) {
      var c = el('div.hcard' + (S.sel === h.id ? '.on' : ''), { 'data-hero': h.id, title: h.name, onclick: function () { if (S.sel === h.id) openHero(h.id); else selectHero(h.id); } }, [
        UI.pimg({ hero: h.cls }, 96), el('span.lvl', 'L' + h.level), h.levelUps.length ? el('span.lu', '!') : null,
        el('div.mpbar', [el('i', { style: { width: Math.round(100 * h.mp / Math.max(1, h.mpMax)) + '%' } })])
      ]);
      H.side.appendChild(c);
    });
    R.towns(st, S.me).forEach(function (t) {
      H.side.appendChild(el('button.btn.small.tcard', { 'data-town': t.id, onclick: function () { S.view.follow = false; S.view.focus(t.x, t.y); openTown(t.id); } }, [el('span', '\u265c ' + t.name)]));
    });
    // the selected hero's bar
    UI.clear(H.sel);
    var h = S.sel != null && R.hero(st, S.sel);
    if (h) {
      var army = el('div.army');
      h.army.forEach(function (s) { if (s) army.appendChild(el('div.mini-stack', { title: D.UNITS[s.unit].name }, [UI.pimg(D.UNITS[s.unit].model, 64), el('b', String(s.count))])); });
      var town = R.townOfHero(st, h);
      H.sel.appendChild(el('div', [el('div.nm', h.name), el('div.dim', { style: { 'font-size': '12px' } }, 'Level ' + h.level + ' \u00b7 moves ' + Math.round(h.mp) + '/' + h.mpMax + ' \u00b7 mana ' + h.mana)]));
      H.sel.appendChild(army);
      H.sel.appendChild(el('button.btn.small', { onclick: function () { openHero(h.id); } }, 'Hero'));
      if (town && town.owner === S.me) H.sel.appendChild(el('button.btn.small', { onclick: function () { openTown(town.id); } }, 'Town'));
      H.sel.classList.remove('hidden');
    } else H.sel.classList.add('hidden');
    var mine = st.current === S.me && !st.over;
    H.end.disabled = !mine || S.busy;
    H.end.textContent = mine ? 'End Turn' : 'Waiting\u2026';
    S.view.drawMinimap(H.mm);
    if (h && mine && !S.busy) S.view.showReach(R.reachableToday(st, h.id)); else S.view.showReach(null);
  }
  function selectHero(id, instant) {
    S.sel = id; S.pend = null; S.view.clearPath(); S.view.select(id);
    var h = R.hero(S.st, id); if (h) { S.view.follow = true; S.view.focus(h.x, h.y, instant); }
    hideInfo();
    refresh();
  }
  function showInfo(html) { var b = S.hud && S.hud.info; if (!b) return; b.innerHTML = html; b.classList.remove('hidden'); }
  function hideInfo() { var b = S.hud && S.hud.info; if (b) b.classList.add('hidden'); }

  // ---------------------------------------------------------------- the map: hover and clicks
  function describeTile(x, y) {
    var st = S.st, hh = R.heroAt(st, x, y), o = R.objAt(st, x, y), t = R.terrainAt(st, x, y), TT = D.TERRAIN[t];
    if (hh) return '<b>' + UI.esc(hh.name) + '</b><br>' + colorDot(hh.owner) + (hh.owner === S.me ? 'Your hero' : D.FACTIONS[hh.faction].name + ' hero') + ', level ' + hh.level + '<br>' + armyWord(hh.army) + (hh.owner !== S.me ? threatWord(hh.army) : '');
    if (o) {
      if (o.type === 'town') return '<b>' + UI.esc(o.name) + '</b><br>' + colorDot(o.owner) + D.FACTIONS[o.faction].name + ' town, held by ' + playerName(o.owner) +
        (o.owner !== S.me ? '<br>Defended by ' + armyWord(R.townDefenders(st, o).army) + threatWord(R.townDefenders(st, o).army) : '');
      var guard = o.guard && R.armyStacks(o.guard).length ? '<br>Guarded by ' + armyWord(o.guard) + threatWord(o.guard) : '';
      if (o.type === 'mine') return '<b>' + D.MINES[o.res].name + '</b><br>' + colorDot(o.owner) + (o.owner == null ? 'Unclaimed' : 'Held by ' + playerName(o.owner)) + '<br>+' + D.MINES[o.res].daily + ' ' + resName(o.res) + ' a day' + guard;
      if (o.type === 'pile') return '<b>' + (o.res === 'gold' ? 'Gold' : o.res === 'wood' ? 'Timber' : o.res === 'ore' ? 'Ore' : 'Crystals') + '</b><br>' + o.amount + ' ' + resName(o.res) + guard;
      if (o.type === 'chest') return '<b>Treasure chest</b><br>' + (o.xp ? 'Lore worth experience' : 'Gold inside') + guard;
      if (o.type === 'neutral') { var ts = topStack(o.army); return '<b>' + (ts ? D.UNITS[ts.unit].name : 'Monsters') + '</b><br>' + armyWord(o.army) + threatWord(o.army); }
    }
    var town = townCovering(x, y);
    if (town) return describeTile(town.x, town.y);
    return '<b>' + TT.name + '</b>' + (st.map.road[y * st.map.w + x] ? '<br>Road' : '') + (TT.pass ? '' : '<br><span class="dim">Impassable</span>');
  }
  // a click on the castle's walls means the town (the castle stands over the tiles behind its gate)
  function townCovering(x, y) {
    var st = S.st; if (R.objAt(st, x, y) || R.heroAt(st, x, y)) return null;
    var hit = null;
    R.towns(st).forEach(function (t) { if (Math.abs(t.x - x) <= 1 && (y === t.y - 1 || (y === t.y && !R.passable(st, x, y)))) hit = t; });
    return hit;
  }
  function onMapHover(x, y, cx, cy) {
    if (x == null || !S.st || S.screen) { UI.tooltip(null); S.view.hoverTile(null); return; }
    S.view.hoverTile(x, y);
    var hh = R.heroAt(S.st, x, y), o = R.objAt(S.st, x, y) || townCovering(x, y);
    if (hh || o) UI.tooltip(describeTile(x, y), cx, cy); else UI.tooltip(null);
  }
  function onMapClick(x, y, ev) {
    var st = S.st; if (!st || S.busy || st.current !== S.me || st.over || S.screen) return;
    UI.tooltip(null);
    var cover = townCovering(x, y); if (cover) { x = cover.x; y = cover.y; }
    var hh = R.heroAt(st, x, y), o = R.objAt(st, x, y);
    if (hh && hh.owner === S.me) {
      if (S.sel === hh.id) { var tn = R.townOfHero(st, hh); if (tn) openTown(tn.id); else openHero(hh.id); }
      else if (S.sel != null && S.pend && S.pend.x === x && S.pend.y === y) go();
      else if (S.sel != null && R.hero(st, S.sel) && Math.max(Math.abs(R.hero(st, S.sel).x - x), Math.abs(R.hero(st, S.sel).y - y)) === 1 && !S.pend) planPath(x, y);
      else selectHero(hh.id);
      return;
    }
    if (o && o.type === 'town' && o.owner === S.me && !hh) {
      var sh = S.sel != null && R.hero(st, S.sel);
      if (!sh || (S.pend && S.pend.x === x && S.pend.y === y)) { if (sh && S.pend) go(); else openTown(o.id); return; }
      if (sh.x === x && sh.y === y) { openTown(o.id); return; }
    }
    if (S.sel == null || !R.hero(st, S.sel)) { showInfo(describeTile(x, y)); return; }
    if (S.pend && S.pend.x === x && S.pend.y === y) { go(); return; }
    planPath(x, y);
  }
  function planPath(x, y) {
    var st = S.st, p = R.findPath(st, S.sel, x, y);
    if (!p || !p.steps.length) { S.pend = null; S.view.clearPath(); showInfo(describeTile(x, y) + '<br><span class="dim">No way there.</span>'); return; }
    S.pend = { x: x, y: y, path: p };
    S.view.showPath(p);
    var h = R.hero(st, S.sel), last = p.steps[p.steps.length - 1];
    var hasThing = R.objAt(st, x, y) || R.heroAt(st, x, y);
    showInfo((hasThing ? describeTile(x, y) + '<br>' : '') + '<span class="dim">' + (last.today ? 'Reached today' : 'Takes ' + p.days + ' day' + (p.days > 1 ? 's' : '')) + ' \u00b7 tap again to go</span>');
  }

  // ---------------------------------------------------------------- moving and events
  function go() {
    var st = S.st, pend = S.pend; if (!pend || S.busy) return;
    var h = R.hero(st, S.sel); if (!h) return;
    S.pend = null; S.view.clearPath(); hideInfo();
    if (h.mp <= 0 || !pend.path.steps[0].today) { UI.toast('<b>' + UI.esc(h.name) + '</b> has no movement left today.'); return; }
    S.busy = true; refresh();
    var r = R.moveHero(st, h.id, pend.x, pend.y);
    playEvents(r.events, { human: true }).then(function () {
      if (r.battle) return fightPending().then(function (ev) { return playEvents(ev, { human: true }); });
    }).then(afterAction).catch(fail);
  }
  function fail(e) { console.error(e); S.busy = false; refresh(); UI.toast('<span class="bad">Something went wrong: ' + UI.esc(e && e.message || e) + '</span>'); }
  function afterAction() {
    S.busy = false;
    var st = S.st;
    if (S.sel != null && !R.hero(st, S.sel)) { var nh = R.heroesOf(st, S.me)[0]; S.sel = nh ? nh.id : null; S.view.select(S.sel); }
    refresh();
    return levelUps().then(checkEnd);
  }
  function heroScreenPos(heroId) {
    var h = R.hero(S.st, heroId); return h ? S.view.screenOf(h.x, h.y, 1.0) : null;
  }
  function playEvents(events, o) {
    o = o || {};
    var st = S.st, chain = Promise.resolve();
    (events || []).forEach(function (e) {
      chain = chain.then(function () {
        switch (e.type) {
          case 'move': {
            var fast = o.ai && S.settings.aiMoves === 'instant';
            if (fast) return;
            if (o.ai) { S.view.follow = true; var hh = R.hero(st, e.hero); }
            return S.view.moveHero(e.hero, e.path, (o.ai ? 150 : 230) / S.settings.walkSpeed);
          }
          case 'pickup': {
            if (st.players[(R.hero(st, e.hero) || {}).owner] && !st.players[R.hero(st, e.hero).owner].human) return;
            S.view.sync(st);
            var p = heroScreenPos(e.hero);
            if (p) UI.floater(e.xp ? '+' + e.xp + ' xp' : '+' + UI.fmtFull(e.amount) + ' ' + resName(e.res), p.x, p.y, e.xp ? '#bfe08a' : null);
            refresh();
            return UI.sleep(350);
          }
          case 'flag': if (e.owner === S.me) UI.toast(D.MINES[e.res].name + ' claimed: <span class="goldt">+' + D.MINES[e.res].daily + ' ' + resName(e.res) + ' a day</span>'); S.view.sync(st); return;
          case 'visit': if (e.learned && e.learned.length && R.hero(st, e.hero) && R.hero(st, e.hero).owner === S.me) UI.toast('Learned ' + e.learned.map(function (k) { return '<span style="color:#a9c6f0">' + D.SPELLS[k].name + '</span>'; }).join(', '));
            if (o.human && R.hero(st, e.hero) && R.hero(st, e.hero).owner === S.me) S.afterOpen = function () { openTown(e.town); };
            return;
          case 'meet': if (o.human) S.afterOpen = function () { openExchange(e.hero, e.other); }; return;
          case 'capture': {
            var t = R.obj(st, e.town); S.view.sync(st);
            if (e.owner === S.me) UI.toast('<b>' + UI.esc(t.name) + '</b> is yours!');
            else if (e.from === S.me) UI.toast('<span class="bad">' + UI.esc(t.name) + ' has fallen to ' + D.FACTIONS[st.players[e.owner].faction].name + '!</span>');
            else UI.toast(D.FACTIONS[st.players[e.owner].faction].name + ' took ' + UI.esc(t.name));
            return;
          }
          case 'heroDefeated':
            S.view.sync(st);
            if (e.owner === S.me) return UI.dialog({ title: 'A hero has fallen', body: '<b>' + UI.esc(e.name) + '</b> was defeated and is lost.', buttons: [{ label: 'Alas', cls: 'gold', value: 1 }] });
            return;
          case 'hire':
            S.view.sync(st);
            if (e.free && R.hero(st, e.hero) && R.hero(st, e.hero).owner === S.me) UI.toast('<b>' + UI.esc(R.hero(st, e.hero).name) + '</b> answers the call: a new captain waits in ' + UI.esc(R.obj(st, e.town).name) + '.');
            return;
          case 'eliminated': if (e.player !== S.me) UI.toast(D.FACTIONS[st.players[e.player].faction].name + ' has been wiped out!'); return;
          case 'battleResult': if (o.ai && !e.result) return; return;
          default: return;
        }
      });
    });
    return chain.then(function () {
      S.view.sync(st);
      if (S.afterOpen) { var f = S.afterOpen; S.afterOpen = null; if (!st.over) f(); }
    });
  }
  function levelUps() {
    var st = S.st, h = R.heroesOf(st, S.me).filter(function (x) { return x.levelUps.length; })[0];
    if (!h) return Promise.resolve();
    var lu = h.levelUps[0];
    var body = el('div.levelup', [el('div.row', { style: { 'justify-content': 'center' } }, [UI.pimg({ hero: h.cls }, 96)]), el('p', UI.esc(h.name) + ' reaches level ' + lu.level + '. Choose a gift:')]);
    return UI.dialog({ title: 'Level ' + lu.level + '!', body: body, dismiss: false, buttons: [], cls: 'levelup', onOpen: function (box, done) {
      var ch = el('div.choices');
      lu.choices.forEach(function (stat, i) {
        ch.appendChild(el('div.choice', { 'data-choice': i, onclick: function () { done(i); } }, [el('div.v', '+1'), el('div.serif', STAT_LABEL[stat]), el('div.dim', '(' + h[stat] + ' \u2192 ' + (h[stat] + 1) + ')')]));
      });
      box.querySelector('.body').appendChild(ch);
    } }).then(function (i) { R.chooseLevel(st, h.id, i); refresh(); return levelUps(); });
  }
  function checkEnd() {
    var st = S.st;
    if (st.over || !st.players[S.me].alive) { showEnd(st.winner === S.me); return true; }
    return false;
  }
  function showEnd(win) {
    if (document.querySelector('.endscreen')) return;
    var p = S.st.players[S.me];
    var box = el('div.endscreen#endscreen', [el('div.panel.dlg', { style: { width: 'min(560px,100%)' } }, [
      el('h1', win ? 'Victory' : 'Defeat'),
      el('p', win ? 'Every rival has fallen. The land is yours, after ' + S.st.day + ' days.' : 'Your banners are torn down. The ' + D.FACTIONS[p.faction].name + ' is no more.'),
      el('div.btns', [el('button.btn.gold', { onclick: function () { box.parentNode.removeChild(box); S.st = null; document.getElementById('hud').classList.add('hidden'); S.view.setPaused(true); showMenu('main'); } }, 'Main menu')])
    ])]);
    document.getElementById('app').appendChild(box);
  }

  // ---------------------------------------------------------------- battles
  function sideInfo(st, pd) {
    var h = R.hero(st, pd.hero), o = pd.obj != null ? R.obj(st, pd.obj) : null, t = pd.target != null ? R.hero(st, pd.target) : null;
    var att = { hero: h, army: h.army, owner: h.owner, name: h.name };
    var def;
    if (pd.kind === 'neutral') def = { army: o.army, owner: null, name: 'Wandering monsters' };
    else if (pd.kind === 'guard') def = { army: o.guard, owner: null, name: 'Guards' };
    else if (pd.kind === 'hero') def = { hero: t, army: t.army, owner: t.owner, name: t.name };
    else {
      var army = R.townDefenders(st, o).army;
      def = { hero: t, army: army, owner: o.owner, name: t ? t.name + ' in ' + o.name : o.name + (R.armyStacks(o.garrison).length ? '' : ' (townsfolk)') };
    }
    return { att: att, def: def };
  }
  function armyStrip(army) {
    var row = el('div.result-list');
    R.armyStacks(army).forEach(function (s) { row.appendChild(el('div.mini-stack', { title: D.UNITS[s.unit].name }, [UI.pimg(D.UNITS[s.unit].model, 64), el('b', String(s.count))])); });
    return row;
  }
  /* st.pending is set: ask how to fight (when a human is in it), fight, apply -> events */
  function fightPending() {
    var st = S.st, pd = st.pending; if (!pd) return Promise.resolve([]);
    var si = sideInfo(st, pd);
    var humanSides = [];
    if (si.att.owner != null && st.players[si.att.owner].human) humanSides.push(0);
    if (si.def.owner != null && st.players[si.def.owner].human) humanSides.push(1);
    if (!humanSides.length) return Promise.resolve(R.quickBattle(st));
    var has3d = !!(root.DHBattleView && root.DHBattleView.open);
    var meAtt = humanSides.indexOf(0) >= 0;
    var ask = (!meAtt && S.settings.aiBattles === 'quick') ? Promise.resolve('quick') : UI.dialog({
      title: meAtt ? 'Battle!' : 'You are attacked!', dismiss: false, cls: 'battle-ask',
      body: el('div', [
        el('div.serif.goldt', si.att.name), armyStrip(si.att.army), el('div.dim', { style: { margin: '4px 0' } }, 'versus'),
        el('div.serif.goldt', si.def.name), armyStrip(si.def.army),
        has3d ? null : el('div.dim', { style: { 'font-size': '12px', 'margin-top': '8px' } }, 'The 3D battlefield is not here yet: battles are resolved at once.')
      ]),
      buttons: (has3d ? [{ label: 'Fight', cls: 'gold', value: 'fight' }, { label: 'Auto', value: 'auto' }] : []).concat([{ label: 'Quick', cls: has3d ? '' : 'gold', value: 'quick' }])
    });
    return ask.then(function (mode) {
      var before = { att: R.armyStacks(si.att.army).map(function (s) { return { unit: s.unit, count: s.count }; }), def: R.armyStacks(si.def.army).map(function (s) { return { unit: s.unit, count: s.count }; }) };
      var run;
      if (mode === 'quick' || !has3d) run = Promise.resolve(R.quickBattle(st));
      else {
        var b = R.startBattle(st);
        var layer = document.getElementById('battlelayer'); UI.clear(layer); layer.classList.remove('hidden');
        S.view.setPaused(true);
        var log = [];
        var p;
        try {
          var hinfo = function (h) { return h ? { cls: h.cls, name: h.name } : null; };
          var colOf = function (side) { return side.owner != null ? st.players[side.owner].color : '#7a7468'; };
          p = Promise.resolve(root.DHBattleView.open(layer, b, {
            humanSides: humanSides.map(function (i) { return i ? 'defender' : 'attacker'; }), auto: mode === 'auto',
            terrain: b.map && b.map.terrain, speed: S.settings.battleSpeed,
            heroes: { attacker: hinfo(si.att.hero), defender: hinfo(si.def.hero) },
            sideNames: [si.att.name, si.def.name], sideColors: [colOf(si.att), colOf(si.def)],
            onLog: function (t) { log.push(t); }
          }));
        } catch (e) { p = Promise.reject(e); }
        run = p.catch(function (e) { console.error('battle view', e); }).then(function () {
          if (!b.over) B.quick(b);
          UI.clear(layer); layer.classList.add('hidden'); S.view.setPaused(false);
          var ev = R.resolveBattle(st, b); ev.viewed3d = true; return ev;
        });
      }
      return run.then(function (ev) {
        var br = ev.filter(function (e) { return e.type === 'battleResult'; })[0];
        if (!br || ev.viewed3d) return ev;
        var mySide = humanSides[0], won = br.winner === mySide;
        var lossRow = function (side) {
          var r = br.result.sides[side], row = el('div.result-list');
          if (!r.losses.length) row.appendChild(el('span.dim', 'none'));
          r.losses.forEach(function (l) { if (l.count > 0 && D.UNITS[l.unit]) row.appendChild(el('div.mini-stack', { title: D.UNITS[l.unit].name }, [UI.pimg(D.UNITS[l.unit].model, 64), el('b', String(l.count))])); });
          return row;
        };
        var xp = br.result.sides[mySide].xp;
        return UI.dialog({
          title: won ? 'Victory!' : 'Defeat', cls: 'battle-result',
          body: el('div', [
            el('div.dim', 'Battle won by ' + (br.winner === 0 ? si.att.name : si.def.name) + ' in ' + br.result.rounds + ' round' + (br.result.rounds === 1 ? '' : 's') + '.'),
            el('h3', 'Your losses'), lossRow(mySide), el('h3', 'Their losses'), lossRow(1 - mySide),
            won && xp ? el('div.goldt', { style: { 'margin-top': '8px' } }, '+' + Math.round(xp) + ' experience') : null
          ]),
          buttons: [{ label: 'Continue', cls: 'gold', value: 1 }]
        }).then(function () { return ev; });
      });
    });
  }

  // ---------------------------------------------------------------- turns
  function endTurn() {
    var st = S.st; if (!st || S.busy || st.current !== S.me || st.over) return;
    S.pend = null; S.view.clearPath(); hideInfo(); closeScreen();
    S.busy = true; refresh();
    var ev = R.endTurn(st);
    noteDays(ev);
    playEvents(ev, {}).then(function () { if (!checkEnd()) return runRivals(); }).catch(fail);
  }
  function noteDays(ev) { ev.forEach(function (e) { if (e.type === 'day') S.dayNews.push(e); }); }
  function runRivals() {
    var st = S.st; S.busy = true; refresh();
    var busyEl = el('div.busy'); document.getElementById('hud').appendChild(busyEl);
    function oneTurn() {
      if (!S.st || S.st !== st || st.over || st.players[st.current].human || !st.players[S.me].alive) return Promise.resolve();
      var p = st.players[st.current];
      busyEl.textContent = D.FACTIONS[p.faction].name + ' is moving\u2026';
      var it = AI.turnSteps(st);
      function step() {
        var n = it.next(); if (n.done) return Promise.resolve();
        return playEvents(n.value.events, { ai: true }).then(function () {
          refresh();
          if (n.value.battle && st.pending) return fightPending().then(function (ev) { return playEvents(ev, { ai: true }); });
        }).then(function () { refresh(); return UI.sleep(S.settings.aiMoves === 'instant' ? 0 : 60); }).then(step);
      }
      return step().then(function () {
        if (st.over) return;
        var ev = R.endTurn(st); noteDays(ev);
        return playEvents(ev, {}).then(oneTurn);
      });
    }
    return oneTurn().then(function () {
      if (busyEl.parentNode) busyEl.parentNode.removeChild(busyEl);
      if (S.st !== st) return;
      if (checkEnd()) return;
      return startHumanTurn();
    }).catch(function (e) { if (busyEl.parentNode) busyEl.parentNode.removeChild(busyEl); fail(e); });
  }
  function startHumanTurn() {
    var st = S.st;
    S.busy = false;
    var hs = R.heroesOf(st, S.me);
    if (S.sel == null || !R.hero(st, S.sel)) S.sel = hs.length ? hs[0].id : null;
    if (S.sel != null) selectHero(S.sel); else { var t = R.towns(st, S.me)[0]; if (t) S.view.focus(t.x, t.y); refresh(); }
    var news = S.dayNews; S.dayNews = [];
    var d = news[news.length - 1], chain = Promise.resolve();
    if (d) {
      writeSlot('auto');
      var wd = weekDay(d.day);
      if (news.some(function (x) { return x.newWeek; })) chain = UI.banner('Week ' + wd.week, 'Creatures multiply in every dwelling', 2600);
      else chain = UI.banner('Day ' + wd.dow, 'Week ' + wd.week, 1700);
      var me = st.players[S.me];
      if (!R.towns(st, S.me).length && me.alive) chain = chain.then(function () { return UI.dialog({ title: 'No town!', body: 'You hold no town. Take one within <b>' + (D.DAYS_WITHOUT_TOWN - me.daysNoTown) + '</b> days or be cast out.' }); });
    }
    return chain.then(levelUps);
  }

  // ---------------------------------------------------------------- screens (town, hero, exchange, menus)
  function closeScreen() { var h = document.getElementById('screens'); Array.prototype.slice.call(h.children).forEach(function (c) { if (c.id !== 'loading') h.removeChild(c); }); S.screen = null; UI.tooltip(null); }
  function openScreen(name, title, opts) {
    closeScreen();
    S.screen = name;
    var head = el('div.panel-head', [opts && opts.icon ? opts.icon : null, el('h2', title), opts && opts.extra ? opts.extra : null, el('button.btn.icon.close#btn-close', { title: 'Close', onclick: function () { closeScreen(); refresh(); } }, '\u2715')]);
    var body = el('div.panel-body');
    var panel = el('div.panel', [head]);
    if (opts && opts.tabs) panel.appendChild(opts.tabs);
    panel.appendChild(body);
    var scr = el('div.screen#screen-' + name, [panel]);
    scr.addEventListener('click', function (e) { if (e.target === scr) { closeScreen(); refresh(); } });
    document.getElementById('screens').appendChild(scr);
    return { body: body, head: head, panel: panel };
  }

  // the army editor: rows of 7 slots; tap a stack, then tap a slot to move, swap or merge; Split moves part of it
  function armyEditor(rows, onChange) {
    var wrap = el('div'), sel = null, split = null;
    function draw() {
      UI.clear(wrap);
      rows.forEach(function (row, ri) {
        var army = row.army();
        wrap.appendChild(el('div.army-label', [row.icon || null, el('span', row.label)]));
        var line = el('div.army-row');
        for (var i = 0; i < 7; i++) (function (i) {
          var s = army[i], isSel = sel && sel.row === ri && sel.slot === i;
          var slot = el('div.aslot' + (s ? '' : '.empty') + (isSel ? '.sel' : '') + (sel && !isSel ? '.target' : ''), { 'data-row': ri, 'data-slot': i, title: s ? D.UNITS[s.unit].name : 'empty', onclick: function () { tap(ri, i); } },
            s ? [UI.pimg(D.UNITS[s.unit].model, 96), el('span.un', D.UNITS[s.unit].name), el('b', String(s.count))] : []);
          line.appendChild(slot);
        })(i);
        wrap.appendChild(line);
      });
      if (sel) {
        var s = rows[sel.row].army()[sel.slot];
        if (s) {
          var bar = el('div.splitbar');
          if (s.count > 1) {
            if (split == null) bar.appendChild(el('button.btn.small#btn-split', { onclick: function () { split = Math.floor(s.count / 2); draw(); } }, 'Split'));
            else {
              var lbl = el('span.serif', split + ' of ' + s.count);
              var rg = el('input', { type: 'range', min: 1, max: s.count - 1, value: split, style: { width: '180px' }, oninput: function () { split = +rg.value; lbl.textContent = split + ' of ' + s.count; } });
              bar.appendChild(el('span.dim', 'Move')); bar.appendChild(rg); bar.appendChild(lbl); bar.appendChild(el('span.dim', 'then tap an empty slot or the same kind'));
              bar.appendChild(el('button.btn.small', { onclick: function () { split = null; draw(); } }, 'Whole stack'));
            }
          }
          bar.appendChild(el('span.dim', D.UNITS[s.unit].name + ' selected \u2014 tap a slot to move it'));
          wrap.appendChild(bar);
        }
      }
    }
    function tap(ri, i) {
      var army = rows[ri].army();
      if (!sel) { if (army[i]) { sel = { row: ri, slot: i }; split = null; } draw(); return; }
      if (sel.row === ri && sel.slot === i) { sel = null; split = null; draw(); return; }
      var r = R.moveTroops(S.st, rows[sel.row].ref, sel.slot, rows[ri].ref, i, split == null ? undefined : split);
      if (!r.ok) UI.toast('<span class="bad">' + UI.esc(r.reason) + '</span>');
      sel = null; split = null; draw(); if (onChange) onChange();
    }
    draw();
    wrap.redraw = draw;
    return wrap;
  }

  var townTab = 'build';
  function buildingInfo(t, key) {
    var b = D.BUILDINGS[key], F = D.FACTIONS[t.faction];
    if (b.dwelling) { var u = D.UNITS[F.units[b.dwelling - 1]]; return 'Houses ' + plural(u.name, 2) + ' (tier ' + b.dwelling + '): ' + u.growth + ' a week.'; }
    if (b.guild) return 'Teaches level ' + b.guild + ' spells: ' + D.SPELL_KEYS.filter(function (k) { return D.SPELLS[k].level === b.guild; }).map(function (k) { return D.SPELLS[k].name; }).join(', ') + '.';
    if (b.income) return '+' + b.income + ' gold a day.';
    if (key === 'tavern') return 'Hire more heroes (' + D.HERO_COST + ' gold).';
    if (key === 'market') return 'Trade resources (at poor rates).';
    if (key === 'walls') return 'Doubles the townsfolk guard of an empty town.';
    return '';
  }
  function openTown(townId, tab) {
    var st = S.st, t = R.obj(st, townId); if (!t) return;
    if (tab) townTab = tab;
    var F = D.FACTIONS[t.faction];
    var tabs = el('div.tabs');
    var TABS = [['build', 'Buildings'], ['recruit', 'Recruit'], ['army', 'Armies'], ['tavern', 'Tavern'], ['market', 'Market'], ['guild', 'Mage Guild']];
    var resLine = el('div.row.head-extra', { style: { gap: '12px' } });
    var sc = openScreen('town', t.name, { tabs: tabs, icon: UI.pimg(D.UNITS[F.units[6]].model, 64), extra: resLine });
    sc.head.querySelector('img').style.cssText = 'width:52px;height:52px;border-radius:8px;border:1px solid var(--line2);background:#120f0b;object-fit:cover';
    function drawRes() { UI.clear(resLine); var p = st.players[S.me]; RES.forEach(function (r) { resLine.appendChild(el('div.res', [UI.icon(r), UI.fmtFull(p.res[r])])); }); }
    function drawTabs() { UI.clear(tabs); TABS.forEach(function (x) { tabs.appendChild(el('button' + (townTab === x[0] ? '.on' : ''), { 'data-tab': x[0], onclick: function () { townTab = x[0]; draw(); } }, x[1])); }); }
    function draw() {
      drawTabs(); drawRes(); UI.clear(sc.body);
      var b = sc.body, p = st.players[S.me];
      var vis = R.heroAt(st, t.x, t.y);
      b.appendChild(el('div.dim', { style: { 'margin-bottom': '10px' } }, F.name + ' town \u00b7 +' + R.townIncome(t) + ' gold a day' + (t.builtToday ? ' \u00b7 built today: come back tomorrow to build again' : '')));
      if (townTab === 'build') {
        var list = el('div.blist');
        D.BUILDING_KEYS.slice().sort(function (a, c) { return (t.built.indexOf(a) >= 0) - (t.built.indexOf(c) >= 0); }).forEach(function (k) {
          var built = t.built.indexOf(k) >= 0, cb = R.canBuild(st, t.id, k), bd = D.BUILDINGS[k];
          var needs = bd.needs.filter(function (n) { return t.built.indexOf(n) < 0; }).map(function (n) { return D.buildingName(t.faction, n); });
          list.appendChild(el('div.bcard' + (built ? '.built' : cb.ok ? '.can' : ''), { 'data-building': k }, [
            el('div.bn', (built ? '\u2713 ' : '') + D.buildingName(t.faction, k)),
            el('div.bd', buildingInfo(t, k)),
            built ? null : UI.costRow(bd.cost, p.res),
            !built && needs.length ? el('div.need', 'Needs ' + needs.join(', ')) : null,
            built ? null : el('button.btn.small' + (cb.ok ? '.gold' : ''), { disabled: !cb.ok, 'data-build': k, onclick: function () { var r = R.build(st, t.id, k); if (!r.ok) UI.toast(UI.esc(r.reason)); else UI.toast('Built: <b>' + D.buildingName(t.faction, k) + '</b>'); draw(); refresh(); } }, cb.ok ? 'Build' : (cb.reason === 'already built today' ? 'Built today' : cb.reason === 'not enough resources' ? 'Too costly' : 'Locked'))
          ]));
        });
        b.appendChild(list);
      } else if (townTab === 'recruit') {
        var rows = R.recruitable(st, t.id);
        if (!rows.length) b.appendChild(el('p.dim', 'No dwellings yet. Build one in Buildings.'));
        var rl = el('div.rlist');
        rows.forEach(function (row) {
          var u = D.UNITS[row.unit], n = row.max > 0 ? row.max : 0;
          var cnt = el('span.cnt', String(n)), tot = el('div');
          var rg = el('input', { type: 'range', min: 0, max: Math.max(0, row.max), value: n, 'data-recruit-range': row.unit, oninput: function () { n = +rg.value; upd(); } });
          function upd() { cnt.textContent = String(n); var c = {}; for (var r in row.cost) c[r] = row.cost[r] * n; UI.clear(tot); tot.appendChild(UI.costRow(n ? c : {}, p.res)); btn.disabled = n <= 0; }
          var btn = el('button.btn.small.gold', { 'data-recruit': row.unit, onclick: function () { var r = R.recruit(st, t.id, row.unit, n); if (!r.ok) UI.toast(UI.esc(r.reason)); else UI.toast('Recruited ' + n + ' ' + plural(u.name, n)); draw(); refresh(); } }, 'Recruit');
          rl.appendChild(el('div.rcard', [
            el('div.pic', [UI.pimg(u.model, 128)]),
            el('div.meta', [el('div.un', u.name + ' '), el('div.st', 'Tier ' + u.tier + ' \u00b7 Attack ' + u.atk + ' \u00b7 Defense ' + u.def + ' \u00b7 Damage ' + u.dmg[0] + '\u2013' + u.dmg[1] + ' \u00b7 Health ' + u.hp + ' \u00b7 Speed ' + u.spd),
              el('div.st', u.abilities.map(function (a) { return a === 'undead' ? 'Undead' : a.replace(/([A-Z])/g, ' $1').replace(/^./, function (c) { return c.toUpperCase(); }); }).join(' \u00b7 ') || '\u00a0'),
              el('div.st', 'Available ' + row.avail + ' \u00b7 each '), UI.costRow(row.cost)]),
            el('div.ctl', [rg, cnt, el('button.btn.small', { onclick: function () { n = row.max; rg.value = n; upd(); } }, 'Max')]),
            el('div', [tot, btn])
          ]));
          upd();
        });
        b.appendChild(rl);
        b.appendChild(el('p.dim', { style: { 'font-size': '12px' } }, 'Recruits join the garrison, or the visiting hero when the garrison is full. Creatures multiply at the start of each week.'));
      } else if (townTab === 'army') {
        var arows = [{ label: 'Garrison', ref: { town: t.id }, army: function () { return t.garrison; } }];
        if (vis && vis.owner === S.me) arows.push({ label: vis.name + ' (visiting)', ref: { hero: vis.id }, army: function () { return vis.army; }, icon: UI.pimg({ hero: vis.cls }, 64) });
        b.appendChild(armyEditor(arows, refresh));
        if (!vis) b.appendChild(el('p.dim', 'No hero is visiting. Bring a hero into the town to swap troops.'));
      } else if (townTab === 'tavern') {
        if (t.built.indexOf('tavern') < 0) b.appendChild(el('p.dim', 'Build a Tavern first.'));
        else {
          var n = R.heroesOf(st, S.me).length;
          b.appendChild(el('div.row', { style: { 'align-items': 'flex-start', gap: '16px' } }, [
            el('div.hero-pic', { style: { width: '140px', height: '170px' } }, [UI.pimg({ hero: F.heroClass }, 160)]),
            el('div', [el('h3', 'A ' + F.heroClass + ' seeks service'), el('p.dim', 'A new ' + F.name + ' hero with a small army of ' + plural(D.UNITS[F.units[0]].name, 2) + ' and ' + plural(D.UNITS[F.units[1]].name, 2) + '.'),
              UI.costRow({ gold: D.HERO_COST }, p.res), el('p.dim', 'Heroes: ' + n + ' of ' + D.MAX_HEROES + (vis ? ' \u00b7 the town square is taken by ' + vis.name : '')),
              el('button.btn.gold#btn-hire', { disabled: !!vis || n >= D.MAX_HEROES || p.res.gold < D.HERO_COST, onclick: function () { var r = R.hireHero(st, t.id); if (!r.ok) UI.toast(UI.esc(r.reason)); else { UI.toast('<b>' + UI.esc(r.hero.name) + '</b> joins you.'); S.sel = r.hero.id; S.view.sync(st); S.view.select(r.hero.id); } draw(); refresh(); } }, 'Hire')])
          ]));
        }
      } else if (townTab === 'market') {
        if (!R.hasMarket(st, S.me)) b.appendChild(el('p.dim', 'Build a Market in any of your towns to trade.'));
        else b.appendChild(marketPanel(function () { drawRes(); refresh(); }));
      } else if (townTab === 'guild') {
        var lvl = R.guildLevel(t);
        b.appendChild(el('p', lvl ? F.guild + ', level ' + lvl + '. Heroes who visit learn its spells and refill their mana.' : 'No ' + F.guild + ' yet. Build one in Buildings.'));
        var sp = el('div.spells');
        D.SPELL_KEYS.forEach(function (k) { var s = D.SPELLS[k]; sp.appendChild(el('div.spell', { style: { opacity: s.level <= lvl ? 1 : 0.4 } }, [el('div.sn', s.name + ' (level ' + s.level + ')'), el('div.sd', spellText(s) + ' \u00b7 ' + s.mana + ' mana')])); });
        b.appendChild(sp);
      }
    }
    draw();
  }
  function spellText(s) {
    if (s.kind === 'damage') return 'Strikes one enemy for ' + s.base + ' + ' + s.perPower + ' per Power';
    if (s.kind === 'area') return 'Hits a hex and its neighbours for ' + s.base + ' + ' + s.perPower + ' per Power';
    if (s.kind === 'heal') return 'Heals an ally by ' + s.base + ' + ' + s.perPower + ' per Power';
    if (s.kind === 'buff') return (s.amount > 0 ? '+' : '') + s.amount + ' ' + ({ spd: 'speed', def: 'defense', atk: 'attack' }[s.stat] || s.stat) + ' to an ally';
    if (s.kind === 'debuff') return s.amount + ' ' + ({ spd: 'speed', def: 'defense', atk: 'attack' }[s.stat] || s.stat) + ' to an enemy';
    if (s.kind === 'summon') return 'Calls Earth Guardians to fight';
    return '';
  }
  function marketPanel(onTrade) {
    var st = S.st, p = st.players[S.me], give = 'wood', get = 'gold', amt = 1;
    var wrap = el('div');
    function draw() {
      UI.clear(wrap);
      var pick = function (cur, set) { var r = el('div.rpick'); RES.forEach(function (k) { r.appendChild(el('button' + (cur === k ? '.on' : ''), { 'data-res': k, onclick: function () { set(k); draw(); } }, [UI.icon(k), el('span', UI.fmtFull(p.res[k]))])); }); return r; };
      var max = p.res[give];
      amt = Math.max(0, Math.min(amt, max));
      var q = R.tradeQuote(give, get, amt);
      var lbl = el('span.serif'), rg = el('input', { type: 'range', min: 0, max: max, value: amt, oninput: function () { amt = +rg.value; upd(); } });
      var btn = el('button.btn.gold#btn-trade', { onclick: function () { var r = R.trade(st, give, get, amt); if (!r.ok) UI.toast(UI.esc(r.reason)); else UI.toast('Traded for ' + r.got + ' ' + get); onTrade(); draw(); } }, 'Trade');
      function upd() { q = R.tradeQuote(give, get, amt); lbl.textContent = UI.fmtFull(amt) + ' ' + give + ' \u2192 ' + UI.fmtFull(q) + ' ' + get; btn.disabled = give === get || q <= 0; }
      wrap.appendChild(el('div.market', [el('div', [el('h3', 'Give'), pick(give, function (k) { give = k; amt = k === 'gold' ? 500 : 1; })]), el('div', [el('h3', 'Get'), pick(get, function (k) { get = k; })])]));
      wrap.appendChild(el('div', { style: { margin: '12px 0' } }, [rg, el('div.row', [lbl, el('span.grow'), btn])]));
      wrap.appendChild(el('p.dim', { style: { 'font-size': '12px' } }, 'Rates: sell wood or ore for ' + D.MARKET.sell.wood + ' gold, crystal for ' + D.MARKET.sell.crystal + '; buy wood or ore for ' + D.MARKET.buy.wood + ', crystal for ' + D.MARKET.buy.crystal + '.'));
      upd();
    }
    draw();
    return wrap;
  }

  function openHero(heroId) {
    var st = S.st, h = R.hero(st, heroId); if (!h) return;
    var sc = openScreen('hero', h.name);
    function draw() {
      UI.clear(sc.body);
      var next = R.xpForLevel(h.level + 1), prev = R.xpForLevel(h.level), k = Math.max(0, Math.min(1, (h.xp - prev) / Math.max(1, next - prev)));
      var stats = el('div.stats');
      R.STATS.forEach(function (s) { stats.appendChild(el('div.stat', [el('div.v', String(h[s])), el('div.k', STAT_LABEL[s])])); });
      sc.body.appendChild(el('div.hero-top', [
        el('div.hero-pic', [UI.pimg({ hero: h.cls }, 220)]),
        el('div.grow', { style: { 'min-width': '220px' } }, [
          el('div.serif.goldt', { style: { 'font-size': '20px' } }, h.name),
          el('div.dim', D.FACTIONS[h.faction].name + ' ' + h.cls + ' \u00b7 level ' + h.level),
          stats,
          el('div.dim', 'Experience ' + UI.fmtFull(h.xp) + ' / ' + UI.fmtFull(next)), el('div.bar.xp', [el('i', { style: { width: (k * 100) + '%' } })]),
          el('div.dim', { style: { 'margin-top': '6px' } }, 'Mana ' + h.mana + ' / ' + (h.kno * 10)), el('div.bar.mana', [el('i', { style: { width: Math.min(100, 100 * h.mana / Math.max(1, h.kno * 10)) + '%' } })]),
          el('div.dim', { style: { 'margin-top': '6px' } }, 'Movement ' + Math.round(h.mp) + ' / ' + h.mpMax), el('div.bar.mp', [el('i', { style: { width: Math.min(100, 100 * h.mp / Math.max(1, h.mpMax)) + '%' } })]),
          h.levelUps.length ? el('button.btn.gold.small', { style: { 'margin-top': '8px' }, onclick: function () { closeScreen(); levelUps().then(function () { openHero(heroId); }); } }, 'Choose level-up') : null
        ])
      ]));
      sc.body.appendChild(el('h3', 'Army'));
      sc.body.appendChild(armyEditor([{ label: 'Tap a stack, then a slot to rearrange', ref: { hero: h.id }, army: function () { return h.army; } }], refresh));
      sc.body.appendChild(el('h3', 'Spell book'));
      var sp = el('div.spells');
      if (!h.spells.length) sp.appendChild(el('p.dim', 'No spells. Visit a town with a mage guild.'));
      h.spells.forEach(function (k) { var s = D.SPELLS[k]; sp.appendChild(el('div.spell', [el('div.sn', s.name), el('div.sd', spellText(s) + ' \u00b7 ' + s.mana + ' mana')])); });
      sc.body.appendChild(sp);
    }
    draw();
  }
  function openExchange(aId, bId) {
    var st = S.st, a = R.hero(st, aId), b = R.hero(st, bId); if (!a || !b) return;
    var sc = openScreen('exchange', 'Heroes meet');
    sc.body.appendChild(armyEditor([
      { label: a.name, ref: { hero: a.id }, army: function () { return a.army; }, icon: UI.pimg({ hero: a.cls }, 64) },
      { label: b.name, ref: { hero: b.id }, army: function () { return b.army; }, icon: UI.pimg({ hero: b.cls }, 64) }
    ], refresh));
  }
  function openGameMenu() {
    if (S.busy) return;
    var sc = openScreen('menu', 'Menu');
    var b = sc.body;
    var box = el('div.menu-main', { style: { 'margin-top': '6px' } });
    box.appendChild(el('button.btn.gold', { onclick: function () { closeScreen(); } }, 'Return to the map'));
    box.appendChild(el('button.btn#btn-save', { onclick: openSaveScreen }, 'Save game'));
    box.appendChild(el('button.btn', { onclick: function () { closeScreen(); S.view.setPaused(true); showMenu('load'); } }, 'Load game'));
    box.appendChild(el('button.btn', { onclick: openSettingsScreen }, 'Settings'));
    box.appendChild(el('button.btn#btn-mainmenu', { onclick: function () { closeScreen(); S.view.setPaused(true); showMenu('main'); } }, 'Main menu'));
    b.appendChild(box);
    b.appendChild(el('p#menu-difficulty', { style: { 'text-align': 'center', 'margin-top': '16px' } }, [el('span.dim', 'Difficulty: '), el('span.goldt', R.diff(S.st).name),
      el('span.dim', ' \u00b7 map ' + S.st.size + ' \u00b7 ' + (S.st.players.length - 1) + ' rival' + (S.st.players.length > 2 ? 's' : ''))]));
    b.appendChild(el('p.dim', { style: { 'text-align': 'center', 'margin-top': '8px', 'font-size': '12px' } }, 'Map: tap a tile to see the path, tap again to go. Drag to pan, wheel or pinch to zoom, Q/E or the arrows to turn. Seed ' + S.st.seed + '.'));
  }
  function openSaveScreen() {
    var sc = openScreen('save', 'Save game'), idx = slots();
    var list = el('div.slots');
    ['1', '2', '3', '4', '5'].forEach(function (k) {
      var s = idx[k];
      list.appendChild(el('div.slot-row', [el('div.info', [el('div.serif.goldt', 'Slot ' + k), el('div.dim', s ? D.FACTIONS[s.faction].name + ', day ' + s.day + ' \u00b7 ' + dateStr(s.time) : 'empty')]),
        el('button.btn.gold.small', { 'data-save': k, onclick: function () { if (writeSlot(k)) { UI.toast('Saved to slot ' + k); closeScreen(); } } }, s ? 'Overwrite' : 'Save')]));
    });
    sc.body.appendChild(list);
    sc.body.appendChild(el('p.dim', { style: { 'font-size': '12px' } }, 'The game also saves itself at the start of each of your days (Autosave).'));
  }
  function openSettingsScreen() {
    var sc = openScreen('settings', 'Settings');
    menuSettings(sc.body, function () { closeScreen(); }, true);
  }

  S.boot = boot; S.refresh = refresh; S.openTown = openTown; S.openHero = openHero; S.endTurn = endTurn; S.writeSlot = writeSlot; S.loadSlot = loadSlot;
  S.selectHero = selectHero; S.planPath = planPath; S.go = go; S.levelUps = levelUps; S.checkEnd = checkEnd; S.openExchange = openExchange;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window);
