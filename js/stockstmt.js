/* Billaura Stock Register Statement — every stock row of one item or of all items, for any period,
   with filters, Preview, PDF and Excel. Party name / number are shown for the owner but are left out
   of anything you Share (so a statement sent to a customer never shows other people's names). */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, A = E.actions, K = () => E.reportKit;
  const h = s => C().escapeHtml(s == null ? '' : String(s)), r3 = n => Math.round((Number(n) || 0) * 1000) / 1000;
  const S = { range: 'month', from: '', to: '', pid: '', item: '', cat: '', type: 'all', party: '', loc: '', group: 'item', showParty: '1', incPur: '0' };
  const DEF = { pid: '', item: '', cat: '', type: 'all', party: '', loc: '', group: 'item', showParty: '1', incPur: '0' };
  const TYPES = [['all', 'All entries'], ['sold', 'Sold (invoices)'], ['bought', 'Purchased'], ['returned', 'Sales returns'], ['adjust', 'Manual stock in / out'], ['conv', 'Converted trades'], ['in', 'All stock in'], ['out', 'All stock out']];
  const kindOf = note => { const n = String(note || ''); return /^Invoice\b/i.test(n) ? 'sold' : /^Purchase\b/i.test(n) ? 'bought' : /^Return\b/i.test(n) ? 'returned' : 'adjust'; };
  const kindTxt = { sold: 'Sold', bought: 'Purchased', returned: 'Sale return', adjust: 'Stock adjustment' };
  const lc = s => String(s || '').toLowerCase();
  const dkey = iso => { if (/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return iso; const d = new Date(iso); return isNaN(d) ? '' : d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  E.perms['stk-stmt-all'] = 'stock_register'; E.perms['stk-stmt-item'] = 'stock_register';
  A['stk-stmt-all'] = () => { S.pid = ''; S.item = ''; C().setView('stk-stmt'); };
  A['stk-stmt-item'] = t => { const p = C().products.find(x => x.id === t.dataset.id); S.pid = p ? p.id : ''; S.item = ''; C().setView('stk-stmt'); };

  E.stkStmtDay = (d, to) => { S.pid = ''; S.item = ''; S.range = 'custom'; S.from = d; S.to = to || d; C().setView('stk-stmt'); };

  const cats = () => [...new Set(C().products.map(p => p.category).filter(Boolean))].sort();

  function build() {
    const c = C(), [f, t] = K().rangeOf(S), list = [], q = lc(S.item).trim(), pq = lc(S.party).trim(), lq = lc(S.loc).trim();
    c.products.forEach(p => {
      if (S.pid && p.id !== S.pid) return;
      if (q && !lc(p.name).includes(q)) return;
      if (S.cat && (p.category || '') !== S.cat) return;
      const rows = (E.stkLedger ? E.stkLedger(p.id) : []).filter(r => {
        const d = dkey(r.date); if (d < f || d > t) return false;
        const k = kindOf(r.note);
        if (k === 'bought' && S.type === 'all' && S.incPur !== '1') return false; // purchases are already in your purchase records
        if (S.type === 'conv') { if (!(E.tradeIsConv && E.tradeIsConv(r.note))) return false; }
        else if (S.type === 'in' ? !(r.inn > 0) : S.type === 'out' ? !(r.out > 0) : (S.type !== 'all' && k !== S.type)) return false;
        if (pq && !(lc(r.party).includes(pq) || lc(r.partyNo).includes(pq))) return false;
        if (lq && !lc(r.location).includes(lq)) return false;
        return true;
      });
      if (rows.length) list.push({ p, rows });
    });
    list.sort((a, b) => (a.p.name || '').localeCompare(b.p.name || '', undefined, { sensitivity: 'base' }));
    return { list, f, t };
  }
  const sums = L => L.reduce((s, g) => { g.rows.forEach(r => { s.inn += r.inn; s.out += r.out; s.n++; }); return s; }, { inn: 0, out: 0, n: 0 });
  const partyTxt = r => r.party ? r.party + (r.partyNo ? ' (' + r.partyNo + ')' : '') : (r.partyNo || '');

  // model used for Preview / PDF / Excel (opts.share => party columns removed)
  function model(opts) {
    const D = build(), sm = sums(D.list), withParty = S.showParty === '1' && !(opts && opts.share);
    const single = S.pid && D.list[0] ? D.list[0].p : null;
    const cols = [{ t: 'Date', k: 'date', al: 'c', w: 64 }];
    if (S.group === 'date' || !single) { /* item column only when more than one item can appear */ }
    const byItem = S.group === 'item';
    if (!byItem) cols.push({ t: 'Item', k: 'txt', al: 'l', w: 120 });
    cols.push({ t: 'Details', k: 'txt', al: 'l', w: 110 });
    if (withParty) cols.push({ t: 'Party', k: 'txt', al: 'l', w: 110 });
    cols.push({ t: 'Previous', k: 'qty', al: 'c', w: 56 }, { t: 'In', k: 'qty', al: 'c', w: 48, sum: true }, { t: 'Out', k: 'qty', al: 'c', w: 48, sum: true }, { t: 'Balance', k: 'qty', al: 'c', w: 56 }, { t: 'Location', k: 'txt', al: 'l', w: 80 });
    const rowOf = (r, name) => {
      const a = [r.date]; if (!byItem) a.push(name);
      a.push(kindTxt[kindOf(r.note)] + (r.note ? ' · ' + String(r.note).replace(/^(Invoice|Return|Purchase)\s+/, '$1 ') : '') + (E.tradeStampFor && E.tradeStampFor(r.note) ? ' · ' + E.tradeStampFor(r.note) : ''));
      if (withParty) a.push(partyTxt(r));
      a.push(r.prev, r.inn || '', r.out || '', r.bal, r.location || '');
      return a;
    };
    const m = {
      title: single ? 'Stock Register Statement' : 'Stock Register Statement',
      file: 'Stock-Register-' + (single ? single.name.replace(/[^\w]+/g, '-').slice(0, 30) + '-' : 'All-') + D.f + '_to_' + D.t,
      subtitle: [single ? single.name : 'All items', K().fullDate(D.f) + ' to ' + K().fullDate(D.t)],
      filters: ['Type: ' + (TYPES.find(x => x[0] === S.type) || TYPES[0])[1]].concat(S.cat ? ['Category: ' + S.cat] : [], S.item ? ['Item contains: ' + S.item] : [], S.party ? ['Party: ' + S.party] : [], S.loc ? ['Location: ' + S.loc] : []),
      summary: [{ l: 'Entries', v: String(sm.n) }, { l: 'Items', v: String(D.list.length) }, { l: 'Total In', v: String(r3(sm.inn)) }, { l: 'Total Out', v: String(r3(sm.out)) }],
      cols, note: withParty ? '' : 'Party names are not shown on shared copies.'
    };
    if (byItem) m.groups = D.list.map(g => ({ pid: g.p.id, title: g.p.name + (g.p.unit ? ' (' + g.p.unit + ')' : ''), sub: 'Opening ' + r3(g.rows[0].prev) + ' · Closing ' + r3(g.rows[g.rows.length - 1].bal) + (g.p.location ? ' · ' + g.p.location : ''), rows: g.rows.map(r => rowOf(r)) }));
    else m.rows = D.list.reduce((a, g) => a.concat(g.rows.map(r => ({ r, n: g.p.name }))), []).sort((x, y) => new Date(x.r.date) - new Date(y.r.date)).map(x => rowOf(x.r, x.n));
    return m;
  }

  K().filterSpecs.stmt = {
    tabs: [{ k: 'type', label: 'By Entry Type', opts: TYPES }, { k: 'cat', label: 'By Item Category', opts: () => [['', 'All categories']].concat(cats().map(x => [x, x])) },
      { k: 'item', label: 'By Item Name', text: true, ph: 'Part of the item name' }, { k: 'party', label: 'By Party', text: true, ph: 'Party name or number' }, { k: 'loc', label: 'By Location', text: true, ph: 'Location' },
      { k: 'group', label: 'Group By', opts: [['item', 'Item wise (opening + closing per item)'], ['date', 'Date wise (one list)']] }, { k: 'showParty', label: 'Party Column', opts: [['1', 'Show party name and number'], ['0', 'Hide']] }, { k: 'incPur', label: 'Purchases', opts: [['0', 'Leave out purchase rows'], ['1', 'Include purchase rows']] }],
    get: () => ({ type: S.type, cat: S.cat, item: S.item, party: S.party, loc: S.loc, group: S.group, showParty: S.showParty, incPur: S.incPur }),
    set: d => Object.assign(S, d),
    defaults: { type: 'all', cat: '', item: '', party: '', loc: '', group: 'item', showParty: '1', incPur: '0' }
  };

  E.views['stk-stmt'] = {
    title: () => (S.pid && (C().products.find(p => p.id === S.pid) || {}).name) ? (C().products.find(p => p.id === S.pid).name + ' · Statement') : 'Stock Register Statement',
    perm: 'stock_register',
    right: () => K().headBtns(),
    html() {
      K().use(model);
      const D = build(), sm = sums(D.list), pr = C().products.find(p => p.id === S.pid);
      const chips = [['type', 'Entries', (TYPES.find(x => x[0] === S.type) || TYPES[0])[1]], ['item', 'Item', pr ? pr.name : (S.item || 'All Items')], ['cat', 'Category', S.cat || 'All'], ['party', 'Party', S.party || 'All'], ['loc', 'Location', S.loc || 'All']];
      const SHOW = 60, cards = D.list.slice(0, SHOW).map(g => `<div class="doc-card" style="padding:0;margin-bottom:10px;overflow:hidden">
        <div class="ss-gh" data-action="stk-open" data-id="${h(g.p.id)}"><b>${K().thumbId ? K().thumbId(g.p.id, 26) : ''}${h(g.p.name)}</b><span>Opening ${r3(g.rows[0].prev)} · Closing ${r3(g.rows[g.rows.length - 1].bal)}${g.p.unit ? ' ' + h(g.p.unit) : ''}</span></div>
        ${g.rows.map(r => `<div class="ss-r"><div class="ss-top"><span>${h(K().dmy(r.date))}</span><span class="ss-k ${kindOf(r.note)}">${h(kindTxt[kindOf(r.note)])}</span></div>
          <div class="ss-num"><div><small>Prev</small>${r3(r.prev)}</div><div class="in"><small>In</small>${r.inn ? '+' + r3(r.inn) : '0'}</div><div class="out"><small>Out</small>${r.out ? '−' + r3(r.out) : '0'}</div><div><small>Balance</small><b>${r3(r.bal)}</b></div></div>
          ${(S.showParty === '1' && partyTxt(r)) || r.location || r.note ? `<div class="ss-meta">${h([S.showParty === '1' ? partyTxt(r) : '', r.location, r.note, E.tradeStampFor ? E.tradeStampFor(r.note) : ''].filter(Boolean).join(' · '))}</div>` : ''}</div>`).join('')}</div>`).join('');
      return `<div class="sr fade-in">${K().periodBar('stmt', S)}${K().chips('stmt', chips)}
        <div class="sr-body"><div class="sr-sum"><div><small>Entries</small><b>${sm.n}</b></div><div><small>Total In</small><b style="color:#13B97A">${r3(sm.inn)}</b></div><div class="due"><small>Total Out</small><b style="color:#EF1A3C">${r3(sm.out)}</b></div></div>
        ${cards || '<div class="sr-empty">No stock entries match these filters.</div>'}${D.list.length > SHOW ? `<div class="sr-empty" style="padding:12px">Showing the first ${SHOW} of ${D.list.length} items. Narrow the filters, or use Preview / PDF / Excel for everything.</div>` : ''}</div></div>`;
    }
  };
})();
