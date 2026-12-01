// Token Radar dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and renders
// the ranked board, a filterable table, a per-protocol detail view with the model's own inputs and
// the protocol's farm plan, and the Live token view. No network: every byte it shows is in data.js.
//
// The model, radar-2, in one function: the page recomputes a row from the snapshot figures and
// checks the number board.json carries, so the page's code and the board's data are visibly the
// same arithmetic. The farm plan is the same derivation main.ts writes to board.json: category,
// chains, TVL and age decide the action, the capital, the hold and every cost and time.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var MODEL = DATA.model;
  var rows = DATA.rows || [];
  var live = DATA.live || [];
  var watchSet = {};
  (DATA.watchlist || []).forEach(function (s) { watchSet[s] = true; });
  var app = document.getElementById('rows');
  var state = { q: '', category: 'all', chain: 'all', sort: 'implied', tab: 'pre', watchonly: false, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }

  // --- the model, radar-2, recomputed in the page ---
  function effectiveGrowth(change) {
    var raw = (typeof change === 'number' && isFinite(change)) ? change : 0;
    var clamped = Math.min(MODEL.growth_cap, Math.max(MODEL.growth_floor, raw));
    if (clamped > MODEL.spike_threshold) return MODEL.spike_threshold + (clamped - MODEL.spike_threshold) * MODEL.spike_discount;
    return clamped;
  }
  function impliedOf(row) {
    var growth = effectiveGrowth(row.change_7d);
    var growthMult = 1 + (growth / 100) * MODEL.growth_weight;
    var age = (row.age_days === null || row.age_days === undefined) ? MODEL.unknown_age_days : row.age_days;
    var maturity = MODEL.maturity_floor + (Math.min(Math.max(age, 0), MODEL.maturity_days) / MODEL.maturity_days) * MODEL.maturity_range;
    var chainMult = 1 + Math.min((row.chains || []).length, MODEL.chain_cap) * MODEL.chain_step;
    return {
      implied: Math.max(1, Math.round(row.tvl_usd * MODEL.base_multiple * growthMult * maturity * chainMult)),
      growth: growth, growthMult: growthMult, maturity: maturity, chainMult: chainMult, age: age
    };
  }

  // --- the farm plan, derived the same way main.ts derives it ---
  function chainOf(p) { return (p.chains && p.chains.length > 0) ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function gasFor(chain) { return chain === 'Ethereum' ? 'about $12 of gas' : 'about $2 of gas'; }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('amm') >= 0 || c.indexOf('liquidity') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('yield aggregator') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Deposit $' + capital + ' into ' + name + "'s main strategy on " + chain + ' and keep the shares.';
    if (c.indexOf('yield') >= 0) return 'Deposit $' + capital + ' into ' + name + "'s main yield vault on " + chain + ' and keep the shares.';
    if (c.indexOf('bridge') >= 0 || c.indexOf('cross chain') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('restak') >= 0 || c.indexOf('liquid staking') >= 0 || c.indexOf('staking') >= 0) return 'Stake $' + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('risk') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return 'Mint $' + capital + " of the protocol's yield asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    if (c.indexOf('basis') >= 0) return 'Deposit $' + capital + ' into ' + name + "'s basis vault on " + chain + ' and hold the position.';
    if (c.indexOf('payment') >= 0) return 'Load $' + capital + ' into ' + name + ' on ' + chain + ' and make one payment through it.';
    if (c.indexOf('governance') >= 0) return 'Deposit $' + capital + ' into ' + name + ' on ' + chain + ' and vote in one governance round.';
    if (c.indexOf('chain') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' and use its apps through ' + name + '.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function weeklyFor(p) {
    var c = (p.category || '').toLowerCase();
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Make one qualifying action each week, such as a deposit, a borrow or a repayment.';
    if (c.indexOf('dex') >= 0 || c.indexOf('amm') >= 0 || c.indexOf('liquidity') >= 0) return 'Make one qualifying action each week, such as a swap, adding liquidity or collecting fees.';
    if (c.indexOf('bridge') >= 0 || c.indexOf('cross chain') >= 0) return 'Make one qualifying action each week, such as a bridge, a swap or a deposit on the other side.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0) return 'Make one qualifying action each week, such as a trade, a hedge or a margin top-up.';
    if (c.indexOf('prediction') >= 0) return 'Make one qualifying action each week, such as a market position or a settlement claim.';
    if (c.indexOf('governance') >= 0) return 'Make one qualifying action each week, such as a vote or a proposal comment.';
    return 'Make one qualifying action each week, such as a deposit, a swap or a vote.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var gas = gasFor(chain);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and ' + gas, time: '15 minutes to set up' },
      { text: weeklyFor(p), cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  // The page checks itself: every row's board plan must equal the plan this derivation writes.
  var planChecked = 0, planMatched = 0;
  rows.forEach(function (r) {
    planChecked++;
    var gen = farmSteps(r);
    var board = r.farm_steps || [];
    if (gen.length === board.length && gen.every(function (s, i) { return s === board[i]; })) planMatched++;
  });

  // --- small helpers ---
  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }
  function pctCell(n) {
    var td = el('td', { class: 'num' });
    if (n === null || n === undefined) { td.textContent = 'n/a'; return td; }
    var s = el('span', { class: n > 0 ? 'up' : (n < 0 ? 'down' : ''), text: fmtPct(n) });
    td.appendChild(s);
    return td;
  }

  // --- header stats ---
  document.getElementById('asof').textContent = DATA.as_of;
  document.getElementById('source').textContent = DATA.source;
  document.getElementById('floor').textContent = fmtUsd(DATA.floor_usd);
  var totalTvl = rows.reduce(function (a, r) { return a + r.tvl_usd; }, 0);
  var topImplied = rows.length ? rows[0].implied_value_usd : 0;
  var covered = rows.filter(function (r) { return watchSet[r.slug]; }).length;
  [
    ['Protocols ranked', String(rows.length)],
    ['Watchlist covered', covered + ' of ' + DATA.watchlist_size],
    ['Early finds', String(DATA.early_size)],
    ['Board TVL', fmtUsd(totalTvl)],
    ['Top implied value', fmtUsd(topImplied)],
    ['Live tokens aside', String(DATA.live_size)]
  ].forEach(function (kv) {
    document.getElementById('stats').appendChild(el('div', null, el('dt', { text: kv[0] }), el('dd', { text: kv[1] })));
  });

  // --- filters ---
  var catSel = document.getElementById('category');
  var chainSel = document.getElementById('chain');
  var cats = {}, chains = {};
  rows.forEach(function (r) { cats[r.category || 'Uncategorised'] = true; (r.chains || []).forEach(function (c) { chains[c] = true; }); });
  Object.keys(cats).sort().forEach(function (c) { catSel.appendChild(el('option', { value: c, text: c })); });
  Object.keys(chains).sort().forEach(function (c) { chainSel.appendChild(el('option', { value: c, text: c })); });

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var out = rows.filter(function (r) {
      if (state.watchonly && !watchSet[r.slug]) return false;
      if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (q && (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0)) return false;
      return true;
    });
    var key = state.sort;
    out.sort(function (a, b) {
      var va, vb;
      if (key === 'tvl') { va = a.tvl_usd; vb = b.tvl_usd; }
      else if (key === 'growth') { va = (a.change_7d === null ? -Infinity : a.change_7d); vb = (b.change_7d === null ? -Infinity : b.change_7d); }
      else if (key === 'age') { va = (a.age_days === null ? -1 : a.age_days); vb = (b.age_days === null ? -1 : b.age_days); }
      else { va = a.implied_value_usd; vb = b.implied_value_usd; }
      return vb - va; // biggest first, for every sort key
    });
    return out;
  }

  function renderBoard() {
    var list = filtered();
    app.innerHTML = '';
    var shown = list.slice(0, 100);
    shown.forEach(function (r) {
      var tr = el('tr', { onclick: function () { select(r.slug); } });
      if (state.selected === r.slug) tr.className = 'selected';
      tr.appendChild(el('td', { text: String(r.rank) }));
      var nameTd = el('td', null, el('span', { class: 'name', text: r.name }), document.createTextNode(' '), el('span', { class: 'slug', text: r.slug }));
      tr.appendChild(nameTd);
      var cat = el('td', null, el('span', { class: 'pill', text: r.category || 'Uncategorised' }));
      tr.appendChild(cat);
      tr.appendChild(el('td', { text: (r.chains || []).slice(0, 2).join(', ') + ((r.chains || []).length > 2 ? ' +' + ((r.chains || []).length - 2) : '') }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
      tr.appendChild(pctCell(r.change_7d));
      tr.appendChild(el('td', { class: 'num', text: fmtAge(r.age_days) }));
      tr.appendChild(el('td', { class: 'num' }, el('span', { class: 'value', text: fmtUsd(r.implied_value_usd) })));
      app.appendChild(tr);
    });
    document.getElementById('count').textContent = list.length + ' of ' + rows.length + ' rows match' + (list.length > 100 ? ' — showing the first 100, narrow the filter to see more' : '');
  }

  function renderLive() {
    var tb = document.getElementById('live-rows');
    tb.innerHTML = '';
    live.forEach(function (p) {
      var tr = el('tr');
      tr.appendChild(el('td', null, el('span', { class: 'name', text: p.name }), document.createTextNode(' '), el('span', { class: 'slug', text: p.slug })));
      tr.appendChild(el('td', null, el('span', { class: 'pill', text: p.category || 'Uncategorised' })));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(p.tvl_usd) }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(p.mcap_usd) }));
      tr.appendChild(pctCell(p.change_7d));
      tb.appendChild(tr);
    });
  }

  // --- detail view ---
  function select(slug) {
    var row = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].slug === slug) { row = rows[i]; break; }
    state.selected = slug;
    var panel = document.getElementById('detail');
    if (!row) { panel.hidden = true; renderBoard(); writeHash(); return; }
    panel.hidden = false;
    document.getElementById('d-name').textContent = '#' + row.rank + ' ' + row.name;
    document.getElementById('d-sub').textContent = row.slug + ' · ' + (row.category || 'Uncategorised') + ' · ' + (row.chains || []).join(', ') + ' · TVL ' + fmtUsd(row.tvl_usd) + ' · 7d ' + fmtPct(row.change_7d) + ' · age ' + fmtAge(row.age_days) + (row.tvl_usd >= DATA.floor_usd ? ' · on the watchlist' : ' · below the watchlist floor');
    var v = impliedOf(row);
    var base = row.tvl_usd * MODEL.base_multiple;
    var dl = document.getElementById('d-model');
    dl.innerHTML = '';
    [
      ['Base — TVL × 0.25', fmtUsd(base)],
      ['Growth — 7d ' + fmtPct(row.change_7d) + ' → ×' + v.growthMult.toFixed(4), '×' + v.growthMult.toFixed(4)],
      ['Maturity — age ' + fmtAge(row.age_days) + ' → ×' + v.maturity.toFixed(4), '×' + v.maturity.toFixed(4)],
      ['Chains — ' + (row.chains || []).length + ' chain' + ((row.chains || []).length === 1 ? '' : 's') + ' → ×' + v.chainMult.toFixed(4), '×' + v.chainMult.toFixed(4)],
      ['Implied value', fmtUsd(row.implied_value_usd)]
    ].forEach(function (kv, i) {
      dl.appendChild(el('dt', { text: kv[0] }));
      dl.appendChild(el('dd', { class: i === 4 ? 'total' : '', text: kv[1] }));
    });
    document.getElementById('d-check').textContent = (v.implied === row.implied_value_usd)
      ? '✓ Recomputed in this page from the snapshot figures: ' + fmtUsd(v.implied) + ' — matches the board.'
      : 'Recomputed ' + fmtUsd(v.implied) + ' — does not match the board value ' + fmtUsd(row.implied_value_usd) + '.';
    var ol = document.getElementById('d-steps');
    ol.innerHTML = '';
    (row.farm_steps || []).forEach(function (s) {
      var parts = s.split(' Cost: ');
      var head = parts[0] || s;
      var rest = parts.length > 1 ? ('Cost: ' + parts[1]) : '';
      ol.appendChild(el('li', null, el('b', { text: head }), el('span', { text: rest })));
    });
    renderBoard();
    writeHash();
    panel.scrollIntoView({ behavior: 'auto', block: 'nearest' });
  }

  // --- tabs, controls, hash ---
  function setTab(tab) {
    state.tab = tab;
    document.getElementById('tab-pre').setAttribute('aria-selected', tab === 'pre' ? 'true' : 'false');
    document.getElementById('tab-live').setAttribute('aria-selected', tab === 'live' ? 'true' : 'false');
    document.getElementById('live').hidden = tab !== 'live';
    document.getElementById('board-card').hidden = tab === 'live';
    if (tab === 'live') { document.getElementById('detail').hidden = true; renderLive(); }
    writeHash();
  }
  document.getElementById('tab-pre').addEventListener('click', function () { setTab('pre'); });
  document.getElementById('tab-live').addEventListener('click', function () { setTab('live'); });
  document.getElementById('d-close').addEventListener('click', function () { select(null); });
  document.getElementById('q').addEventListener('input', function (e) { state.q = e.target.value; renderBoard(); writeHash(); });
  catSel.addEventListener('change', function (e) { state.category = e.target.value; renderBoard(); writeHash(); });
  chainSel.addEventListener('change', function (e) { state.chain = e.target.value; renderBoard(); writeHash(); });
  document.getElementById('sort').addEventListener('change', function (e) { state.sort = e.target.value; renderBoard(); writeHash(); });
  document.getElementById('watchonly').addEventListener('change', function (e) { state.watchonly = e.target.checked; renderBoard(); writeHash(); });
  document.querySelectorAll('#board thead th').forEach(function (th) {
    th.addEventListener('click', function () {
      var k = th.getAttribute('data-k');
      if (k === 'rank' || k === 'name' || k === 'category' || k === 'chains') return;
      state.sort = k === 'tvl' ? 'tvl' : (k === 'growth' ? 'growth' : (k === 'age' ? 'age' : 'implied'));
      document.getElementById('sort').value = state.sort;
      renderBoard(); writeHash();
    });
  });

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) { state.q = params.get('q'); document.getElementById('q').value = state.q; }
    if (params.get('category')) { state.category = params.get('category'); catSel.value = state.category; }
    if (params.get('chain')) { state.chain = params.get('chain'); chainSel.value = state.chain; }
    if (params.get('sort')) { state.sort = params.get('sort'); document.getElementById('sort').value = state.sort; }
    if (params.get('watch') === '1') { state.watchonly = true; document.getElementById('watchonly').checked = true; }
    if (params.get('tab') === 'live') setTab('live');
    if (params.get('p')) state.selected = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.sort !== 'implied') params.set('sort', state.sort);
    if (state.watchonly) params.set('watch', '1');
    if (state.tab === 'live') params.set('tab', 'live');
    if (state.selected) params.set('p', state.selected);
    var h = params.toString();
    try { history.replaceState(null, '', h ? '#' + h : window.location.pathname); } catch (e) { /* file:// or sandboxed: the hash is a bonus, not the state */ }
  }

  // Footer line: the page's own verification of the farm plans it renders.
  var foot = document.querySelector('footer');
  foot.appendChild(el('p', { text: 'Farm plans verified in this page: ' + planMatched + ' of ' + planChecked + ' rows match the board exactly.' }));

  readHash();
  renderBoard();
  if (state.selected) select(state.selected);
})();
