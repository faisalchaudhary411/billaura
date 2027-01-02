/* Billaura Daily Stock Ledger — one page per day listing EVERY item that moved that day
   (sold, purchased, returned, stock in/out, adjustments) with Opening / In / Out / Closing,
   plus the day's sale, cost, profit or loss. Tap an item to open its own Stock Register.
   Everything is derived from invoices, purchases and stock movements, so invoices made from a
   Delivery Challan, Gate Pass, POS or the Add Items screen all appear automatically. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, A = E.actions;
  const h = s => C().escapeHtml(s), r3 = n => Math.round((Number(n) || 0) * 1000) / 1000, r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const S = () => C().settings, cur = () => S().currency || 'Rs', mny = n => C().money(Math.abs(n));
  const q3 = n => String(r3(n));
  const T = () => window.BillauraTemplates;

  let DAY = '', TO = '', Q = '', FILT = 'all', lastSeen = 0;

  const key = iso => { if (/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return iso; const d = new Date(iso); return isNaN(d) ? '' : d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const today = () => key(new Date().toISOString());
  const shift = (k, n) => { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + n); return key(d.toISOString()); };
  const nice = k => new Date(k + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  const canMoney = () => { try { return !C().isStaff() || C().can('reports'); } catch (e) { return true; } };

  E.perms['dl-pre'] = null; E.perms['dl-prev'] = null; E.perms['dl-next'] = null; E.perms['dl-today'] = null; E.perms['dl-f'] = null; E.perms['dl-preview'] = null;

  const dirOf = m => {
    const t = String(m.type || '').toLowerCase();
    return (t === 'in' || t === 'purchase' || t === 'return' || t === 'opening') ? 'in' : 'out';
  };
  const kindOf = note => {
    const n = String(note || '');
    if (/^Invoice\b/i.test(n)) return 'sold';
    if (/^Purchase\b/i.test(n)) return 'bought';
    if (/^Return\b/i.test(n)) return 'returned';
    if (/^Opening/i.test(n)) return 'opening';
    return 'other';
  };

  // ---- build the day ----
  function compute(day, to) {
    to = to || day;
    const inR = k => k >= day && k <= to;
    const c = C(), prods = c.products || [];
    const byId = new Map(prods.map(p => [p.id, p]));
    const rows = new Map(); // id|name -> row
    const rowFor = (pid, name) => {
      const k = pid || ('n:' + String(name || '').toLowerCase());
      if (!rows.has(k)) rows.set(k, { k, pid: pid && byId.has(pid) ? pid : null, name: name || (byId.get(pid) || {}).name || 'Item', unit: (byId.get(pid) || {}).unit || '',
        open: null, close: null, inn: 0, out: 0, sold: 0, soldAmt: 0, cost: 0, retQty: 0, retAmt: 0, retCost: 0, bought: 0, boughtAmt: 0, returned: 0, other: 0, noCost: false, moves: [] });
      return rows.get(k);
    };

    // 1) stock movements: replay balances backwards from the current stock so Opening/Closing are exact
    const perProd = new Map(), mdate = E.moveDateFn ? E.moveDateFn() : (m => m.date);
    E.brMoves(c.stockMovements || []).forEach((m, idx) => {
      if (!m || !m.productId) return;
      const both = m.innQty != null || m.outQty != null;
      const inn = both ? (Number(m.innQty) || 0) : (dirOf(m) === 'in' ? Math.abs(Number(m.qty) || 0) : 0);
      const out = both ? (Number(m.outQty) || 0) : (dirOf(m) === 'out' ? Math.abs(Number(m.qty) || 0) : 0);
      const md = mdate(m); if (!(inn || out) || isNaN(new Date(md).getTime())) return;
      if (!perProd.has(m.productId)) perProd.set(m.productId, []);
      perProd.get(m.productId).push({ idx, date: md, inn: r3(inn), out: r3(out), note: m.note || '', name: m.productName });
    });
    perProd.forEach((list, pid) => {
      list.sort((a, b) => (new Date(a.date) - new Date(b.date)) || (b.idx - a.idx));
      let bal = Number((byId.get(pid) || {}).stock) || 0;
      for (let i = list.length - 1; i >= 0; i--) { const g = list[i]; g.after = bal; g.before = r3(bal - g.inn + g.out); bal = g.before; }
      const dayRows = list.filter(g => inR(key(g.date)));
      if (!dayRows.length) return;
      const r = rowFor(pid, (byId.get(pid) || {}).name || dayRows[0].name);
      r.open = dayRows[0].before; r.close = dayRows[dayRows.length - 1].after;
      dayRows.forEach(g => {
        r.inn = r3(r.inn + g.inn); r.out = r3(r.out + g.out);
        const k = kindOf(g.note);
        if (k === 'bought') r.bought = r3(r.bought + g.inn); else if (k === 'returned') r.returned = r3(r.returned + g.inn);
        else if (k === 'other' || k === 'opening') r.other = r3(r.other + g.inn - g.out);
        r.moves.push({ date: g.date, inn: g.inn, out: g.out, bal: g.after, note: g.note });
      });
    });

    // 2) sales / returns of the day (invoices from every page: Add Items, POS, challan, gate pass ...)
    let discounts = 0, invCount = 0, retCount = 0, billTotal = 0, noCostItems = 0;
    E.brList(c.invoices || []).forEach(inv => {
      if (!inv || !inR(key(inv.date))) return;
      const t = inv.docType || 'sale';
      if (t === 'estimate') return;
      const isRet = t === 'return';
      if (isRet) retCount++; else { invCount++; billTotal += Number(inv.total) || 0; discounts += Math.max(0, Number((inv.meta || {}).discount) || 0); }
      (inv.items || []).forEach(it => {
        const qty = Number(it.qty) || 0, price = Number(it.price) || 0, cost = Number(it.cost) || 0;
        const r = rowFor(it.productId, it.name);
        if (isRet) { r.retQty = r3(r.retQty + qty); r.retAmt = r2(r.retAmt + qty * price); r.retCost = r2(r.retCost + qty * cost); }
        else { r.sold = r3(r.sold + qty); r.soldAmt = r2(r.soldAmt + qty * price); r.cost = r2(r.cost + qty * cost); if (!cost) { if (!r.noCost) noCostItems++; r.noCost = true; } }
      });
    });

    // 3) purchases of the day (amount only; stock comes from the movements above)
    let buyTotal = 0;
    E.brList(c.purchases || []).forEach(pu => {
      if (!pu || !inR(key(pu.date))) return;
      (pu.items || []).forEach(it => {
        const qty = Number(it.qty) || 0, price = Number(it.price) || 0, r = rowFor(it.productId, it.name);
        r.boughtAmt = r2(r.boughtAmt + qty * price); buyTotal += qty * price;
        if (!r.moves.some(m => /^Purchase/i.test(m.note)) && r.bought === 0) r.bought = r3(r.bought + qty);
      });
    });

    const list = [...rows.values()].map(r => {
      const sale = r2(r.soldAmt - r.retAmt), cost = r2(r.cost - r.retCost);
      return Object.assign(r, { sale, costNet: cost, profit: r2(sale - cost), net: r3(r.sold - r.retQty) });
    });
    const sum = list.reduce((s, r) => ({ sale: s.sale + r.sale, cost: s.cost + r.costNet, sold: s.sold + r.sold - r.retQty, inn: s.inn + r.inn, out: s.out + r.out }), { sale: 0, cost: 0, sold: 0, inn: 0, out: 0 });
    let expenses = 0; E.brExp(c.expenses || []).forEach(e => { if (e && inR(key(e.date))) expenses += Number(e.amount) || 0; });
    const gross = r2(sum.sale - sum.cost);
    return { day, to, label: day === to ? nice(day) : nice(day) + '  to  ' + nice(to), list, sale: r2(sum.sale), cost: r2(sum.cost), gross, discounts: r2(discounts), netProfit: r2(gross - discounts), expenses: r2(expenses), afterExp: r2(gross - discounts - expenses),
      qtySold: r3(sum.sold), qtyIn: r3(sum.inn), qtyOut: r3(sum.out), items: list.length, invCount, retCount, billTotal: r2(billTotal), buyTotal: r2(buyTotal), noCostItems };
  }

  const matches = (r, qq) => !qq || (r.name || '').toLowerCase().includes(qq);
  const passes = (r, f) => f === 'all' ? true : f === 'sold' ? (r.sold > 0 || r.retQty > 0 || r.moves.some(m => kindOf(m.note) === 'sold')) : f === 'conv' ? r.moves.some(m => E.tradeIsConv && E.tradeIsConv(m.note)) : f === 'added' ? (r.inn > 0) : f === 'adjust' ? (r.moves.some(m => kindOf(m.note) === 'other')) : true;
  const filtered = D => D.list.filter(r => matches(r, Q.trim().toLowerCase()) && passes(r, FILT)).sort((a, b) => (b.sale - a.sale) || (b.inn + b.out) - (a.inn + a.out) || (a.name || '').localeCompare(b.name || ''));

  function rowHTML(r, money) {
    const bits = [];
    if (r.sold) bits.push(`<span class="dl-b s">Sold ${q3(r.sold)}${r.unit ? ' ' + h(r.unit) : ''}</span>`);
    if (r.retQty) bits.push(`<span class="dl-b r">Returned ${q3(r.retQty)}</span>`);
    if (r.bought) bits.push(`<span class="dl-b i">Purchased ${q3(r.bought)}</span>`);
    if (r.returned && !r.retQty) bits.push(`<span class="dl-b i">Returned in ${q3(r.returned)}</span>`);
    if (r.other) bits.push(`<span class="dl-b o">${r.other > 0 ? 'Added' : 'Removed'} ${q3(Math.abs(r.other))}</span>`);
    const seen = new Set(), docs = (r.moves || []).map(mv => { const d = E.docRef ? E.docRef(mv.note) : null; if (!d || seen.has(d.no)) return ''; seen.add(d.no); return E.docChip(mv.note); }).join('');
    const docsH = docs ? `<div class="dl-bits">${docs}</div>` : '';
    const open = r.open != null ? q3(r.open) : '—', close = r.close != null ? q3(r.close) : '—';
    const pf = money && (r.sale || r.costNet) ? `<div class="dl-pl ${r.profit < 0 ? 'neg' : 'pos'}">${cur()} ${mny(r.sale)} sale · ${r.profit < 0 ? 'Loss' : 'Profit'} ${cur()} ${mny(r.profit)}${r.noCost ? ' <em title="No purchase price saved">*</em>' : ''}</div>` : '';
    return `<div class="dl-row" ${r.pid ? `data-action="stk-open" data-id="${h(r.pid)}"` : ''}>
      <div class="dl-top"><b class="dl-nm">${E.reportKit && r.pid ? E.reportKit.thumbId(r.pid, 26) : ''}${h(r.name)}</b>${r.pid ? '<span class="dl-go">Register ›</span>' : ''}</div>
      <div class="dl-flow"><span>Opening <b>${open}</b></span><span class="in">In <b>${r.inn ? '+' + q3(r.inn) : '0'}</b></span><span class="out">Out <b>${r.out ? '−' + q3(r.out) : '0'}</b></span><span>Closing <b>${close}</b></span></div>
      ${bits.length ? `<div class="dl-bits">${bits.join('')}</div>` : ''}${docsH}${pf}</div>`;
  }
  const listHTML = D => {
    const f = filtered(D), money = canMoney();
    if (!f.length) return `<div class="doc-empty" style="padding:26px 10px">${D.list.length ? 'No items match.' : 'No stock movement or sales on this day.'}</div>`;
    return f.map(r => rowHTML(r, money)).join('') + (D.noCostItems && money ? `<div class="dl-note">* No purchase price saved for ${D.noCostItems} sold item${D.noCostItems > 1 ? 's' : ''}, so their profit is counted as full sale amount.</div>` : '');
  };
  const cardsHTML = D => {
    if (!canMoney()) return `<div class="dl-cards"><div class="dl-c"><span>Items moved</span><b>${D.items}</b></div><div class="dl-c"><span>Qty sold</span><b>${q3(D.qtySold)}</b></div><div class="dl-c"><span>Stock added</span><b>${q3(D.qtyIn)}</b></div></div>`;
    const pl = (n, l1, l2) => `<b class="${n < 0 ? 'neg' : 'pos'}">${n < 0 ? '−' : ''}${cur()} ${mny(n)}</b>`;
    return `<div class="dl-cards">
      <div class="dl-c"><span>Sale</span><b>${cur()} ${mny(D.sale)}</b><small>${D.invCount} bill${D.invCount === 1 ? '' : 's'}${D.retCount ? ' · ' + D.retCount + ' return' + (D.retCount > 1 ? 's' : '') : ''}</small></div>
      <div class="dl-c"><span>Cost of goods</span><b>${cur()} ${mny(D.cost)}</b><small>${q3(D.qtySold)} qty sold</small></div>
      <div class="dl-c wide ${D.gross < 0 ? 'bad' : 'good'}"><span>${D.gross < 0 ? 'Loss' : 'Profit'} (sale − cost)</span>${pl(D.gross)}</div>
      ${D.discounts ? `<div class="dl-c"><span>Discounts given</span><b>${cur()} ${mny(D.discounts)}</b></div>` : ''}${D.expenses ? `<div class="dl-c"><span>Expenses</span><b>${cur()} ${mny(D.expenses)}</b></div>` : ''}
      ${(D.discounts || D.expenses) ? `<div class="dl-c wide ${D.afterExp < 0 ? 'bad' : 'good'}"><span>${D.afterExp < 0 ? 'Net loss' : 'Net profit'} after discounts${D.expenses ? ' &amp; expenses' : ''}</span>${pl(D.afterExp)}</div>` : ''}
      <div class="dl-c"><span>Items moved</span><b>${D.items}</b><small>${q3(D.qtyIn)} in · ${q3(D.qtyOut)} out</small></div>
      ${D.buyTotal ? `<div class="dl-c"><span>Purchases</span><b>${cur()} ${mny(D.buyTotal)}</b></div>` : ''}</div>`;
  };

  E.views['stk-daily'] = {
    title: 'Daily Stock Ledger', perm: 'stock_register',
    right: () => (E.reportKit ? E.reportKit.headBtns() : ''),
    html() {
      if (E.reportKit) E.reportKit.use(() => dayModel());
      const now = Date.now(); if (!DAY || now - lastSeen > 30 * 60 * 1000) { DAY = today(); Q = ''; FILT = 'all'; } lastSeen = now;
      const D = compute(DAY, TO), chip = (f, l) => `<button type="button" class="dl-chip${FILT === f ? ' on' : ''}" data-action="dl-f" data-f="${f}">${l}</button>`;
      return `<div class="fade-in dl-wrap">
        <div class="dl-date"><button type="button" data-action="dl-prev" aria-label="Previous">‹</button>
          <label class="dl-dl"><input type="date" id="dlDate" data-in="dl-date" value="${h(DAY)}" max="${h(today())}" aria-label="From"></label>
          <span class="dl-to">to</span>
          <label class="dl-dl"><input type="date" id="dlDateTo" data-in="dl-to" value="${h(TO || DAY)}" min="${h(DAY)}" max="${h(today())}" aria-label="To"></label>
          <button type="button" data-action="dl-next" aria-label="Next" ${(TO || DAY) >= today() ? 'disabled' : ''}>›</button></div>
        <div class="dl-chips" style="margin-bottom:6px">${[['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This week'], ['month', 'This month'], ['lastmonth', 'Last month']].map(x => `<button type="button" class="dl-chip" data-action="dl-pre" data-p="${x[0]}">${x[1]}</button>`).join('')}</div>
        <div id="dlCards">${cardsHTML(D)}</div>
        <input class="search-input" id="dlQ" data-in="dl-q" type="search" placeholder="Search item…" value="${h(Q)}" autocomplete="off" enterkeyhint="search">
        <div class="dl-chips">${chip('all', 'All')}${chip('sold', 'Sold')}${chip('added', 'Stock in')}${chip('adjust', 'Adjusted')}${E.tradeIsConv ? chip('conv', 'Converted') : ''}</div>
        <p class="text-sm text-secondary" style="margin:6px 0 8px">Tap an item to open its stock register.</p>
        <div id="dlList">${listHTML(D)}</div>
        <div style="height:84px"></div>
        <div class="save-bar tr-savebar" id="dlBar"><button type="button" class="btn btn-outline" data-action="dl-stmt">Statement PDF / Excel</button><button type="button" class="btn btn-primary" data-action="dl-preview">Preview / Print</button></div></div>`;
    }
  };

  const lab = () => (TO && TO !== DAY) ? DAY + '_to_' + TO : DAY;
  const repaintList = () => { const D = compute(DAY, TO), l = document.getElementById('dlList'); if (l) l.innerHTML = listHTML(D); };
  const go = (d, to) => { DAY = d; TO = to || d; lastSeen = Date.now(); C().render(); };
  const span = () => Math.round((new Date((TO || DAY) + 'T12:00:00') - new Date(DAY + 'T12:00:00')) / 864e5) + 1;
  E.inputs['dl-q'] = el => { Q = el.value; repaintList(); };
  E.inputs['dl-date'] = el => { if (el.value && el.value <= today()) go(el.value, (TO && TO >= el.value) ? TO : el.value); };
  E.inputs['dl-to'] = el => { if (el.value && el.value <= today()) go(el.value < DAY ? el.value : DAY, el.value); };
  A['dl-prev'] = () => { const n = span(); go(shift(DAY, -n), shift(DAY, -1)); };
  A['dl-next'] = () => { const n = span(); if ((TO || DAY) >= today()) return; let f = shift(TO || DAY, 1), t = shift(f, n - 1); if (t > today()) t = today(); go(f, t); };
  A['dl-today'] = () => go(today());
  A['dl-pre'] = t => {
    const T0 = today(), d = new Date(T0 + 'T12:00:00'), k = x => key(x.toISOString()), p = t.dataset.p;
    if (p === 'today') return go(T0);
    if (p === 'yesterday') return go(shift(T0, -1));
    if (p === 'week') { const w = new Date(d); w.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return go(k(w), T0); }
    if (p === 'month') return go(T0.slice(0, 8) + '01', T0);
    if (p === 'lastmonth') { const a = new Date(d.getFullYear(), d.getMonth() - 1, 1, 12), b = new Date(d.getFullYear(), d.getMonth(), 0, 12); return go(k(a), k(b)); }
  };
  A['dl-f'] = t => { FILT = t.dataset.f || 'all'; document.querySelectorAll('.dl-chip').forEach(b => b.classList.toggle('on', b.dataset.f === FILT)); repaintList(); };

  // ---- A4 printout of the day ----
  const ROWS = 22;
  function printHTML(D) {
    const s = S(), col = s.invoiceColor || '#2A5BD7', money = canMoney(), biz = s.businessName || 'My Business';
    const all = filtered(D).length ? filtered(D) : D.list;
    const pages = []; for (let i = 0; i < all.length; i += ROWS) pages.push(all.slice(i, i + ROWS)); if (!pages.length) pages.push([]);
    const W = 794, H = 1123;
    const css = `*{box-sizing:border-box}html,body{margin:0;background:#fff}body{width:${W}px;font-family:'Segoe UI',Roboto,Arial,sans-serif;color:#111;font-size:12px}@page{size:A4;margin:0}
.pg{width:${W}px;height:${H}px;padding:22px 24px;position:relative;overflow:hidden}
.hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid ${col};padding-bottom:8px;margin-bottom:10px}.hd .n{font-size:20px;font-weight:800}.hd .t{font-size:18px;font-weight:800;color:${col};text-align:right}.hd .d{font-size:12px;color:#555;text-align:right}
.sm{display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap}.sm div{flex:1;min-width:90px;border:1px solid #d6dbe6;border-radius:8px;padding:6px 10px;background:${col}10}.sm span{display:block;font-size:10.5px;color:#555}.sm b{font-size:14px}
.pos{color:#0a7d4f}.neg{color:#c0262d}
table{width:100%;border-collapse:collapse;border:1.5px solid ${col}}th{background:${col};color:#fff;padding:6px 4px;font-size:10.5px;text-align:center}td{border:1px solid #cfd5e0;padding:5px 4px;font-size:11.5px}td.n{text-align:left}td.q{text-align:center;width:54px}td.m{text-align:right;width:70px;white-space:nowrap}
.ft{position:absolute;left:24px;right:24px;bottom:14px;font-size:10.5px;color:#666;display:flex;justify-content:space-between}`;
    const head = (i) => `<div class="hd"><div><div class="n">${h(biz)}</div><div style="color:#555;font-size:11.5px">${h([s.phone, s.address, s.city].filter(Boolean).join(' · '))}</div></div><div><div class="t">DAILY STOCK LEDGER</div><div class="d">${h(D.label)} · Page ${i + 1}/${pages.length}</div></div></div>`;
    const summary = money ? `<div class="sm"><div><span>Sale</span><b>${cur()} ${mny(D.sale)}</b></div><div><span>Cost</span><b>${cur()} ${mny(D.cost)}</b></div><div><span>${D.gross < 0 ? 'Loss' : 'Profit'}</span><b class="${D.gross < 0 ? 'neg' : 'pos'}">${cur()} ${mny(D.gross)}</b></div>${D.discounts ? `<div><span>Discounts</span><b>${cur()} ${mny(D.discounts)}</b></div>` : ''}${D.expenses ? `<div><span>Expenses</span><b>${cur()} ${mny(D.expenses)}</b></div>` : ''}${(D.discounts || D.expenses) ? `<div><span>${D.afterExp < 0 ? 'Net loss' : 'Net profit'}</span><b class="${D.afterExp < 0 ? 'neg' : 'pos'}">${cur()} ${mny(D.afterExp)}</b></div>` : ''}</div>` : `<div class="sm"><div><span>Items moved</span><b>${D.items}</b></div><div><span>Qty sold</span><b>${q3(D.qtySold)}</b></div></div>`;
    const bodies = pages.map((pg, i) => `<div class="pg" ${i ? 'style="page-break-before:always"' : ''}>${head(i)}${i === 0 ? summary : ''}
      <table><thead><tr><th>#</th><th>Item</th><th>Opening</th><th>In</th><th>Out</th><th>Closing</th><th>Sold</th>${money ? '<th>Sale</th><th>Profit</th>' : ''}</tr></thead><tbody>
      ${pg.map((r, j) => `<tr><td class="q">${i * ROWS + j + 1}</td><td class="n">${E.reportKit && r.pid ? E.reportKit.thumbId(r.pid, 22) : ''}${h(r.name)}</td><td class="q">${r.open != null ? q3(r.open) : ''}</td><td class="q">${r.inn ? q3(r.inn) : ''}</td><td class="q">${r.out ? q3(r.out) : ''}</td><td class="q"><b>${r.close != null ? q3(r.close) : ''}</b></td><td class="q">${r.net ? q3(r.net) : ''}</td>${money ? `<td class="m">${r.sale ? mny(r.sale) : ''}</td><td class="m ${r.profit < 0 ? 'neg' : 'pos'}">${r.sale || r.costNet ? (r.profit < 0 ? '−' : '') + mny(r.profit) : ''}</td>` : ''}</tr>`).join('')}</tbody></table>
      <div class="ft"><span>${h(biz)} · Daily Stock Ledger</span><span>Printed ${h(new Date().toLocaleString('en-GB'))}</span></div></div>`);
    return { html: `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Daily Stock Ledger ${h(D.label)}</title><style>${css}</style></head><body>${bodies.join('')}</body></html>`, W, H: H * pages.length };
  }
  A['dl-preview'] = () => {
    const D = compute(DAY, TO); if (!E.previewDoc) return;
    E.previewDoc({
      title: 'Daily Stock Ledger · ' + lab(),
      build: () => printHTML(compute(DAY, TO)),
      print: () => { const b = printHTML(compute(DAY, TO)); if (T() && T().printHTML) T().printHTML(b.html).catch(() => C().toast('Print failed')); },
      share: async () => { if (E.slipTools) await E.slipTools.pdf(printHTML(compute(DAY, TO)).html, 'DailyStockLedger-' + lab()); }
    });
  };
  // the same list as on screen (current filter and search) as a report model: Preview / PDF / Excel
  function dayModel() {
    const D = compute(DAY, TO), money = canMoney(), list = filtered(D), K = E.reportKit;
    const cols = [{ t: 'Item', k: 'txt' }, { t: 'Opening', k: 'qty' }, { t: 'In', k: 'qty', sum: 1 }, { t: 'Out', k: 'qty', sum: 1 }, { t: 'Closing', k: 'qty' }, { t: 'Sold', k: 'qty', sum: 1 }];
    if (money) cols.push({ t: 'Sale', k: 'money', sum: 1 }, { t: 'Profit', k: 'money', sum: 1 });
    const summary = [{ l: 'Items moved', v: String(list.length) }];
    if (money) summary.push({ l: 'Sale', v: cur() + ' ' + mny(D.sale) }, { l: D.gross < 0 ? 'Loss' : 'Profit', v: cur() + ' ' + mny(D.gross) });
    return { title: 'Daily Stock Ledger', file: 'Daily-Stock-Ledger-' + lab(), subtitle: [D.label], filters: FILT !== 'all' || Q ? ['Filter: ' + FILT + (Q ? ' · ' + Q : '')] : [], summary, cols,
      rows: list.map(r => [r.name, r.open != null ? r.open : '', r.inn || '', r.out || '', r.close != null ? r.close : '', r.net || ''].concat(money ? [r.sale || '', r.sale || r.costNet ? r.profit : ''] : [])),
      note: money && D.expenses ? 'Expenses of the day: ' + cur() + ' ' + mny(D.expenses) : '' };
  }
  E.actions['dl-stmt'] = () => { if (E.stkStmtDay) E.stkStmtDay(DAY, TO || DAY); };
  E.perms['dl-stmt'] = null;
  E.dailyLedger = { compute };
})();
