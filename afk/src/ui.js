/* ==========================================================================
 * DEPTHCRAWL AFK - ui.js  (the DOM: top bar, nav, task card, guide, pages, log dock, bag column, popover, modals,
 * new-game screen)
 * ==========================================================================
 * One classic script, one global: AFKUI. No rules here: it reads the state, view() and guideView() and calls AFK's own
 * functions (setTask, queueTask, equip, sellItem ...) through the game object main.js hands it.
 *
 *   AFKUI.create(game) -> ui       game = { state (getter), act(fn(S)) (runs a change, saves, refreshes),
 *                                           start({name, people, cls}), exportSave(), importSave(text) -> error|null,
 *                                           reset(), save(), portrait(look) -> Promise<canvas|null>,
 *                                           foePortrait(zoneId, foeDef, elite) -> Promise<canvas|null> }
 *   ui.frame(view)        top bar, task card bars (every frame); nav, guide, page, bag redraw only when what they show changed
 *   ui.events(list)       the rules' events: lines in the log dock, "!" markers on the nav
 *   ui.page(name)         'mining' | 'fishing' | 'smithing' | 'cooking' | 'combat' | 'hero' | 'merchant' | 'records'
 *   ui.invTab(name)       'bag' | 'equipment' | 'abilities'          ui.logTab(name)  'all' | 'combat' | 'loot' | 'trades' | 'story'
 *   ui.mobile(name)       phone tab bar: 'tasks' | 'bag' | 'log'
 *   ui.showNewGame() / hideNewGame() / showOffline(summary, seconds) / showMenu() / showSave() / closeModal() / refresh()
 * Icons: window.AFK_ICONS (src/icons.js, optional) = { key: url, ..., gear(base, tier) -> url }; without it (or when an
 * image fails) every icon falls back to a tinted tile with the item's initials.
 * ========================================================================== */
