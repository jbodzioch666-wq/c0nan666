/* ==========================================================================
 * DEPTHCRAWL AFK - ui.js  (the DOM: new-game screen, HUD bars, panels, log, modals)
 * ==========================================================================
 * One classic script, one global: AFKUI. No rules here: it reads the state and view() and calls AFK's own
 * functions (setTask, queueTask, equip, sellItem ...) through the game object main.js hands it.
 *
 *   AFKUI.create(game) -> ui       game = { state (getter), act(fn(S)) (runs a change, saves, refreshes),
 *                                           start({name, people, cls}), exportSave(), importSave(text) -> error|null,
 *                                           reset(), portrait(look) -> Promise<canvas|null> }
 *   ui.frame(view)        HUD bars, the phase line, coins (every frame; the panels redraw only when what they show changed)
 *   ui.events(list)       the rules' events: readable lines in the log
 *   ui.showNewGame() / ui.hideNewGame() / ui.showOffline(summary, seconds) / ui.showMenu() / ui.closeModal()
 *   ui.tab(name)          'zones' | 'trades' | 'hero' | 'bag' | 'log'
 * ========================================================================== */
(function () {
  'use strict';
  var D = window.AFK_DATA, A = window.AFK;

  // ---- text ---------------------------------------------------------------------
  var CLASS_TEXT = {
    warden: { role: 'Sword and shield', perks: ['+20% health, takes 12% less damage', 'Every 4th swing is a Shield Slam: x1.8 damage, staggers the foe', 'Can raise a shield to block'] },
    purse: { role: 'Twin daggers', perks: ['+12% critical chance', 'Twin Knives: the off-hand dirk strikes on its own rhythm for 40%', 'The first strike of every fight crits; every 3rd hit bleeds'] },
    pyro: { role: 'Staff and censer', perks: ['Casts fire for 8 mana; Kindling adds +6% fire a cast (up to 5)', 'Every 5th cast is Cinderfall: x2.4 damage', 'Mana Veil: above half mana, 20% of each hit comes off mana', '-10% health'] },
    stalker: { role: 'Bow and quiver', perks: ['+10% haste, +6% evasion', 'Two free shots while the foe closes in', 'Every 4th shot is an Aimed Shot: x2 damage, never misses'] }
  };
  var PEOPLE_TEXT = {
    human: ['+4% health and +4% power', 'Merchants pay 10% more'],
    dwarf: ['+5% block chance, even without a shield', 'Ore Sense: 8% chance of a second ore'],
    orc: ['Below 30% health, +15% power', 'Hearty: rests back 40% of health between fights']
  };
  var ZONE_TEXT = {
    bramblewood: 'A tangled old wood of wolves, spiders and boar.',
    delvings: 'Torch-lit halls dug by a people long gone, now full of gnolls and worse.',
    fen: 'Black water and things that breathe it.',
    barrows: 'Grey mounds of kings who will not stay buried.'
  };
  var RARITY = D.RARITIES.map(function (r) { return r.name; });
  var SLOT_NAME = { weapon: 'Weapon', offhand: 'Off-hand', head: 'Head', chest: 'Chest', legs: 'Legs', hands: 'Hands', feet: 'Feet' };
  var REASON = { done: 'finished', materials: 'out of materials', level: 'level too low', food: 'out of food', defeats: 'too strong' };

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
  function fmtTime(s) {
    s = Math.max(0, Math.round(s));
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    if (h) return h + ' h ' + (m < 10 ? '0' : '') + m + ' m';
    if (m) return m + ' m ' + (sec < 10 ? '0' : '') + sec + ' s';
    return sec + ' s';
  }
  function matName(k) { return D.MATS[k] ? D.MATS[k].name : k; }
  function zoneName(id) { var z = A.zoneById(id); return z ? z.name : id; }
  function taskName(t) {
    if (!t) return 'Nothing to do';
    if (t.type === 'fight') return 'Fight in ' + zoneName(t.zone) + (t.elite === 'only' ? ' (elites only)' : t.elite === 'never' ? ' (no elites)' : '');
    if (t.type === 'gather') { var N = D.NODES[t.node]; return (N.trade === 'mining' ? 'Mine ' : 'Fish ') + N.name; }
    var R = D.RECIPES[t.recipe]; return (R.trade === 'cooking' ? 'Cook ' : 'Smith ') + R.name;
  }
  function bar(cls, v, max, label) {
    var w = max > 0 ? Math.max(0, Math.min(100, v / max * 100)) : 0;
    return '<div class="bar ' + cls + '"><i style="width:' + w.toFixed(1) + '%"></i><span>' + (label || '') + '</span></div>';
  }
  function statLine(k, v) { return '<div class="kv"><span>' + k + '</span><b>' + v + '</b></div>'; }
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

  function create(game) {
    var ui = {}, cur = 'zones', sig = '', feed = [], uiState = { elite: {}, tier: null, count: 0, logMode: 'all' };
    var el = {
      coins: $('#tCoins'), food: $('#tFood'), phase: $('#phase'), phaseBar: $('#phaseBar'),
      heroName: $('#hName'), heroSub: $('#hSub'), heroLvl: $('#hLvl'), hp: $('#hHp'), mana: $('#hMana'), xp: $('#hXp'),
      foeBox: $('#foeBar'), foeName: $('#fName'), foeSub: $('#fSub'), foeHp: $('#fHp'),
      panel: $('#panel'), tabs: $('#tabs'), queue: $('#queue'), feed: $('#feed'), tip: $('#tip'), modal: $('#modal'), ng: $('#newgame')
    };

    // ---- HUD ------------------------------------------------------------------------
    function setBar(node, v, max, label) {
      var i = node.firstChild, s = node.lastChild, w = max > 0 ? Math.max(0, Math.min(100, v / max * 100)) : 0;
      i.style.width = w.toFixed(1) + '%'; if (s.textContent !== label) s.textContent = label;
    }
    ui.frame = function (v) {
      var S = game.state; if (!S) return;
      var H = v.hero;
      el.heroName.textContent = H.name;
      el.heroSub.textContent = D.PEOPLES[H.people].name + ' ' + D.CLASSES[H.cls].name;
      el.heroLvl.textContent = H.lvl;
      setBar(el.hp, H.hp, H.maxHp, fmt(H.hp) + ' / ' + fmt(H.maxHp));
      el.mana.style.display = H.maxMana ? '' : 'none';
      if (H.maxMana) setBar(el.mana, H.mana, H.maxMana, fmt(H.mana) + ' / ' + fmt(H.maxMana) + (v.kindle ? '   Kindling ' + v.kindle : ''));
      setBar(el.xp, H.xpNext === Infinity ? 1 : H.xp, H.xpNext === Infinity ? 1 : H.xpNext, H.xpNext === Infinity ? 'Max level' : fmt(H.xp) + ' / ' + fmt(H.xpNext) + ' XP');
      var F = v.foe;
      if (F) {
        el.foeBox.classList.remove('off'); el.foeBox.classList.toggle('elite', !!F.elite);
        el.foeName.textContent = F.name.replace(/^./, function (c) { return c.toUpperCase(); });
        el.foeSub.innerHTML = 'Level ' + F.lvl + (F.elite ? ' <em>Elite</em>' : '');
        setBar(el.foeHp, F.hp, F.maxHp, fmt(F.hp) + ' / ' + fmt(F.maxHp));
      } else el.foeBox.classList.add('off');
      el.coins.textContent = fmt(S.coins);
      el.food.textContent = fmt(v.food);
      // the phase line
      var p = v.phase, txt = '', prog = -1;
      if (p === 'idle') txt = S.tasks.length ? 'Getting ready' : 'Idle - pick a zone or a trade';
      else if (p === 'approach') txt = F ? (F.elite ? 'An elite ' + F.name : cap(an(F.name))) + ' approaches' : 'A foe approaches';
      else if (p === 'fight') txt = 'Fighting' + (v.streak > 1 ? ' - streak ' + v.streak : '');
      else if (p === 'loot') txt = 'Looting';
      else if (p === 'rest') { txt = 'Resting'; prog = 1 - v.phaseLeft / D.CONST.restTime; }
      else if (p === 'recover') { txt = 'Recovering ' + Math.ceil(v.phaseLeft) + ' s'; prog = 1 - v.phaseLeft / D.CONST.recoverTime; }
      else if (p === 'gather' || p === 'craft') {
        txt = taskName(v.task);
        if (v.action) { var tot = A.actionTime(S, p === 'gather' ? D.NODES[v.action.node].trade : D.RECIPES[v.action.recipe].trade, p === 'gather' ? D.NODES[v.action.node].lvl : D.RECIPES[v.action.recipe].lvl); prog = 1 - v.action.left / tot; }
      }
      var where = v.task && v.task.type === 'fight' ? zoneName(v.task.zone) + ' - ' : '';
      if (el.phase.textContent !== where + txt) el.phase.textContent = where + txt;
      el.phaseBar.style.display = prog >= 0 ? '' : 'none';
      if (prog >= 0) el.phaseBar.firstChild.style.width = Math.max(0, Math.min(100, prog * 100)).toFixed(1) + '%';
      // redraw the panel and the queue when what they show changed
      var s2 = panelSig(S, v);
      if (s2 !== sig) { sig = s2; render(); }
    };

    // ---- the log ------------------------------------------------------------------
    var foeNm = 'the foe';
    function line(e) {
      var S = game.state;
      switch (e.type) {
        case 'spawn': foeNm = 'the ' + e.foe.name; return e.foe.elite ? ['elite', 'An elite ' + e.foe.name + ' (level ' + e.foe.lvl + ') comes out!'] : ['spawn', cap(an(e.foe.name)) + ' (level ' + e.foe.lvl + ') approaches.'];
        case 'hit': return e.who === 'hero' ? ['hit', (e.hand === 'off' ? 'Your off-hand strikes ' : e.hand === 'cast' ? 'Your fire burns ' : e.hand === 'shot' ? 'Your arrow hits ' : 'You hit ') + foeNm + ' for ' + e.amount + '.'] : ['hurt', cap(foeNm) + ' hits you for ' + e.amount + '.'];
        case 'crit': return ['crit', 'Critical! ' + e.amount + ' to ' + foeNm + (e.special && e.special !== 'Twin Knives' ? ' (' + e.special + ')' : '') + '.'];
        case 'miss': return e.who === 'hero' ? ['miss', 'You miss ' + foeNm + '.'] : ['miss', cap(foeNm) + ' misses you.'];
        case 'block': return ['block', 'You block ' + foeNm + ': ' + e.amount + ' gets through.'];
        case 'special': return e.name === 'Bleed' ? ['special', cap(foeNm) + ' is bleeding.'] : ['special', e.name + '!'];
        case 'bleed': return ['bleed', cap(foeNm) + ' bleeds for ' + e.amount + '.'];
        case 'stagger': return ['special', cap(foeNm) + ' is staggered.'];
        case 'eat': return ['heal', 'You eat ' + matName(e.food) + ' (+' + e.amount + ' health).'];
        case 'foeDeath': return ['kill', cap(foeNm) + ' falls (' + e.fightTime.toFixed(1) + ' s).'];
        case 'xp': return ['xp', '+' + e.amount + ' XP.'];
        case 'levelUp': return ['level', 'You reach level ' + e.level + '!'];
        case 'loot':
          var parts = [];
          if (e.coins) parts.push(e.coins + ' coins');
          if (e.goods) parts.push(matName(e.goods.key) + (e.goods.n > 1 ? ' x' + e.goods.n : ''));
          if (e.item) parts.push(RARITY[e.item.rar] + ' ' + e.item.name + (e.item.to === 'worn' ? ' (worn)' : e.item.to === 'sold' ? ' (bag full: sold)' : ''));
          return ['loot', 'Loot: ' + parts.join(', ') + '.', e.item ? e.item.rar : null];
        case 'heroDefeat': return ['defeat', 'You are defeated by ' + foeNm + '.'];
        case 'recover': return ['defeat', 'You crawl back to your feet (' + e.dur + ' s).'];
        case 'gather': return ['gain', '+' + e.n + ' ' + matName(e.out) + (e.bonus ? ' (Ore Sense)' : '') + '.'];
        case 'craft':
          if (e.burnt) return ['miss', 'Burnt the fish.'];
          if (e.item) return ['loot', 'Smithed ' + RARITY[e.item.rar] + ' ' + e.item.name + (e.item.to === 'worn' ? ' (worn)' : '') + '.', e.item.rar];
          if (D.RECIPES[e.recipe].tool) return ['gain', 'Made a ' + D.RECIPES[e.recipe].name + ': it is put to use.'];
          return ['gain', 'Made ' + matName(e.out) + '.'];
        case 'tradeLevel': return ['level', D.TRADES[e.trade].name + ' reaches level ' + e.level + '!'];
        case 'taskStart': return ['task', 'Task: ' + taskName(e.task) + '.'];
        case 'taskEnd': return ['task', 'Task over: ' + taskName(e.task) + ' (' + (REASON[e.reason] || e.reason) + ').'];
      }
      return null;
    }
    function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
    function an(s) { return (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s; }
    ui.events = function (list) {
      var add = false;
      for (var i = 0; i < list.length; i++) {
        var l = line(list[i]); if (!l) continue;
        feed.push({ cls: l[0], text: l[1], rar: l[2] }); add = true;
      }
      if (feed.length > 200) feed.splice(0, feed.length - 200);
      if (add) renderFeed();
    };
    function feedHtml(n, mode) {
      var out = [], quiet = { hit: 1, miss: 1, hurt: 1, block: 1, bleed: 1, xp: 1, special: 1 };
      for (var i = feed.length - 1; i >= 0 && out.length < n; i--) {
        var f = feed[i]; if (mode === 'notable' && quiet[f.cls]) continue;
        out.push('<div class="ln ' + f.cls + (f.rar != null ? ' r' + f.rar : '') + '">' + esc(f.text) + '</div>');
      }
      return out.join('');
    }
    function renderFeed() {
      el.feed.innerHTML = feedHtml(7, 'notable');
      if (cur === 'log') { var lg = $('#logList'); if (lg) lg.innerHTML = uiState.logMode === 'saved' ? savedLog() : feedHtml(150, uiState.logMode); }
    }
    function savedLog() {
      var S = game.state, out = [];
      for (var i = S.log.length - 1; i >= 0; i--) out.push('<div class="ln task">' + esc(S.log[i].msg) + '</div>');
      return out.join('') || '<div class="ln">Nothing yet.</div>';
    }

    // ---- panels -------------------------------------------------------------------
    function panelSig(S, v) {
      var base = cur + '|' + S.tasks.map(function (t) { return JSON.stringify(t); }).join(';') + '|' + S.hero.lvl;
      if (cur === 'zones') return base + '|' + JSON.stringify(uiState.elite) + (v.task && v.task.zone);
      if (cur === 'trades') return base + '|' + JSON.stringify(S.trades) + JSON.stringify(S.bag) + JSON.stringify(S.tools) + uiState.tier + uiState.count;
      if (cur === 'hero') return base + '|' + JSON.stringify(S.gear) + S.coins + S.stats.kills + JSON.stringify(S.tools);
      if (cur === 'bag') return base + '|' + S.items.length + ':' + S.items.map(function (i) { return i.id; }).join(',') + JSON.stringify(S.bag) + JSON.stringify(S.gear) + S.coins;
      if (cur === 'log') return base + '|' + uiState.logMode;
      return base;
    }
    function render() {
      var S = game.state; if (!S) return;
      renderQueue(S);
      var h = '';
      if (cur === 'zones') h = zonesHtml(S);
      else if (cur === 'trades') h = tradesHtml(S);
      else if (cur === 'hero') h = heroHtml(S);
      else if (cur === 'bag') h = bagHtml(S);
      else if (cur === 'log') h = logHtml(S);
      var top = el.panel.scrollTop;
      el.panel.innerHTML = h;
      el.panel.scrollTop = top;
      if (cur === 'log') renderFeed();
    }
    ui.refresh = function () { sig = ''; };
    ui.tab = function (name) {
      cur = name; sig = '';
      var bs = el.tabs.querySelectorAll('button'); for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-tab') === name);
      el.panel.scrollTop = 0;
    };

    function renderQueue(S) {
      var h = '';
      if (!S.tasks.length) h = '<div class="q none">No task. Pick a zone to fight in, or a trade.</div>';
      S.tasks.forEach(function (t, i) {
        var prog = t.count ? ' <small>' + t.done + ' / ' + t.count + '</small>' : (t.done ? ' <small>' + t.done + ' done</small>' : '');
        h += '<div class="q' + (i === 0 ? ' now' : '') + '"><span class="qi">' + (i === 0 ? 'Now' : i) + '</span><span class="qn">' + esc(taskName(t)) + prog + '</span>' +
          '<button class="x" data-act="cancel" data-i="' + i + '" title="Cancel">&times;</button></div>';
      });
      if (S.tasks.length > 1) h += '<button class="link" data-act="clear">Clear all</button>';
      el.queue.innerHTML = h;
    }

    function zonesHtml(S) {
      var L = S.hero.lvl, cur0 = S.tasks[0], h = '<h2>Zones</h2><p class="hint">Your hero fights here until you change the task. Foes match your level within the zone.</p>';
      D.ZONES.forEach(function (Z) {
        var mode = uiState.elite[Z.id] || 'auto', here = cur0 && cur0.type === 'fight' && cur0.zone === Z.id;
        var tag = L < Z.min - 1 ? '<span class="tag warn">Dangerous</span>' : L <= Z.max ? '<span class="tag good">Your level</span>' : '<span class="tag dim">Easy</span>';
        h += '<div class="card zone z-' + Z.id + (here ? ' cur' : '') + '">' +
          '<div class="zh"><b>' + esc(Z.name) + '</b><span class="lv">Level ' + Z.min + ' - ' + Z.max + '</span>' + tag + '</div>' +
          '<p class="zd">' + esc(ZONE_TEXT[Z.id] || '') + '</p>' +
          '<div class="foes">' + Z.foes.map(function (f) { return '<span>' + esc(f.nm) + ' <small>' + f.lvl + '</small></span>'; }).join('') +
          '<span class="el">Elite: ' + esc(Z.elite.nm) + ' <small>' + Z.elite.lvl + '</small></span></div>' +
          '<div class="zg">Drops ' + Z.goods.map(matName).map(esc).join(', ') + ', tier ' + Z.tier + ' gear</div>' +
          '<div class="row"><label>Elites <select data-act="elite" data-zone="' + Z.id + '">' +
          ['auto', 'never', 'only'].map(function (m) { return '<option value="' + m + '"' + (m === mode ? ' selected' : '') + '>' + (m === 'auto' ? 'Now and then' : m === 'never' ? 'Never' : 'Only elites') + '</option>'; }).join('') +
          '</select></label><span class="sp"></span>' +
          (here ? '<span class="tag good">Fighting here</span>' : '<button class="btn" data-act="fight" data-zone="' + Z.id + '">Fight</button>') +
          '<button class="btn ghost" data-act="qfight" data-zone="' + Z.id + '">Queue</button></div></div>';
      });
      return h;
    }

    function tradesHtml(S) {
      var maxT = 1; D.TIERS.forEach(function (T) { if (Math.max(S.trades.smithing.lvl, S.trades.cooking.lvl, S.trades.mining.lvl, S.trades.fishing.lvl) >= T.lvl) maxT = T.t; });
      var tier = uiState.tier || maxT;
      var h = '<h2>Trades</h2><div class="row tools"><span>Tier</span>' + D.TIERS.map(function (T) {
        return '<button class="chip' + (T.t === tier ? ' on' : '') + '" data-act="tier" data-t="' + T.t + '">' + T.t + ' <small>' + esc(T.ore) + '</small></button>';
      }).join('') + '</div><div class="row tools"><span>Count</span>' + [0, 5, 10, 25, 100].map(function (n) {
        return '<button class="chip' + (uiState.count === n ? ' on' : '') + '" data-act="count" data-n="' + n + '">' + (n ? n : 'Until stopped') + '</button>';
      }).join('') + '</div>';
      D.TRADE_IDS.forEach(function (tid) {
        var Tr = D.TRADES[tid], st = S.trades[tid], nxt = A.xpToNext(st.lvl);
        h += '<div class="card trade"><div class="th"><b>' + Tr.name + '</b><span class="lv">Level ' + st.lvl + '</span>' +
          (Tr.tool ? '<span class="tag dim">' + (Tr.tool === 'pick' ? 'Pickaxe' : 'Harpoon') + ' tier ' + S.tools[Tr.tool] + '</span>' : '') + '</div>' +
          bar('xpb', nxt === Infinity ? 1 : st.xp, nxt === Infinity ? 1 : nxt, nxt === Infinity ? 'Max level' : fmt(st.xp) + ' / ' + fmt(nxt) + ' XP');
        var rows = [];
        if (Tr.kind === 'gather') {
          D.TIERS.forEach(function (T) { var N = D.NODES[(tid === 'mining' ? 'ore' : 'fish') + T.t]; rows.push({ kind: 'gather', id: N.id, name: N.name, lvl: N.lvl, out: N.out, trade: tid }); });
        } else if (tid === 'cooking') {
          D.TIERS.forEach(function (T) { var R = D.RECIPES['food' + T.t]; rows.push({ kind: 'craft', id: R.id, R: R }); });
        } else {
          var K = D.CLASSES[S.cls];
          ['bar', 'pick', 'harpoon', K.weapon, K.offhand, 'helm', 'hauberk', 'greaves', 'gloves', 'boots'].forEach(function (b) { var R = D.RECIPES[b + tier]; rows.push({ kind: 'craft', id: R.id, R: R }); });
        }
        h += '<div class="recipes">';
        rows.forEach(function (r) {
          if (r.kind === 'gather') {
            var ok = st.lvl >= r.lvl, t = A.actionTime(S, tid, r.lvl);
            h += '<div class="rc' + (ok ? '' : ' locked') + '"><div class="rn">' + esc(r.name) + ' <small>lv ' + r.lvl + '</small></div>' +
              '<div class="rd">' + esc(matName(r.out)) + ' <small>have ' + fmt(S.bag[r.out] || 0) + ' - ' + t.toFixed(1) + ' s each</small></div>' + actBtns('gather', r.id, ok) + '</div>';
          } else {
            var R = r.R, okL = S.trades[R.trade].lvl >= R.lvl, ins = [], can = 1e9;
            for (var k in R.ins) { var have = S.bag[k] || 0; can = Math.min(can, Math.floor(have / R.ins[k])); ins.push('<span class="' + (have >= R.ins[k] ? 'ok' : 'no') + '">' + R.ins[k] + ' ' + esc(matName(k)) + ' <small>(' + fmt(have) + ')</small></span>'); }
            var outTxt = R.tool ? 'tool tier ' + R.tier + (S.tools[R.tool] >= R.tier ? ' (have)' : '') : R.base ? SLOT_NAME[D.BASES[R.base].slot] + ', tier ' + R.tier : '';
            h += '<div class="rc' + (okL ? '' : ' locked') + '"><div class="rn">' + esc(R.name) + ' <small>lv ' + R.lvl + (outTxt ? ' - ' + outTxt : '') + '</small></div>' +
              '<div class="rd">' + ins.join(' ') + (okL && can > 0 ? ' <small class="can">x' + can + '</small>' : '') + '</div>' + actBtns('craft', R.id, okL && can > 0) + '</div>';
          }
        });
        h += '</div></div>';
      });
      return h;
    }
    function actBtns(kind, id, ok) {
      return '<div class="ra"><button class="btn sm" data-act="' + kind + '" data-id="' + id + '"' + (ok ? '' : ' disabled') + '>Start</button>' +
        '<button class="btn sm ghost" data-act="q' + kind + '" data-id="' + id + '"' + (ok ? '' : ' disabled') + '>Queue</button></div>';
    }

    function itemRow(it, S, worn) {
      var cmp = '';
      if (!worn) {
        var w = S.gear[it.slot], d = A.itemScore(it) - (w ? A.itemScore(w) : 0);
        cmp = !A.usable(S, it) ? '<span class="cmp no" title="Cannot use">-</span>' : d > 0.5 ? '<span class="cmp up" title="Better than worn">&#9650;</span>' : d < -0.5 ? '<span class="cmp down" title="Worse than worn">&#9660;</span>' : '<span class="cmp eq">=</span>';
      }
      return '<span class="it r' + it.rar + '" data-item="' + it.id + '"' + (worn ? ' data-worn="' + it.slot + '"' : '') + '>' + esc(it.name) + '</span>' + cmp;
    }
    function heroHtml(S) {
      var st = A.heroStats(S), K = D.CLASSES[S.cls];
      var h = '<h2>' + esc(S.name) + ' <small>level ' + S.hero.lvl + ' ' + D.PEOPLES[S.people].name + ' ' + K.name + '</small></h2>';
      h += '<div class="grid2 card">' +
        statLine('Health', fmt(st.maxHp)) + (st.maxMana ? statLine('Mana', fmt(st.maxMana)) : '') +
        statLine('Power', st.power.toFixed(1)) + statLine('Weapon', st.wmin.toFixed(1) + ' - ' + st.wmax.toFixed(1)) +
        statLine('Attack speed', st.interval.toFixed(2) + ' s') + statLine('Armour', Math.round(st.armour)) +
        statLine('Crit', pct(st.crit, 1)) + statLine('Haste', pct(st.haste, 1)) +
        statLine('Accuracy', pct(st.accuracy, 1)) + statLine('Evasion', pct(st.evasion, 1)) +
        statLine('Block', pct(st.block, 1)) + statLine('Damage taken', pct(st.taken)) + '</div>';
      h += '<h3>Gear</h3><div class="card gear">';
      D.SLOTS.forEach(function (sl) {
        var it = S.gear[sl];
        h += '<div class="slot"><span class="sn">' + SLOT_NAME[sl] + '</span>' + (it ? itemRow(it, S, true) + '<button class="btn sm ghost" data-act="unequip" data-slot="' + sl + '">Take off</button>' : '<span class="empty">empty</span>') + '</div>';
      });
      h += '</div><h3>Tools</h3><div class="card grid2">' + statLine('Pickaxe', 'tier ' + S.tools.pick + ' (' + esc(D.TIERS[S.tools.pick - 1].ore) + ')') + statLine('Harpoon', 'tier ' + S.tools.harpoon + ' (' + esc(D.TIERS[S.tools.harpoon - 1].ore) + ')') + '</div>';
      var s = S.stats;
      h += '<h3>Records</h3><div class="card grid2">' + statLine('Foes slain', fmt(s.kills)) + statLine('Elites slain', fmt(s.elites)) + statLine('Defeats', fmt(s.defeats)) +
        statLine('Best streak', fmt(s.bestStreak)) + statLine('Coins earned', fmt(s.coins)) + statLine('Food eaten', fmt(s.foodEaten)) +
        statLine('Gathered', fmt(s.gathered)) + statLine('Crafted', fmt(s.crafted)) + statLine('Time fighting', fmtTime(s.fightTime)) + '</div>';
      h += '<h3>Perks</h3><div class="card perks"><b>' + K.name + '</b><ul>' + CLASS_TEXT[S.cls].perks.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' +
        '<b>' + D.PEOPLES[S.people].name + '</b><ul>' + PEOPLE_TEXT[S.people].map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>';
      return h;
    }
    function bagHtml(S) {
      var items = S.items.slice().sort(function (a, b) { return D.SLOTS.indexOf(a.slot) - D.SLOTS.indexOf(b.slot) || A.itemScore(b) - A.itemScore(a); });
      var commons = S.items.filter(function (i) { return i.rar === 0; }).length;
      var h = '<h2>Bag <small>' + S.items.length + ' / ' + D.CONST.bagSize + ' items - ' + fmt(S.coins) + ' coins</small></h2>' +
        '<div class="row"><button class="btn sm" data-act="equipBest">Wear the best</button>' + (commons ? '<button class="btn sm ghost" data-act="sellCommon">Sell all Common (' + commons + ')</button>' : '') +
        '<label class="tog"><input type="checkbox" data-act="auto"' + (S.settings.autoEquip ? ' checked' : '') + '> Auto-wear better drops</label></div>';
      h += '<div class="card items">';
      if (!items.length) h += '<div class="empty">No items. Foes drop gear now and then; smiths make it.</div>';
      items.forEach(function (it) {
        h += '<div class="irow">' + itemRow(it, S, false) + '<span class="sp"></span>' +
          (A.usable(S, it) ? '<button class="btn sm" data-act="equip" data-id="' + it.id + '">Wear</button>' : '') +
          '<button class="btn sm ghost" data-act="sell" data-id="' + it.id + '" title="Sell">' + fmt(A.itemValue(S, it)) + 'c</button>' +
          '<button class="btn sm ghost" data-act="salvage" data-id="' + it.id + '" title="Salvage into bars">' + D.SALVAGE_BARS[it.rar] + ' bar</button></div>';
      });
      h += '</div><h3>Materials</h3>';
      var groups = [['Food', /^food|^burnt/], ['Fish', /^fish/], ['Ore', /^ore/], ['Bars', /^bar/], ['Goods', null]];
      groups.forEach(function (g) {
        var keys = Object.keys(S.bag).filter(function (k) { return g[1] ? g[1].test(k) : D.MATS[k] && D.MATS[k].goods; }).sort();
        if (!keys.length) return;
        h += '<div class="card mats"><div class="mh">' + g[0] + '</div>';
        keys.forEach(function (k) {
          var v = A.matValue(S, k);
          h += '<div class="mrow"><span>' + esc(matName(k)) + '</span><b>' + fmt(S.bag[k]) + '</b><span class="sp"></span>' +
            (v > 0 ? '<button class="btn sm ghost" data-act="sellMat" data-k="' + k + '">Sell all ' + fmt(Math.round(v * S.bag[k])) + 'c</button>' : '') + '</div>';
        });
        h += '</div>';
      });
      return h;
    }
    function logHtml() {
      return '<h2>Log</h2><div class="row tools">' + [['all', 'Everything'], ['notable', 'Notable'], ['saved', 'Milestones']].map(function (m) {
        return '<button class="chip' + (uiState.logMode === m[0] ? ' on' : '') + '" data-act="logMode" data-m="' + m[0] + '">' + m[1] + '</button>';
      }).join('') + '</div><div class="card log" id="logList"></div>';
    }

    // ---- actions ---------------------------------------------------------------------
    function count() { return uiState.count || null; }
    function onClick(ev) {
      var b = ev.target.closest('[data-act]'); if (!b || b.disabled) return;
      var a = b.getAttribute('data-act'), id = b.getAttribute('data-id'), S = game.state;
      if (b.tagName === 'SELECT' || (b.tagName === 'INPUT' && b.type === 'checkbox')) return;
      var res = null;
      switch (a) {
        case 'fight': res = game.act(function (S) { return A.setTask(S, { type: 'fight', zone: b.getAttribute('data-zone'), elite: uiState.elite[b.getAttribute('data-zone')] || 'auto' }); }); break;
        case 'qfight': res = game.act(function (S) { return A.queueTask(S, { type: 'fight', zone: b.getAttribute('data-zone'), elite: uiState.elite[b.getAttribute('data-zone')] || 'auto', count: count() }); }); break;
        case 'gather': res = game.act(function (S) { return A.setTask(S, { type: 'gather', node: id, count: count() }); }); break;
        case 'qgather': res = game.act(function (S) { return A.queueTask(S, { type: 'gather', node: id, count: count() }); }); break;
        case 'craft': res = game.act(function (S) { return A.setTask(S, { type: 'craft', recipe: id, count: count() }); }); break;
        case 'qcraft': res = game.act(function (S) { return A.queueTask(S, { type: 'craft', recipe: id, count: count() }); }); break;
        case 'cancel': res = game.act(function (S) { return A.cancelTask(S, +b.getAttribute('data-i')); }); break;
        case 'clear': res = game.act(function (S) { return A.clearTasks(S); }); break;
        case 'tier': uiState.tier = +b.getAttribute('data-t'); break;
        case 'count': uiState.count = +b.getAttribute('data-n'); break;
        case 'equip': res = game.act(function (S) { return A.equip(S, +id); }); break;
        case 'unequip': res = game.act(function (S) { return A.unequip(S, b.getAttribute('data-slot')); }); break;
        case 'sell': res = game.act(function (S) { return A.sellItem(S, +id); }); break;
        case 'salvage': res = game.act(function (S) { return A.salvage(S, +id); }); break;
        case 'equipBest': res = game.act(function (S) { return A.equipBest(S); }); break;
        case 'sellCommon': res = game.act(function (S) { var c = 0; S.items.filter(function (i) { return i.rar === 0; }).forEach(function (i) { c += A.sellItem(S, i.id).coins || 0; }); return { ok: true, coins: c }; }); break;
        case 'sellMat': res = game.act(function (S) { return A.sellMat(S, b.getAttribute('data-k')); }); break;
        case 'logMode': uiState.logMode = b.getAttribute('data-m'); break;
        default: return;
      }
      hideTip();
      if (res && res.ok === false) toast(whyText(res.why));
      sig = '';
    }
    function whyText(w) { return { level: 'Your trade level is too low.', materials: 'Not enough materials.', 'queue full': 'The queue is full (4 tasks).', 'cannot use': 'Your hero cannot use that yet.', 'bag full': 'The bag is full.' }[w] || String(w); }
    function onChange(ev) {
      var b = ev.target, a = b.getAttribute('data-act');
      if (a === 'elite') { uiState.elite[b.getAttribute('data-zone')] = b.value; sig = ''; }
      if (a === 'auto') { game.act(function (S) { S.settings.autoEquip = b.checked; return { ok: true }; }); }
    }
    el.panel.addEventListener('click', onClick);
    el.queue.addEventListener('click', onClick);
    el.panel.addEventListener('change', onChange);
    el.tabs.addEventListener('click', function (e) { var b = e.target.closest('button[data-tab]'); if (b) ui.tab(b.getAttribute('data-tab')); });

    function toast(msg) {
      var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
      setTimeout(function () { t.classList.add('out'); }, 1800); setTimeout(function () { t.remove(); }, 2400);
    }
    ui.toast = toast;

    // ---- tooltips ----------------------------------------------------------------------
    function findItem(S, id, slot) {
      if (slot) return S.gear[slot];
      for (var i = 0; i < S.items.length; i++) if (S.items[i].id === id) return S.items[i];
      return null;
    }
    function tipHtml(it, S) {
      var B = D.BASES[it.base], h = '<div class="tn r' + it.rar + '">' + esc(it.name) + '</div>' +
        '<div class="ts">' + RARITY[it.rar] + ' - ' + SLOT_NAME[it.slot] + ' - tier ' + it.tier + (B.cls ? ' - ' + D.CLASSES[B.cls].name : '') + '</div>';
      itemStatLines(it).forEach(function (l) { h += '<div class="kv"><span>' + l[0] + '</span><b>' + l[1] + '</b></div>'; });
      it.aff.forEach(function (a) { h += '<div class="aff">' + affText(a) + '</div>'; });
      var need = D.TIERS[it.tier - 1].lvl;
      h += '<div class="tf">Needs level ' + need + (B.cls && B.cls !== S.cls ? ' - not your class' : '') + ' - sells for ' + fmt(A.itemValue(S, it)) + 'c</div>';
      return h;
    }
    function showTip(target) {
      var S = game.state, node = target.closest('[data-item]'); if (!node || !S) return hideTip();
      var it = findItem(S, +node.getAttribute('data-item'), node.getAttribute('data-worn')); if (!it) return hideTip();
      el.tip.innerHTML = tipHtml(it, S); el.tip.classList.remove('hidden');
      var r = node.getBoundingClientRect(), tw = el.tip.offsetWidth, th = el.tip.offsetHeight;
      var x = Math.min(window.innerWidth - tw - 8, Math.max(8, r.left)), y = r.bottom + 6; if (y + th > window.innerHeight - 8) y = r.top - th - 6;
      el.tip.style.left = x + 'px'; el.tip.style.top = Math.max(8, y) + 'px';
    }
    function hideTip() { el.tip.classList.add('hidden'); }
    document.addEventListener('mouseover', function (e) { if (e.target.closest && e.target.closest('[data-item]')) showTip(e.target); else hideTip(); });

    // ---- modals --------------------------------------------------------------------------
    function modal(html, cls) {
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
      else if (m === 'export') { var ta = $('#saveText'); ta.value = game.exportSave(); ta.select(); try { navigator.clipboard.writeText(ta.value); toast('Save copied.'); } catch (er) { /* ignore */ } }
      else if (m === 'import') { var err = game.importSave($('#saveText').value); if (err) toast('Could not load: ' + err); else { ui.closeModal(); toast('Save loaded.'); } }
      else if (m === 'reset1') { b.style.display = 'none'; $('#reset2').style.display = ''; }
      else if (m === 'reset2') { ui.closeModal(); game.reset(); }
    });
    el.modal.addEventListener('change', function (e) {
      if (e.target.id === 'optAuto') game.act(function (S) { S.settings.autoEquip = e.target.checked; return { ok: true }; });
    });
    ui.showMenu = function () {
      var S = game.state;
      modal('<h2>Menu</h2>' +
        '<label class="tog"><input type="checkbox" id="optAuto"' + (S && S.settings.autoEquip ? ' checked' : '') + '> Auto-wear better drops</label>' +
        '<h3>Save</h3><p class="hint">The game saves itself in this browser. Copy the text to keep it elsewhere, or paste a save to load it.</p>' +
        '<textarea id="saveText" spellcheck="false" placeholder="Save text"></textarea>' +
        '<div class="row"><button class="btn" data-m="export">Export</button><button class="btn ghost" data-m="import">Import</button></div>' +
        '<h3>Start over</h3><div class="row"><button class="btn danger" data-m="reset1">Reset the game</button>' +
        '<button class="btn danger" id="reset2" data-m="reset2" style="display:none">Yes, delete my hero for good</button></div>' +
        '<div class="row end"><button class="btn ghost" data-m="close">Close</button></div>', 'menu');
    };
    ui.showOffline = function (s, secs) {
      var lines = [];
      var add = function (k, v) { lines.push('<div class="kv"><span>' + k + '</span><b>' + v + '</b></div>'); };
      if (s.kills) add('Foes slain', fmt(s.kills) + (s.elites ? ' <small>(' + s.elites + ' elite' + (s.elites > 1 ? 's' : '') + ')</small>' : ''));
      if (s.defeats) add('Defeats', fmt(s.defeats));
      if (s.xp) add('Experience', '+' + fmt(s.xp) + ' XP');
      if (s.lvlTo > s.lvlFrom) add('Level', s.lvlFrom + ' &rarr; ' + s.lvlTo);
      if (s.coins) add('Coins', '+' + fmt(s.coins));
      var list = function (o, k) { var a = []; for (var x in o) if (o[x]) a.push(fmt(o[x]) + ' ' + esc(matName(x))); if (a.length) add(k, a.join(', ')); };
      list(s.goods, 'Goods'); list(s.gathered, 'Gathered'); list(s.crafted, 'Made'); list(s.used, 'Used up'); list(s.food, 'Food eaten');
      var tl = []; for (var t in s.tradeLevels) tl.push(D.TRADES[t].name + ' +' + s.tradeLevels[t]); if (tl.length) add('Trade levels', tl.join(', '));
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
      var h = '<div class="ng"><h1>DEPTHCRAWL <span>AFK</span></h1><p class="tagline">Choose a hero. Give them work. Come back to the spoils.</p>' +
        '<div class="ngrow"><div class="ngpre"><div class="pv" id="ngPortrait"></div><input id="ngName" maxlength="18" placeholder="Name your hero" value="' + esc(randomName()) + '"></div><div class="ngsel">' +
        '<h3>People</h3><div class="opts" id="ngPeople">' + D.PEOPLE_IDS.map(function (p) {
          return '<button class="opt' + (pick.people === p ? ' on' : '') + '" data-people="' + p + '"><b>' + D.PEOPLES[p].name + '</b><ul>' + PEOPLE_TEXT[p].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></button>';
        }).join('') + '</div><h3>Class</h3><div class="opts four" id="ngClass">' + D.CLASS_IDS.map(function (c) {
          return '<button class="opt' + (pick.cls === c ? ' on' : '') + '" data-cls="' + c + '"><b>' + D.CLASSES[c].name + '</b><i>' + CLASS_TEXT[c].role + '</i><ul>' + CLASS_TEXT[c].perks.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></button>';
        }).join('') + '</div><div class="row end"><button class="btn big" id="ngStart">Begin</button></div></div></div></div>';
      el.ng.innerHTML = h; el.ng.classList.remove('hidden');
      preview();
    };
    ui.hideNewGame = function () { el.ng.classList.add('hidden'); el.ng.innerHTML = ''; };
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
      preview();
    });
    function randomName() { var a = ['Aldric', 'Brenna', 'Corwin', 'Dara', 'Edda', 'Fenn', 'Garrick', 'Hild', 'Ivo', 'Jessa', 'Kael', 'Liss', 'Maren', 'Orrin', 'Rowan', 'Sabine', 'Torvald', 'Wren']; return a[Math.floor(Math.random() * a.length)]; }

    $('#menuBtn').addEventListener('click', function () { ui.showMenu(); });
    ui.tab('zones');
    return ui;
  }

  window.AFKUI = { create: create, fmt: fmt, fmtTime: fmtTime, taskName: taskName };
})();
