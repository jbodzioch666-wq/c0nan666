/* ==========================================================================
 * DEPTHCRAWL AFK - realmui.js  (the v4 pages: the realm, market, guild orders, exchange, war effort, daily tasks,
 * achievements, titles, record book, item guide, leaderboards)
 * ==========================================================================
 * One classic script, one global: AFKRealmUI. No rules here; it reads AFK's v4 views (realmView, marketView, orderView,
 * exchangeView, warView, leaderboard, titlesView, dailyView, achView, recordView, itemGuide) and calls its actions
 * through the game object. ui.js owns the screen and hands this file its helpers:
 *
 *   AFKRealmUI.create(H) -> RX      H = ui.js's helpers and state (esc, fmt, kv, bar, matIcon, coinIcon, ico, iconUrl,
 *                                    pageHead, toast, modal, game, ui, st8 ...)
 *   RX.pages[id] = { render(S) -> html, sig(S) -> string }      the pages (ids in RX.ids)
 *   RX.navLevel(S, id) -> { lvl, small, bang, bangText } | null    RX.navSig(S)
 *   RX.click(act, button, ev) -> undefined (not ours) | { res }      RX.input(ev)  (live previews; values into st8.inp)
 *   RX.pages[id].place(S) -> { id, focus }   the 3D place the page shows (realm3d.js); RX.placeData(id, S) -> plain JSON of what it shows
 *   RX.events(list)    toasts and nav marks for the realm's events (achievements batched)
 * Every name, perk and number comes from data.js / the rules' views; nothing about the content is written here.
 * ========================================================================== */