(function () {
  'use strict';
  var D = window.AFK_DATA, A = window.AFK, C = D.CONST;

  // ---- text ---------------------------------------------------------------------
  var CLASS_TEXT = {
    warden: { role: 'Sword and shield', line: 'Stands in front and takes the blows.', perks: ['+20% health, takes 12% less damage', 'Every 4th swing is a Shield Slam: x1.8 damage, staggers the foe', 'Can raise a shield to block'] },
    purse: { role: 'Twin daggers', line: 'Quick blades, lucky strikes, open veins.', perks: ['+12% critical chance', 'Twin Knives: the off-hand dirk strikes on its own rhythm for 40%', 'The first strike of every fight crits; every 3rd hit bleeds'] },
    pyro: { role: 'Staff and censer', line: 'Fire that grows hotter the longer a fight lasts.', perks: ['Casts fire for 8 mana; Kindling adds +6% fire a cast (up to 5)', 'Every 5th cast is Cinderfall: x2.4 damage', 'Mana Veil: above half mana, 20% of each hit comes off mana', '-10% health'] },
    stalker: { role: 'Bow and quiver', line: 'Shoots first, shoots often, rarely misses.', perks: ['+10% haste, +6% evasion', 'Two free shots while the foe closes in', 'Every 4th shot is an Aimed Shot: x2 damage, never misses'] }
  };
  var PEOPLE_TEXT = {
    human: { line: 'Sturdy all-rounders and shrewd traders.', perks: ['+4% health and +4% power', 'Merchants pay 10% more'] },
    dwarf: { line: 'Stubborn in a fight, at home under the rock.', perks: ['+5% block chance, even without a shield', 'Ore Sense: 8% chance of a second ore'] },
    orc: { line: 'Hardest to put down when hurt the worst.', perks: ['Below 30% health, +15% power', 'Hearty: rests back 40% of health between fights'] }
  };
  var ZONE_TEXT = {
    bramblewood: 'A tangled old wood of wolves, spiders and boar.',
    delvings: 'Torch-lit halls dug by a people long gone, now full of gnolls and worse.',
    fen: 'Black water and things that breathe it.',
    barrows: 'Grey mounds of kings who will not stay buried.'
  };
  var ZONE_KIND = { bramblewood: ['wilds', 'Wilds'], delvings: ['delve', 'Delve'], fen: ['mire', 'Mire'], barrows: ['barrows', 'Barrows'] };
  var RARITY = D.RARITIES.map(function (r) { return r.name; });
  var SLOT_NAME = { weapon: 'Weapon', offhand: 'Off-hand', head: 'Head', chest: 'Chest', legs: 'Legs', hands: 'Hands', feet: 'Feet' };
  var REASON = { done: 'finished', materials: 'out of materials', level: 'level too low', food: 'out of food', defeats: 'too strong' };
  var NAV = [
    ['Gathering', [['mining', 'Mining'], ['fishing', 'Fishing']]],
    ['Crafting', [['smithing', 'Smithing'], ['cooking', 'Cooking']]],
    ['Adventure', [['combat', 'Combat'], ['hero', 'Hero']]],
    ['Town', [['merchant', 'Merchant'], ['records', 'Records']]]
  ];
  var PAGE_NAME = { mining: 'Mining', fishing: 'Fishing', smithing: 'Smithing', cooking: 'Cooking', combat: 'Combat', hero: 'Hero', merchant: 'Merchant', records: 'Records' };
  var PAGE_DESC = {
    mining: 'Break ore from the veins. Smiths turn it into bars, and bars into gear and tools.',
    fishing: 'Spear fish in the pools. Cooks grill them into food that heals your hero mid-fight.',
    smithing: 'Smelt ore into bars, then hammer bars into weapons, armour and better tools.',
    cooking: 'Grill raw fish over the coals. Food is eaten in fights when health runs low.',
    combat: 'Pick a foe and your hero fights it again and again, eating between fights. A defeat costs only time.',
    hero: 'Your hero\'s numbers, perks and tools.',
    merchant: 'The merchant buys whatever you carry: materials and goods by the stack, gear one piece at a time.',
    records: 'Everything your hero has done, since the first day.'
  };
  var LOG_TABS = [['all', 'All'], ['combat', 'Combat'], ['loot', 'Loot'], ['trades', 'Trades'], ['story', 'Your story']];

  // ---- small helpers --------------------------------------------------------------
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) {
    n = Math.round(n || 0);
    if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M';
    if (Math.abs(n) >= 1e4) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'k';
    return n.toLocaleString('en-US');
  }
  function pct(x, d) { return (x * 100).toFixed(d == null ? 0 : d) + '%'; }
  function chance(x) { var p = x * 100; return (p >= 10 ? p.toFixed(0) : p >= 1 ? p.toFixed(1) : p >= 0.1 ? p.toFixed(2) : p.toFixed(3).replace(/0+$/, '')) + '%'; }
  function fmtTime(s) {
    s = Math.max(0, Math.round(s));
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    if (h) return h + ' h ' + (m < 10 ? '0' : '') + m + ' m';
    if (m) return m + ' m ' + (sec < 10 ? '0' : '') + sec + ' s';
    return sec + ' s';
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function an(s) { return (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s; }
  function capWords(s) { return String(s).replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); }
  function matName(k) { return D.MATS[k] ? D.MATS[k].name : k; }
  function zoneName(id) { var z = A.zoneById(id); return z ? z.name : id; }
  function foeDef(t) {
    var Z = A.zoneById(t.zone); if (!Z) return null;
    if (t.elite === 'only') return Z.elite;
    if (t.foeLvl) for (var i = 0; i < Z.foes.length; i++) if (Z.foes[i].lvl === t.foeLvl) return Z.foes[i];
    return null;
  }
  function plural(nm) { return /(ch|sh|s|x)$/.test(nm) ? nm + 'es' : /[^aeiou]y$/.test(nm) ? nm.slice(0, -1) + 'ies' : /wolf$/.test(nm) ? nm.slice(0, -1) + 'ves' : nm + 's'; }
  function taskName(t) {
    if (!t) return 'Nothing to do';
    if (t.type === 'fight') {
      var f = foeDef(t);
      if (f) return 'Hunt ' + (t.elite === 'only' ? 'the elite ' + f.nm : plural(f.nm));
      return 'Fight in ' + zoneName(t.zone) + (t.elite === 'only' ? ' (elites only)' : t.elite === 'never' ? ' (no elites)' : '');
    }
    if (t.type === 'gather') { var N = D.NODES[t.node]; return (N.trade === 'mining' ? 'Mine ' : 'Catch ') + matName(N.out).replace(/^Raw /, ''); }
    var R = D.RECIPES[t.recipe]; return (R.trade === 'cooking' ? 'Cook ' : R.out ? 'Smelt ' : 'Smith ') + R.name.replace(/^Grilled /, '');
  }
  function bar(cls, v, max, label) {
    var w = max > 0 ? Math.max(0, Math.min(100, v / max * 100)) : 0;
    return '<div class="bar ' + cls + '"><i style="width:' + w.toFixed(1) + '%"></i><span>' + (label || '') + '</span></div>';
  }
  function kv(k, v, cls) { return '<div class="kv' + (cls ? ' ' + cls : '') + '"><span>' + k + '</span><b>' + v + '</b></div>'; }
  function itemStatLines(it) {
    var s = A.itemStats(it), out = [];
    if (s.dmax) out.push(['Damage', s.dmin.toFixed(1) + ' - ' + s.dmax.toFixed(1)], ['Speed', s.interval.toFixed(1) + ' s']);
    if (s.armour) out.push(['Armour', Math.round(s.armour)]);
    if (s.block) out.push(['Block', pct(s.block)]);
    if (s.mana) out.push(['Mana', '+' + Math.round(s.mana)]);
    var base = A.itemStats({ base: it.base, tier: it.tier, rar: it.rar, slot: it.slot, aff: [] });
    if (base.power) out.push(['Power', '+' + base.power.toFixed(1)]);
    if (base.accuracy) out.push(['Accuracy', '+' + pct(base.accuracy)]);
    return out;
  }
  function affText(a) {
    var A2 = D.AFFIXES[a[0]], v = a[1];
    var pc = ['crit', 'haste', 'accuracy', 'evasion', 'block'].indexOf(a[0]) >= 0;
    return '+' + (pc ? pct(v, 1) : a[0] === 'power' ? v.toFixed(1) : Math.round(v)) + ' ' + A2.name;
  }
  function xpLabel(xp, nxt) { return nxt === Infinity ? 'Max level' : fmt(xp) + ' / ' + fmt(nxt) + ' XP'; }

  // ---- icons (AFK_ICONS when there, else a tinted tile with initials) --------------------
  function icons() { return window.AFK_ICONS || null; }
  function iconUrl(key) { var I = icons(); return I && typeof I[key] === 'string' ? I[key] : null; }
  function gearUrl(base, tier) { var I = icons(); try { return I && typeof I.gear === 'function' ? I.gear(base, tier) || null : null; } catch (e) { return null; } }
  function initials(name) { var w = String(name).split(/[\s-]+/).filter(Boolean); return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || '?').slice(0, 2)).toUpperCase(); }
  function ico(url, fb, cls) {
    cls = 'ico ' + (cls || '');
    if (!url) return '<span class="' + cls + ' fb">' + esc(fb) + '</span>';
    return '<span class="' + cls + '" data-fb="' + esc(fb) + '"><img src="' + esc(url) + '" alt="" draggable="false"></span>';
  }
  // a failed image becomes the fallback tile (one listener for the whole page)
  document.addEventListener('error', function (e) {
    var im = e.target; if (!im || im.tagName !== 'IMG' || !im.parentNode || !im.parentNode.hasAttribute || !im.parentNode.hasAttribute('data-fb')) return;
    var p = im.parentNode; p.classList.add('fb'); p.textContent = p.getAttribute('data-fb');
  }, true);
  function matTint(k) { if (/^(ore|bar)/.test(k)) return 't' + D.MATS[k].tier; if (/^fish/.test(k)) return 'fish'; if (/^food|^burnt/.test(k)) return 'food'; return 't0'; }
  function matIcon(k, size) { return ico(iconUrl(k), initials(matName(k)), (size || '') + ' ' + matTint(k)); }
  var BASE_CODE = { sword: 'Sw', dagger: 'Dg', staff: 'St', bow: 'Bw', shield: 'Sh', dirk: 'Dk', censer: 'Cn', quiver: 'Qv', helm: 'Hm', hauberk: 'Hb', greaves: 'Gr', gloves: 'Gl', boots: 'Bt' };
  function itemIcon(it, size) { return baseIcon(it.base, it.tier, size); }
  function baseIcon(base, tier, size) { return ico(gearUrl(base, tier), BASE_CODE[base] || initials(base), (size || '') + ' t' + tier); }
  function navIcon(id, size) { return ico(iconUrl('nav_' + id), PAGE_NAME[id] ? PAGE_NAME[id].slice(0, 2) : id.slice(0, 2), (size || '') + ' navi'); }
  function coinIcon(size) { var u = iconUrl('coins'); return u ? ico(u, '', (size || 'xs') + ' plain coin img') : '<span class="ico ' + (size || 'xs') + ' coin"></span>'; }
  function recipeIcon(R, size) {
    if (R.base) return baseIcon(R.base, R.tier, size);
    if (R.tool) return ico(iconUrl(R.tool + R.tier) || iconUrl(R.tool), initials(R.name.split(' ').pop()), (size || '') + ' t' + R.tier);
    return matIcon(R.out, size);
  }

  function create(game) {
    var ui = {}, feed = [], marks = {}, portraits = {}, popAt = null;
    var st8 = { page: 'combat', inv: 'bag', log: 'all', mobile: 'tasks', count: 0, tier: null, band: null, roam: 'auto' };
    var sig = { nav: '', card: '', guide: '', page: '', inv: '', log: '' };
    var el = {
      coins: $('#tCoins'), coinIco: $('#tCoinIco'), away: $('#tAway'),
      heroName: $('#hName'), heroSub: $('#hSub'), hp: $('#hHp'), mana: $('#hMana'), xp: $('#hXp'),
      nav: $('#nav'), card: $('#taskCard'), guide: $('#guide'), page: $('#page'), logTabs: $('#logTabs'), logList: $('#logList'),
      invTabs: $('#invTabs'), invBody: $('#invBody'), pop: $('#pop'), modal: $('#modal'), ng: $('#newgame'), mTabs: $('#mTabs')
    };
    el.coinIco.innerHTML = coinIcon('sm');
    el.away.innerHTML = '&#9790; ' + Math.round(C.offlineCap / 3600) + 'h';
    el.away.title = 'Time away that still counts: up to ' + Math.round(C.offlineCap / 3600) + ' hours';

    // ---- top bar ------------------------------------------------------------------------
    function setBar(node, v, max, label) {
      var i = node.firstChild, s = node.lastChild, w = max > 0 ? Math.max(0, Math.min(100, v / max * 100)) : 0;
      var ws = w.toFixed(1) + '%'; if (i.style.width !== ws) i.style.width = ws; if (s.textContent !== label) s.textContent = label;
    }
    function setText(node, t) { if (node && node.textContent !== t) node.textContent = t; }
    function topBar(v, S) {
      var H = v.hero;
      setText(el.heroName, H.name);
      setText(el.heroSub, 'Level ' + H.lvl + ' ' + D.PEOPLES[H.people].name + ' ' + D.CLASSES[H.cls].name);
      setBar(el.hp, H.hp, H.maxHp, 'Health ' + fmt(H.hp) + ' / ' + fmt(H.maxHp));
      el.mana.style.display = H.maxMana ? '' : 'none';
      if (H.maxMana) setBar(el.mana, H.mana, H.maxMana, 'Mana ' + fmt(H.mana) + ' / ' + fmt(H.maxMana) + (v.kindle ? '  \u00b7  Kindling ' + v.kindle : ''));
      setBar(el.xp, H.xpNext === Infinity ? 1 : H.xp, H.xpNext === Infinity ? 1 : H.xpNext, H.xpNext === Infinity ? 'Max level' : 'XP ' + fmt(H.xp) + ' / ' + fmt(H.xpNext));
      setText(el.coins, fmt(S.coins));
    }

    // ---- per frame --------------------------------------------------------------------------
    ui.frame = function (v) {
      var S = game.state; if (!S) return;
      topBar(v, S);
      var s;
      s = navSig(S); if (s !== sig.nav) { sig.nav = s; renderNav(S); }
      taskCard(v, S);
      s = guideSig(S); if (s !== sig.guide) { sig.guide = s; renderGuide(S); }
      s = pageSig(S, v); if (s !== sig.page) { sig.page = s; renderPage(S); }
      s = invSig(S, v); if (s !== sig.inv) { sig.inv = s; renderInv(S, v); }
      if (sig.log === '') { sig.log = 'x'; renderLog(); }
    };
    ui.refresh = function () { for (var k in sig) sig[k] = ''; };

    // ---- nav -------------------------------------------------------------------------------
    function navLevel(S, id) {
      if (S.trades[id]) return { lvl: S.trades[id].lvl, xp: S.trades[id].xp, nxt: A.xpToNext(S.trades[id].lvl) };
      if (id === 'combat') return { lvl: S.hero.lvl, xp: S.hero.xp, nxt: A.xpToNext(S.hero.lvl) };
      if (id === 'hero') return { lvl: S.hero.lvl };
      return null;
    }
    function navSig(S) { return st8.page + JSON.stringify(S.trades) + S.hero.lvl + '|' + Math.floor(S.hero.xp) + JSON.stringify(marks); }
    function renderNav(S) {
      var h = '';
      NAV.forEach(function (g) {
        h += '<div class="ng-h">' + g[0] + '</div>';
        g[1].forEach(function (p) {
          var L = navLevel(S, p[0]);
          h += '<button class="nv' + (st8.page === p[0] ? ' on' : '') + '" data-page="' + p[0] + '">' + navIcon(p[0]) +
            '<span class="nm">' + p[1] + '</span><span class="lv">' + (L ? L.lvl : '') + '</span>' +
            (L && L.nxt ? bar('thin ' + (p[0] === 'combat' ? 'xp' : 'gold'), L.nxt === Infinity ? 1 : L.xp, L.nxt === Infinity ? 1 : L.nxt) : '') +
            (marks[p[0]] ? '<span class="new" title="Something new">!</span>' : '') + '</button>';
        });
      });
      el.nav.innerHTML = h;
    }
    el.nav.addEventListener('click', function (e) { var b = e.target.closest('[data-page]'); if (b) ui.page(b.getAttribute('data-page')); });
    ui.page = function (name) {
      if (!PAGE_NAME[name]) return;
      st8.page = name; delete marks[name]; sig.nav = ''; sig.page = ''; el.page.scrollTop = 0; closePop();
      if (st8.mobile !== 'tasks' && window.innerWidth <= 820) ui.mobile('tasks');
    };

    // ---- the current task card (over the scene) ------------------------------------------------
    var cardEl = {};
    function taskCard(v, S) {
      var t = v.task, F = v.foe;
      var key = JSON.stringify(t) + '|' + JSON.stringify(v.queue) + '|' + (F ? F.name + F.lvl + F.elite : '') + '|' + v.phase;
      if (key !== sig.card) {
        sig.card = key;
        var h = '<div class="tt"><span class="tn"></span>' + (t ? '<button class="btn danger xs" data-act="cancel" data-i="0" title="Stop this task">Stop</button>' : '') + '</div>' +
          '<div class="ts"></div>' + '<div class="bar"><i></i><span></span></div>';
        if (v.queue.length) h += '<div class="chips">' + v.queue.map(function (q, i) {
          return '<span class="qchip" title="Queued"><span>' + (i + 1) + '. ' + esc(taskName(q)) + (q.count ? ' x' + q.count : '') + '</span><button class="x" data-act="cancel" data-i="' + (i + 1) + '" title="Remove">&times;</button></span>';
        }).join('') + (v.queue.length > 1 ? '' : '') + '</div>';
        el.card.innerHTML = h;
        cardEl = { tn: el.card.querySelector('.tn'), ts: el.card.querySelector('.ts'), bar: el.card.querySelector('.bar') };
        el.card.classList.toggle('elite', !!(F && F.elite));
      }
      var name = t ? taskName(t) : 'No task', sub = '', bv = 0, bm = 1, bl = '', bcls = 'gold';
      var p = v.phase;
      if (!t) { sub = 'Pick a foe on Combat, or a trade.'; bl = 'Idle'; }
      else if (t.type === 'fight') {
        var cnt = t.done + ' slain' + (t.count ? ' of ' + t.count : '');
        if (F) {
          sub = cnt + ' \u00b7 ' + capWords(F.name) + ' lvl ' + F.lvl + (F.elite ? ' <em>Elite</em>' : '');
          bv = F.hp; bm = F.maxHp; bcls = 'fhp'; bl = (p === 'approach' ? 'Closing in \u00b7 ' : '') + fmt(F.hp) + ' / ' + fmt(F.maxHp);
        } else {
          sub = cnt + (v.streak > 1 ? ' \u00b7 streak ' + v.streak : '');
          if (p === 'rest') { bv = 1 - v.phaseLeft / C.restTime; bl = 'Resting'; }
          else if (p === 'recover') { bv = 1 - v.phaseLeft / C.recoverTime; bl = 'Back on your feet in ' + Math.ceil(v.phaseLeft) + ' s'; bcls = 'hp'; }
          else if (p === 'loot') { bv = 1; bl = 'Looting'; }
          else { bl = 'Looking for a foe'; }
        }
      } else {
        var trade = p === 'gather' && v.action ? D.NODES[v.action.node].trade : p === 'craft' && v.action ? D.RECIPES[v.action.recipe].trade : null;
        var req = t.type === 'gather' ? D.NODES[t.node] : D.RECIPES[t.recipe];
        var tot = A.actionTime(S, req.trade, req.lvl);
        sub = t.done + ' done' + (t.count ? ' of ' + t.count : '') + ' \u00b7 ' + tot.toFixed(1) + ' s each';
        if (v.action && trade) { bv = 1 - v.action.left / tot; bl = Math.max(0, v.action.left).toFixed(1) + ' s'; } else bl = 'Getting ready';
      }
      if (cardEl.tn.textContent !== name) cardEl.tn.textContent = name;
      if (cardEl.ts.innerHTML !== sub) cardEl.ts.innerHTML = sub;
      var bc = 'bar ' + bcls; if (cardEl.bar.className !== bc) cardEl.bar.className = bc;
      setBar(cardEl.bar, bv, bm, bl);
    }

    // ---- guide --------------------------------------------------------------------------------
    function guideSig(S) { var g = A.guideView(S); return g.step + '|' + g.have + '|' + g.hidden; }
    function renderGuide(S) {
      var g = A.guideView(S);
      if (g.hidden) { el.guide.classList.add('hidden'); el.guide.innerHTML = ''; return; }
      el.guide.classList.remove('hidden');
      var dots = ''; for (var i = 0; i < g.total; i++) dots += '<i class="' + (i < g.step ? 'd' : i === g.step ? 'c' : '') + '"></i>';
      var left = '<div class="gl"><span class="gk">First steps \u00b7 ' + g.step + ' of ' + g.total + ' done</span><span class="dots">' + dots + '</span></div>';
      el.guide.classList.toggle('done', g.done);
      if (g.done) {
        el.guide.innerHTML = left + '<div class="gm"><div class="gt">All first steps done</div><div class="gx">Your hero can stand on their own now. The deeper zones are waiting.</div></div>' +
          '<div class="ga"><button class="btn ghost sm" data-g="hide">Hide</button></div>';
        return;
      }
      var G = g.goal;
      el.guide.innerHTML = left + '<div class="gm"><div class="gt">' + esc(G.title) + (g.need > 1 ? ' <small>' + g.have + ' / ' + g.need + '</small>' : '') + '</div><div class="gx">' + esc(G.text) + '</div>' +
        '<div class="gr">Reward: <b>' + G.reward + ' coins</b></div></div>' +
        '<div class="ga"><button class="btn sm" data-g="show" data-p="' + G.page + '">Show me</button><button class="btn ghost sm" data-g="hide">Hide</button></div>';
    }
    el.guide.addEventListener('click', function (e) {
      var b = e.target.closest('[data-g]'); if (!b) return;
      if (b.getAttribute('data-g') === 'show') ui.page(b.getAttribute('data-p'));
      else game.act(function (S) { return A.guideHide(S, true); });
    });

    // ---- pages ---------------------------------------------------------------------------------
    function pageSig(S, v) {
      var p = st8.page, b = p + '|' + JSON.stringify(S.tasks) + '|' + S.hero.lvl + '|' + st8.count;
      if (p === 'mining' || p === 'fishing' || p === 'smithing' || p === 'cooking') return b + JSON.stringify(S.trades[p]) + JSON.stringify(S.bag) + JSON.stringify(S.tools) + st8.tier;
      if (p === 'combat') return b + st8.band + st8.roam + gearSig(S) + A.foodCount(S) + ':' + Object.keys(portraits).length;
      if (p === 'hero') return b + gearSig(S) + JSON.stringify(S.tools);
      if (p === 'merchant') return b + JSON.stringify(S.bag) + S.items.map(function (i) { return i.id; }).join(',') + gearSig(S) + S.coins;
      if (p === 'records') return b + JSON.stringify(S.stats) + Math.floor(S.clock / 10);
      return b;
    }
    function gearSig(S) { return D.SLOTS.map(function (s) { return S.gear[s] ? S.gear[s].id : '-'; }).join(','); }
    function renderPage(S) {
      var p = st8.page, h = mnav();
      if (p === 'mining' || p === 'fishing') h += gatherPage(S, p);
      else if (p === 'smithing' || p === 'cooking') h += craftPage(S, p);
      else if (p === 'combat') h += combatPage(S);
      else if (p === 'hero') h += heroPage(S);
      else if (p === 'merchant') h += merchantPage(S);
      else if (p === 'records') h += recordsPage(S);
      var top = el.page.scrollTop;
      el.page.innerHTML = h;
      el.page.scrollTop = top;
      if (p === 'combat') loadPortraits(S);
    }
    function mnav() {
      var h = '<div class="mnav">';
      NAV.forEach(function (g) { g[1].forEach(function (p) { h += '<button class="chip' + (st8.page === p[0] ? ' on' : '') + '" data-page="' + p[0] + '">' + p[1] + (marks[p[0]] ? ' !' : '') + '</button>'; }); });
      return h + '</div>';
    }
    function pageHead(title, lvl, desc) {
      return '<div class="ph"><h2>' + title + (lvl != null ? ' \u00b7 level ' + lvl : '') + '</h2></div><p class="pdesc">' + esc(desc) + '</p>';
    }
    function tradeHead(S, tid) {
      var st = S.trades[tid], nxt = A.xpToNext(st.lvl), Tr = D.TRADES[tid];
      var h = pageHead(PAGE_NAME[tid], st.lvl, PAGE_DESC[tid]);
      h += '<div class="xprow">' + bar('xpb', nxt === Infinity ? 1 : st.xp, nxt === Infinity ? 1 : nxt, xpLabel(st.xp, nxt));
      if (Tr.tool) {
        var tt = S.tools[Tr.tool], tn = D.TIERS[tt - 1].ore + (Tr.tool === 'pick' ? ' Pickaxe' : ' Harpoon');
        h += '<span class="toolline">Tool: <b>' + tn + '</b> (' + Math.round((1 / Math.pow(C.toolMult, tt - 1) - 1) * 100) + '% faster)</span>';
      } else h += '<span class="toolline">+' + Math.round(C.tradeSpeedPerLvl * 100) + '% speed for each level over a recipe\'s</span>';
      return h + '</div>';
    }
    function countRow() {
      return '<div class="opts-row"><span>How many</span>' + [0, 5, 10, 25, 100].map(function (n) {
        return '<button class="chip' + (st8.count === n ? ' on' : '') + '" data-act="count" data-n="' + n + '">' + (n ? n : 'Until stopped') + '</button>';
      }).join('') + '</div>';
    }
    function actBtns(kind, id, ok, cur) {
      return '<div class="ra">' + (cur ? '<span class="tag good">Working</span>' : '<button class="btn sm" data-act="' + kind + '" data-id="' + id + '"' + (ok ? '' : ' disabled') + '>Start</button>') +
        '<button class="btn sm ghost" data-act="q' + kind + '" data-id="' + id + '"' + (ok ? '' : ' disabled') + '>Queue</button></div>';
    }
    function gatherPage(S, tid) {
      var st = S.trades[tid], t0 = S.tasks[0];
      var h = tradeHead(S, tid);
      var nextN = null;
      D.TIERS.forEach(function (T) { var N = D.NODES[(tid === 'mining' ? 'ore' : 'fish') + T.t]; if (!nextN && N.lvl > st.lvl) nextN = N; });
      if (nextN) h += '<p class="notice">Level ' + nextN.lvl + ' opens the ' + esc(nextN.name) + '.</p>';
      h += countRow() + '<div class="list">';
      D.TIERS.forEach(function (T) {
        var N = D.NODES[(tid === 'mining' ? 'ore' : 'fish') + T.t], ok = st.lvl >= N.lvl, t = A.actionTime(S, tid, N.lvl);
        var cur = t0 && t0.type === 'gather' && t0.node === N.id;
        var xp = Math.round(C.gatherXp * A.foeXp(N.lvl) * 10) / 10;
        h += '<div class="rrow' + (ok ? '' : ' locked') + (cur ? ' cur' : '') + '">' + matIcon(N.out, 'lg') +
          '<div><div class="rn">' + esc(N.name) + '</div><div class="rm">Level ' + N.lvl + ' \u00b7 ' + t.toFixed(1) + ' s \u00b7 ' + xp + ' XP</div></div>' +
          '<div class="rio"><span class="arr">&rarr;</span><span class="inl ok">' + matIcon(N.out, 'xs') + esc(matName(N.out)) + '</span><small>have ' + fmt(S.bag[N.out] || 0) + '</small></div>' +
          actBtns('gather', N.id, ok, cur) + '</div>';
      });
      return h + '</div>';
    }
    function craftPage(S, tid) {
      var st = S.trades[tid], t0 = S.tasks[0], rows = [];
      var h = tradeHead(S, tid);
      if (tid === 'smithing') {
        var maxT = 1; D.TIERS.forEach(function (T) { if (st.lvl >= T.lvl) maxT = T.t; });
        var tier = st8.tier || maxT;
        h += '<div class="opts-row"><span>Metal</span>' + D.TIERS.map(function (T) {
          return '<button class="chip' + (T.t === tier ? ' on' : '') + (st.lvl < T.lvl ? ' dimmed' : '') + '" data-act="tier" data-t="' + T.t + '">' + esc(T.ore) + ' <small>' + T.lvl + '</small></button>';
        }).join('') + '</div>';
        var K = D.CLASSES[S.cls];
        ['bar', 'pick', 'harpoon', K.weapon, K.offhand, 'helm', 'hauberk', 'greaves', 'gloves', 'boots'].forEach(function (b) { rows.push(D.RECIPES[b + tier]); });
      } else D.TIERS.forEach(function (T) { rows.push(D.RECIPES['food' + T.t]); });
      var nextR = null; rows.forEach(function (R) { if (!nextR && R.lvl > st.lvl) nextR = R; });
      if (nextR) h += '<p class="notice">Level ' + nextR.lvl + ' opens ' + esc(nextR.name) + '.</p>';
      h += countRow() + '<div class="list">';
      rows.forEach(function (R) {
        var okL = st.lvl >= R.lvl, ins = [], can = 1e9;
        for (var k in R.ins) {
          var have = S.bag[k] || 0; can = Math.min(can, Math.floor(have / R.ins[k]));
          ins.push('<span class="inl ' + (have >= R.ins[k] ? 'ok' : 'no') + '">' + R.ins[k] + ' ' + matIcon(k, 'xs') + esc(matName(k)) + ' <small>(' + fmt(have) + ')</small></span>');
        }
        var out = R.tool ? 'tool tier ' + R.tier + (S.tools[R.tool] >= R.tier ? ' <small>(have)</small>' : '') : R.base ? SLOT_NAME[D.BASES[R.base].slot] : esc(matName(R.out)) + ' <small>have ' + fmt(S.bag[R.out] || 0) + '</small>';
        var cur = t0 && t0.type === 'craft' && t0.recipe === R.id;
        var t = A.actionTime(S, tid, R.lvl);
        h += '<div class="rrow' + (okL ? '' : ' locked') + (cur ? ' cur' : '') + '">' + recipeIcon(R, 'lg') +
          '<div><div class="rn">' + esc(R.name) + '</div><div class="rm">Level ' + R.lvl + ' \u00b7 ' + t.toFixed(1) + ' s \u00b7 ' + A.recipeXp(R) + ' XP' + (okL && can > 0 && can < 1e9 ? ' \u00b7 can make ' + can : '') + '</div></div>' +
          '<div class="rio">' + ins.join(' ') + '<span class="arr">&rarr;</span><span class="ok">' + out + '</span></div>' +
          actBtns('craft', R.id, okL && can > 0, cur) + '</div>';
      });
      return h + '</div>';
    }

    // combat page
    function heroDps(S, st) {
      var avg = (st.wmin + st.wmax) / 2 + st.power * st.wInterval / C.powerDivisor;
      var d = avg / st.interval;
      if (S.cls === 'purse') d += ((st.offMin + st.offMax) / 2 + st.power * C.offInterval / C.powerDivisor) * C.offShare / st.offInterval;
      return d * st.dmg * (1 + st.crit * (C.critMult - 1));
    }
    function difficulty(L, F, elite) {
      var d = F + (elite ? 3 : 0) - L;
      if (d <= -3) return ['easy', 'Easy'];
      if (d <= 0) return ['fair', 'Fair fight'];
      if (d <= 2) return ['hard', 'Hard'];
      return ['deadly', 'Deadly'];
    }
    function bestFoodLine(S) {
      var best = null; for (var k in D.FOODS) if ((S.bag[k] || 0) > 0 && (!best || D.FOODS[k].heal > D.FOODS[best].heal)) best = k;
      return best ? '<span class="inl">' + matIcon(best, 'xs') + esc(matName(best)) + ' x' + fmt(S.bag[best]) + '</span>' : 'none';
    }
    function combatPage(S) {
      var st = A.heroStats(S), L = S.hero.lvl, t0 = S.tasks[0];
      var h = pageHead('Combat', null, PAGE_DESC.combat);
      h += '<div class="cstats">' + kv('Health', fmt(st.maxHp)) + kv('Damage', st.wmin.toFixed(1) + '\u2013' + st.wmax.toFixed(1) + ' +' + st.power.toFixed(1)) +
        kv('Attack speed', st.interval.toFixed(2) + ' s') + kv('Armour', Math.round(st.armour)) + kv('Critical', pct(st.crit, 1)) + kv('Damage / s', heroDps(S, st).toFixed(1)) +
        kv('Food', bestFoodLine(S), 'wide') + kv('Potion', 'none') + kv('Block', pct(st.block, 1)) + kv('Evasion', pct(st.evasion, 1)) + '</div>';
      var band = st8.band || (t0 && t0.type === 'fight' ? t0.zone : A.zoneForLevel(L).id);
      h += '<div class="bands">' + D.ZONES.map(function (Z) {
        return '<button class="chip' + (Z.id === band ? ' on' : '') + (L < Z.min - 1 ? ' dimmed' : '') + '" data-act="band" data-zone="' + Z.id + '" title="' + esc(Z.name) + '">Level ' + Z.min + '\u2013' + Z.max + '</button>';
      }).join('') + '</div>';
      var Z = A.zoneById(band), kind = ZONE_KIND[Z.id] || ['wilds', 'Wilds'];
      var roaming = t0 && t0.type === 'fight' && t0.zone === Z.id && !t0.foeLvl && t0.elite !== 'only';
      h += '<div class="zhead"><span class="zn">' + esc(Z.name) + ' (' + Z.min + '\u2013' + Z.max + ')</span><span class="kind ' + kind[0] + '">' + kind[1] + '</span><span class="sp"></span>' +
        '<label>Roam <select data-act="roam">' + [['auto', 'elites now and then'], ['never', 'no elites']].map(function (m) { return '<option value="' + m[0] + '"' + (st8.roam === m[0] ? ' selected' : '') + '>' + m[1] + '</option>'; }).join('') + '</select></label>' +
        (roaming ? '<span class="tag good">Roaming here</span>' : '<button class="btn sm ghost" data-act="roam-go" data-zone="' + Z.id + '" title="Foes near your level, picked for you">Roam the zone</button>') + '</div>' +
        '<p class="pdesc">' + esc(ZONE_TEXT[Z.id] || '') + '</p>';
      h += '<div class="foes">';
      Z.foes.forEach(function (f) { h += foeCard(S, Z, f, false, t0, L); });
      h += foeCard(S, Z, Z.elite, true, t0, L);
      return h + '</div>';
    }
    function foeCard(S, Z, f, elite, t0, L) {
      var fs = A.foeStats(f, elite), dif = difficulty(L, f.lvl, elite);
      var xp = Math.round(A.foeXp(f.lvl, elite) * A.gapScale(L, f.lvl));
      var cm = elite ? C.eliteCoins : 1;
      var c0 = Math.round(C.coinMin[0] + C.coinMin[1] * f.lvl) * cm, c1 = Math.round(C.coinMax[0] + C.coinMax[1] * f.lvl) * cm;
      var cur = t0 && t0.type === 'fight' && t0.zone === Z.id && (elite ? t0.elite === 'only' : t0.foeLvl === f.lvl && t0.elite !== 'only');
      var pk = pkey(Z.id, f, elite), src = portraits[pk];
      var drops = '';
      var gc = elite ? 1 : C.goodsChance;
      Z.goods.forEach(function (g) { drops += '<div class="drop">' + matIcon(g, 'xs') + '<span>' + esc(matName(g)) + (elite ? ' x2' : '') + '</span><span class="dp">' + chance(gc / Z.goods.length) + '</span></div>'; });
      var W = elite ? D.RARITY_WEIGHTS.elite : D.RARITY_WEIGHTS.normal, ws = W.reduce(function (a, b) { return a + b; }, 0), gch = elite ? C.eliteGearChance : C.gearChance;
      var K = D.CLASSES[S.cls];
      W.forEach(function (w, r) {
        if (!w) return;
        drops += '<div class="drop">' + baseIcon(K.weapon, Z.tier, 'xs') + '<span class="r' + r + 'c">' + RARITY[r] + ' gear</span><span class="dp">' + chance(gch * w / ws) + '</span></div>';
      });
      return '<div class="foe' + (elite ? ' elite' : '') + (cur ? ' cur' : '') + '" data-act="hunt" data-zone="' + Z.id + '" data-lvl="' + f.lvl + '" data-elite="' + (elite ? 1 : 0) + '">' +
        '<div class="pt" data-pk="' + esc(pk) + '">' + (src ? '<img src="' + src + '" alt="">' : '<span class="ph0">' + esc(initials(f.nm)) + '</span>') + '</div>' +
        '<div class="fn">' + esc(f.nm) + (elite ? ' <small class="tag warn">Elite</small>' : '') + '</div>' +
        '<div class="fl">Level ' + f.lvl + ' \u00b7 ' + fmt(fs.maxHp) + ' health</div>' +
        '<div class="fx"><span class="diff ' + dif[0] + '">' + dif[1] + '</span><span>' + xp + ' XP</span></div>' +
        '<div class="fx"><span class="inl">' + coinIcon() + ' ' + c0 + '\u2013' + c1 + '</span><span class="fl">' + (fs.interval).toFixed(1) + ' s swings</span></div>' +
        '<div class="drops">' + drops + '</div>' +
        '<div class="ra">' + (cur ? '<span class="tag good">Hunting</span>' : '<button class="btn sm" data-act="hunt-go">Fight</button>') + '<button class="btn sm ghost" data-act="hunt-q">Queue</button></div></div>';
    }
    function pkey(zone, f, elite) { return zone + ':' + f.lvl + ':' + (elite ? 'e' : 'n'); }
    var pending = {};
    function loadPortraits(S) {
      if (!game.foePortrait) return;
      var nodes = el.page.querySelectorAll('.pt[data-pk]');
      Array.prototype.forEach.call(nodes, function (n) {
        var pk = n.getAttribute('data-pk'); if (portraits[pk] || pending[pk]) return;
        var p = pk.split(':'), Z = A.zoneById(p[0]), elite = p[2] === 'e', f = elite ? Z.elite : Z.foes.filter(function (x) { return x.lvl === +p[1]; })[0];
        pending[pk] = 1;
        game.foePortrait(Z.id, f, elite).then(function (c) {
          if (!c) return;
          try { portraits[pk] = c.toDataURL(); } catch (e) { return; }
          var m = el.page.querySelector('.pt[data-pk="' + pk + '"]');
          if (m) m.innerHTML = '<img src="' + portraits[pk] + '" alt="">';
        });
      });
    }

    function heroPage(S) {
      var st = A.heroStats(S), K = D.CLASSES[S.cls];
      var h = pageHead('Hero', S.hero.lvl, S.name + ', ' + D.PEOPLES[S.people].name + ' ' + K.name + '. ' + CLASS_TEXT[S.cls].line);
      h += '<div class="xprow">' + bar('xpb', S.hero.xp, A.xpToNext(S.hero.lvl), xpLabel(S.hero.xp, A.xpToNext(S.hero.lvl))) + '</div>';
      h += '<h3>Numbers</h3><div class="card grid3">' +
        kv('Health', fmt(st.maxHp)) + (st.maxMana ? kv('Mana', fmt(st.maxMana)) : kv('Mana', '-')) + kv('Power', st.power.toFixed(1)) +
        kv('Weapon', st.wmin.toFixed(1) + ' - ' + st.wmax.toFixed(1)) + kv('Attack speed', st.interval.toFixed(2) + ' s') + kv('Damage / s', heroDps(S, st).toFixed(1)) +
        kv('Armour', Math.round(st.armour)) + kv('Damage taken', pct(st.taken)) + kv('Block', pct(st.block, 1)) +
        kv('Critical', pct(st.crit, 1)) + kv('Haste', pct(st.haste, 1)) + kv('Accuracy', pct(st.accuracy, 1)) +
        kv('Evasion', pct(st.evasion, 1)) + kv('Hit vs even foe', pct(A.hitChance(S.hero.lvl, S.hero.lvl, st.accuracy, 0))) + kv('Armour cut (even)', pct(A.armourReduction(st.armour, S.hero.lvl), 1)) + '</div>';
      h += '<div class="grid2" style="column-gap:12px"><div class="card perks"><b>' + K.name + '</b> <small>' + CLASS_TEXT[S.cls].role + '</small><ul>' + CLASS_TEXT[S.cls].perks.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>' +
        '<div class="card perks"><b>' + D.PEOPLES[S.people].name + '</b><ul>' + PEOPLE_TEXT[S.people].perks.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div></div>';
      h += '<h3>Tools</h3><div class="card grid2">' + kv('Pickaxe', esc(D.TIERS[S.tools.pick - 1].ore) + ' (tier ' + S.tools.pick + ')') + kv('Harpoon', esc(D.TIERS[S.tools.harpoon - 1].ore) + ' (tier ' + S.tools.harpoon + ')') + '</div>';
      return h;
    }
    function merchantPage(S) {
      var h = pageHead('Merchant', null, PAGE_DESC.merchant);
      if (S.people === 'human') h += '<p class="notice">As a Human you get 10% more for everything you sell.</p>';
      var keys = Object.keys(S.bag).filter(function (k) { return S.bag[k] > 0; }).sort(function (a, b) { return order(a) - order(b) || (a < b ? -1 : 1); });
      var total = 0; keys.forEach(function (k) { total += A.matValue(S, k) * S.bag[k]; });
      h += '<h3>Materials and goods <small>worth ' + fmt(total) + ' coins</small></h3>';
      if (!keys.length) h += '<p class="hint">Nothing to sell yet.</p>';
      else {
        h += '<table class="tbl">';
        keys.forEach(function (k) {
          var v = A.matValue(S, k);
          h += '<tr><td><span class="inl">' + matIcon(k, 'sm') + esc(matName(k)) + '</span></td><td class="n">x' + fmt(S.bag[k]) + '</td><td class="n"><span class="inl">' + coinIcon() + (v % 1 ? v.toFixed(1) : v) + ' each</span></td>' +
            '<td class="a">' + (v > 0 ? '<button class="btn xs ghost" data-act="sellMat1" data-k="' + k + '">Sell 1</button> <button class="btn xs" data-act="sellMat" data-k="' + k + '">Sell all ' + fmt(Math.round(v * S.bag[k])) + '</button>' : '<small>worthless</small>') + '</td></tr>';
        });
        h += '</table>';
      }
      var junk = S.items.filter(isJunk.bind(null, S)), jv = 0; junk.forEach(function (it) { jv += A.itemValue(S, it); });
      h += '<h3>Gear <small>' + S.items.length + ' in the bag</small></h3><div class="row">' +
        '<button class="btn sm" data-act="sellJunk"' + (junk.length ? '' : ' disabled') + '>Sell junk (' + junk.length + ') for ' + fmt(jv) + '</button>' +
        '<small>Junk: gear you cannot use, or worse than what you wear.</small></div>';
      if (S.items.length) {
        h += '<table class="tbl">';
        S.items.slice().sort(function (a, b) { return A.itemScore(a) - A.itemScore(b); }).forEach(function (it) {
          h += '<tr><td><span class="inl">' + itemIcon(it, 'sm') + '<span class="it r' + it.rar + '" data-item="' + it.id + '">' + esc(it.name) + '</span></span></td><td>' + RARITY[it.rar] + (isJunk(S, it) ? ' <small class="tag dim">junk</small>' : '') + '</td>' +
            '<td class="a"><button class="btn xs ghost" data-act="sell" data-id="' + it.id + '">Sell ' + fmt(A.itemValue(S, it)) + '</button> <button class="btn xs ghost" data-act="salvage" data-id="' + it.id + '">Salvage</button></td></tr>';
        });
        h += '</table>';
      }
      return h;
    }
    function order(k) { return /^food|^burnt/.test(k) ? 0 : /^fish/.test(k) ? 1 : /^ore/.test(k) ? 2 : /^bar/.test(k) ? 3 : 4; }
    function isJunk(S, it) { if (!A.usable(S, it) && D.BASES[it.base].cls && D.BASES[it.base].cls !== S.cls) return true; var w = S.gear[it.slot]; return !!w && A.itemScore(it) <= A.itemScore(w); }
    function recordsPage(S) {
      var s = S.stats, h = pageHead('Records', null, PAGE_DESC.records);
      var made = 0; for (var k in (s.made || {})) made += s.made[k];
      h += '<h3>Fighting</h3><div class="card grid3">' + kv('Foes slain', fmt(s.kills)) + kv('Elites slain', fmt(s.elites)) + kv('Defeats', fmt(s.defeats)) +
        kv('Best streak', fmt(s.bestStreak)) + kv('Current streak', fmt(s.streak)) + kv('Time fighting', fmtTime(s.fightTime)) +
        kv('Experience earned', fmt(s.xp)) + kv('Food eaten', fmt(s.foodEaten)) + kv('Hero level', S.hero.lvl) + '</div>';
      h += '<h3>Trades</h3><div class="card grid3">' + kv('Gathered', fmt(s.gathered)) + kv('Crafted', fmt(s.crafted)) + kv('Made (not burnt)', fmt(made)) +
        D.TRADE_IDS.map(function (t) { return kv(D.TRADES[t].name + ' level', S.trades[t].lvl); }).join('') + '</div>';
      var got = s.got || {}, gk = Object.keys(got);
      if (gk.length) h += '<div class="card grid3">' + gk.sort().map(function (k) { return kv(esc(matName(k)), fmt(got[k])); }).join('') + '</div>';
      h += '<h3>Wealth</h3><div class="card grid3">' + kv('Coins earned', fmt(s.coins)) + kv('Coins now', fmt(S.coins)) + kv('Items carried', S.items.length + ' / ' + C.bagSize) +
        kv('Time played', fmtTime(S.clock)) + kv('First steps', A.guideView(S).step + ' / ' + D.GUIDE.length) + '</div>';
      return h;
    }

    // ---- right column -----------------------------------------------------------------------------
    var INV_TABS = [['bag', 'Bag', 'tab_bag'], ['equipment', 'Equipment', 'tab_equipment'], ['abilities', 'Abilities', 'tab_abilities']];
    function renderInvTabs() {
      el.invTabs.innerHTML = INV_TABS.map(function (t) { return '<button data-inv="' + t[0] + '" class="' + (st8.inv === t[0] ? 'on' : '') + '">' + ico(iconUrl(t[2]), t[1].slice(0, 2), 'sm navi') + '<span>' + t[1] + '</span></button>'; }).join('');
    }
    el.invTabs.addEventListener('click', function (e) { var b = e.target.closest('[data-inv]'); if (b) ui.invTab(b.getAttribute('data-inv')); });
    ui.invTab = function (n) { st8.inv = n; sig.inv = ''; renderInvTabs(); el.invBody.scrollTop = 0; closePop(); };
    function invSig(S, v) {
      var b = st8.inv + '|' + gearSig(S) + '|' + S.hero.lvl;
      if (st8.inv === 'bag') return b + S.items.map(function (i) { return i.id; }).join(',') + JSON.stringify(S.bag) + S.coins + S.settings.autoEquip;
      if (st8.inv === 'equipment') return b + JSON.stringify(S.tools) + S.settings.autoEquip;
      var f = S.act && S.act.f; return b + (f ? [f.swings, f.hits, f.casts, f.shots, f.kindle, f.first].join(',') : '-') + v.streak + v.phase + (v.hero.hp < 0.3 * v.hero.maxHp);
    }
    function renderInv(S, v) {
      var h = st8.inv === 'bag' ? bagHtml(S) : st8.inv === 'equipment' ? equipHtml(S) : abilHtml(S, v);
      var top = el.invBody.scrollTop; el.invBody.innerHTML = h; el.invBody.scrollTop = top;
      if (popAt) refreshPop();
    }
    function bagHtml(S) {
      var items = S.items.slice().sort(function (a, b) { return D.SLOTS.indexOf(a.slot) - D.SLOTS.indexOf(b.slot) || A.itemScore(b) - A.itemScore(a); });
      var worth = 0; S.items.forEach(function (it) { worth += A.itemValue(S, it); }); for (var k in S.bag) worth += A.matValue(S, k) * S.bag[k];
      var h = '<h2>Bag</h2><p class="hint">Click an item to wear, use or sell it. Merchant value of everything: <b>' + fmt(worth) + '</b> coins. Bag: ' + S.items.length + ' of ' + C.bagSize + '.</p>' +
        '<div class="legend">' + RARITY.map(function (r, i) { return '<span class="r' + i + 'c"><i style="background:var(--r' + i + ')"></i>' + r + '</span>'; }).join('') + '</div>' +
        '<div class="row"><button class="btn sm" data-act="equipBest">Wear the best</button><label class="tog"><input type="checkbox" data-act="auto"' + (S.settings.autoEquip ? ' checked' : '') + '> Auto-wear better drops</label></div>';
      h += '<h3>Gear</h3><div class="grid">';
      items.forEach(function (it) {
        var w = S.gear[it.slot], d = A.itemScore(it) - (w ? A.itemScore(w) : 0), use = A.usable(S, it);
        var cmp = !use ? '' : d > 0.5 ? '<span class="cmp up">&#9650;</span>' : d < -0.5 ? '<span class="cmp down">&#9660;</span>' : '';
        h += '<button class="tile r' + it.rar + (popAt && popAt.id === it.id ? ' sel' : '') + '" data-item="' + it.id + '" title="' + esc(it.name) + '">' + itemIcon(it) + '<span class="tl">T' + it.tier + '</span>' + cmp + '</button>';
      });
      var empty = Math.max(0, Math.min(8, C.bagSize - items.length)); if (items.length < 8) empty = 8 - items.length; else empty = (4 - items.length % 4) % 4;
      for (var i = 0; i < empty; i++) h += '<div class="tile empty"></div>';
      h += '</div>';
      var keys = Object.keys(S.bag).filter(function (k) { return S.bag[k] > 0; }).sort(function (a, b) { return order(a) - order(b) || (a < b ? -1 : 1); });
      h += '<h3>Materials</h3>' + (keys.length ? '<div class="grid">' + keys.map(function (k) {
        return '<button class="tile mat' + (popAt && popAt.mat === k ? ' sel' : '') + '" data-mat="' + k + '" title="' + esc(matName(k)) + '">' + matIcon(k) + '<span class="cnt">' + fmt(S.bag[k]) + '</span></button>';
      }).join('') + '</div>' : '<p class="hint">No materials yet.</p>');
      return h;
    }
    function equipHtml(S) {
      var st = A.heroStats(S);
      var pos = { head: [1, 2], weapon: [2, 1], chest: [2, 2], offhand: [2, 3], hands: [3, 1], legs: [3, 2], feet: [4, 2] };
      var h = '<h2>Equipment</h2><p class="hint">Click a piece to see it or take it off.</p><div class="body">';
      D.SLOTS.forEach(function (sl) {
        var it = S.gear[sl], p = pos[sl];
        h += '<div class="slotbox" style="grid-row:' + p[0] + ';grid-column:' + p[1] + '">' +
          (it ? '<button class="tile r' + it.rar + '" data-item="' + it.id + '" data-worn="' + sl + '" title="' + esc(it.name) + '">' + itemIcon(it) + '<span class="tl">T' + it.tier + '</span></button>'
            : '<div class="tile empty"></div>') + '<span class="sl">' + SLOT_NAME[sl] + '</span></div>';
      });
      h += '<div class="slotbox" style="grid-row:1;grid-column:1"><div class="tile mat" title="Pickaxe">' + ico(iconUrl('pick' + S.tools.pick) || iconUrl('pick'), 'Pk', 't' + S.tools.pick) + '<span class="tl">T' + S.tools.pick + '</span></div><span class="sl">Pickaxe</span></div>';
      h += '<div class="slotbox" style="grid-row:1;grid-column:3"><div class="tile mat" title="Harpoon">' + ico(iconUrl('harpoon' + S.tools.harpoon) || iconUrl('harpoon'), 'Hp', 't' + S.tools.harpoon) + '<span class="tl">T' + S.tools.harpoon + '</span></div><span class="sl">Harpoon</span></div>';
      h += '</div><div class="row"><button class="btn sm" data-act="equipBest">Wear the best</button><label class="tog"><input type="checkbox" data-act="auto"' + (S.settings.autoEquip ? ' checked' : '') + '> Auto-wear better drops</label></div>';
      h += '<h3>All worn gear</h3><div class="card grid2">' + kv('Health', fmt(st.maxHp)) + kv('Power', st.power.toFixed(1)) + kv('Weapon', st.wmin.toFixed(1) + ' - ' + st.wmax.toFixed(1)) +
        kv('Speed', st.interval.toFixed(2) + ' s') + kv('Armour', Math.round(st.armour)) + kv('Block', pct(st.block, 1)) + kv('Critical', pct(st.crit, 1)) + kv('Haste', pct(st.haste, 1)) +
        kv('Accuracy', pct(st.accuracy, 1)) + kv('Evasion', pct(st.evasion, 1)) + (st.maxMana ? kv('Mana', fmt(st.maxMana)) : '') + '</div>';
      return h;
    }
    function abil(name, freq, desc, live) { return '<div class="abil"><b>' + name + '</b><span class="af">' + freq + '</span><span class="ad">' + desc + '</span>' + (live ? '<span class="al">' + live + '</span>' : '') + '</div>'; }
    function nextIn(n, every, word) { var k = every - (n % every); return 'Next in ' + k + ' ' + word + (k > 1 ? 's' : ''); }
    function abilHtml(S, v) {
      var st = A.heroStats(S), f = S.act && S.act.phase !== 'idle' && S.act.f, fighting = !!(S.act && S.act.foe);
      var h = '<h2>Abilities</h2><p class="hint">Your hero uses these on their own. Live counts show during a fight.</p><h3>' + D.CLASSES[S.cls].name + '</h3><div class="card">';
      if (S.cls === 'warden') {
        h += abil('Shield Slam', 'every ' + C.slamEvery + 'th swing', 'x' + C.slamMult + ' damage; a hit delays the foe\'s next swing by ' + C.slamDelay + ' s.', fighting && f ? nextIn(f.swings, C.slamEvery, 'swing') : '');
        h += abil('Bulwark', 'always', '+' + pct(C.wardenHp - 1) + ' health, ' + pct(1 - C.wardenTaken) + ' less damage taken.');
        h += abil('Shield block', 'each hit taken', pct(st.block, 1) + ' chance to block ' + pct(C.blockReduce) + ' of a hit.');
      } else if (S.cls === 'purse') {
        h += abil('Opening Strike', 'first strike', 'The first strike of every fight crits and cannot miss.', fighting && f ? (f.first ? 'Ready' : 'Used this fight') : '');
        h += abil('Twin Knives', 'every ' + st.offInterval.toFixed(1) + ' s', 'The off-hand dirk strikes on its own rhythm for ' + pct(C.offShare) + '.');
        h += abil('Bleed', 'every ' + C.bleedEvery + 'rd hit', pct(C.bleedShare) + ' of the hit again over ' + C.bleedTime + ' s.', fighting && f ? nextIn(f.hits, C.bleedEvery, 'hit') : '');
        h += abil('Keen Eye', 'always', '+' + pct(C.purseCrit) + ' critical chance.');
      } else if (S.cls === 'pyro') {
        h += abil('Firecast', 'each cast', 'Costs ' + C.castCost + ' mana; with none, the staff hits for half.');
        h += abil('Kindling', '+1 a cast', '+' + pct(C.kindleStep) + ' fire damage a stack, up to ' + C.kindleMax + ', for the fight.', fighting ? 'Stacks ' + (v.kindle || 0) + ' / ' + C.kindleMax : '');
        h += abil('Cinderfall', 'every ' + C.cinderEvery + 'th cast', 'x' + C.cinderMult + ' damage.', fighting && f ? nextIn(f.casts, C.cinderEvery, 'cast') : '');
        h += abil('Mana Veil', 'above half mana', pct(C.veilShare) + ' of each hit taken comes off mana instead.', v.hero.maxMana ? (v.hero.mana > v.hero.maxMana / 2 ? 'Up' : 'Down') + ' (mana ' + fmt(v.hero.mana) + ')' : '');
      } else {
        h += abil('Free shots', C.freeShots + ' a fight', 'Shots loosed while the foe closes in.');
        h += abil('Aimed Shot', 'every ' + C.aimedEvery + 'th shot', 'x' + C.aimedMult + ' damage and never misses.', fighting && f ? nextIn(f.shots, C.aimedEvery, 'shot') : '');
        h += abil('Fleet', 'always', '+' + pct(C.stalkHaste) + ' haste, +' + pct(C.stalkEva) + ' evasion.');
      }
      h += '</div><h3>' + D.PEOPLES[S.people].name + '</h3><div class="card">';
      if (S.people === 'human') { h += abil('Hale', 'always', '+' + pct(C.humanHp) + ' health and +' + pct(C.humanPow) + ' power.'); h += abil('Haggler', 'each sale', 'Merchants pay ' + pct(C.humanSell) + ' more.'); }
      else if (S.people === 'dwarf') { h += abil('Stoneskin', 'each hit taken', '+' + pct(C.dwarfBlock) + ' block chance, even without a shield.'); h += abil('Ore Sense', pct(C.dwarfOre) + ' of ore', 'A second ore from the vein.'); }
      else { h += abil('Fury', 'below ' + pct(C.orcRageBelow) + ' health', '+' + pct(C.orcRage) + ' power.', fighting ? (v.hero.hp < C.orcRageBelow * v.hero.maxHp ? 'Raging' : 'Calm') : ''); h += abil('Hearty', 'each rest', 'Rests back ' + pct(C.orcRest) + ' of health between fights, not ' + pct(C.restPct) + '.'); }
      h += '</div><h3>This hunt</h3><div class="card grid2">' + kv('Streak', v.streak) + kv('Food', fmt(v.food)) + kv('Eats below', pct(C.eatInFightBelow) + ' health') + kv('Rest', C.restTime + ' s') + '</div>';
      return h;
    }

    // ---- popover (items and materials) ------------------------------------------------------------
    function findItem(S, id, slot) {
      if (slot) return S.gear[slot] && S.gear[slot].id === id ? S.gear[slot] : null;
      for (var i = 0; i < S.items.length; i++) if (S.items[i].id === id) return S.items[i];
      return null;
    }
    function itemPop(it, S, worn) {
      var B = D.BASES[it.base], h = '<div class="tn r' + it.rar + '">' + esc(it.name) + '</div>' +
        '<div class="ts">' + RARITY[it.rar] + ' \u00b7 ' + SLOT_NAME[it.slot] + ' \u00b7 tier ' + it.tier + (B.cls ? ' \u00b7 ' + D.CLASSES[B.cls].name : '') + (worn ? ' \u00b7 worn' : '') + '</div>';
      itemStatLines(it).forEach(function (l) { h += kv(l[0], l[1]); });
      it.aff.forEach(function (a) { h += '<div class="aff">' + affText(a) + '</div>'; });
      if (!worn) {
        var w = S.gear[it.slot];
        if (w) { var d = A.itemScore(it) - A.itemScore(w); h += '<div class="worn">Worn: <span class="it r' + w.rar + '">' + esc(w.name) + '</span> ' + (d > 0.5 ? '<span class="up">&#9650; this is better</span>' : d < -0.5 ? '<span class="down">&#9660; this is worse</span>' : '(about the same)') + '</div>'; }
        else h += '<div class="worn">Nothing worn in this slot.</div>';
      }
      var need = D.TIERS[it.tier - 1].lvl, use = A.usable(S, it);
      h += '<div class="tf">Needs level ' + need + (B.cls && B.cls !== S.cls ? ' \u00b7 not your class' : '') + ' \u00b7 sells for ' + fmt(A.itemValue(S, it)) + ' coins</div><div class="row">';
      if (worn) h += '<button class="btn sm ghost" data-act="unequip" data-slot="' + it.slot + '">Take off</button>';
      else h += (use ? '<button class="btn sm" data-act="equip" data-id="' + it.id + '">Equip</button>' : '<button class="btn sm" disabled>Equip</button>') +
        '<button class="btn sm ghost" data-act="sell" data-id="' + it.id + '">Sell ' + fmt(A.itemValue(S, it)) + '</button>' +
        '<button class="btn sm ghost" data-act="salvage" data-id="' + it.id + '">Salvage: ' + D.SALVAGE_BARS[it.rar] + ' ' + esc(matName('bar' + it.tier)) + '</button>';
      return h + '</div>';
    }
    function matPop(k, S) {
      var n = S.bag[k] || 0, v = A.matValue(S, k), M = D.MATS[k];
      var use = /^ore/.test(k) ? ['smithing', 'Smelt it'] : /^bar/.test(k) ? ['smithing', 'Smith with it'] : /^fish/.test(k) ? ['cooking', 'Cook it'] : null;
      var h = '<div class="tn">' + esc(matName(k)) + '</div><div class="ts">' + (M.goods ? 'Goods' : D.FOODS[k] ? 'Food' : /^ore/.test(k) ? 'Ore' : /^bar/.test(k) ? 'Metal bar' : /^fish/.test(k) ? 'Raw fish' : 'Material') + (M.tier ? ' \u00b7 tier ' + M.tier : '') + '</div>';
      h += kv('In the bag', fmt(n)) + kv('Merchant pays', (v % 1 ? v.toFixed(1) : v) + ' each');
      if (D.FOODS[k]) h += kv('Heals', D.FOODS[k].heal + ' health') + '<div class="tf">Eaten on its own in a fight below ' + pct(C.eatInFightBelow) + ' health, best food first.</div>';
      h += '<div class="row">' + (use ? '<button class="btn sm" data-act="usemat" data-p="' + use[0] + '">' + use[1] + '</button>' : '') +
        (v > 0 ? '<button class="btn sm ghost" data-act="sellMat1" data-k="' + k + '">Sell 1</button><button class="btn sm ghost" data-act="sellMat" data-k="' + k + '">Sell all ' + fmt(Math.round(v * n)) + '</button>' : '') + '</div>';
      return h;
    }
    function openPop(node) {
      var S = game.state; if (!S) return;
      if (node.hasAttribute('data-mat')) popAt = { mat: node.getAttribute('data-mat'), node: node };
      else popAt = { id: +node.getAttribute('data-item'), worn: node.getAttribute('data-worn'), node: node };
      if (!refreshPop()) return;
      placePop(node);
      var sel = document.querySelectorAll('.tile.sel'); for (var i = 0; i < sel.length; i++) sel[i].classList.remove('sel');
      node.classList.add('sel');
    }
    function refreshPop() {
      var S = game.state; if (!S || !popAt) return closePop();
      if (popAt.mat) { if (!S.bag[popAt.mat]) return closePop(); el.pop.innerHTML = matPop(popAt.mat, S); }
      else { var it = findItem(S, popAt.id, popAt.worn); if (!it) return closePop(); el.pop.innerHTML = itemPop(it, S, !!popAt.worn); }
      el.pop.classList.remove('hidden');
      return true;
    }
    function placePop(node) {
      var r = node.getBoundingClientRect(), pw = el.pop.offsetWidth, ph = el.pop.offsetHeight;
      var x = r.left - pw - 10; if (x < 8) x = Math.min(window.innerWidth - pw - 8, r.right + 10); if (x < 8) x = 8;
      var y = Math.max(8, Math.min(window.innerHeight - ph - 8, r.top));
      if (window.innerWidth <= 820) { x = (window.innerWidth - pw) / 2; y = Math.max(8, Math.min(window.innerHeight - ph - 60, r.bottom + 8)); }
      el.pop.style.left = x + 'px'; el.pop.style.top = y + 'px';
    }
    function closePop() { popAt = null; el.pop.classList.add('hidden'); var sel = document.querySelectorAll('.tile.sel'); for (var i = 0; i < sel.length; i++) sel[i].classList.remove('sel'); return false; }
    ui.closePop = closePop;
    document.addEventListener('mousedown', function (e) { if (popAt && !el.pop.contains(e.target) && !e.target.closest('[data-item],[data-mat]')) closePop(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closePop(); if (!el.modal.classList.contains('hidden')) ui.closeModal(); } });

    // ---- the log dock --------------------------------------------------------------------------------
    var foeNm0 = null;
    function line(e) {
      // the foe's name: from its spawn event, else (a page just loaded mid-fight) from the state
      var cf = game.state && game.state.act && game.state.act.foe, foeNm = foeNm0 || (cf ? 'the ' + cf.nm : 'the foe');
      switch (e.type) {
        case 'spawn': foeNm0 = 'the ' + e.foe.name; return e.foe.elite ? ['elite', 'c', 'An elite ' + e.foe.name + ' (level ' + e.foe.lvl + ') comes out!'] : ['spawn', 'c', cap(an(e.foe.name)) + ' (level ' + e.foe.lvl + ') approaches.'];
        case 'hit': return e.who === 'hero' ? ['hit', 'c', (e.hand === 'off' ? 'Your off-hand strikes ' : e.hand === 'cast' ? 'Your fire burns ' : e.hand === 'shot' ? 'Your arrow hits ' : 'You hit ') + foeNm + ' for ' + e.amount + '.'] : ['hurt', 'c', cap(foeNm) + ' hits you for ' + e.amount + '.'];
        case 'crit': return ['crit', 'c', 'Critical! ' + e.amount + ' to ' + foeNm + (e.special && e.special !== 'Twin Knives' ? ' (' + e.special + ')' : '') + '.'];
        case 'miss': return e.who === 'hero' ? ['miss', 'c', 'You miss ' + foeNm + '.'] : ['miss', 'c', cap(foeNm) + ' misses you.'];
        case 'block': return ['block', 'c', 'You block ' + foeNm + ': ' + e.amount + ' gets through.'];
        case 'special': return e.name === 'Bleed' ? ['special', 'c', cap(foeNm) + ' is bleeding.'] : ['special', 'c', e.name + '!'];
        case 'bleed': return ['bleed', 'c', cap(foeNm) + ' bleeds for ' + e.amount + '.'];
        case 'stagger': return ['special', 'c', cap(foeNm) + ' is staggered.'];
        case 'eat': return ['heal', 'c', 'You eat ' + matName(e.food) + ' (+' + e.amount + ' health).'];
        case 'foeDeath': return [e.foe && e.foe.elite ? 'elite' : 'kill', e.foe && e.foe.elite ? 'cs' : 'c', cap(foeNm) + ' falls (' + e.fightTime.toFixed(1) + ' s).'];
        case 'xp': return ['xp', 'c', '+' + e.amount + ' XP.'];
        case 'levelUp': return ['level', 'cs', 'You reach level ' + e.level + '!'];
        case 'loot':
          var parts = [];
          if (e.coins) parts.push(e.coins + ' coins');
          if (e.goods) parts.push(matName(e.goods.key) + (e.goods.n > 1 ? ' x' + e.goods.n : ''));
          if (e.item) parts.push(RARITY[e.item.rar] + ' ' + e.item.name + (e.item.to === 'worn' ? ' (worn)' : e.item.to === 'sold' ? ' (bag full: sold)' : ''));
          return ['loot', e.item && e.item.rar >= 2 ? 'ls' : 'l', 'Loot: ' + parts.join(', ') + '.', e.item ? e.item.rar : null];
        case 'heroDefeat': return ['defeat', 'c', 'You are defeated by ' + foeNm + '.'];
        case 'recover': return ['defeat', 'c', 'You crawl back to your feet (' + e.dur + ' s).'];
        case 'gather': return ['gain', 't', '+' + e.n + ' ' + matName(e.out) + (e.bonus ? ' (Ore Sense)' : '') + '.'];
        case 'craft':
          if (e.burnt) return ['miss', 't', 'Burnt the fish.'];
          if (e.item) return ['loot', e.item.rar >= 2 ? 'tls' : 'tl', 'Smithed ' + RARITY[e.item.rar] + ' ' + e.item.name + (e.item.to === 'worn' ? ' (worn)' : '') + '.', e.item.rar];
          if (D.RECIPES[e.recipe].tool) return ['gain', 'ts', 'Made a ' + D.RECIPES[e.recipe].name + ': it is put to use.'];
          return ['gain', 't', 'Made ' + matName(e.out) + '.'];
        case 'tradeLevel': return ['level', 'ts', D.TRADES[e.trade].name + ' reaches level ' + e.level + '!'];
        case 'taskStart': return ['task', '', 'Task: ' + taskName(e.task) + '.'];
        case 'taskEnd': return ['task', '', 'Task over: ' + taskName(e.task) + ' (' + (REASON[e.reason] || e.reason) + ').'];
        case 'guide': return ['guide', 's', 'First steps: ' + e.title + ' done (+' + e.reward + ' coins).'];
      }
      return null;
    }
    function stamp() { var d = new Date(), h = d.getHours(), m = d.getMinutes(); return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; }
    function markNew(e, S) {
      if (!S) return;
      if (e.type === 'tradeLevel') {
        var open = false;
        for (var k in D.NODES) if (D.NODES[k].trade === e.trade && D.NODES[k].lvl === e.level) open = true;
        for (var r in D.RECIPES) if (D.RECIPES[r].trade === e.trade && D.RECIPES[r].lvl === e.level) open = true;
        if (open && st8.page !== e.trade) { marks[e.trade] = 1; }
      }
      if (e.type === 'levelUp') D.ZONES.forEach(function (Z) { if (Z.min === e.level && st8.page !== 'combat') marks.combat = 1; });
    }
    ui.events = function (list) {
      var add = false, S = game.state;
      for (var i = 0; i < list.length; i++) {
        markNew(list[i], S);
        var l = line(list[i]); if (!l) continue;
        feed.push({ cls: l[0], cat: l[1], text: l[2], rar: l[3], t: stamp() }); add = true;
      }
      if (feed.length > 400) feed.splice(0, feed.length - 400);
      if (add && st8.log !== 'story') renderLog();
      if (add && st8.log === 'story' && list.some(function (e) { return /levelUp|tradeLevel|guide|foeDeath|loot|heroDefeat/.test(e.type); })) renderLog();
    };
    function renderLogTabs() { el.logTabs.innerHTML = LOG_TABS.map(function (t) { return '<button data-log="' + t[0] + '" class="' + (st8.log === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join(''); }
    el.logTabs.addEventListener('click', function (e) { var b = e.target.closest('[data-log]'); if (b) ui.logTab(b.getAttribute('data-log')); });
    ui.logTab = function (n) { st8.log = n; renderLogTabs(); renderLog(); el.logList.scrollTop = 0; };
    function renderLog() {
      var S = game.state, out = [], mode = st8.log;
      if (mode === 'story') {
        if (S) for (var j = S.log.length - 1; j >= 0 && out.length < 120; j--) {
          var m = S.log[j].msg; if (/^Task ended/.test(m)) continue;
          out.push('<div class="ln ' + (/^First steps/.test(m) ? 'guide' : /level/.test(m) ? 'level' : /^Found/.test(m) ? 'loot r2' : /elite/.test(m) ? 'elite' : /^Defeated/.test(m) ? 'defeat' : 'task') + '">' + esc(m) + '</div>');
        }
      } else {
        var c = { combat: 'c', loot: 'l', trades: 't' }[mode];
        for (var i = feed.length - 1; i >= 0 && out.length < 150; i--) {
          var f = feed[i]; if (c && f.cat.indexOf(c) < 0) continue;
          out.push('<div class="ln ' + f.cls + (f.rar != null ? ' r' + f.rar : '') + '"><span class="lt">' + f.t + '</span>' + esc(f.text) + '</div>');
        }
      }
      el.logList.innerHTML = out.join('') || '<div class="ln empty">Nothing here yet.</div>';
    }

    // ---- actions ---------------------------------------------------------------------------------
    function count() { return st8.count || null; }
    function onClick(ev) {
      var b = ev.target.closest('[data-act],[data-item],[data-mat],[data-page]'); if (!b || b.disabled) return;
      if (b.hasAttribute('data-page') && !b.hasAttribute('data-act')) { ui.page(b.getAttribute('data-page')); return; }
      if (!b.hasAttribute('data-act')) { if (popAt && b === popAt.node) { closePop(); return; } openPop(b); return; }
      var a = b.getAttribute('data-act'), id = b.getAttribute('data-id');
      if (b.tagName === 'SELECT' || (b.tagName === 'INPUT' && b.type === 'checkbox')) return;
      var card = b.closest('.foe'), res = null;
      function hunt(q) {
        var z = card.getAttribute('data-zone'), lv = +card.getAttribute('data-lvl'), el2 = card.getAttribute('data-elite') === '1';
        var t = el2 ? { type: 'fight', zone: z, elite: 'only', count: q ? count() : null } : { type: 'fight', zone: z, foeLvl: lv, elite: 'never', count: q ? count() : null };
        return game.act(function (S) { return q ? A.queueTask(S, t) : A.setTask(S, t); });
      }
      switch (a) {
        case 'hunt': case 'hunt-go': res = hunt(false); break;
        case 'hunt-q': res = hunt(true); break;
        case 'roam-go': res = game.act(function (S) { return A.setTask(S, { type: 'fight', zone: b.getAttribute('data-zone'), elite: st8.roam }); }); break;
        case 'band': st8.band = b.getAttribute('data-zone'); break;
        case 'gather': res = game.act(function (S) { return A.setTask(S, { type: 'gather', node: id, count: count() }); }); break;
        case 'qgather': res = game.act(function (S) { return A.queueTask(S, { type: 'gather', node: id, count: count() }); }); break;
        case 'craft': res = game.act(function (S) { return A.setTask(S, { type: 'craft', recipe: id, count: count() }); }); break;
        case 'qcraft': res = game.act(function (S) { return A.queueTask(S, { type: 'craft', recipe: id, count: count() }); }); break;
        case 'cancel': res = game.act(function (S) { return A.cancelTask(S, +b.getAttribute('data-i')); }); break;
        case 'tier': st8.tier = +b.getAttribute('data-t'); break;
        case 'count': st8.count = +b.getAttribute('data-n'); break;
        case 'equip': res = game.act(function (S) { return A.equip(S, +id); }); closePop(); break;
        case 'unequip': res = game.act(function (S) { return A.unequip(S, b.getAttribute('data-slot')); }); closePop(); break;
        case 'sell': res = game.act(function (S) { return A.sellItem(S, +id); }); closePop(); break;
        case 'salvage': res = game.act(function (S) { return A.salvage(S, +id); }); closePop(); break;
        case 'equipBest': res = game.act(function (S) { return A.equipBest(S); }); break;
        case 'sellJunk': res = game.act(function (S) { var c = 0; S.items.filter(isJunk.bind(null, S)).forEach(function (i) { c += A.sellItem(S, i.id).coins || 0; }); return { ok: true, coins: c }; }); if (res) toast('Sold for ' + fmt(res.coins) + ' coins.'); break;
        case 'sellMat': res = game.act(function (S) { return A.sellMat(S, b.getAttribute('data-k')); }); if (popAt) refreshPop(); break;
        case 'sellMat1': res = game.act(function (S) { return A.sellMat(S, b.getAttribute('data-k'), 1); }); if (popAt) refreshPop(); break;
        case 'usemat': closePop(); ui.page(b.getAttribute('data-p')); break;
        default: return;
      }
      if (res && res.ok === false) toast(whyText(res.why));
      ui.refresh();
    }
    function whyText(w) { return { level: 'Your level is too low.', materials: 'Not enough materials.', 'queue full': 'The queue is full (4 tasks).', 'cannot use': 'Your hero cannot use that yet.', 'bag full': 'The bag is full.' }[w] || String(w); }
    function onChange(ev) {
      var b = ev.target, a = b.getAttribute('data-act');
      if (a === 'roam') { st8.roam = b.value; sig.page = ''; }
      if (a === 'auto') game.act(function (S) { S.settings.autoEquip = b.checked; return { ok: true }; });
    }
    [el.page, el.card, el.invBody, el.pop].forEach(function (n) { n.addEventListener('click', onClick); });
    [el.page, el.invBody].forEach(function (n) { n.addEventListener('change', onChange); });
    el.page.addEventListener('scroll', function () { if (popAt) closePop(); });
    el.invBody.addEventListener('scroll', function () { if (popAt && popAt.node) placePop(popAt.node); });

    // phone tab bar
    ui.mobile = function (n) {
      st8.mobile = n; document.body.classList.remove('m-tasks', 'm-bag', 'm-log'); document.body.classList.add('m-' + n);
      var bs = el.mTabs.querySelectorAll('button'); for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-m') === n);
      closePop();
    };
    el.mTabs.addEventListener('click', function (e) { var b = e.target.closest('[data-m]'); if (b) ui.mobile(b.getAttribute('data-m')); });

    function toast(msg) {
      var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
      setTimeout(function () { t.classList.add('out'); }, 1800); setTimeout(function () { t.remove(); }, 2400);
    }
    ui.toast = toast;

    // ---- modals --------------------------------------------------------------------------
    function modal(html, cls) {
      closePop();
      el.modal.innerHTML = '<div class="box ' + (cls || '') + '">' + html + '</div>';
      el.modal.classList.remove('hidden');
    }
    ui.closeModal = function () { el.modal.classList.add('hidden'); el.modal.innerHTML = ''; };
    el.modal.addEventListener('click', function (e) {
      var b = e.target.closest('[data-m]');
      if (e.target === el.modal) { ui.closeModal(); return; }
      if (!b) return;
      var m = b.getAttribute('data-m');
      if (m === 'close') ui.closeModal();
      else if (m === 'export') { var ta = $('#saveText'); ta.value = game.exportSave(); ta.select(); try { navigator.clipboard.writeText(ta.value).catch(function () {}); toast('Save copied.'); } catch (er) { /* ignore */ } }
      else if (m === 'download') { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([game.exportSave()], { type: 'text/plain' })); a.download = 'depthcrawl-afk-save.txt'; document.body.appendChild(a); a.click(); a.remove(); }
      else if (m === 'import') { var err = game.importSave($('#saveText').value); if (err) toast('Could not load: ' + err); else { ui.closeModal(); toast('Save loaded.'); } }
      else if (m === 'reset1') { b.style.display = 'none'; $('#reset2').style.display = ''; }
      else if (m === 'reset2') { ui.closeModal(); game.reset(); }
    });
    el.modal.addEventListener('change', function (e) {
      if (e.target.id === 'optAuto') game.act(function (S) { S.settings.autoEquip = e.target.checked; return { ok: true }; });
      if (e.target.id === 'optGuide') game.act(function (S) { return A.guideHide(S, !e.target.checked); });
    });
    ui.showMenu = function () {
      var S = game.state;
      modal('<h2>Menu</h2>' +
        '<div class="row"><label class="tog"><input type="checkbox" id="optAuto"' + (S && S.settings.autoEquip ? ' checked' : '') + '> Auto-wear better drops</label></div>' +
        '<div class="row"><label class="tog"><input type="checkbox" id="optGuide"' + (S && !(S.guide && S.guide.hidden) ? ' checked' : '') + '> Show the First steps guide</label></div>' +
        '<h3>Save</h3><p class="hint">The game saves itself in this browser every few seconds. Copy the text to keep it elsewhere, or paste a save to load it.</p>' +
        '<textarea id="saveText" spellcheck="false" placeholder="Save text"></textarea>' +
        '<div class="row"><button class="btn" data-m="export">Export</button><button class="btn ghost" data-m="download">Download</button><button class="btn ghost" data-m="import">Import</button></div>' +
        '<h3>Start over</h3><div class="row"><button class="btn danger" data-m="reset1">Reset the game</button>' +
        '<button class="btn danger" id="reset2" data-m="reset2" style="display:none">Yes, delete my hero for good</button></div>' +
        '<div class="row end"><button class="btn ghost" data-m="close">Close</button></div>', 'menu');
    };
    ui.showSave = function () {
      if (game.save) game.save();
      modal('<h2>Saved</h2><p class="hint">Your hero is saved in this browser. To keep a copy elsewhere, copy or download the save text.</p>' +
        '<textarea id="saveText" spellcheck="false" readonly></textarea>' +
        '<div class="row"><button class="btn" data-m="export">Copy</button><button class="btn ghost" data-m="download">Download</button><span class="sp"></span><button class="btn ghost" data-m="close">Close</button></div>', 'menu');
      var ta = $('#saveText'); ta.value = game.exportSave();
    };
    ui.showOffline = function (s, secs) {
      var lines = [];
      var add = function (k, v) { lines.push(kv(k, v)); };
      if (s.kills) add('Foes slain', fmt(s.kills) + (s.elites ? ' <small>(' + s.elites + ' elite' + (s.elites > 1 ? 's' : '') + ')</small>' : ''));
      if (s.defeats) add('Defeats', fmt(s.defeats));
      if (s.xp) add('Experience', '+' + fmt(s.xp) + ' XP');
      if (s.lvlTo > s.lvlFrom) add('Level', s.lvlFrom + ' &rarr; ' + s.lvlTo);
      if (s.coins) add('Coins', '+' + fmt(s.coins));
      var list = function (o, k) { var a = []; for (var x in o) if (o[x]) a.push(fmt(o[x]) + ' ' + esc(matName(x))); if (a.length) add(k, a.join(', ')); };
      list(s.goods, 'Goods'); list(s.gathered, 'Gathered'); list(s.crafted, 'Made'); list(s.used, 'Used up'); list(s.food, 'Food eaten');
      var tl = []; for (var t in s.tradeLevels) tl.push(D.TRADES[t].name + ' +' + s.tradeLevels[t]); if (tl.length) add('Trade levels', tl.join(', '));
      if (s.guide && s.guide.length) add('First steps', s.guide.map(function (g) { return esc(g.title); }).join(', '));
      var items = s.items.map(function (it) { return '<div class="it r' + it.rar + '">' + esc(RARITY[it.rar] + ' ' + it.name) + (it.to === 'worn' ? ' <small>(worn)</small>' : it.to === 'sold' ? ' <small>(sold)</small>' : '') + '</div>'; });
      var ended = s.ended.map(function (e) { return '<div>' + esc(taskName(e)) + ': ' + esc(REASON[e.reason] || e.reason) + '</div>'; });
      modal('<h2>While you were away</h2><p class="away">' + fmtTime(secs) + ' away' + (s.capped ? ' <span class="tag warn">counted up to ' + fmtTime(s.seconds) + '</span>' : '') + '</p>' +
        (lines.length ? '<div class="card">' + lines.join('') + '</div>' : '<p class="hint">Your hero had nothing to do. Give them a task before you go.</p>') +
        (items.length ? '<h3>Items found (' + items.length + ')</h3><div class="card items">' + items.slice(0, 12).join('') + (items.length > 12 ? '<div class="hint">and ' + (items.length - 12) + ' more</div>' : '') + '</div>' : '') +
        (ended.length ? '<h3>Tasks</h3><div class="card">' + ended.join('') + '</div>' : '') +
        (s.idle > 60 ? '<p class="hint">Idle for ' + fmtTime(s.idle) + ' with no task left.</p>' : '') +
        '<div class="row end"><button class="btn" data-m="close">Carry on</button></div>', 'offline');
    };

    // ---- new game ---------------------------------------------------------------------------
    var pick = { people: 'human', cls: 'warden' };
    ui.showNewGame = function () {
      var h = '<div class="ng"><h1>Depthcrawl <span>AFK</span></h1><p class="tagline">Choose a hero. Give them work. Come back to the spoils.</p>' +
        '<div class="ngrow"><div class="ngpre"><div class="pv" id="ngPortrait"></div><input id="ngName" maxlength="18" placeholder="Name your hero" value="' + esc(randomName()) + '"><div class="ngsum" id="ngSum"></div></div>' +
        '<div class="ngcol"><h3>People</h3><div class="opts" id="ngPeople">' + D.PEOPLE_IDS.map(function (p) {
          return '<button class="opt' + (pick.people === p ? ' on' : '') + '" data-people="' + p + '">' + ico(iconUrl('people_' + p), D.PEOPLES[p].name.slice(0, 2), 'lg navi') + '<div><b>' + D.PEOPLES[p].name + '</b><span>' + esc(PEOPLE_TEXT[p].line) + '</span></div></button>';
        }).join('') + '</div></div><div class="ngcol cls"><h3>Class</h3><div class="opts" id="ngClass">' + D.CLASS_IDS.map(function (c) {
          return '<button class="opt' + (pick.cls === c ? ' on' : '') + '" data-cls="' + c + '">' + baseIcon(D.CLASSES[c].weapon, 1, 'lg') + '<div><b>' + D.CLASSES[c].name + '<i>' + CLASS_TEXT[c].role + '</i></b><span>' + esc(CLASS_TEXT[c].line) + '</span></div></button>';
        }).join('') + '</div><div class="row end" style="margin-top:18px"><button class="btn big" id="ngStart">Begin</button></div></div></div></div>';
      el.ng.innerHTML = h; el.ng.classList.remove('hidden');
      ngSummary(); preview();
    };
    ui.hideNewGame = function () { el.ng.classList.add('hidden'); el.ng.innerHTML = ''; };
    function ngSummary() {
      var s = $('#ngSum'); if (!s) return;
      s.innerHTML = '<b>' + D.PEOPLES[pick.people].name + ' ' + D.CLASSES[pick.cls].name + '</b><ul>' + CLASS_TEXT[pick.cls].perks.concat(PEOPLE_TEXT[pick.people].perks).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    }
    function preview() {
      var box = $('#ngPortrait'); if (!box) return;
      var key = pick.people + pick.cls; box.setAttribute('data-k', key); box.classList.add('loading');
      game.portrait({ cls: pick.cls, people: pick.people }).then(function (c) {
        if (!c || box.getAttribute('data-k') !== key) return;
        box.innerHTML = ''; var im = document.createElement('img'); im.src = c.toDataURL(); box.appendChild(im); box.classList.remove('loading');
      });
    }
    el.ng.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-people')) { pick.people = b.getAttribute('data-people'); }
      else if (b.hasAttribute('data-cls')) { pick.cls = b.getAttribute('data-cls'); }
      else if (b.id === 'ngStart') { var nm = ($('#ngName').value || '').trim() || 'Hero'; game.start({ name: nm, people: pick.people, cls: pick.cls }); return; }
      else return;
      var bs = el.ng.querySelectorAll('.opt'); for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-people') === pick.people || bs[i].getAttribute('data-cls') === pick.cls);
      ngSummary(); preview();
    });
    function randomName() { var a = ['Aldric', 'Brenna', 'Corwin', 'Dara', 'Edda', 'Fenn', 'Garrick', 'Hild', 'Ivo', 'Jessa', 'Kael', 'Liss', 'Maren', 'Orrin', 'Rowan', 'Sabine', 'Torvald', 'Wren']; return a[Math.floor(Math.random() * a.length)]; }

    $('#menuBtn').addEventListener('click', function () { ui.showMenu(); });
    $('#saveBtn').addEventListener('click', function () { ui.showSave(); });
    renderInvTabs(); renderLogTabs();
    ui.st = st8;
    return ui;
  }

  window.AFKUI = { create: create, fmt: fmt, fmtTime: fmtTime, taskName: taskName };
})();