(function () {
  'use strict';
  var D = window.AFK_DATA, A = window.AFK, C = D.CONST;

  var IDS = ['realm', 'market', 'orders', 'exchange', 'war', 'daily', 'achievements', 'titles', 'records', 'guide', 'leaderboards'];
  var DESC = {
    realm: 'The realm you share with forty other heroes. They level, trade and race you for the realm-first titles while you are away.',
    market: 'The realm\'s market. Prices drift with the realm and move when you sell or buy a lot. Sell or buy at once, or list goods and place buy orders that fill over time (also while you are away).',
    quick: 'The merchant takes whatever you carry at a fixed price, however much it is. The market mostly pays more, but less for each the more you sell at once. The bright button is the better price now.',
    orders: 'The Guild of Hands pays coins, guild tokens and standing for goods made to order: it asks for what your own trades can make, now and then for a little more. Part deliveries count; the board refills every two hours.',
    exchange: 'Spend guild tokens and warbonds on useful things. The stock comes back at the turn of each realm week.',
    war: 'Every few weeks both factions gather goods for a war effort. Send what is wanted: every point helps your faction and moves you along your own track of crates.',
    daily: 'Three tasks a day, new at local midnight. Finish all three to keep your streak going.',
    achievements: 'Deeds worth remembering. Each gives points; some give a title.',
    titles: 'The titles you have earned, and the realm-first titles only one hero can ever hold.',
    records: 'Your best moments and the milestones of your hero\'s life, with the day they happened.',
    guide: 'Every item in the game: where it comes from and what it is used for. Click a source to go there.',
    leaderboards: 'How you stand among the forty-one heroes of the realm.'
  };
  var DIFF = {}; D.ORDER_DIFF.forEach(function (d) { DIFF[d.id] = d; });
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var XWHY = { level: 'Hero level too low', owned: 'Owned', 'sold out': 'Sold out this week', max: 'At the limit', tokens: 'Not enough guild tokens', warbonds: 'Not enough warbonds' };
  var KIND_DOT = { combat: 'kc', level: 'kl', trades: 'kt', quests: 'kq', collection: 'kco', realm: 'kr', war: 'kw', first: 'kf', achievement: 'ka' };

  function create(H) {
    var esc = H.esc, fmt = H.fmt, kv = H.kv, bar = H.bar, pct = H.pct, chance = H.chance, matIcon = H.matIcon, matName = H.matName;
    var coinIcon = H.coinIcon, ico = H.ico, iconUrl = H.iconUrl, pageHead = H.pageHead, st8 = H.st8, game = H.game;
    if (!st8.mk) st8.mk = { tab: 'trade', key: null, q: '', grp: 'all', have: false, hl: null };
    if (!st8.inp) st8.inp = {};
    if (!st8.gd) st8.gd = { key: null, q: '', grp: 'all' };
    if (!st8.lb) st8.lb = 'level';
    if (!st8.achCat) st8.achCat = 'combat';
    var RX = { ids: IDS, pages: {} };

    // ---- small helpers -------------------------------------------------------------
    function dur(s) {
      s = Math.max(0, Math.round(s));
      var d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
      if (d) return d + 'd ' + h + 'h';
      if (h) return h + 'h ' + (m < 10 ? '0' : '') + m + 'm';
      return Math.max(1, m) + 'm';
    }
    function two(n) { return (n < 10 ? '0' : '') + n; }
    function dateOf(wall) {
      if (!wall) return '';
      var d = new Date(wall);
      return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ', ' + two(d.getHours()) + ':' + two(d.getMinutes());
    }
    function playTime(t) { var h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60); return h ? h + 'h ' + two(m) + 'm' : m + 'm'; }
    function money(v) { return v >= 100 ? fmt(v) : v >= 10 ? (Math.round(v * 10) / 10).toString() : (Math.round(v * 100) / 100).toString(); }
    function inp(key, def) { var v = st8.inp[key]; return v != null && v !== '' ? v : def; }
    function numIn(key, def) { var v = parseFloat(inp(key, def)); return isFinite(v) ? v : def; }
    function curIcon(cur, size) { return matIcon(cur, size || 'xs'); }
    function curAmt(cur, n) { return '<span class="inl camt">' + curIcon(cur) + fmt(n) + '</span>'; }
    function faction(f) { return D.FACTIONS[f] ? D.FACTIONS[f].name : f; }
    function facTag(f) { return '<span class="ftag f-' + f + '">' + esc(faction(f).replace(/^The /, '').replace(/ (Compact|Covenant)$/, '')) + '</span>'; }
    function heroWho(o) { return esc((D.CLASSES[o.cls] || {}).name || ''); }
    function navTo(page) { H.ui.page(page); }
    function act(fn) {
      // an action: its events (and realm checks: achievements, firsts) go to the log and the toasts
      var res = game.act(fn);
      if (res && res.events && res.events.length) H.ui.events(res.events);
      return res;
    }
    function titleName(id) { return D.TITLES[id] ? D.TITLES[id].name : id; }
    function stat(k, v) { return '<div class="kv"><span>' + k + '</span><b>' + v + '</b></div>'; }
    function strip(list) { return '<div class="cstats small">' + list.join('') + '</div>'; }

    // ---- the realm --------------------------------------------------------------------
    RX.pages.realm = {
      sig: function (S) { return Math.floor(S.realm.t / 60) + '|' + S.hero.lvl + (st8.rvSort || ''); },
      render: function (S) {
        var rv = A.realmView(S), act0 = rv.active, rivals = A.rivalsView(S), W = A.warView(S), tv = A.titlesView(S);
        var h = pageHead('Realm', null, DESC.realm);
        h += strip([stat('Heroes active', '<span class="dot on"></span>' + fmt(act0.count)), stat('Rivals', rv.rivals), stat('Your faction', esc(faction(S.faction).replace(/^The /, ''))),
          stat('Realm day', rv.day ? Math.floor(S.realm.t / 86400) + 1 : 1), stat('Realm firsts', tv.firsts.filter(function (f) { return !f.open; }).length + ' / ' + tv.firsts.length),
          stat('Guild standing', esc(D.STANDING[rv.standing].name)), stat('Guild tokens', curAmt('gtoken', rv.gtoken)), stat('Warbonds', curAmt('warbond', rv.warbond))]);
        if (W.active) {
          var my = W.progress[S.faction], foe = D.FACTION_IDS.filter(function (f) { return f !== S.faction; })[0];
          h += '<button class="card warban f-' + S.faction + '" data-act="gopage" data-p="war"><b>' + esc(W.name) + '</b><span>' + (W.leading === S.faction ? 'Your faction leads' : 'Your faction is behind') +
            ': ' + pct(my) + ' to ' + pct(W.progress[foe]) + ' \u00b7 ends in ' + dur(W.left) + '</span><small>Send goods on the War Effort page</small></button>';
        } else h += '<button class="card warban" data-act="gopage" data-p="war"><b>No war effort now</b><span>The next campaign begins in ' + dur(W.nextIn) + '.</span></button>';
        var on = rivals.filter(function (r) { return r.online; });
        h += '<h3>About now <small>' + on.length + ' of the rivals you know are online</small></h3><div class="onl">' + (on.length ? on.map(function (r) {
          return '<span class="onc f-' + r.faction + '"><span class="dot on"></span>' + esc(r.name) + ' <small>' + r.lvl + '</small></span>';
        }).join('') : '<small>None of them right now.</small>') + '</div>';
        var sort = st8.rvSort || 'lvl';
        rivals.sort(function (a, b) { return sort === 'name' ? (a.name < b.name ? -1 : 1) : sort === 'online' ? (b.online - a.online) || b.lvl - a.lvl : b.lvl - a.lvl; });
        h += '<h3>Rivals <small>sort: ' + [['lvl', 'level'], ['online', 'online'], ['name', 'name']].map(function (s) { return '<a href="#" data-act="rvsort" data-s="' + s[0] + '"' + (sort === s[0] ? ' class="on"' : '') + '>' + s[1] + '</a>'; }).join(' \u00b7 ') + '</small></h3>';
        h += '<table class="tbl rivals"><tr class="th"><td></td><td>Hero</td><td>Faction</td><td>Plays</td><td class="n">Level</td><td>Favoured trades</td><td class="n">Rares</td><td class="n">Lines</td></tr>' + rivals.map(function (r) {
          return '<tr><td><span class="dot' + (r.online ? ' on' : '') + '" title="' + (r.online ? 'Online' : 'Away') + '"></span></td><td><b class="rname">' + esc(r.name) + '</b><br><small>' + heroWho(r) + '</small></td><td>' + facTag(r.faction) + '</td><td><small>' + esc(r.kindName) + '</small></td>' +
            '<td class="n"><b>' + r.lvl + '</b></td><td><small>' + r.fav.map(function (f) { return esc(D.TRADES[f.trade].name) + ' ' + f.lvl; }).join(' \u00b7 ') + '</small></td><td class="n">' + r.rares + '</td><td class="n">' + r.lines + '</td></tr>';
        }).join('') + '</table>';
        return h;
      }
    };

    // ---- market -------------------------------------------------------------------------
    var MK_GROUPS = [['all', 'All']].concat(H.BAG_GROUPS.filter(function (g) { return g[0] !== 'junk'; }).map(function (g) { return [g[0], g[1]]; }));
    function mkItems(S, mv) {
      var m = st8.mk, q = (m.q || '').toLowerCase().trim();
      return mv.items.filter(function (it) {
        if (m.have && !it.have) return false;
        if (m.grp !== 'all' && H.groupOf(it.kind) !== m.grp) return false;
        return !q || it.name.toLowerCase().indexOf(q) >= 0;
      }).sort(function (a, b) { return (b.have > 0) - (a.have > 0) || H.KIND_ORDER.indexOf(a.kind) - H.KIND_ORDER.indexOf(b.kind) || (a.tier || 0) - (b.tier || 0) || (a.name < b.name ? -1 : 1); });
    }
    function trend(ch) {
      if (Math.abs(ch) < 0.005) return '<span class="trend fl">\u2013</span>';
      return '<span class="trend ' + (ch > 0 ? 'up' : 'dn') + '">' + (ch > 0 ? '&#9650;' : '&#9660;') + ' ' + (Math.abs(ch) * 100).toFixed(1) + '%</span>';
    }
    function spark(hist) {
      if (!hist || hist.length < 2) return '';
      var lo = Infinity, hi = -Infinity; hist.forEach(function (p) { lo = Math.min(lo, p.price); hi = Math.max(hi, p.price); });
      var span = Math.max(1e-6, hi - lo), pts = hist.map(function (p, i) { return (i / (hist.length - 1) * 200).toFixed(1) + ',' + (36 - (p.price - lo) / span * 32).toFixed(1); }).join(' ');
      return '<div class="spark"><svg viewBox="0 0 200 40" preserveAspectRatio="none"><polyline points="' + pts + '"/></svg><span class="sl">24 h: ' + money(lo) + ' \u2013 ' + money(hi) + '</span></div>';
    }
    // what an instant sale / purchase of n would give (the rules' own formula: the price slips with size)
    function quote(S, dv, n, side) {
      var dep = A.marketDepth(dv.key);
      if (side === 'sell') { var avg = dv.price * (1 - C.mkSpread) * Math.exp(-0.5 * C.mkImpact * n / dep), gross = n * avg, fee = gross * dv.fee; return { avg: avg, coins: Math.max(0, Math.round(gross - fee)), fee: Math.round(fee) }; }
      var q = A.marketQuote(S, dv.key, n); return { avg: q.price, coins: q.cost, n: q.n };
    }
    function quoteText(S, dv) {
      var n = Math.max(1, Math.floor(numIn('mkn', 10))), s = quote(S, dv, Math.min(n, dv.have || n), 'sell'), b = quote(S, dv, n, 'buy');
      return (dv.have ? 'Sell ' + Math.min(n, dv.have) + ': <b>' + fmt(s.coins) + '</b> coins (' + money(s.avg) + ' each, fee ' + fmt(s.fee) + ')' : 'You have none to sell') +
        ' \u00b7 ' + (b.n ? 'Buy ' + b.n + (b.n < n ? ' (all there is)' : '') + ': <b>' + fmt(b.coins) + '</b> coins (' + money(b.avg) + ' each)' : 'Sold out: more comes in through the day');
    }
    function mkDetail(S, key) {
      var dv = A.marketView(S, key); if (!dv) return '<p class="hint">Pick an item.</p>';
      var h = '<div class="mkh" data-tip="k:' + key + '">' + matIcon(key, 'lg') + '<div><b>' + esc(dv.name) + '</b><small>' + esc(H.cap(dv.kind)) + (dv.tier ? ' \u00b7 tier ' + dv.tier : '') + ' \u00b7 you have ' + fmt(dv.have) + '</small></div>' +
        '<div class="mkp"><span>' + coinIcon() + '<b>' + money(dv.price) + '</b></span><small>mid price \u00b7 merchant pays ' + money(dv.vendor) + '</small></div></div>';
      h += spark(dv.history);
      // the order book: offers to sell (asks) over offers to buy (bids)
      var asks = dv.book.asks.slice().reverse(), bids = dv.book.bids;
      h += '<div class="mkcols"><div class="book"><div class="bh"><span>Price</span><span>Amount</span></div>' + asks.map(function (o) { return '<div class="bk ask"><span>' + money(o.price) + '</span><span>' + fmt(o.n) + '</span></div>'; }).join('') +
        '<div class="bk mid"><span>' + money(dv.price) + '</span><span>spread ' + pct(C.mkSpread * 2) + '</span></div>' + bids.map(function (o) { return '<div class="bk bid"><span>' + money(o.price) + '</span><span>' + fmt(o.n) + '</span></div>'; }).join('') + '</div>' +
        '<div class="recent"><div class="bh"><span>Recent trades</span></div>' + (dv.recent.length ? dv.recent.slice(0, 9).map(function (r) {
          var ago = S.realm.t - r.t;
          return '<div class="rc' + (r.you ? ' you' : '') + '"><span class="' + (r.side === 'buy' ? 'up' : 'dn') + '">' + (r.you ? (r.side === 'buy' ? 'You bought' : 'You sold') : r.side === 'buy' ? 'Bought' : 'Sold') + '</span><span>' + fmt(r.n) + ' @ ' + money(r.price) + '</span><small>' + (ago < 60 ? 'now' : dur(ago) + ' ago') + '</small></div>';
        }).join('') : '<small>No trades yet.</small>') + '</div></div>';
      var n = Math.max(1, Math.floor(numIn('mkn', 10)));
      h += '<div class="mkact"><div class="mkrow2"><span class="qrl">At once</span><input class="lin num" type="number" min="1" data-in="mkn" value="' + esc(inp('mkn', 10)) + '">' +
        '<button class="btn sm" data-act="mksell" data-k="' + key + '"' + (dv.have ? '' : ' disabled') + '>Sell</button><button class="btn sm" data-act="mkbuy" data-k="' + key + '"' + (dv.stock && S.coins >= quote(S, dv, n, 'buy').coins ? '' : ' disabled') + '>Buy</button>' +
        '<button class="btn xs ghost" data-act="mksellall" data-k="' + key + '"' + (dv.have ? '' : ' disabled') + '>Sell all ' + fmt(dv.have) + '</button></div>' +
        '<div class="mkprev">' + quoteText(S, dv) + '</div>' +
        '<div class="hint mkstock"><b>' + fmt(dv.stock) + '</b> of ' + fmt(dv.stockMax) + ' for sale' + (dv.fullIn > 60 ? ', full again in ' + dur(dv.fullIn) : '') + '. The fewer are left, the dearer they get.</div>';
      var lp = inp('mklp', Math.max(0.01, Math.round(dv.price * 100) / 100)), ln = inp('mkln', Math.max(1, dv.have));
      h += '<div class="mkrow2"><span class="qrl">List for sale</span><input class="lin num" type="number" min="1" data-in="mkln" value="' + esc(ln) + '" title="How many"><span>at</span><input class="lin num" type="number" min="0.01" step="0.01" data-in="mklp" value="' + esc(lp) + '" title="Price each">' +
        '<button class="btn sm ghost" data-act="mklist" data-k="' + key + '"' + (dv.have ? '' : ' disabled') + '>List</button></div>' +
        '<div class="hint">Sells fastest at or under ' + money(dv.bid) + ', slowly above the mid price, not at all above ' + money(dv.price * C.mkListTop) + '. Fee ' + pct(dv.fee, 1) + ' of what sells; ' + C.mkListHours + ' h.</div>';
      var bp = inp('mkbp', Math.round(dv.bid * 100) / 100), bn = inp('mkbn', 10);
      h += '<div class="mkrow2"><span class="qrl">Buy order</span><input class="lin num" type="number" min="1" data-in="mkbn" value="' + esc(bn) + '" title="How many"><span>at</span><input class="lin num" type="number" min="0.01" step="0.01" data-in="mkbp" value="' + esc(bp) + '" title="Price each">' +
        '<button class="btn sm ghost" data-act="mkorder" data-k="' + key + '">Place order</button></div>' +
        '<div class="hint">The coins are held now. Fills from the same ' + fmt(dv.stockMax) + ' a day, fastest at or over ' + money(dv.price * (1 + C.mkSpread)) + ', not at all under ' + money(dv.price * C.mkBuyLow) + '.</div></div>';
      h += '<div class="row"><a href="#" data-act="guideof" data-k="' + key + '">Where it comes from and what it is for (Item guide)</a></div>';
      return h;
    }
    function gearFair(it) { return Math.max(1, Math.round(A.gearWorth(it) * C.mkGearFair)); }
    function myOrders(S, mv) {
      var rows = [];
      mv.listings.forEach(function (L) {
        rows.push('<div class="mo" data-tip="k:' + L.key + '">' + matIcon(L.key, 'sm') + '<div><b>Selling ' + fmt(L.n) + ' ' + esc(matName(L.key)) + '</b><small>at ' + money(L.price) + ' each \u00b7 ' + fmt(L.sold) + ' sold for ' + fmt(L.paid) + ' coins \u00b7 ends in ' + dur(L.until - S.realm.t) + '</small></div>' +
          bar('thin2 good', L.n - L.left, L.n, fmt(L.n - L.left) + ' / ' + fmt(L.n)) + '<button class="btn xs danger" data-act="mkcancel" data-id="' + L.id + '">Cancel</button></div>');
      });
      mv.buys.forEach(function (B) {
        rows.push('<div class="mo" data-tip="k:' + B.key + '">' + matIcon(B.key, 'sm') + '<div><b>Buying ' + fmt(B.n) + ' ' + esc(matName(B.key)) + '</b><small>at ' + money(B.price) + ' each \u00b7 ' + fmt(B.escrow) + ' coins held \u00b7 ends in ' + dur(B.until - S.realm.t) + '</small></div>' +
          bar('thin2 gold', B.got, B.n, fmt(B.got) + ' / ' + fmt(B.n)) + '<button class="btn xs danger" data-act="mkcancel" data-id="' + B.id + '">Cancel</button></div>');
      });
      mv.gear.forEach(function (G) {
        rows.push('<div class="mo" data-tip="' + H.tipOf(G.item) + '">' + H.itemIcon(G.item, 'sm') + '<div><b class="r' + G.item.rar + 'c">' + esc(G.item.name) + '</b><small>for ' + fmt(G.price) + ' (fair ' + fmt(G.fair) + ') \u00b7 ' +
          (G.sellAt != null ? (G.sellAt > S.realm.t ? 'a buyer in about ' + dur(G.sellAt - S.realm.t) : 'selling') : '<span class="no">too dear: no buyer will take it</span>') + '</small></div><span></span>' +
          '<button class="btn xs danger" data-act="mkcancel" data-id="' + G.id + '">Take back</button></div>');
      });
      return '<h3>Your orders <small>' + mv.open + ' of ' + mv.max + ' open</small></h3>' + (rows.length ? '<div class="mos">' + rows.join('') + '</div>' : '<p class="hint">Nothing listed and no buy orders.</p>');
    }
    function gearHtml(S, mv) {
      var h = '<h3>Gear offers <small>new in ' + dur(mv.offersIn) + '</small></h3>';
      h += mv.offers.length ? '<div class="goffers">' + mv.offers.map(function (o) {
        var it = o.item, use = A.usable(S, it);
        return '<div class="goff r' + it.rar + '" data-tip="' + H.tipOf(it) + '">' + H.itemIcon(it, 'lg') + '<div><b class="r' + it.rar + 'c">' + esc(it.name) + '</b><small>' + H.RARITY[it.rar] + ' ' + esc((H.SLOT_NAME[it.slot] || it.slot).toLowerCase()) + ' \u00b7 ilvl ' + it.ilvl + (use ? '' : ' \u00b7 <span class="no">not for you</span>') + '</small>' +
          '<small>' + H.itemStatLines(it, D.CLASSES[S.cls].fam).slice(0, 2).map(function (l) { return l[0] + ' ' + l[1]; }).join(' \u00b7 ') + (it.aff.length ? ' \u00b7 ' + it.aff.length + ' affix' + (it.aff.length > 1 ? 'es' : '') : '') + '</small></div>' +
          '<button class="btn sm" data-act="mkbuygear" data-i="' + o.i + '"' + (S.coins >= o.price ? '' : ' disabled') + '>' + coinIcon() + ' ' + fmt(o.price) + '</button></div>';
      }).join('') + '</div>' : '<p class="hint">Sold out until the next offers.</p>';
      var items = S.items.slice().sort(function (a, b) { return (b.id === st8.mk.hl) - (a.id === st8.mk.hl) || gearFair(b) - gearFair(a); }).slice(0, 12);
      h += '<h3>Sell gear <small>a buyer comes in half an hour to two hours at a fair price (up to ' + C.mkGearTop + ' x fair, slower)</small></h3>';
      h += items.length ? '<table class="tbl gsell">' + items.map(function (it) {
        var fair = gearFair(it), k = 'gp' + it.id;
        return '<tr' + (it.id === st8.mk.hl ? ' class="hl"' : '') + ' data-tip="' + H.tipOf(it) + '"><td><span class="inl">' + H.itemIcon(it, 'sm') + '<span class="r' + it.rar + 'c">' + esc(it.name) + '</span></span></td><td class="n"><small>fair</small> ' + fmt(fair) + '<br><small>merchant ' + fmt(A.itemValue(S, it)) + '</small></td>' +
          '<td class="a"><input class="lin num" type="number" min="1" data-in="' + k + '" value="' + esc(inp(k, fair)) + '"> <button class="btn xs" data-act="mklistgear" data-id="' + it.id + '">List</button></td></tr>';
      }).join('') + '</table>' + (S.items.length > 12 ? '<p class="hint">and ' + (S.items.length - 12) + ' more in the bag</p>' : '') : '<p class="hint">No gear in the bag.</p>';
      return h;
    }
    RX.pages.market = {
      sig: function (S) { var M = S.realm.market; if (st8.mk.tab === 'quick') return 'quick' + Math.floor(S.realm.t / 60) + JSON.stringify(S.bag) + S.coins + H.quickSig(S); return Math.floor(S.realm.t / 60) + JSON.stringify(st8.mk) + JSON.stringify(S.bag) + S.coins + JSON.stringify(M.listings) + JSON.stringify(M.buys) + M.gear.length + M.offers.length + S.items.length; },
      render: function (S) {
        var m = st8.mk, quick = m.tab === 'quick', tabs = '<div class="tiers mktabs">' + [['trade', 'Trade', 'buy and sell at the realm\'s prices'], ['quick', 'Quick sell', 'all you carry, gear too, at once']].map(function (t) { return '<button class="chip' + (m.tab === t[0] ? ' on' : '') + '" data-act="mktab" data-t="' + t[0] + '">' + t[1] + ' <small>' + t[2] + '</small></button>'; }).join('') + '</div>';
        if (quick) { var fee = A.marketFee(S), keys = A.marketKeys(); return pageHead('Market', null, DESC.quick) + tabs + H.quickSell(S, function (k) { return keys.indexOf(k) < 0 ? null : quote(S, { key: k, price: A.marketPrice(S, k), fee: fee }, S.bag[k], 'sell').coins; }); }
        var mv = A.marketView(S), items = mkItems(S, mv);
        if (!m.key || !mv.items.some(function (i) { return i.key === m.key; })) m.key = (items[0] || mv.items[0]).key;
        var h = pageHead('Market', null, DESC.market) + tabs;
        h += strip([stat('Fee on sales', pct(mv.fee, 1)), stat('Open orders', mv.open + ' / ' + mv.max), stat('Coins', '<span class="inl">' + coinIcon() + fmt(S.coins) + '</span>'), stat('Prices', 'about ' + C.mkBase + ' x the merchant\'s')]);
        h += '<div class="mkgrid"><div class="mklist"><div class="mkf"><input class="lin" data-in="mkq" data-live="1" placeholder="Search the market" value="' + esc(m.q || '') + '">' +
          '<button class="chip' + (m.have ? ' on' : '') + '" data-act="mkhave">In my bag</button></div><div class="btabs">' + MK_GROUPS.map(function (g) { return '<button class="chip' + (m.grp === g[0] ? ' on' : '') + '" data-act="mkgrp" data-g="' + g[0] + '">' + esc(g[1]) + '</button>'; }).join('') + '</div>' +
          '<div class="mkhd"><span></span><span>Item</span><span class="n">Have</span><span class="n">Sell</span><span class="n">Buy</span><span class="n">24 h</span></div><div class="mkrows">';
        items.slice(0, 90).forEach(function (it) {
          h += '<button class="mkr' + (it.key === m.key ? ' on' : '') + '" data-act="mkpick" data-k="' + it.key + '" data-tip="k:' + it.key + '">' + matIcon(it.key, 'sm') + '<span class="nm">' + esc(it.name) + '</span><span class="n">' + (it.have ? fmt(it.have) : '<small>-</small>') + '</span>' +
            '<span class="n">' + money(it.bid) + '</span><span class="n">' + (it.stock ? money(it.ask) : '<small class="no">sold out</small>') + '</span><span class="n">' + trend(it.change) + '</span></button>';
        });
        if (!items.length) h += '<p class="hint">Nothing matches.</p>';
        if (items.length > 90) h += '<p class="hint">' + (items.length - 90) + ' more: narrow the search.</p>';
        h += '</div></div><div class="mkdet card">' + mkDetail(S, m.key) + '</div></div>';
        h += myOrders(S, mv) + gearHtml(S, mv);
        return h;
      }
    };

    // ---- guild orders ----------------------------------------------------------------------
    RX.pages.orders = {
      sig: function (S) { return (st8.ordPin || '') + '|' + Math.floor(S.realm.t / 60) + JSON.stringify(S.realm.orders) + JSON.stringify(S.bag); },
      render: function (S) {
        var ov = A.orderView(S), sd = ov.standing;
        var h = pageHead('Guild Orders', null, DESC.orders);
        var lo = D.STANDING[sd.level].pts, hi = sd.next ? sd.next.pts : sd.pts;
        h += '<div class="card stand"><div class="sth">' + ico(iconUrl('standing'), 'GH', 'lg navi') + '<div><b>' + esc(sd.name) + '</b><small>Guild standing ' + sd.level + ' of ' + (D.STANDING.length - 1) + ' \u00b7 ' + fmt(sd.pts) + ' points</small></div><span class="sp"></span>' +
          '<div class="stk">' + curAmt('gtoken', ov.tokens) + '<small>guild tokens</small></div></div>' +
          (sd.next ? bar('thin2 gold', sd.pts - lo, hi - lo, fmt(sd.pts) + ' / ' + fmt(hi)) + '<div class="hint">Next: <b>' + esc(sd.next.name) + '</b> at ' + fmt(sd.next.pts) + ': ' + esc(sd.next.text) + '</div>' : '<div class="hint">The highest standing.</div>') +
          (sd.perks.length ? '<div class="tsum"><span class="qrl">Perks</span>' + sd.perks.map(function (t) { return '<span class="tfx">' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
          '<small>' + ov.board.length + ' of ' + ov.slots + ' orders on the board \u00b7 new orders in ' + dur(ov.nextRefresh) + '</small></div>';
        h += '<div class="ords">' + ov.board.map(function (o) {
          var give = Math.min(o.have, o.left), Df = DIFF[o.diff] || {}, late = o.ends < 3600;
          return '<div class="ord d-' + o.diff + (o.hard ? ' hard' : '') + ('' + o.id === '' + st8.ordPin ? ' on' : '') + '" data-act="osheet" data-id="' + o.id + '" data-oid="' + o.id + '"><div class="oh">' + matIcon(o.key, 'lg') + '<div><b>' + esc(o.name) + '</b><small>' + fmt(o.n) + ' wanted \u00b7 tier ' + o.tier + '</small></div><span class="sp"></span>' +
            '<span class="tag ' + (o.diff === 'grand' ? 'warn' : o.diff === 'sizeable' ? 'good' : 'dim') + '">' + esc(Df.name || o.diff) + '</span>' + (o.hard ? '<span class="tag bad" title="A tier above yours: pays 30% more">Hard</span>' : '') + '</div>' +
            bar('thin2 good', o.filled, o.n, fmt(o.filled) + ' / ' + fmt(o.n) + ' delivered') +
            '<div class="ol"><span>You have <b class="' + (o.have >= o.left ? 'ok' : o.have ? '' : 'no') + '">' + fmt(o.have) + '</b></span><span class="' + (late ? 'no' : '') + '">Ends in ' + dur(o.ends) + '</span></div>' +
            '<div class="orw"><span class="inl">' + coinIcon() + fmt(o.coins) + '</span>' + curAmt('gtoken', o.tokens) + '<span class="inl">' + ico(iconUrl('standing'), 'GH', 'xs navi') + '+' + o.standing + '</span></div>' +
            '<div class="ra"><button class="btn sm" data-act="ofill" data-id="' + o.id + '"' + (give > 0 ? '' : ' disabled') + '>' + (give >= o.left ? 'Deliver ' + fmt(give) : give > 0 ? 'Deliver ' + fmt(give) + ' (part)' : 'Deliver') + '</button>' +
            '<a href="#" data-act="guideof" data-k="' + o.key + '">Where from?</a></div></div>';
        }).join('') + '</div>' + (ov.board.length ? '' : '<p class="hint">The board is empty: new orders come in ' + dur(ov.nextRefresh) + '.</p>');
        h += '<h3>Standing levels</h3><table class="tbl">' + D.STANDING.slice(1).map(function (s) { return '<tr' + (s.lvl <= sd.level ? ' class="got"' : '') + '><td>' + s.lvl + '. ' + esc(s.name) + '</td><td class="n">' + fmt(s.pts) + '</td><td>' + esc(s.text) + '</td></tr>'; }).join('') + '</table>';
        return h;
      }
    };

    // ---- the token exchange --------------------------------------------------------------------
    function xIcon(x, size) {
      if (x.give && x.give.key) return matIcon(x.give.key, size);
      if (x.title) return ico(iconUrl('title_realm'), 'Ti', size + ' navi');
      if (x.unlock) return ico(iconUrl(x.unlock), 'Lk', size + ' navi');
      var X = D.EXCHANGE.filter(function (e) { return e.id === x.id; })[0];
      if (X && X.give.crate) return ico(iconUrl('crate' + X.give.crate), 'Cr', size + ' navi');
      return ico(iconUrl(x.id), H.initials(x.name), size + ' navi');
    }
    function crateHtml(loot) {
      var mats = Object.keys(loot.mats || {});
      return '<div class="crate">' + ico(iconUrl('crate' + loot.grade), 'Cr', 'lg navi') + '<div><b>' + esc(loot.name) + '</b><div class="cl">' +
        '<span class="inl">' + coinIcon() + fmt(loot.coins) + '</span>' + mats.map(function (k) { return '<span class="inl">' + matIcon(k, 'xs') + loot.mats[k] + ' ' + esc(matName(k)) + '</span>'; }).join('') +
        (loot.item ? '<span class="inl r' + loot.item.rar + 'c">' + H.itemIcon(loot.item, 'xs') + esc(loot.item.name) + (loot.item.to === 'sold' ? ' <small>(bag full: sold)</small>' : '') + '</span>' : '') + '</div></div></div>';
    }
    RX.crateModal = function (title, loots) {
      H.modal('<h2>' + esc(title) + '</h2>' + loots.map(crateHtml).join('') + '<div class="row end"><button class="btn" data-m="close">Take it</button></div>', 'crates');
    };
    RX.pages.exchange = {
      sig: function (S) { return Math.floor(S.realm.t / 300) + JSON.stringify(S.realm.exch) + (S.bag.gtoken || 0) + '|' + (S.bag.warbond || 0) + S.hero.lvl + JSON.stringify(S.realm.owned) + S.realm.bagPlus + S.realm.offlineH; },
      render: function (S) {
        var xv = A.exchangeView(S);
        var h = pageHead('Exchange', null, DESC.exchange);
        h += '<div class="curs"><div class="curc">' + matIcon('gtoken', 'lg') + '<div><b>' + fmt(xv.gtoken) + '</b><small>Guild tokens \u00b7 from guild orders and daily tasks</small></div></div>' +
          '<div class="curc">' + matIcon('warbond', 'lg') + '<div><b>' + fmt(xv.warbond) + '</b><small>Warbonds \u00b7 from the war effort</small></div></div><div class="curc"><small>Stock comes back in<br><b>' + dur(xv.resetsIn) + '</b></small></div></div>';
        h += '<div class="xgrid">' + xv.items.map(function (x) {
          var give = x.give ? fmt(x.give.n) + ' x ' + esc(matName(x.give.key)) : '';
          var stock = x.once ? (x.left ? 'once' : 'owned') : x.left + ' / ' + x.stock + ' left this week';
          var X = D.EXCHANGE.filter(function (e) { return e.id === x.id; })[0], crate = X && X.give.crate;
          return '<div class="xc' + (x.can ? ' can' : '') + (x.why === 'owned' ? ' owned' : '') + '" data-xid="' + x.id + '">' + xIcon(x, 'lg') + '<div class="xb"><b>' + esc(x.name) + '</b><small>' + esc(x.text) + '</small>' + (give && !/^1 x/.test(give) ? '<small>' + give + '</small>' : '') +
            '<small class="xs">' + stock + (x.lvl ? ' \u00b7 level ' + x.lvl : '') + '</small></div><div class="xr"><span class="xcost">' + curIcon(x.cur, 'sm') + '<b>' + fmt(x.cost) + '</b></span>' +
            '<button class="btn sm" data-act="xbuy" data-id="' + x.id + '"' + (x.can ? '' : ' disabled') + '>' + (crate ? 'Buy and open' : 'Buy') + '</button>' + (x.can ? '' : '<small class="no">' + esc(XWHY[x.why] || x.why || '') + '</small>') + '</div></div>';
        }).join('') + '</div>';
        if (S.realm.bagPlus || S.realm.offlineH) h += '<p class="hint">Charms bought: bag +' + S.realm.bagPlus + ' slots, time away +' + S.realm.offlineH + ' h.</p>';
        return h;
      }
    };

    // ---- the war effort ---------------------------------------------------------------------------
    RX.pages.war = {
      sig: function (S) { var W = S.realm.war; return (st8.spot.warcamp || '') + '|' + Math.floor(S.realm.t / 60) + JSON.stringify(W.cur ? [W.cur.mine, W.cur.tier, W.cur.points] : null) + W.history.length + JSON.stringify(S.bag); },
      render: function (S) {
        var W = A.warView(S), foe = D.FACTION_IDS.filter(function (f) { return f !== S.faction; })[0];
        var h = pageHead('War Effort', null, DESC.war);
        if (!W.active) {
          h += '<div class="card warban"><b>No campaign now</b><span>The next war effort begins in <b>' + dur(W.nextIn) + '</b> (realm time).</span></div>';
        } else {
          var lead = W.leading === S.faction;
          h += '<div class="card warhead"><div class="wh1"><b>' + esc(W.name) + '</b><span class="tag ' + (lead ? 'good' : 'bad') + '">' + (lead ? 'Your faction leads' : 'Your faction is behind') + '</span><span class="sp"></span><small>ends in <b>' + dur(W.left) + '</b></small></div>' +
            D.FACTION_IDS.map(function (f) {
              return '<div class="wfac' + (f === S.faction ? ' mine' : '') + ' f-' + f + '">' + ico(iconUrl('faction_' + f), f === 'hearth' ? 'HC' : 'TC', 'sm navi') + '<span class="wfn">' + esc(faction(f)) + (f === S.faction ? ' <small>(you)</small>' : '') + '</span>' +
                bar('wbar f-' + f, Math.min(1.5, W.progress[f]), 1.5, pct(W.progress[f], 1)) + '</div>';
            }).join('') + '<small>Progress: the mean over the four categories of what was sent against the goal (counted up to 150%). The higher faction wins.</small></div>';
          h += '<h3>Categories</h3><div class="wcats">' + W.cats.map(function (c, i) {
            return '<div class="wcat' + (st8.spot.warcamp === 'heap' + i ? ' on' : '') + '" data-act="wcat" data-i="' + i + '"><div class="wch"><b>' + esc(c.name) + '</b><small>' + c.kinds.map(function (k) { return esc(matName(k + D.tierFor(S.hero.lvl)).replace(/^\S+ /, '')); }).join(', ') + ' of any tier</small><span class="sp"></span><small>you sent <b>' + fmt(c.mine) + '</b></small></div>' +
              D.FACTION_IDS.map(function (f) { return '<div class="wrow' + (f === S.faction ? ' mine' : '') + '"><span>' + esc(faction(f).replace(/^The /, '').split(' ')[0]) + '</span>' + bar('wbar f-' + f, c.total[f], c.goal[f], c.pct[f].toFixed(1) + '% of ' + fmt(c.goal[f])) + '</div>'; }).join('') + '</div>';
          }).join('') + '</div>';
          // turn-ins: the bag's wanted goods
          h += '<h3>Send goods <small>points = what the merchant would pay; ' + C.warBondK + ' warbonds per ' + fmt(W.you.U) + ' points</small></h3>';
          if (W.wanted.length) {
            h += '<table class="tbl wturn">' + W.wanted.map(function (k) {
              var cat = W.cats.filter(function (c) { return c.kinds.indexOf(D.MATS[k].kind === 'food' && /^dish/.test(k) ? 'dish' : k.replace(/\d+$/, '')) >= 0; })[0];
              return '<tr><td><span class="inl">' + matIcon(k, 'sm') + esc(matName(k)) + '</span></td><td><small>' + esc(cat ? cat.name : '') + '</small></td><td class="n">x' + fmt(S.bag[k]) + '</td><td class="n"><small>' + money(D.MATS[k].value) + ' pts each</small></td>' +
                '<td class="a"><button class="btn xs ghost" data-act="wsend" data-k="' + k + '" data-n="10"' + (S.bag[k] >= 10 ? '' : ' disabled') + '>Send 10</button> <button class="btn xs" data-act="wsend" data-k="' + k + '">Send all (' + fmt(S.bag[k] * D.MATS[k].value) + ' pts)</button></td></tr>';
            }).join('') + '</table>';
          } else h += '<p class="hint">Nothing in your bag is wanted. This campaign takes ' + W.cats.map(function (c) { return esc(c.name.toLowerCase()); }).join(', ') + ': gather or make some.</p>';
          // the personal track
          var Y = W.you, prevNeed = Y.tier ? Y.track[Y.tier - 1].need : 0;
          h += '<h3>Your track <small>' + fmt(Y.points) + ' points \u00b7 tier ' + Y.tier + ' of ' + Y.track.length + ' \u00b7 ' + curAmt('warbond', W.warbonds) + ' warbonds</small></h3>';
          if (Y.next) h += bar('thin2 gold', Y.points - prevNeed, Y.next - prevNeed, fmt(Y.points) + ' / ' + fmt(Y.next) + ' to tier ' + (Y.tier + 1));
          h += '<div class="wtrack">' + Y.track.map(function (T) {
            return '<div class="wt' + (T.got ? ' got' : '') + (T.tier === Y.tier + 1 ? ' next' : '') + '" title="' + esc(T.crateName) + '"><span class="wtn">' + T.tier + '</span>' + ico(iconUrl('crate' + T.crate), 'C' + T.crate, 'sm navi') + '<small>' + fmt(T.need) + '</small>' + (T.got ? '<span class="tick">&#10003;</span>' : '') + '</div>';
          }).join('') + '</div><p class="hint">Crates open as you reach each tier. If your faction wins, 5 warbonds for each tier you reached' + (W.mount ? ', and at tier ' + Y.track.length + ' the ' + esc(W.mount.name) : '') + '.</p>';
        }
        // mounts and history
        var mt = W.mount;
        if (mt) h += '<div class="card wmount">' + ico(iconUrl(mt.id), 'Mt', 'lg navi') + '<div><b>' + esc(mt.name) + '</b><small>' + esc(mt.text) + '</small><small>' + (W.mounts.indexOf(mt.id) >= 0 ? '<span class="tag good">Yours</span>' : 'Win a campaign with tier ' + D.WAR_TRACK.length + ' on your track.') + '</small></div></div>';
        h += '<h3>Past campaigns <small>best tier ' + W.bestTier + '</small></h3>' + (W.history.length ? '<table class="tbl">' + W.history.slice().reverse().map(function (x) {
          return '<tr><td>' + esc(x.name) + '</td><td>' + facTag(x.winner) + ' won</td><td class="n">' + pct(x.mine, 0) + ' to ' + pct(x.theirs, 0) + '</td><td class="n">you: ' + fmt(x.points) + ' pts, tier ' + x.tier + '</td><td>' + (x.won ? '<span class="tag good">Won</span>' : '<span class="tag bad">Lost</span>') + '</td></tr>';
        }).join('') + '</table>' : '<p class="hint">None yet.</p>');
        return h;
      }
    };

    // ---- daily tasks ------------------------------------------------------------------------------
    RX.pages.daily = {
      sig: function (S) { return Math.floor(S.realm.wall / 60000) + JSON.stringify(A.dailyView(S).tasks); },
      render: function (S) {
        var dv = A.dailyView(S);
        var h = pageHead('Daily Tasks', null, DESC.daily);
        h += strip([stat('Streak', dv.streak + ' day' + (dv.streak === 1 ? '' : 's')), stat('Best streak', dv.best), stat('All three today', dv.allDone ? '<span class="tag good">Done</span>' : '+' + dv.streakBonus + ' tokens'), stat('New tasks in', dur(dv.resetsIn))]);
        h += '<div class="dailies">' + dv.tasks.map(function (T) {
          return '<div class="daily' + (T.done ? ' done' : '') + '"><div class="dh">' + ico(iconUrl('nav_daily'), 'Dt', 'sm navi') + '<b>' + esc(T.text) + '</b>' + (T.done ? '<span class="tag good">&#10003; Done</span>' : '') + '</div>' +
            bar('thin2 ' + (T.done ? 'good' : 'gold'), T.have, T.need, fmt(T.have) + ' / ' + fmt(T.need)) + '<div class="orw"><span class="qrl">Reward</span><span class="inl">' + coinIcon() + fmt(T.coins) + '</span>' + curAmt('gtoken', T.tokens) + '</div></div>';
        }).join('') + '</div><p class="hint">Finish all three for ' + dv.streakBonus + ' more guild tokens (one more each day of the streak, up to ' + C.dailyStreakMax + '). A day missed starts the streak again.</p>';
        return h;
      }
    };

    // ---- achievements ---------------------------------------------------------------------------
    function achRow(a, cat) {
      return '<div class="ach' + (a.done ? ' done' : '') + '" data-show="' + a.id + '">' + ico(iconUrl('ach_' + cat), H.initials(a.name), 'sm navi') + '<div class="an"><b>' + esc(a.name) + '</b><small>' + esc(a.text) + '</small>' +
        (a.titleName ? '<small class="att">Title: ' + esc(a.titleName) + '</small>' : '') + '</div>' +
        (a.done ? '<small class="ad">' + (a.wall ? dateOf(a.wall) : 'done') + '</small>' : bar('thin2 gold', a.have, a.need, fmt(a.have) + ' / ' + fmt(a.need))) + '<span class="apts">' + a.pts + '</span></div>';
    }
    RX.pages.achievements = {
      sig: function (S) { return Object.keys(S.ach).length + st8.achCat + Math.floor(S.realm.t / 60) + S.hero.lvl; },
      render: function (S) {
        var av = A.achView(S), cat = av.cats.filter(function (c) { return c.id === st8.achCat; })[0] || av.cats[0];
        var h = pageHead('Achievements', null, DESC.achievements);
        h += '<div class="achtop"><div class="tpbig"><b>' + fmt(av.points) + '</b><small>points</small></div><div class="tpinfo"><div>' + av.done + ' of ' + av.of + ' achievements \u00b7 ' + fmt(av.points) + ' of ' + fmt(av.total) + ' points</div>' + bar('thin2 gold', av.done, av.of, pct(av.done / av.of)) + '</div></div>';
        var recent = []; av.cats.forEach(function (c) { c.list.forEach(function (a) { if (a.done) recent.push({ a: a, c: c.id }); }); });
        recent.sort(function (x, y) { return (y.a.wall || 0) - (x.a.wall || 0) || (y.a.when || 0) - (x.a.when || 0); });
        if (recent.length) h += '<h3>Recently earned</h3><div class="achs">' + recent.slice(0, 4).map(function (r) { return achRow(r.a, r.c); }).join('') + '</div>';
        h += '<div class="achtabs">' + av.cats.map(function (c) {
          return '<button class="achtab' + (c.id === cat.id ? ' on' : '') + '" data-act="achcat" data-c="' + c.id + '">' + ico(iconUrl('ach_' + c.id), c.name.slice(0, 2), 'sm navi') + '<span>' + esc(c.name) + '</span><small>' + c.done + '/' + c.of + '</small></button>';
        }).join('') + '</div>';
        var list = cat.list.slice().sort(function (a, b) { return (a.done - b.done) || (b.have / b.need) - (a.have / a.need); });
        h += '<h3>' + esc(cat.name) + ' <small>' + cat.done + ' of ' + cat.of + ' \u00b7 ' + cat.points + ' points</small></h3><div class="achs">' + list.map(function (a) { return achRow(a, cat.id); }).join('') + '</div>';
        return h;
      }
    };

    // ---- titles ------------------------------------------------------------------------------------
    RX.pages.titles = {
      sig: function (S) { return S.title + S.titles.join() + JSON.stringify(S.realm.firsts) + S.hero.lvl; },
      render: function (S) {
        var tv = A.titlesView(S);
        var h = pageHead('Titles', null, DESC.titles);
        h += '<h3>Your titles <small>' + tv.titles.length + ' earned \u00b7 the one you pick shows under your name</small></h3>';
        h += tv.titles.length ? '<div class="titles"><button class="chip' + (!S.title ? ' on' : '') + '" data-act="title" data-id="">None</button>' + tv.titles.map(function (id) {
          var T = D.TITLES[id] || { name: id };
          return '<button class="chip' + (S.title === id ? ' on' : '') + '" data-act="title" data-id="' + id + '" data-show="' + id + '" title="' + esc(H.titleSource(T)) + '">' + esc(T.name) + ' <small>' + esc(H.titleSource(T)) + '</small></button>';
        }).join('') + '</div>' : '<p class="hint">None yet: finish a questline, earn an achievement with a title, or buy one at the Exchange.</p>';
        h += '<h3>Realm firsts <small>only one hero in the realm can hold each</small></h3><table class="tbl firsts"><tr class="th"><td>First hero to\u2026</td><td>Title</td><td>Held by</td></tr>' + tv.firsts.map(function (f) {
          var hd = f.holder, what = f.text.replace(/^First hero in the realm (to )?/, '').replace(/\.$/, '');
          return '<tr class="' + (f.you ? 'you' : f.open ? 'open' : '') + '" data-show="' + f.title + '"><td>' + esc(H.cap(what)) + '</td><td>' + ico(iconUrl('title_realm'), 'Ti', 'xs navi') + ' <b class="ttl">' + esc(f.name) + '</b></td><td>' +
            (hd ? (f.you ? '<b class="you">You</b>' : '<b class="rname">' + esc(hd.name) + '</b>') + ' <small>realm day ' + (Math.floor(hd.t / 86400) + 1) + '</small>' : '<span class="unc">unclaimed</span>' + (f.meets ? ' <small>(you meet it now)</small>' : '')) + '</td></tr>';
        }).join('') + '</table>';
        return h;
      }
    };

    // ---- the record book -------------------------------------------------------------------------
    function recVal(r) {
      var b = r.best; if (!b) return '<small>none yet</small>';
      return r.unit === 's' ? b.v.toFixed(1) + ' s' : fmt(b.v) + ' <small>' + esc(r.unit) + '</small>';
    }
    RX.pages.records = {
      sig: function (S) { return JSON.stringify(S.records.best) + S.records.timeline.length + Math.floor(S.clock / 10) + JSON.stringify(S.stats).length; },
      render: function (S) {
        var rv = A.recordView(S);
        var h = pageHead('Record Book', null, DESC.records);
        h += '<h3>Personal bests</h3><div class="recs">' + rv.records.map(function (r) {
          var b = r.best;
          return '<div class="rec' + (b ? ' got' : '') + '"><span class="rn">' + esc(r.name) + (r.live ? ' <small title="Counted in live play only">live</small>' : '') + '</span><b>' + recVal(r) + '</b><small>' + (b ? (b.what ? esc(b.what) + ' \u00b7 ' : '') + (b.wall ? dateOf(b.wall) : 'after ' + playTime(b.t) + ' of play') : '') + '</small></div>';
        }).join('') + '</div>';
        h += '<h3>Milestones <small>' + rv.timeline.length + ', newest first</small></h3>' + (rv.timeline.length ? '<div class="tline">' + rv.timeline.slice(0, 120).map(function (x) {
          return '<div class="tl"><span class="tdot ' + (KIND_DOT[x.kind] || '') + '"></span><span class="tdt">' + (x.wall ? dateOf(x.wall) : '') + '<small>' + playTime(x.t) + ' played</small></span><span class="ttx">' + esc(x.text) + '</span></div>';
        }).join('') + '</div>' : '<p class="hint">Your first kill will be the first line here.</p>');
        h += '<h3 class="big">Lifetime counts</h3>' + H.statsHtml(S);
        return h;
      }
    };

    // ---- item guide -----------------------------------------------------------------------------
    var GKEYS = null;
    function guideKeys() {
      if (GKEYS) return GKEYS;
      var mats = Object.keys(D.MATS).sort(function (a, b) { var ka = D.MATS[a].kind, kb = D.MATS[b].kind; return H.KIND_ORDER.indexOf(ka) - H.KIND_ORDER.indexOf(kb) || (D.MATS[a].tier || 0) - (D.MATS[b].tier || 0) || (a < b ? -1 : 1); });
      GKEYS = mats.map(function (k) { return { key: k, name: D.MATS[k].name, grp: H.groupOf(D.MATS[k].kind), tier: D.MATS[k].tier }; })
        .concat(Object.keys(D.BASES).map(function (b) { return { key: b, name: H.cap(D.BASES[b].fmt.replace('%', '').trim()), grp: 'gear', base: true }; }));
      return GKEYS;
    }
    var GD_GROUPS = [['all', 'All']].concat(H.BAG_GROUPS.map(function (g) { return [g[0], g[1]]; }), [['gear', 'Gear']]);
    function gIcon(k, size) { var m = /^([a-z]+?)(\d+)$/.exec(k); if (D.BASES[k]) return H.baseIcon(k, 1, size); if (!D.MATS[k] && m && D.BASES[m[1]]) return H.baseIcon(m[1], +m[2], size); return matIcon(k, size); }
    function link(act, attrs, text) { return '<a href="#" data-act="' + act + '" ' + attrs + '>' + text + '</a>'; }
    function zoneLink(z) { var Z = A.zoneById(z); return Z ? link('gzone', 'data-z="' + z + '"', esc(Z.name)) : esc(z); }
    function tradeLink(tr, tier, text) { return link('gtrade', 'data-t="' + tr + '" data-tier="' + (tier || '') + '"', text); }
    function more(list, n, fn) { return list.slice(0, n).map(fn).join('') + (list.length > n ? '<div class="gmore">and ' + (list.length - n) + ' more</div>' : ''); }
    function gSec(title, body) { return body ? '<div class="gsec"><div class="gst">' + title + '</div>' + body + '</div>' : ''; }
    function guideDetail(S, key) {
      var g = A.itemGuide(key); if (!g) return '<p class="hint">Pick an item.</p>';
      var F = g.from, U = g.uses, m = /^([a-z]+?)(\d+)$/.exec(key), base = D.BASES[key] ? key : !D.MATS[key] && m && D.BASES[m[1]] ? m[1] : null;
      var h = '<div class="mkh">' + gIcon(key, 'lg') + '<div><b>' + esc(g.name) + '</b><small>' + esc(H.cap(g.kind)) + (g.tier ? ' \u00b7 tier ' + g.tier : '') + (g.value ? ' \u00b7 merchant pays ' + money(g.value) : '') + (D.MATS[key] ? ' \u00b7 you have ' + fmt(S.bag[key] || 0) : '') + '</small></div></div>';
      if (g.text) h += '<p class="hint">' + esc(g.text) + '</p>';
      if (base) {
        var bt = m && !D.BASES[key] ? +m[2] : 0;
        h += '<div class="btabs">' + D.TIERS.map(function (T) { return '<button class="chip' + (T.t === bt ? ' on' : '') + '" data-act="gpick" data-k="' + base + T.t + '">' + T.t + '</button>'; }).join('') + '</div>';
      }
      var fr = '';
      fr += gSec('Dropped by', F.drops.length ? '<table class="tbl gt">' + more(F.drops, 14, function (d) {
        return '<tr><td>' + zoneLink(d.zone) + '</td><td>' + esc(H.capWords(d.foe)) + (d.kind !== 'normal' ? ' <small class="' + (d.kind === 'rare' ? 'rarec' : 'elc') + '">' + d.kind + '</small>' : '') + ' <small>lvl ' + d.lvl + '</small></td><td class="n">' + chance(d.chance) + (d.n > 1 ? ' x' + d.n : '') + '</td></tr>';
      }) + '</table>' : '');
      fr += gSec('Gathered', F.nodes.length ? F.nodes.map(function (n) { return '<div>' + tradeLink(n.trade, D.NODES[n.id] && D.NODES[n.id].tier, esc(D.TRADES[n.trade].name)) + ': ' + esc(n.name) + ' <small>level ' + n.lvl + (n.chance < 1 ? ', ' + chance(n.chance) + ' a gather' : '') + '</small></div>'; }).join('') : '');
      fr += gSec('Made by', F.recipes.length ? more(F.recipes, 8, function (r) {
        var R = D.RECIPES[r.id];
        return '<div>' + tradeLink(r.trade, R && R.tier, esc(D.TRADES[r.trade].name)) + ' ' + r.lvl + ': ' + esc(r.name) + ' <small>' + Object.keys(r.ins).map(function (k) { return r.ins[k] + ' ' + esc(matName(k)); }).join(', ') + '</small></div>';
      }) : '');
      if (F.gear) {
        var G = F.gear;
        fr += gSec('Drops as gear', '<div><small>A kill drops this slot: normal ' + chance(G.normal) + ', elite ' + chance(G.elite) + ', rare beast ' + chance(G.rare) + ' (foes of level ' + G.levels[0] + '\u2013' + G.levels[1] + '). ' + esc(G.note) + '.</small></div>' +
          '<div class="gz">' + G.zones.map(zoneLink).join(' \u00b7 ') + '</div>');
      }
      if (F.salvage) fr += gSec('Salvage', '<div><small>' + esc(F.salvage.text) + '.</small></div>');
      if (F.exchange.length) fr += gSec('Exchange', F.exchange.map(function (x) { return '<div>' + link('gopage', 'data-p="exchange"', esc(x.name)) + ' <small>' + fmt(x.cost) + ' ' + esc(matName(x.cur)).toLowerCase() + 's</small></div>'; }).join(''));
      if (F.crates) fr += gSec('Crates', '<div><small>War effort and Exchange crates can hold it.</small> ' + link('gopage', 'data-p="war"', 'War Effort') + '</div>');
      if (F.quests.length) fr += gSec('Quests', more(F.quests, 6, function (q) { return '<div>' + link('gquest', 'data-z="' + q.zone + '"', esc(q.title)) + ' <small>' + esc(H.zoneName(q.zone)) + '</small></div>'; }));
      if (F.orders) fr += gSec('Guild', '<div>' + link('gopage', 'data-p="orders"', 'Guild orders') + ' and ' + link('gopage', 'data-p="daily"', 'daily tasks') + '</div>');
      if (F.war) fr += gSec('War', '<div>' + link('gopage', 'data-p="war"', 'The war effort') + ' <small>for goods sent</small></div>');
      if (F.market && D.MATS[key] && !D.MARKET_EXCLUDE[key]) fr += gSec('Market', '<div>' + link('gmarket', 'data-k="' + key + '"', 'Buy it on the market') + ' <small>about ' + money(A.marketPrice(S, key)) + ' coins</small></div>');
      var us = '';
      if (U.use) {
        var u = U.use;
        us += gSec('Use', '<div><small>' + (u.kind === 'food' ? 'Food: heals ' + u.heal : u.kind === 'potion' ? 'Healing draught: heals ' + u.heal : u.kind === 'elixir' ? 'Elixir: +' + pct(u.v, 1) + ' ' + esc(u.stat) + ' for ' + Math.round(u.dur / 60) + ' min' :
          'Worn in the ' + esc((H.SLOT_NAME[u.slot] || u.slot).toLowerCase()) + ' slot' + (u.classes ? ' by ' + u.classes.map(function (c) { return D.CLASSES[c].name; }).join(', ') : ' by every class') + (u.fam ? ' (' + D.FAMILIES[u.fam].name + ')' : '')) + '</small></div>');
      }
      us += gSec('Used in', U.recipes.length ? more(U.recipes, 10, function (r) { var R = D.RECIPES[r.id]; return '<div>' + tradeLink(r.trade, R && R.tier, esc(D.TRADES[r.trade].name)) + ' ' + r.lvl + ': ' + esc(r.name) + ' <small>x' + r.n + '</small></div>'; }) : '');
      if (U.temper.length) us += gSec('Tempering', '<div><small>Gear slot ranks ' + U.temper[0].rank + (U.temper.length > 1 ? '\u2013' + U.temper[U.temper.length - 1].rank : '') + ' (' + U.temper.map(function (t) { return t.n; }).join(', ') + ' each)</small></div>');
      if (U.tools.length) us += gSec('Tool tempering', '<div><small>' + U.tools.slice(0, 6).map(function (t) { return esc(D.TOOLS[t.tool].name) + ' rank ' + t.rank + ' (' + t.n + ')'; }).join(', ') + (U.tools.length > 6 ? ', \u2026' : '') + '</small></div>');
      if (U.house.length) us += gSec('House', more(U.house, 6, function (x) { return '<div>' + link('gopage', 'data-p="house"', esc(x.name)) + ' level ' + x.level + ' <small>x' + x.n + '</small></div>'; }));
      if (U.orders) us += gSec('Guild orders', '<div>' + link('gopage', 'data-p="orders"', 'The Guild of Hands') + ' <small>asks for it now and then</small></div>');
      if (U.war.length) us += gSec('War effort', '<div>' + link('gopage', 'data-p="war"', U.war.map(function (w) { return esc(w.name); }).join(', ')) + ' <small>when the campaign wants it</small></div>');
      if (U.quests.length) us += gSec('Quests', more(U.quests, 6, function (q) { return '<div>' + link('gquest', 'data-z="' + q.zone + '"', esc(q.title)) + ' <small>hand over ' + q.n + '</small></div>'; }));
      if (U.exchange && U.exchange.length) us += gSec('Spent at the Exchange', more(U.exchange, 8, function (x) { return '<div>' + link('gopage', 'data-p="exchange"', esc(x.name)) + ' <small>' + x.cost + '</small></div>'; }));
      if (U.salvage) us += gSec('Salvage', '<div><small>Gives ' + esc(matName(U.salvage.mat + (U.salvage.tier || 1))) + (U.salvage.tier ? '' : ' (of its tier)') + '</small></div>');
      h += '<div class="gcols"><div><div class="gh">Where it comes from</div>' + (fr || '<small>Nowhere yet.</small>') + '</div><div><div class="gh">What it is for</div>' + (us || '<small>Nothing but the merchant.</small>') + '</div></div>';
      return h;
    }
    RX.pages.guide = {
      sig: function (S) { return JSON.stringify(st8.gd) + (st8.gd.key ? S.bag[st8.gd.key] || 0 : '') + S.hero.lvl; },
      render: function (S) {
        var g = st8.gd, q = (g.q || '').toLowerCase().trim(), all = guideKeys();
        var list = all.filter(function (x) { return (g.grp === 'all' || x.grp === g.grp) && (!q || x.name.toLowerCase().indexOf(q) >= 0 || x.key === q); });
        if (!g.key) g.key = (list[0] || all[0]).key;
        var h = pageHead('Item Guide', null, DESC.guide);
        h += '<div class="mkgrid"><div class="mklist"><div class="mkf"><input class="lin" data-in="gq" data-live="1" placeholder="Search every item" value="' + esc(g.q || '') + '"></div><div class="btabs">' +
          GD_GROUPS.map(function (x) { return '<button class="chip' + (g.grp === x[0] ? ' on' : '') + '" data-act="ggrp" data-g="' + x[0] + '">' + esc(x[1]) + '</button>'; }).join('') + '</div><div class="mkrows">';
        var sel = g.key.replace(/\d+$/, ''), selBase = D.BASES[sel] && !D.MATS[g.key] ? sel : null;
        list.slice(0, 150).forEach(function (x) {
          var on = x.key === g.key || (x.base && x.key === selBase);
          h += '<button class="mkr g' + (on ? ' on' : '') + '" data-act="gpick" data-k="' + x.key + '">' + gIcon(x.key, 'sm') + '<span class="nm">' + esc(x.name) + '</span><span class="n"><small>' + (x.base ? 'gear' : x.tier ? 'T' + x.tier : '') + '</small></span>' +
            (!x.base && S.bag[x.key] ? '<span class="n">' + fmt(S.bag[x.key]) + '</span>' : '<span></span>') + '</button>';
        });
        if (list.length > 150) h += '<p class="hint">' + (list.length - 150) + ' more: narrow the search.</p>';
        if (!list.length) h += '<p class="hint">Nothing matches.</p>';
        h += '</div></div><div class="mkdet card gdet">' + guideDetail(S, g.key) + '</div></div>';
        return h;
      }
    };

    // ---- leaderboards --------------------------------------------------------------------------
    RX.pages.leaderboards = {
      sig: function (S) { return st8.lb + Math.floor(S.realm.t / 300) + S.hero.lvl + JSON.stringify(S.trades) + Object.keys(S.ach).length + (S.stats.rares || 0); },
      render: function (S) {
        var lb = A.leaderboard(S, st8.lb) || A.leaderboard(S, 'level');
        var h = pageHead('Leaderboards', null, DESC.leaderboards);
        h += '<div class="btabs lbtabs">' + D.BOARDS.map(function (B) {
          return '<button class="chip' + (B.id === lb.board ? ' on' : '') + '" data-act="lbtab" data-b="' + B.id + '">' + (B.trade ? ico(iconUrl('nav_' + B.id), B.name.slice(0, 2), 'xs navi') + ' ' : '') + esc(B.name) + '</button>';
        }).join('') + '</div>';
        h += '<div class="lbhead"><b>' + esc(lb.name) + '</b><span>You are <b class="you">#' + lb.you.rank + '</b> of ' + lb.total + ' with ' + fmt(lb.you.value) + '</span></div>';
        var rows = lb.top.slice(), inTop = rows.some(function (r) { return r.you; });
        h += '<table class="tbl lb"><tr class="th"><td class="n">#</td><td>Hero</td><td>Faction</td><td class="n">' + esc(lb.name) + '</td></tr>' + rows.map(function (r) {
          return '<tr class="' + (r.you ? 'you' : '') + (r.rank <= 3 ? ' top' + r.rank : '') + '"><td class="n"><b>' + r.rank + '</b></td><td><b class="' + (r.you ? 'you' : 'rname') + '">' + esc(r.name) + (r.you ? ' (you)' : '') + '</b> <small>' + heroWho(r) + '</small></td><td>' + facTag(r.faction) + '</td><td class="n"><b>' + fmt(r.value) + '</b></td></tr>';
        }).join('') + (inTop ? '' : '<tr class="gap"><td colspan="4">\u2026</td></tr><tr class="you"><td class="n"><b>' + lb.you.rank + '</b></td><td><b class="you">' + esc(S.name) + ' (you)</b> <small>' + heroWho(S) + '</small></td><td>' + facTag(S.faction) + '</td><td class="n"><b>' + fmt(lb.you.value) + '</b></td></tr>') + '</table>';
        return h;
      }
    };

    // ---- nav ----------------------------------------------------------------------------------------
    RX.navLevel = function (S, id) {
      var R = S.realm;
      switch (id) {
        case 'realm': return { lvl: '' + A.heroesActive(S).count, small: true, title: 'Heroes active' };
        case 'market': var mo = R.market.listings.length + R.market.buys.length + R.market.gear.length; return mo ? { lvl: mo + ' open', small: true } : null;
        case 'orders':
          var ready = R.orders.board.filter(function (o) { return (S.bag[o.key] || 0) >= o.n - o.filled; }).length;
          return { lvl: ready ? ready + ' ready' : R.orders.board.length + '', small: true, bang: ready > 0, bangText: 'An order you can fill' };
        case 'exchange': return { lvl: fmt(S.bag.gtoken || 0), small: true, title: 'Guild tokens' };
        case 'war': var W = R.war.cur; return W ? { lvl: dur(W.end - R.t), small: true, bang: !W.points, bangText: 'A war effort is on' } : null;
        case 'daily': var dv = A.dailyView(S), dn = dv.tasks.filter(function (t) { return t.done; }).length; return { lvl: dn + '/' + dv.tasks.length, small: true, bang: dn < dv.tasks.length, bangText: 'Daily tasks open' };
        case 'achievements': return { lvl: fmt(A.achPoints(S)), small: true, title: 'Achievement points' };
        case 'titles': return { lvl: S.titles.length + '', small: true };
        case 'leaderboards': var lb = A.leaderboard(S, 'level'); return { lvl: '#' + lb.you.rank, small: true, title: 'Your hero level rank' };
      }
      return null;
    };
    RX.navSig = function (S) {
      var R = S.realm, W = R.war.cur;
      return Math.floor(R.t / 600) + '|' + (S.bag.gtoken || 0) + '|' + JSON.stringify(R.orders.board.map(function (o) { return o.filled; })) + Object.keys(S.ach).length + S.titles.length + JSON.stringify(R.daily.tasks.map(function (t) { return t.done; })) +
        (W ? W.points : '-') + R.market.listings.length + R.market.buys.length + R.market.gear.length + Math.floor(R.wall / 600000);
    };

    // ---- the 3D places (realm3d.js) ---------------------------------------------------------------------
    // which place a page shows and where it looks; the page ui.js draws itself (collection) asks RX.placeOf too
    var SPOT_OF = { use: 'food', fish: 'food', metal: 'metal', wood: 'wood', plant: 'plant', hide: 'hide', gem: 'goods', goods: 'goods' };
    function stallOf(k) { return D.MATS[k] ? SPOT_OF[H.groupOf(D.MATS[k].kind)] || 'goods' : null; }
    var PLACE = {
      market: function () { return { id: 'market', focus: st8.mk.tab === 'quick' ? 'goods' : st8.spot.market || 'street' }; },
      orders: function (S) { var on = st8.ordHover || st8.ordPin, id = on && S.realm.orders.board.some(function (o) { return '' + o.id === '' + on; }) ? on : null; return { id: 'guild', focus: id ? 'o' + id : 'board' }; }, exchange: function () { return { id: 'guild', focus: 'counter' }; }, daily: function () { return { id: 'guild', focus: 'daily' }; },
      war: function (S) { return { id: 'warcamp', focus: st8.spot.warcamp || 'camp' }; },
      realm: function () { return { id: 'hall', focus: 'plinths' }; }, leaderboards: function () { return { id: 'hall', focus: 'plinths' }; }, achievements: function () { return { id: 'hall', focus: 'medals' }; },
      titles: function () { return { id: 'hall', focus: 'firsts' }; }, collection: function () { return { id: 'hall', focus: 'finds' }; }, records: function () { return { id: 'hall', focus: 'lectern' }; }, guide: function () { return { id: 'hall', focus: 'lectern' }; }
    };
    RX.placeOf = function (p) { return PLACE[p] || null; };
    IDS.forEach(function (p) { if (RX.pages[p] && PLACE[p]) RX.pages[p].place = function (S) { return S.realm ? PLACE[p](S) : null; }; });
    // the rivals about now, no two of one class (they share a body) and none of the hero's own
    function folk(S, skip, n) {
      var seen = {}; seen[S.people] = 1;
      return A.rivalsView(S).filter(function (r) { return r.online; }).filter(function (r) { if (seen[r.people]) return false; seen[r.people] = 1; return true; }).slice(skip, skip + n).map(who);
    }
    function who(r) { return { name: r.name, people: r.people, cls: r.cls, lvl: r.lvl }; }
    var kindOf = function (k) { return k.replace(/\d+$/, ''); };
    function boardOf() { return st8.page === 'leaderboards' ? st8.lb : 'level'; }

    // ---- the hall's showpieces (showcase3d.js): the things of Collection, Titles and Achievements one at a time, and their words on the banner
    // RX.show(S) -> { page, kind, list, i, n, item } | null: the open page's list in its own order and what is shown (st8.show[page]: picked; else the
    // newest). Each entry: { id, piece (what showcase3d puts up), cap(): { top, name, tag, lines, bar } }
    var showAt = 0, showKey = '', shown = null;
    var LIST = {
      collection: function (S) {
        var col = S.collection || {}, all = Object.keys(D.COLLECTIBLES), got = all.filter(function (k) { return col[k]; }).length, L = [], best = null;
        D.ZONES.forEach(function (Z) {
          [Z.trophy].concat(Z.rares.map(function (r) { return r.trophy; }), [Z.mount]).forEach(function (k) {
            var Co = D.COLLECTIBLES[k], c = col[k], e = { id: k, piece: { k: k, kind: 'find', id: k, mount: Co.kind === 'mount', got: !!c } };
            e.cap = function () { return { top: got + ' of ' + all.length + ' found', name: c ? Co.name : 'Not found yet', tag: H.cap(Co.kind), lines: c ? [H.foundIn(k), 'Found at ' + H.fmtTime(c.t) + ' of play' + (c.n > 1 ? ' \u00b7 you have ' + c.n : '')] : [Z.name, H.foundFrom(k)] }; };
            if (c && (!best || c.t >= col[best.id].t)) best = e; L.push(e);
          });
        });
        return { kind: 'finds', list: L, first: best };
      },
      titles: function (S) {
        var tv = A.titlesView(S), rv = {}, L, own, best; A.rivalsView(S).forEach(function (r) { rv[r.name] = r; }); var held = tv.firsts.filter(function (f) { return f.holder; }).length;
        var top = held + ' of ' + tv.firsts.length + ' realm firsts claimed \u00b7 ' + tv.titles.length + ' titles yours', mine = tv.firsts.map(function (f) { return f.title; });
        L = tv.firsts.map(function (f) {
          var h = f.holder;
          return { id: f.title, piece: { k: f.id, kind: 'shield', id: f.id, held: !!h, faction: !h ? null : f.you ? S.faction : rv[h.name] ? rv[h.name].faction : null },
            cap: function () { return { top: top, name: f.name, tag: tv.title === f.title && f.you ? 'Shown' : 'Realm first', on: tv.title === f.title && f.you, lines: [f.text, h ? 'Held by ' + (f.you ? 'you' : h.name) + ' since realm day ' + (Math.floor(h.t / 86400) + 1) : 'Unclaimed' + (f.meets ? ': you meet it now' : '')] }; } };
        });
        own = tv.titles.filter(function (id) { return mine.indexOf(id) < 0 && D.TITLES[id]; }).map(function (id) {
          var T = D.TITLES[id], q = T.zone ? D.QUESTLINES[T.zone] : null, a = !T.zone && T.from === 'achievement' ? D.ACHIEVEMENTS.filter(function (x) { return x.title === id; })[0] : null, g = a && S.ach[a.id];
          return { id: id, piece: { k: 't:' + id, kind: 'banner', faction: S.faction, cat: a ? a.cat : T.zone ? 'quests' : 'wealth' },
            cap: function () { return { top: top, name: T.name, tag: tv.title === id ? 'Shown' : 'Yours', on: tv.title === id, lines: [T.zone ? 'Questline of ' + H.zoneName(T.zone) + (q && q.name ? ': ' + q.name : '') : a ? 'Achievement: ' + a.name + (a.name === a.text ? '' : ' \u00b7 ' + a.text) : H.titleSource(T), (g && g.wall ? 'Earned ' + dateOf(g.wall) + ' \u00b7 ' : '') + (tv.title === id ? 'Stands under your name' : 'Pick it below to show it under your name')] }; } };
        });
        L = L.concat(own); best = L.filter(function (e) { return tv.title && e.id === tv.title; })[0] || own[own.length - 1] || L.filter(function (e) { return e.piece.held; })[0];
        return { kind: 'firsts', list: L, first: best };
      },
      achievements: function (S) {
        var av = A.achView(S), L = [], best = null, near = null, top = fmt(av.points) + ' of ' + fmt(av.total) + ' points \u00b7 ' + av.done + ' of ' + av.of + ' earned';
        av.cats.forEach(function (c) {
          c.list.forEach(function (a) {
            var e = { id: a.id, cat: c.id, w: a.done ? [a.wall || 0, a.when || 0] : null, near: a.need ? a.have / a.need : 0, piece: { k: a.id, kind: 'medal', cat: c.id, metal: !a.done ? 'iron' : a.pts >= 50 ? 'gold' : a.pts >= 25 ? 'silver' : 'bronze' } };
            e.cap = function () { return { top: top, name: a.name, tag: '+' + a.pts + ' points', on: a.done, lines: [a.text + (a.titleName ? ' \u00b7 Title: ' + a.titleName : ''), a.done ? 'Earned' + (a.wall ? ' ' + dateOf(a.wall) : '') : null], bar: a.done ? null : [a.have, a.need] }; };
            if (a.done && (!best || e.w[0] > best.w[0] || e.w[0] === best.w[0] && e.w[1] >= best.w[1])) best = e; if (!a.done && (!near || e.near > near.near)) near = e; L.push(e);
          });
        });
        return { kind: 'medals', list: L, first: best || near };
      }
    };
    RX.show = function (S) {
      var p = st8.page, f = LIST[p]; if (!f || !S || !S.realm) return null; var now = performance.now(), k = p + '|' + st8.show[p] + '|' + S.title;
      if (shown && k === showKey && now - showAt < 400) return shown; showKey = k; showAt = now;
      var q = f(S), at = q.list.filter(function (e) { return e.id === st8.show[p]; })[0] || q.first || q.list[0]; q.page = p; q.item = at; q.i = q.list.indexOf(at); q.n = q.list.length; return (shown = q);
    };
    // bring one up: a row of the page, a step of the arrows (hover: the page itself stays as it is)
    RX.showUp = function (id, hover) {
      var S = game.state, q = RX.show(S); if (!q) return; var e = q.list.filter(function (x) { return x.id === id; })[0]; if (!e) return;
      st8.show[q.page] = id; st8.showAt = performance.now(); st8.placeOff = null; H.ui.placeDirty = true; if (e.cat && !hover) st8.achCat = e.cat;
    };
    RX.showStep = function (d) { var q = RX.show(game.state); if (q) RX.showUp(q.list[(q.i + d + q.n) % q.n].id); };
    // a category's tab: its last earned, else its first
    function showCat(c) { var q = RX.show(game.state), b = null; if (!q) return; q.list.forEach(function (e) { if (e.cat === c && (!b || e.w && (!b.w || e.w[0] > b.w[0] || e.w[0] === b.w[0] && e.w[1] >= b.w[1]))) b = e; }); if (b) RX.showUp(b.id); }
    // the words on the banner: the shown piece's, or (Leaderboards, Realm) the three on the plinths, whose plates are too small to read
    RX.caption = function (S) {
      var q = RX.show(S); if (q) return q.item.cap(); if (!S.realm || st8.page !== 'leaderboards' && st8.page !== 'realm') return null;
      var lb = A.leaderboard(S, boardOf()), t = lb.top.slice(0, 3).map(function (r) { return r.rank + '. ' + r.name + ' \u00b7 ' + fmt(r.value); });
      return { top: lb.name, name: t[0] || '', lines: t.slice(1), tag: lb.you ? 'You: rank ' + lb.you.rank : '' };
    };
    RX.placeData = function (id, S) {
      if (!S.realm) return null;
      if (id === 'market') {
        var key = st8.page === 'market' && st8.mk.tab !== 'quick' ? st8.mk.key : null, dv = key ? A.marketView(S, key) : null, it = null;
        if (dv) { var p0 = A.marketPrice(S, key, Math.max(0, S.realm.t - 86400)), ch = p0 ? Math.round((dv.price / p0 - 1) * 1000) / 10 : 0; it = { key: key, name: dv.name, group: H.groupOf(D.MATS[key].kind), price: money(dv.price), change: ch, word: (ch > 0 ? '+' : '') + ch.toFixed(1) + '% in 24 h' }; }
        return { item: it, shoppers: folk(S, 0, 3) };
      }
      if (id === 'guild') {
        var ov = A.orderView(S), dv2 = A.dailyView(S), tk = ov.tokens;
        return { orders: ov.board.map(function (o) { return { id: o.id, kind: kindOf(o.key), name: o.name || matName(o.key), n: o.n, filled: o.filled, ready: o.have >= o.left, diff: DIFF[o.diff] ? DIFF[o.diff].name + ' order' : '', pay: fmt(o.coins) + ' coins', pay2: o.tokens + ' guild tokens' }; }),
          daily: dv2.tasks.map(function (t) { return { text: t.text, done: t.done }; }), tokens: tk, tokensText: fmt(tk) + ' guild tokens', visitors: folk(S, 3, 2) };
      }
      if (id === 'warcamp') {
        var W = A.warView(S), foe = D.FACTION_IDS.filter(function (f) { return f !== S.faction; })[0], mate = A.rivalsView(S).filter(function (r) { return r.faction === S.faction && r.people !== S.people; }).sort(function (a, b) { return b.online - a.online || b.lvl - a.lvl; })[0], words = {};
        [S.faction, foe].forEach(function (f) { words[f] = faction(f).replace(/^The /, '') + (W.active ? ' ' + pct(W.progress[f]) : ''); });
        return { faction: S.faction, active: W.active, name: W.name || null, words: words, mountName: W.mount ? W.mount.name : '', mounts: D.FACTION_IDS.filter(function (f) { return D.REALM_MOUNTS[f] && W.mounts.indexOf(D.REALM_MOUNTS[f].id) >= 0; }),
          progress: W.active ? { hearth: Math.round(W.progress.hearth * 100) / 100, thorn: Math.round(W.progress.thorn * 100) / 100 } : null, mate: mate ? who(mate) : null,
          cats: W.active ? W.cats.map(function (c) { return { id: c.id, name: c.name, kind: c.kinds[0], pct: Math.round(c.pct[S.faction]) }; }) : [] };
      }
      if (id === 'hall') {
        var bd = boardOf(), lb = A.leaderboard(S, bd), rv = {}, sh = RX.show(S);
        A.rivalsView(S).forEach(function (r) { rv[r.name] = r; });
        var gear = {};
        D.SLOTS.forEach(function (s) { var i = S.gear[s]; if (i) gear[s] = { tier: i.tier, rar: i.rar, base: i.base, fam: i.fam || (D.BASES[i.base] && D.BASES[i.base].fam) || null }; });
        return { board: bd, boardName: lb.name, top: lb.top.slice(0, 3).map(function (r) { return { rank: r.rank, name: r.name, people: r.people, cls: r.cls, value: r.value, you: r.you, lvl: r.you ? S.hero.lvl : rv[r.name] ? rv[r.name].lvl : 1, gear: r.you ? gear : null }; }),
          show: sh ? { kind: sh.kind, at: sh.item.id, i: sh.i, n: sh.n, win: [-2, -1, 0, 1, 2].map(function (d) { return sh.list[(sh.i + d + sh.n * 2) % sh.n].piece; }) } : null };
      }
      return null;
    };

    // ---- clicks ------------------------------------------------------------------------------------
    function val(sel) { var n = H.el.page.querySelector(sel); return n ? n.value : null; }
    function clearMk() { ['mkn', 'mklp', 'mkln', 'mkbp', 'mkbn'].forEach(function (k) { delete st8.inp[k]; }); }
    RX.click = function (a, b, ev) {
      var res = null, k = b.getAttribute('data-k');
      switch (a) {
        // realm
        case 'rvsort': ev.preventDefault(); st8.rvSort = b.getAttribute('data-s'); break;
        // market (the 3D place looks at the stall of the item or the group picked)
        case 'mkpick': st8.mk.key = k; st8.spot.market = stallOf(k); clearMk(); break;
        case 'mkgrp': st8.mk.grp = b.getAttribute('data-g'); st8.spot.market = st8.mk.grp === 'all' ? null : SPOT_OF[st8.mk.grp]; break;
        case 'mktab': st8.mk.tab = b.getAttribute('data-t'); st8.bulk = null; H.el.page.scrollTop = 0; break;
        case 'mkhave': st8.mk.have = !st8.mk.have; break;
        case 'mksell': case 'mksellall':
          var sn = a === 'mksellall' ? null : Math.max(1, Math.floor(+val('[data-in="mkn"]') || 1));
          res = act(function (S) { return A.marketSell(S, k, sn); });
          if (res && res.ok) H.toast('Sold ' + fmt(res.n) + ' ' + matName(k) + ' for ' + fmt(res.coins) + ' coins (fee ' + fmt(res.fee) + ').');
          break;
        case 'mkbuy':
          var bn = Math.max(1, Math.floor(+val('[data-in="mkn"]') || 1));
          res = act(function (S) { return A.marketBuy(S, k, bn); });
          if (res && res.ok) H.toast('Bought ' + fmt(res.n) + ' ' + matName(k) + ' for ' + fmt(res.cost) + ' coins.');
          break;
        case 'mklist':
          var ln = Math.floor(+val('[data-in="mkln"]') || 0), lp = +val('[data-in="mklp"]') || 0;
          res = act(function (S) { return A.marketList(S, k, ln, lp); });
          if (res && res.ok) { H.toast('Listed ' + fmt(ln) + ' ' + matName(k) + ' at ' + money(lp) + ' each.'); delete st8.inp.mkln; }
          break;
        case 'mkorder':
          var on = Math.floor(+val('[data-in="mkbn"]') || 0), op = +val('[data-in="mkbp"]') || 0;
          res = act(function (S) { return A.marketOrder(S, k, on, op); });
          if (res && res.ok) H.toast('Buy order: ' + fmt(on) + ' ' + matName(k) + ' at ' + money(op) + ' each (' + fmt(Math.ceil(on * op)) + ' coins held).');
          break;
        case 'mkcancel': var cid = +b.getAttribute('data-id'); res = act(function (S) { return A.marketCancel(S, cid); }); if (res && res.ok) H.toast(res.refund != null ? 'Order cancelled: ' + fmt(res.refund) + ' coins back.' : res.back != null ? 'Listing taken down: ' + fmt(res.back) + ' back in the bag.' : 'Taken back into the bag.'); break;
        case 'mkbuygear': var gi = +b.getAttribute('data-i'); res = act(function (S) { return A.marketBuyGear(S, gi); }); if (res && res.ok) H.toast('Bought ' + res.item.name + '.'); break;
        case 'mklistgear':
          var gid = +b.getAttribute('data-id'), gp = Math.round(+val('[data-in="gp' + gid + '"]') || 0);
          res = act(function (S) { return A.marketListGear(S, gid, gp); });
          if (res && res.ok) { H.toast(res.sellAt != null ? 'Listed: a buyer should come in about ' + dur(res.sellAt - game.state.realm.t) + '.' : 'Listed, but at that price no buyer will come (fair: ' + fmt(res.fair) + ').'); st8.mk.hl = null; }
          break;
        case 'mkgear': H.closePop(); st8.mk.tab = 'trade'; st8.mk.hl = +b.getAttribute('data-id'); navTo('market'); break;
        case 'mkof': H.closePop(); st8.mk.tab = 'trade'; st8.mk.key = k; st8.mk.q = ''; st8.mk.grp = 'all'; st8.mk.have = false; clearMk(); navTo('market'); break;
        // orders (a card: the 3D board looks at its sheet, again: at the whole board; so does the mouse over it)
        case 'achcat': st8.achCat = b.getAttribute('data-c'); showCat(st8.achCat); break;
        case 'osheet': var os = b.getAttribute('data-id'); st8.ordPin = '' + st8.ordPin === os ? null : os; st8.ordHover = null; break;
        case 'ofill':
          var oid = +b.getAttribute('data-id');
          res = act(function (S) { return A.fillOrder(S, oid); });
          if (res && res.ok) H.toast(res.done ? 'Order filled: +' + fmt(res.coins) + ' coins, +' + res.tokens + ' guild tokens, +' + res.standing + ' standing.' : 'Delivered ' + fmt(res.given) + ': the order waits for the rest.');
          break;
        // exchange
        case 'xbuy':
          var xid = b.getAttribute('data-id'), X = D.EXCHANGE.filter(function (e) { return e.id === xid; })[0];
          res = act(function (S) { return A.exchangeBuy(S, xid); });
          if (res && res.ok) {
            if (res.crate) RX.crateModal(X.name + ' opened', [res.crate]);
            else H.toast('Bought ' + X.name + (res.title ? ': title "' + titleName(res.title) + '" earned' : res.bag ? ': bag ' + res.bag + ' slots' : res.offlineCap ? ': time away ' + Math.round(res.offlineCap / 3600) + ' h' : '') + '.');
          }
          break;
        // war (a category: the 3D camp looks at its heap, again: at the whole camp)
        case 'wcat': st8.spot.warcamp = st8.spot.warcamp === 'heap' + b.getAttribute('data-i') ? null : 'heap' + b.getAttribute('data-i'); break;
        case 'wsend':
          var wn = b.getAttribute('data-n') ? +b.getAttribute('data-n') : null;
          res = act(function (S) { return A.warTurnIn(S, k, wn); });
          if (res && res.ok) {
            H.toast('Sent ' + fmt(res.n) + ' ' + matName(k) + ': +' + fmt(res.points) + ' points' + (res.bonds ? ', +' + res.bonds + ' warbonds' : '') + '.');
            if (res.crates.length) RX.crateModal('War effort: tier ' + res.tier, res.crates);
          }
          break;
        // achievements, boards
        case 'lbtab': st8.lb = b.getAttribute('data-b'); break;
        // guide
        case 'guideof': ev.preventDefault(); H.closePop(); st8.gd.key = k; st8.gd.q = ''; st8.gd.grp = 'all'; navTo('guide'); break;
        case 'gpick': st8.gd.key = k; break;
        case 'ggrp': st8.gd.grp = b.getAttribute('data-g'); break;
        case 'gzone': ev.preventDefault(); var Z = A.zoneById(b.getAttribute('data-z')); if (Z) { st8.band = Z.band; st8.zone = Z.id; navTo('combat'); } break;
        case 'gquest': ev.preventDefault(); var Zq = A.zoneById(b.getAttribute('data-z')); if (Zq) { st8.qband = Zq.band; navTo('quests'); } break;
        case 'gtrade': ev.preventDefault(); var tr = b.getAttribute('data-t'), tt = +b.getAttribute('data-tier'); if (tt) st8.tier[tr] = tt; navTo(tr); break;
        case 'gmarket': ev.preventDefault(); st8.mk.tab = 'trade'; st8.mk.key = k; st8.mk.q = ''; st8.mk.grp = 'all'; st8.mk.have = false; clearMk(); navTo('market'); break;
        default: return undefined;
      }
      return { res: res };
    };
    var ordT = 0;
    document.addEventListener('mouseover', function (e) {
      if (st8.page !== 'orders') { st8.ordHover = null; return; } var c = e.target && e.target.closest ? e.target.closest('#page .ord') : null, id = c ? c.getAttribute('data-oid') : null;
      clearTimeout(ordT); ordT = setTimeout(function () { st8.ordHover = id; }, id ? 180 : 450);   // (not at every card the mouse crosses)
    });
    // typing: the value is kept (re-renders keep it); search boxes re-filter; the market's quote follows the amount
    RX.input = function (ev) {
      var t = ev.target, k = t.getAttribute && t.getAttribute('data-in'); if (!k) return false;
      st8.inp[k] = t.value;
      if (k === 'mkq') { st8.mk.q = t.value; return true; }
      if (k === 'gq') { st8.gd.q = t.value; st8.gd.key = null; return true; }
      if (k === 'mkn') { var S = game.state, pv = H.el.page.querySelector('.mkprev'), dv = S && st8.mk.key ? A.marketView(S, st8.mk.key) : null; if (pv && dv) pv.innerHTML = quoteText(S, dv); }
      return false;
    };

    // ---- events: toasts and nav marks ---------------------------------------------------------------
    RX.events = function (list, marks, page) {
      var achs = [];
      list.forEach(function (e) {
        switch (e.type) {
          case 'achievement': achs.push(e); if (page !== 'achievements') marks.achievements = 1; break;
          case 'realmFirst':
            if (e.you) { H.toast('<b>Realm first!</b>' + esc(e.name) + '<small>You are the first hero in the realm: the title is yours</small>', 'quest line', true); if (page !== 'titles') marks.titles = 1; }
            else H.toast('<b>Realm first claimed</b>' + esc(e.who) + '<small>now holds ' + esc(e.name) + '</small>', 'quest', true);
            break;
          case 'warStart': H.toast('<b>War effort</b>' + esc(e.name) + '<small>Both factions gather goods: see War Effort</small>', 'quest', true); if (page !== 'war') marks.war = 1; break;
          case 'warEnd': H.toast('<b>' + (e.won ? 'Victory' : 'Defeat') + '</b>' + esc(e.name) + ' is over<small>' + esc(faction(e.faction)) + ' carries the day' + (e.mount ? ' \u00b7 mount earned' : '') + '</small>', 'quest' + (e.won ? ' line' : ''), true); break;
          case 'warTier': H.toast('War effort tier ' + e.tier + ': ' + (e.crate ? e.crate.name : 'crate') + ' opened.'); break;
          case 'dailyDone': H.toast('<b>Daily task done</b>' + esc(e.text) + '<small>+' + fmt(e.coins) + ' coins \u00b7 +' + e.tokens + ' guild tokens</small>', 'quest', true); break;
          case 'dailyAll': H.toast('<b>All daily tasks done</b>Streak ' + e.streak + '<small>+' + e.tokens + ' guild tokens</small>', 'quest line', true); break;
          case 'standing': H.toast('<b>Guild standing</b>' + esc(e.name) + '<small>level ' + e.level + '</small>', 'quest', true); break;
          case 'marketGearSold': H.toast('Market: ' + e.item + ' sold for ' + fmt(e.coins) + ' coins.'); if (page !== 'market') marks.market = 1; break;
          case 'marketSale': if (!e.left && page !== 'market') marks.market = 1; break;
        }
      });
      if (achs.length === 1) { var a = achs[0]; H.toast('<b>Achievement</b>' + esc(a.name) + '<small>+' + a.pts + ' points' + (a.titleName ? ' \u00b7 title: ' + esc(a.titleName) : '') + '</small>', 'quest ach', true); }
      else if (achs.length > 1) {
        var pts = achs.reduce(function (s, x) { return s + x.pts; }, 0);
        H.toast('<b>' + achs.length + ' achievements</b>' + esc(achs.slice(0, 3).map(function (x) { return x.name; }).join(', ') + (achs.length > 3 ? ', \u2026' : '')) + '<small>+' + pts + ' points</small>', 'quest ach', true);
      }
    };
    return RX;
  }

  window.AFKRealmUI = { create: create };
})();
