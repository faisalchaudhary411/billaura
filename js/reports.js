/* Billaura Reports center: every report = period bar + Filters sheet + on-screen table + Preview / PDF / Excel.
   Each report is a small definition { title, group, period, tabs, defaults, build(R,f,t) } and the shared kit (rpkit.js)
   turns its model into the A4 preview, the PDF and the Excel file. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E || !E.reportKit) return;
  const C = () => window.BillauraCore, K = E.reportKit, A = E.actions;
  const h = s => C().escapeHtml(s == null ? '' : String(s));
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const r3 = n => Math.round((Number(n) || 0) * 1000) / 1000;
  const pad = n => String(n).padStart(2, '0');
  const lc = s => String(s == null ? '' : s).toLowerCase();
  const cur = () => (C().settings && C().settings.currency) || 'Rs';
  const m = n => C().money(n);
  // local calendar day of a stored date (date-only strings pass through)
  const day = d => {
    const s = String(d || ''); if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const x = new Date(s); return isNaN(x) ? '' : x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
  };
  const sign = inv => C().docSign(inv);
  const prodOf = id => C().products.find(p => p.id === id);
  const catOf = it => { const p = it.productId ? prodOf(it.productId) : null; return (p && p.category) || 'Uncategorised'; };
  const has = (hay, q) => !q || lc(hay).includes(lc(q).trim());
  const isPro = () => !(window.HisablyFreemium && !['pro', 'trial'].includes(HisablyFreemium.effectivePlan().key));

  const ALL = [['all', 'All']];
  const catOpts = () => [['', 'All categories']].concat([...new Set(C().products.map(p => p.category).filter(Boolean))].sort().map(c => [c, c]));
  const BAL = [['all', 'All'], ['recv', 'To Receive'], ['pay', 'To Pay'], ['zero', 'Settled']];

  const cvStamp = d => { try { return E.tradeStamp ? E.tradeStamp(d) : ''; } catch (e) { return ''; } };
  const CVTAB = { k: 'conv', label: 'Converted', opts: [['all', 'All'], ['only', 'Converted only'], ['none', 'Not converted']] };
  const cvPass = (R, d) => !R.conv || R.conv === 'all' || (R.conv === 'only') === !!cvStamp(d);

  const D = {};   // report definitions
  const def = (key, o) => { D[key] = Object.assign({ key, period: true, tabs: [], defaults: {}, perm: 'reports' }, o); };

  // ------------------------------------------------------------------ data helpers
  const salesIn = (f, t) => E.brList(C().invoices).filter(i => sign(i) !== 0 && day(i.date) >= f && day(i.date) <= t);
  const pursIn = (f, t) => E.brList(C().purchases).filter(p => day(p.date) >= f && day(p.date) <= t);
  const lineTot = it => (Number(it.price) || 0) * (Number(it.qty) || 0);
  const lineCost = it => { const c = it.cost != null ? Number(it.cost) : (prodOf(it.productId) || {}).cost; return (Number(c) || 0) * (Number(it.qty) || 0); };
  const due = x => Math.max(0, r2((x.total || 0) - (x.paidAmount || 0)));

  // every money event (used by Day Book and All Transactions)
  function events(f, t) {
    const out = [], P = C();
    E.brList(P.invoices).forEach(i => {
      const g = sign(i), d = day(i.date); if (d < f || d > t) return;
      if (g === 0) out.push({ d, date: i.date, ref: i.number, party: i.customerName || 'Walk-in', type: 'Estimate', total: i.total || 0, bal: 0 });
      else out.push({ d, date: i.date, ref: i.number, party: i.customerName || 'Walk-in', type: g > 0 ? 'Sale' : 'Credit Note', conv: cvStamp(i), total: i.total || 0, bal: due(i), pay: (i.meta && i.meta.paymentMode) || '' });
    });
    E.brList(P.purchases).forEach(p => { const d = day(p.date); if (d < f || d > t) return; out.push({ d, date: p.date, ref: p.number, party: p.supplierName || '', type: 'Purchase', conv: cvStamp(p), total: p.total || 0, bal: due(p) }); });
    E.brExp(P.expenses).forEach(e => { const d = day(e.date); if (d < f || d > t) return; out.push({ d, date: e.date, ref: '', party: e.title || e.category || '', type: 'Expense', total: e.amount || 0, out: e.amount || 0, pay: 'Cash' }); });
    P.cashEntries().forEach(c => {
      const d = day(c.date); if (d < f || d > t || /^Expense/.test(c.text || '')) return;
      const tx = c.text || '', ty = c.dir === 'in' ? 'Payment-In' : 'Payment-Out';
      out.push({ d, date: c.date, ref: c.docNo || '', party: c.party || '', type: /^Refund/.test(tx) ? 'Refund' : ty, inn: c.dir === 'in' ? c.amount : 0, out: c.dir === 'out' ? c.amount : 0, pay: c.mode || 'Cash', note: tx });
    });
    out.forEach(e => { e.t = new Date(e.date && /^\d{4}-\d{2}-\d{2}$/.test(String(e.date)) ? e.date + 'T12:00:00' : e.date).getTime() || 0; });
    return out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.t - b.t));
  }
  const EVT = [['all', 'All'], ['Sale', 'Sale'], ['Purchase', 'Purchase'], ['Credit Note', 'Credit Note'], ['Estimate', 'Estimate'], ['Payment-In', 'Payment-In'], ['Payment-Out', 'Payment-Out'], ['Expense', 'Expense']];

  // ------------------------------------------------------------------ reports

  // ---- Sale Report (replaces the older page): period, filters incl. cancelled and repeat customers, preview, PDF, Excel
  const isCx = i => !!(i.meta && i.meta.cancelled);
  def('sale', {
    title: 'Sale Report', group: 'Transaction',
    tabs: [
      { k: 'type', label: 'Txns Type', opts: [['both', 'Sale & Credit Note'], ['sale', 'Sale'], ['cr', 'Credit Note']] },
      { k: 'status', label: 'Status', opts: [['active', 'Active sales'], ['cancelled', 'Cancelled only'], ['all', 'Active + Cancelled']] },
      Object.assign({}, CVTAB),
      { k: 'repeat', label: 'Repeat Sales', opts: [['all', 'All'], ['repeat', 'Repeat customers (2+ sales in period)'], ['first', 'One-time customers']] },
      { k: 'party', label: 'Party', text: true, ph: 'Party name' },
      { k: 'pay', label: 'Payment Status', opts: [['all', 'All'], ['paid', 'Paid'], ['partial', 'Partially paid'], ['unpaid', 'Unpaid']] },
      { k: 'cat', label: 'Item Category', opts: catOpts },
      { k: 'item', label: 'Item Name', text: true, ph: 'Item name' }
    ],
    defaults: { type: 'both', status: 'active', conv: 'all', repeat: 'all', party: '', pay: 'all', cat: '', item: '' },
    build(R, f, t) {
      const inR = i => { const d = day(i.date); return d >= f && d <= t && i.docType !== 'estimate'; };
      let docs = E.brList(C().invoices).filter(i => inR(i) && has(i.customerName || 'Walk-in Customer', R.party));
      docs = docs.filter(i => R.status === 'all' || (R.status === 'cancelled') === isCx(i));
      docs = docs.filter(i => R.type === 'both' || (R.type === 'sale') === (i.docType !== 'return'));
      docs = docs.filter(i => cvPass(R, i));
      // repeat customers are counted over the active sales of the period for the same party
      const cnt = {}; E.brList(C().invoices).filter(i => inR(i) && !isCx(i) && i.docType !== 'return').forEach(i => { const k = lc(i.customerId || i.customerName || 'walk-in customer'); cnt[k] = (cnt[k] || 0) + 1; });
      const kOf = i => lc(i.customerId || i.customerName || 'walk-in customer');
      if (R.repeat === 'repeat') docs = docs.filter(i => (cnt[kOf(i)] || 0) > 1);
      if (R.repeat === 'first') docs = docs.filter(i => (cnt[kOf(i)] || 0) === 1);
      const lineF = !!(R.cat || R.item);
      const rows = [], ids = [], stamps = []; let sale = 0, ret = 0, dueT = 0, cxN = 0, cxAmt = 0;
      docs.sort((a, b) => (day(a.date) < day(b.date) ? 1 : day(a.date) > day(b.date) ? -1 : String(b.number).localeCompare(String(a.number))));
      docs.forEach(i => {
        let amt = i.total || 0, paid = i.paidAmount || 0, dueV = due(i);
        if (lineF) {
          const ls = (i.items || []).filter(it => (!R.cat || catOf(it) === R.cat) && has(it.name, R.item)); if (!ls.length) return;
          amt = r2(ls.reduce((s, it) => s + lineTot(it), 0)); paid = ''; dueV = '';
        } else if (R.pay !== 'all') {
          const d2 = due(i); if (R.pay === 'paid' ? d2 > 0 : R.pay === 'unpaid' ? (i.paidAmount || 0) > 0 : !((i.paidAmount || 0) > 0 && d2 > 0)) return;
        }
        const ret1 = i.docType === 'return', cx = isCx(i);
        if (cx) { cxN++; cxAmt += amt; } else if (ret1) ret += amt; else { sale += amt; dueT += dueV || 0; }
        rows.push([day(i.date), i.number, i.customerName || 'Walk-in Customer', cx ? 'Cancelled' : ret1 ? 'Credit Note' : 'Sale', ret1 && !cx ? -amt : amt, cx ? '' : paid, cx ? '' : dueV]); ids.push(i.id); stamps.push(cvStamp(i));
      });
      return {
        ids,
        summary: [{ l: 'No of Txns', v: String(rows.length) }, { l: 'Total Sale', v: cur() + ' ' + m(sale - ret) }, { l: 'Balance Due', v: cur() + ' ' + m(dueT) }].concat(cxN ? [{ l: 'Cancelled', v: cxN + ' · ' + cur() + ' ' + m(cxAmt) }] : []),
        cols: [{ t: 'Date', k: 'date', al: 'c', w: 70 }, { t: 'Invoice', k: 'txt', w: 78 }, { t: 'Party', k: 'txt' }, { t: 'Type', k: 'txt', w: 70 }, { t: 'Amount', k: 'money' }, { t: 'Paid', k: 'money' }, { t: 'Balance', k: 'money' }].concat(stamps.some(Boolean) ? [{ t: 'Converted', k: 'txt', w: 120 }] : []),
        rows: stamps.some(Boolean) ? rows.map((r, n) => r.concat([stamps[n] || ''])) : rows, note: (lineF ? 'With an item or category filter, Amount is the total of the matching item lines only. ' : '') + 'Cancelled invoices are not counted in Total Sale.', empty: 'No sales match.'
      };
    }
  });

  def('purchase', {
    title: 'Purchase Report', group: 'Transaction',
    tabs: [{ k: 'party', label: 'Party', text: true, ph: 'Party name' }, { k: 'status', label: 'Payment Status', opts: [['all', 'All'], ['paid', 'Paid'], ['partial', 'Partially paid'], ['unpaid', 'Unpaid']] }, Object.assign({}, CVTAB)],
    defaults: { party: '', status: 'all', conv: 'all' },
    build(R, f, t) {
      let r = pursIn(f, t).filter(p => has(p.supplierName, R.party));
      r = r.filter(p => R.status === 'all' || (R.status === 'paid' ? due(p) <= 0 : R.status === 'unpaid' ? (p.paidAmount || 0) <= 0 : (p.paidAmount || 0) > 0 && due(p) > 0));
      r = r.filter(p => cvPass(R, p));
      r.sort((a, b) => (day(a.date) < day(b.date) ? 1 : -1));
      const st = r.map(p => cvStamp(p)), anyC = st.some(Boolean);
      return {
        summary: [{ l: 'No of Txns', v: String(r.length) }, { l: 'Total Purchase', v: cur() + ' ' + m(r.reduce((s, p) => s + (p.total || 0), 0)) }, { l: 'Balance Due', v: cur() + ' ' + m(r.reduce((s, p) => s + due(p), 0)) }],
        cols: [{ t: 'Date', k: 'date', al: 'c', w: 70 }, { t: 'Ref No.', k: 'txt', w: 80 }, { t: 'Party', k: 'txt' }, { t: 'Total', k: 'money', sum: 1 }, { t: 'Paid', k: 'money', sum: 1 }, { t: 'Balance', k: 'money', sum: 1 }].concat(anyC ? [{ t: 'Converted', k: 'txt', w: 120 }] : []),
        ids: r.map(p => p.id), idAct: 'view-purchase',
        rows: r.map((p, n) => [day(p.date), p.number, p.supplierName || '', p.total || 0, p.paidAmount || 0, due(p)].concat(anyC ? [st[n]] : [])), empty: 'No purchases in this period.'
      };
    }
  });

  def('daybook', {
    title: 'Day Book', group: 'Transaction',
    tabs: [{ k: 'type', label: 'Txns Type', opts: EVT }], defaults: { type: 'all' },
    build(R, f, t) {
      const ev = events(f, t).filter(e => e.type !== 'Estimate' && (R.type === 'all' || e.type === R.type)), by = {};
      ev.forEach(e => { (by[e.d] = by[e.d] || []).push(e); });
      const days = Object.keys(by).sort();
      const inn = ev.reduce((s, e) => s + (e.inn || 0), 0), out = ev.reduce((s, e) => s + (e.out || 0), 0);
      return {
        summary: [{ l: 'No of Txns', v: String(ev.length) }, { l: 'Money In', v: cur() + ' ' + m(inn) }, { l: 'Money Out', v: cur() + ' ' + m(out) }],
        cols: [{ t: 'Ref No.', k: 'txt', w: 80 }, { t: 'Party', k: 'txt' }, { t: 'Type', k: 'txt', w: 82 }, { t: 'Total', k: 'money' }, { t: 'Money In', k: 'money', sum: 1 }, { t: 'Money Out', k: 'money', sum: 1 }],
        groups: days.map(d => { const g = by[d]; return { title: K.dmy(d), sub: g.length + ' txns', rows: g.map(e => [e.ref || '', e.party || '', e.type + (e.conv ? ' · ' + e.conv : ''), e.total || '', e.inn || '', e.out || '']), foot: 'In ' + m(g.reduce((s, e) => s + (e.inn || 0), 0)) + '   Out ' + m(g.reduce((s, e) => s + (e.out || 0), 0)) }; }),
        empty: 'No transactions in this period.'
      };
    }
  });

  def('alltxn', {
    title: 'All Transactions', group: 'Transaction',
    tabs: [{ k: 'type', label: 'Txns Type', opts: EVT }, { k: 'party', label: 'Party', text: true, ph: 'Party name' }], defaults: { type: 'all', party: '' },
    build(R, f, t) {
      const ev = events(f, t).filter(e => (R.type === 'all' || e.type === R.type) && has(e.party, R.party));
      return {
        summary: [{ l: 'No of Txns', v: String(ev.length) }, { l: 'Total Amount', v: cur() + ' ' + m(ev.reduce((s, e) => s + (e.total || e.inn || e.out || 0), 0)) }, { l: 'Balance Due', v: cur() + ' ' + m(ev.reduce((s, e) => s + (e.bal || 0), 0)) }],
        cols: [{ t: 'Date', k: 'date', al: 'c', w: 70 }, { t: 'Ref No.', k: 'txt', w: 78 }, { t: 'Party', k: 'txt' }, { t: 'Txn Type', k: 'txt', w: 82 }, { t: 'Payment', k: 'txt', w: 62 }, { t: 'Amount', k: 'money' }, { t: 'Balance', k: 'money' }],
        rows: ev.map(e => [e.d, e.ref || '', e.party || '', e.type + (e.conv ? ' · ' + e.conv : ''), e.pay || '', e.total || e.inn || e.out || 0, e.bal || '']), empty: 'No transactions in this period.'
      };
    }
  });

  def('pl', {
    title: 'Profit & Loss', group: 'Transaction',
    build(R, f, t) {
      const P = C(), sales = salesIn(f, t);
      let sale = 0, ret = 0, cogs = 0;
      sales.forEach(i => { const g = sign(i); if (g > 0) sale += i.total || 0; else ret += i.total || 0; cogs += g * (i.items || []).reduce((s, it) => s + lineCost(it), 0); });
      const purchase = pursIn(f, t).reduce((s, p) => s + (p.total || 0), 0);
      const ex = {}; E.brExp(P.expenses).filter(e => day(e.date) >= f && day(e.date) <= t).forEach(e => { const k = e.category || e.title || 'Other'; ex[k] = (ex[k] || 0) + (e.amount || 0); });
      const exTot = Object.values(ex).reduce((s, v) => s + v, 0);
      const oi = (P.otherIncome || []).filter(x => day(x.date) >= f && day(x.date) <= t).reduce((s, x) => s + (Number(x.amount) || 0), 0);
      const net = sale - ret, gross = net - cogs, np = gross + oi - exTot;
      const cv = E.tradeSummary ? E.tradeSummary(f, t) : null;
      const stockVal = P.products.reduce((s, p) => s + (Number(p.stock) || 0) * (Number(p.cost) || 0), 0);
      return {
        summary: [{ l: 'Net Sales', v: cur() + ' ' + m(net) }, { l: 'Gross Profit', v: cur() + ' ' + m(gross) }, { l: 'Net Profit', v: cur() + ' ' + m(np) }],
        cols: [{ t: 'Particulars', k: 'txt' }, { t: 'Amount', k: 'money', w: 130 }],
        groups: [
          { title: 'Income', rows: [['Sale (+)', sale], ['Credit Note / Sale Return (-)', ret], ['Net Sales', net], ['Other Income (+)', oi]] },
          { title: 'Cost of goods sold', rows: [['Cost of items sold (at purchase price)', cogs], ['Gross Profit', gross]] },
          { title: 'Expenses', rows: Object.keys(ex).sort().map(k => [k, ex[k]]).concat([['Total Expenses', exTot]]) },
          { title: 'Result', rows: [['Net Profit / (Loss)', np]] },
          { title: 'For information', rows: [['Purchases in this period', purchase]].concat(cv && cv.n ? [['Profit from converted trades (already inside Gross Profit)', cv.profit]] : []).concat([['Stock value now (at purchase price)', stockVal]]) }
        ], note: 'Profit uses the purchase price saved on each invoice line. Items without a purchase price count with a cost of 0.'
      };
    }
  });

  // ---- Converted Trades: purchases sold on and sales bought back, with the profit or loss each one made
  def('conv', {
    title: 'Converted Trades (Purchase ⇄ Sale)', group: 'Transaction', perm: 'convert',
    tabs: [
      { k: 'dir', label: 'Direction', opts: [['all', 'All'], ['p2s', 'Purchase → Sale'], ['s2p', 'Sale → Purchase']] },
      { k: 'res', label: 'Result', opts: [['all', 'All'], ['profit', 'Profit only'], ['loss', 'Loss only']] },
      { k: 'party', label: 'Party', text: true, ph: 'Buyer or seller name' },
      { k: 'item', label: 'Item Name', text: true, ph: 'Item name' }
    ],
    defaults: { dir: 'all', res: 'all', party: '', item: '' },
    build(R, f, t) {
      let rs = (E.tradeRecords ? E.tradeRecords() : []).filter(r => r.day >= f && r.day <= t);
      rs = rs.filter(r => (R.dir === 'all' || r.dir === R.dir) && (R.res === 'all' || (R.res === 'profit' ? r.profit >= 0 : r.profit < 0))
        && has(r.buyer + ' ' + r.seller, R.party) && (!R.item || r.lines.some(l => has(l.name, R.item))));
      const sum = k => r2(rs.reduce((s, r) => s + r[k], 0)), prof = sum('profit');
      return {
        summary: [{ l: 'Conversions', v: String(rs.length) }, { l: 'Sale value', v: cur() + ' ' + m(sum('sale')) }, { l: 'Cost', v: cur() + ' ' + m(sum('cost')) }, { l: prof < 0 ? 'Net Loss' : 'Net Profit', v: cur() + ' ' + m(Math.abs(prof)) }],
        cols: [{ t: 'Date', k: 'date', al: 'c', w: 70 }, { t: 'Type', k: 'txt', w: 96 }, { t: 'From', k: 'txt', w: 74 }, { t: 'To', k: 'txt', w: 74 }, { t: 'Bought from / Sold to', k: 'txt' }, { t: 'Items', k: 'txt' }, { t: 'Qty', k: 'qty', sum: 1 }, { t: 'Cost', k: 'money', sum: 1 }, { t: 'Sale', k: 'money', sum: 1 }, { t: 'Profit / Loss', k: 'money', sum: 1 }],
        ids: rs.map(r => r.id), idAct: 'tr-open',
        rows: rs.map(r => [r.day, r.label, r.fromNo, r.toNo, r.partyText, r.lines.map(l => l.name + ' ×' + l.qty).join(', '), r.qty, r.cost, r.sale, r.profit]),
        note: 'Profit = sale value minus purchase cost of the converted quantity. It is already counted in Profit & Loss, Party Profit and Daily Ledger through the invoice line costs. Stock is never added or removed by a conversion.',
        empty: 'No converted trades in this period.'
      };
    }
  });

  def('cashflow', {
    title: 'Cashflow', group: 'Transaction',
    tabs: [{ k: 'mode', label: 'Payment Mode', opts: [['all', 'All'], ['cash', 'Cash'], ['other', 'Bank / Other']] }, { k: 'dir', label: 'Direction', opts: [['all', 'All'], ['in', 'Cash In'], ['out', 'Cash Out']] }],
    defaults: { mode: 'all', dir: 'all' },
    build(R, f, t) {
      const ok = c => (R.mode === 'all' || (R.mode === 'cash') === ((c.mode || 'Cash') === 'Cash')) && (R.dir === 'all' || c.dir === R.dir);
      const all = C().cashEntries().filter(ok).map(c => Object.assign({ d: day(c.date) }, c)).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.t - b.t));
      let open = 0; all.forEach(c => { if (c.d < f) open += c.dir === 'in' ? c.amount : -c.amount; });
      const rows = all.filter(c => c.d >= f && c.d <= t); let bal = open;
      const inn = rows.reduce((s, c) => s + (c.dir === 'in' ? c.amount : 0), 0), out = rows.reduce((s, c) => s + (c.dir === 'out' ? c.amount : 0), 0);
      return {
        summary: [{ l: 'Opening', v: cur() + ' ' + m(open) }, { l: 'Cash In', v: cur() + ' ' + m(inn) }, { l: 'Cash Out', v: cur() + ' ' + m(out) }, { l: 'Closing', v: cur() + ' ' + m(open + inn - out) }],
        cols: [{ t: 'Date', k: 'date', al: 'c', w: 70 }, { t: 'Details', k: 'txt' }, { t: 'Party', k: 'txt' }, { t: 'Mode', k: 'txt', w: 56 }, { t: 'Cash In', k: 'money', sum: 1 }, { t: 'Cash Out', k: 'money', sum: 1 }, { t: 'Balance', k: 'money' }],
        rows: rows.map(c => { bal += c.dir === 'in' ? c.amount : -c.amount; return [c.d, c.text || '', c.party || '', c.mode || 'Cash', c.dir === 'in' ? c.amount : '', c.dir === 'out' ? c.amount : '', r2(bal)]; }), empty: 'No cash movement in this period.'
      };
    }
  });

  def('pstmt', {
    title: 'Party Statement', group: 'Party',
    tabs: [{ k: 'party', label: 'Party', text: true, ph: 'Type the party name' }], defaults: { party: '' },
    build(R, f, t) {
      const q = lc(R.party).trim(); if (!q) return { need: 'Pick a party in Filters to see its statement.', cols: [{ t: 'Date', k: 'date' }], rows: [], summary: [] };
      const cs = C().customers, c = cs.find(x => lc(x.name) === q) || cs.find(x => lc(x.name).includes(q));
      const pur = E.brList(C().purchases).filter(p => lc(p.supplierName) === q || (c && lc(p.supplierName) === lc(c.name)));
      if (!c && !pur.length) return { need: 'No party found with that name.', cols: [{ t: 'Date', k: 'date' }], rows: [], summary: [] };
      let rows = c ? C().customerLedger(c).map(r => ({ d: day(r.date), text: r.text, debit: r.debit || 0, credit: r.credit || 0 })) : [];
      pur.forEach(p => { rows.push({ d: day(p.date), text: 'Purchase ' + p.number, debit: 0, credit: p.total || 0 }); if ((p.paidAmount || 0) > 0) rows.push({ d: day(p.date), text: 'Paid for ' + p.number, debit: p.paidAmount, credit: 0 }); });
      rows.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
      let bal = 0; const open = rows.filter(r => r.d < f).reduce((s, r) => s + r.debit - r.credit, 0); bal = open;
      const inR = rows.filter(r => r.d >= f && r.d <= t), name = c ? c.name : R.party;
      const dr = inR.reduce((s, r) => s + r.debit, 0), cr = inR.reduce((s, r) => s + r.credit, 0);
      return {
        extraTitle: name, subtitle: [name + (c && c.phone ? ' · ' + c.phone : '')],
        summary: [{ l: 'Opening', v: cur() + ' ' + m(open) }, { l: 'Total Debit', v: cur() + ' ' + m(dr) }, { l: 'Total Credit', v: cur() + ' ' + m(cr) }, { l: 'Closing', v: cur() + ' ' + m(open + dr - cr) }],
        cols: [{ t: 'Date', k: 'date', al: 'c', w: 70 }, { t: 'Description', k: 'txt' }, { t: 'Debit (Sale / Paid)', k: 'money', sum: 1 }, { t: 'Credit (Received / Bought)', k: 'money', sum: 1 }, { t: 'Balance', k: 'money' }],
        rows: [[f, 'Opening balance', '', '', r2(open)]].concat(inR.map(r => { bal += r.debit - r.credit; return [r.d, r.text, r.debit || '', r.credit || '', r2(bal)]; })),
        note: 'Positive balance = the party owes you. Negative = you owe the party.', empty: 'No entries.'
      };
    }
  });

  def('parties', {
    title: 'All Parties Report', group: 'Party', period: false,
    tabs: [{ k: 'bal', label: 'Balance', opts: BAL }, { k: 'group', label: 'Party Group', text: true, ph: 'Group name' }, { k: 'party', label: 'Party', text: true, ph: 'Party name' }],
    defaults: { bal: 'all', group: '', party: '' },
    build(R) {
      const net = c => (E.pty && E.pty.netOf) ? E.pty.netOf(c) : (C().customerBalance(c.id, c.name, c.phone).due || 0);
      let r = C().customers.filter(c => has(c.name, R.party) && has(c.group, R.group)).map(c => ({ c, n: net(c) }));
      r = r.filter(x => R.bal === 'all' || (R.bal === 'recv' ? x.n > 0 : R.bal === 'pay' ? x.n < 0 : x.n === 0));
      r.sort((a, b) => lc(a.c.name) < lc(b.c.name) ? -1 : 1);
      const recv = r.reduce((s, x) => s + Math.max(0, x.n), 0), pay = r.reduce((s, x) => s + Math.max(0, -x.n), 0);
      return {
        subtitle: ['As of ' + K.dmy(day(new Date()))],
        summary: [{ l: 'Parties', v: String(r.length) }, { l: 'To Receive', v: cur() + ' ' + m(recv) }, { l: 'To Pay', v: cur() + ' ' + m(pay) }],
        cols: [{ t: 'Party', k: 'txt' }, { t: 'Phone', k: 'txt', w: 96 }, { t: 'Group', k: 'txt', w: 80 }, { t: 'To Receive', k: 'money', sum: 1 }, { t: 'To Pay', k: 'money', sum: 1 }],
        rows: r.map(x => [x.c.name, x.c.phone || '', x.c.group || '', x.n > 0 ? x.n : '', x.n < 0 ? -x.n : '']), empty: 'No parties match.'
      };
    }
  });

  // sale/purchase totals per party + per item (shared by several reports)
  function partyItem(f, t) {
    const rows = [];   // {party, item, cat, sq, sa, pq, pa, cost}
    salesIn(f, t).forEach(i => { const g = sign(i); if (g === 0) return; (i.items || []).forEach(it => rows.push({ party: i.customerName || 'Walk-in', item: it.name, cat: catOf(it), sq: g * (Number(it.qty) || 0), sa: g * lineTot(it), pq: 0, pa: 0, cost: g * lineCost(it) })); });
    pursIn(f, t).forEach(p => (p.items || []).forEach(it => rows.push({ party: p.supplierName || '', item: it.name, cat: catOf(it), sq: 0, sa: 0, pq: Number(it.qty) || 0, pa: lineTot(it), cost: 0 })));
    return rows;
  }
  const agg = (rows, keyFn) => { const o = {}; rows.forEach(r => { const k = keyFn(r); const a = o[k] = o[k] || { sq: 0, sa: 0, pq: 0, pa: 0, cost: 0 }; a.sq += r.sq; a.sa += r.sa; a.pq += r.pq; a.pa += r.pa; a.cost += r.cost; }); return o; };
  const names = o => Object.keys(o).sort((a, b) => lc(a) < lc(b) ? -1 : 1);

  def('pparty', {
    title: 'Sale / Purchase Report By Party', group: 'Party',
    tabs: [{ k: 'party', label: 'Party', text: true, ph: 'Party name' }], defaults: { party: '' },
    build(R, f, t) {
      const a = agg(partyItem(f, t).filter(r => has(r.party, R.party)), r => r.party || 'Unnamed'), ph = {};
      C().customers.forEach(c => { ph[c.name] = c.phone || ''; });
      const ks = names(a);
      return {
        summary: [{ l: 'Parties', v: String(ks.length) }, { l: 'Total Sale', v: cur() + ' ' + m(ks.reduce((s, k) => s + a[k].sa, 0)) }, { l: 'Total Purchase', v: cur() + ' ' + m(ks.reduce((s, k) => s + a[k].pa, 0)) }],
        cols: [{ t: 'Party', k: 'txt' }, { t: 'Phone', k: 'txt', w: 96 }, { t: 'Sale Amount', k: 'money', sum: 1 }, { t: 'Purchase Amount', k: 'money', sum: 1 }],
        rows: ks.map(k => [k, ph[k] || '', a[k].sa || '', a[k].pa || '']), empty: 'Nothing sold or bought in this period.'
      };
    }
  });

  const itemCols = [{ t: 'Item', k: 'txt' }, { t: 'Sale Qty', k: 'qty', sum: 1 }, { t: 'Sale Amount', k: 'money', sum: 1 }, { t: 'Purchase Qty', k: 'qty', sum: 1 }, { t: 'Purchase Amount', k: 'money', sum: 1 }];
  def('pitem', {
    title: 'Party Report By Item', group: 'Party',
    tabs: [{ k: 'party', label: 'Party', text: true, ph: 'Party name' }, { k: 'item', label: 'Item', text: true, ph: 'Item name' }], defaults: { party: '', item: '' },
    build(R, f, t) {
      const rows = partyItem(f, t).filter(r => has(r.party, R.party) && has(r.item, R.item)), byP = {};
      rows.forEach(r => { (byP[r.party || 'Unnamed'] = byP[r.party || 'Unnamed'] || []).push(r); });
      const ks = names(byP);
      return {
        summary: [{ l: 'Parties', v: String(ks.length) }, { l: 'Total Sale', v: cur() + ' ' + m(rows.reduce((s, r) => s + r.sa, 0)) }, { l: 'Total Purchase', v: cur() + ' ' + m(rows.reduce((s, r) => s + r.pa, 0)) }],
        cols: itemCols,
        groups: ks.map(k => { const a = agg(byP[k], r => r.item); return { title: k, rows: names(a).map(n => [n, a[n].sq || '', a[n].sa || '', a[n].pq || '', a[n].pa || '']) }; }), empty: 'Nothing in this period.'
      };
    }
  });
  def('ibyparty', {
    title: 'Item Report By Party', group: 'Item / Stock',
    tabs: [{ k: 'item', label: 'Item', text: true, ph: 'Item name' }, { k: 'party', label: 'Party', text: true, ph: 'Party name' }], defaults: { item: '', party: '' },
    build(R, f, t) {
      const rows = partyItem(f, t).filter(r => has(r.party, R.party) && has(r.item, R.item)), byI = {};
      rows.forEach(r => { (byI[r.item] = byI[r.item] || []).push(r); });
      const ks = names(byI);
      return {
        summary: [{ l: 'Items', v: String(ks.length) }, { l: 'Total Sale', v: cur() + ' ' + m(rows.reduce((s, r) => s + r.sa, 0)) }, { l: 'Total Purchase', v: cur() + ' ' + m(rows.reduce((s, r) => s + r.pa, 0)) }],
        cols: [{ t: 'Party', k: 'txt' }].concat(itemCols.slice(1)),
        groups: ks.map(k => { const a = agg(byI[k], r => r.party || 'Unnamed'); return { title: k, rows: names(a).map(n => [n, a[n].sq || '', a[n].sa || '', a[n].pq || '', a[n].pa || '']) }; }), empty: 'Nothing in this period.'
      };
    }
  });

  def('ppl', {
    title: 'Party Wise Profit & Loss', group: 'Party', pro: true,
    tabs: [{ k: 'party', label: 'Party', text: true, ph: 'Party name' }], defaults: { party: '' },
    build(R, f, t) {
      const a = agg(partyItem(f, t).filter(r => r.sa || r.cost).filter(r => has(r.party, R.party)), r => r.party || 'Walk-in'), ks = names(a);
      const tp = ks.reduce((s, k) => s + a[k].sa - a[k].cost, 0);
      return {
        summary: [{ l: 'Total Sale', v: cur() + ' ' + m(ks.reduce((s, k) => s + a[k].sa, 0)) }, { l: 'Cost', v: cur() + ' ' + m(ks.reduce((s, k) => s + a[k].cost, 0)) }, { l: 'Profit', v: cur() + ' ' + m(tp) }],
        cols: [{ t: 'Party', k: 'txt' }, { t: 'Sale Amount', k: 'money', sum: 1 }, { t: 'Cost', k: 'money', sum: 1 }, { t: 'Profit / Loss', k: 'money', sum: 1 }],
        rows: ks.map(k => [k, a[k].sa, a[k].cost, r2(a[k].sa - a[k].cost)]), empty: 'No sales in this period.'
      };
    }
  });

  // ---- item / stock
  const stockStatus = [['all', 'All'], ['in', 'In stock'], ['low', 'Low stock'], ['out', 'Out of stock']];
  // stock quantity of every item on a past date: today's stock with the later movements taken back
  const stockOn = asof => {
    const out = new Map(), md = E.moveDateFn ? E.moveDateFn() : (m => m.date);
    C().products.forEach(p => out.set(p.id, Number(p.stock) || 0));
    E.brMoves(C().stockMovements).forEach(m => {
      if (!m || !out.has(m.productId)) return;
      const k = day(md(m)); if (!(k > asof)) return;
      const both = m.innQty != null || m.outQty != null, t = String(m.type || '').toLowerCase();
      const inn = both ? (Number(m.innQty) || 0) : ((t === 'in' || t === 'purchase' || t === 'return' || t === 'opening') ? Math.abs(Number(m.qty) || 0) : 0);
      const o = both ? (Number(m.outQty) || 0) : (inn ? 0 : Math.abs(Number(m.qty) || 0));
      out.set(m.productId, r3(out.get(m.productId) - inn + o));
    });
    return out;
  };
  const statusOf = p => { const s = Number(p.stock) || 0; return s <= 0 ? 'out' : s <= C().lowLimit(p) ? 'low' : 'in'; };
  def('stock', {
    title: 'Stock Summary Report', group: 'Item / Stock', period: false, asof: true,
    tabs: [{ k: 'cat', label: 'Item Category', opts: catOpts }, { k: 'status', label: 'Stock Status', opts: stockStatus }, { k: 'item', label: 'Item Name', text: true, ph: 'Item name' }],
    defaults: { cat: '', status: 'all', item: '', asof: '' },
    build(R) {
      const AS = R.asof && R.asof < day(new Date()) ? R.asof : '', SM = AS ? stockOn(AS) : null, qOf = p => SM ? (SM.get(p.id) || 0) : (Number(p.stock) || 0);
      const r = C().products.filter(p => (!R.cat || p.category === R.cat) && (R.status === 'all' || statusOf(p) === R.status) && has(p.name, R.item)).sort((a, b) => lc(a.name) < lc(b.name) ? -1 : 1);
      const val = p => qOf(p) * (Number(p.cost) || 0);
      return {
        subtitle: ['As of ' + K.dmy(AS || day(new Date()))],
        summary: [{ l: 'Items', v: String(r.length) }, { l: 'Stock Qty', v: String(r3(r.reduce((s, p) => s + qOf(p), 0))) }, { l: 'Stock Value', v: cur() + ' ' + m(r.reduce((s, p) => s + val(p), 0)) }],
        cols: [{ t: 'Item', k: 'txt' }, { t: 'Category', k: 'txt', w: 90 }, { t: 'Sale Price', k: 'money' }, { t: 'Purchase Price', k: 'money' }, { t: 'Stock Qty', k: 'qty', sum: 1 }, { t: 'Stock Value', k: 'money', sum: 1 }],
        rows: r.map(p => [p.name, p.category || '', p.price || 0, p.cost || 0, qOf(p), r2(val(p))]), note: 'Stock value = stock quantity x purchase price' + (AS ? ' (quantities on ' + K.dmy(AS) + ' worked out from the stock register; prices are today\'s).' : '.'), empty: 'No items match.'
      };
    }
  });
  def('low', {
    title: 'Low Stock Summary Report', group: 'Item / Stock', period: false,
    tabs: [{ k: 'cat', label: 'Item Category', opts: catOpts }], defaults: { cat: '' },
    build(R) {
      const r = C().products.filter(p => (!R.cat || p.category === R.cat) && (Number(p.stock) || 0) <= C().lowLimit(p)).sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0));
      return {
        subtitle: ['As of ' + K.dmy(day(new Date()))],
        summary: [{ l: 'Low stock items', v: String(r.length) }, { l: 'Out of stock', v: String(r.filter(p => (Number(p.stock) || 0) <= 0).length) }],
        cols: [{ t: 'Item', k: 'txt' }, { t: 'Category', k: 'txt', w: 90 }, { t: 'Stock Qty', k: 'qty' }, { t: 'Min Qty', k: 'qty' }, { t: 'Short By', k: 'qty' }],
        rows: r.map(p => { const lim = C().lowLimit(p), s = Number(p.stock) || 0; return [p.name, p.category || '', s, lim, Math.max(0, r3(lim - s))]; }), empty: 'No low stock items.'
      };
    }
  });
  def('idetail', {
    title: 'Item Detail Report', group: 'Item / Stock',
    tabs: [{ k: 'cat', label: 'Item Category', opts: catOpts }, { k: 'item', label: 'Item Name', text: true, ph: 'Item name' }, { k: 'only', label: 'Show', opts: [['1', 'Items with activity'], ['0', 'All items']] }],
    defaults: { cat: '', item: '', only: '1' },
    build(R, f, t) {
      const pi = agg(partyItem(f, t), r => r.item), rows = [];
      C().products.filter(p => (!R.cat || p.category === R.cat) && has(p.name, R.item)).sort((a, b) => lc(a.name) < lc(b.name) ? -1 : 1).forEach(p => {
        const L = (E.stkLedger ? E.stkLedger(p.id) : []), inR = L.filter(x => day(x.date) >= f && day(x.date) <= t);
        const before = L.filter(x => day(x.date) < f), open = before.length ? before[before.length - 1].bal : (inR.length ? inR[0].prev : Number(p.stock) || 0);
        const inn = inR.reduce((s, x) => s + (x.inn || 0), 0), out = inR.reduce((s, x) => s + (x.out || 0), 0), a = pi[p.name] || {};
        if (R.only === '1' && !inR.length && !a.sa && !a.pa) return;
        rows.push([p.name, p.category || '', r3(open), r3(inn), r3(out), r3(open + inn - out), a.sa || '', a.pa || '']);
      });
      return {
        summary: [{ l: 'Items', v: String(rows.length) }, { l: 'Total In', v: String(r3(rows.reduce((s, r) => s + r[3], 0))) }, { l: 'Total Out', v: String(r3(rows.reduce((s, r) => s + r[4], 0))) }],
        cols: [{ t: 'Item', k: 'txt' }, { t: 'Category', k: 'txt', w: 80 }, { t: 'Opening', k: 'qty' }, { t: 'In', k: 'qty', sum: 1 }, { t: 'Out', k: 'qty', sum: 1 }, { t: 'Closing', k: 'qty' }, { t: 'Sale Amount', k: 'money', sum: 1 }, { t: 'Purchase Amount', k: 'money', sum: 1 }],
        rows, note: 'In and Out come from the stock register (sales, purchases, returns and adjustments).', empty: 'No item activity in this period.'
      };
    }
  });
  def('ipl', {
    title: 'Item Wise Profit & Loss', group: 'Item / Stock',
    tabs: [{ k: 'cat', label: 'Item Category', opts: catOpts }, { k: 'item', label: 'Item Name', text: true, ph: 'Item name' }], defaults: { cat: '', item: '' },
    build(R, f, t) {
      const a = agg(partyItem(f, t).filter(r => (r.sa || r.cost || r.sq) && (!R.cat || r.cat === R.cat) && has(r.item, R.item)), r => r.item), ks = names(a);
      const tp = ks.reduce((s, k) => s + a[k].sa - a[k].cost, 0);
      return {
        summary: [{ l: 'Total Sale', v: cur() + ' ' + m(ks.reduce((s, k) => s + a[k].sa, 0)) }, { l: 'Cost', v: cur() + ' ' + m(ks.reduce((s, k) => s + a[k].cost, 0)) }, { l: 'Profit', v: cur() + ' ' + m(tp) }],
        cols: [{ t: 'Item', k: 'txt' }, { t: 'Sale Qty', k: 'qty', sum: 1 }, { t: 'Sale Amount', k: 'money', sum: 1 }, { t: 'Cost', k: 'money', sum: 1 }, { t: 'Profit / Loss', k: 'money', sum: 1 }],
        rows: ks.map(k => [k, a[k].sq, a[k].sa, a[k].cost, r2(a[k].sa - a[k].cost)]), empty: 'No sales in this period.'
      };
    }
  });
  def('icat', {
    title: 'Sale / Purchase Report By Item Category', group: 'Item / Stock',
    tabs: [{ k: 'cat', label: 'Item Category', opts: catOpts }], defaults: { cat: '' },
    build(R, f, t) {
      const rows = partyItem(f, t).filter(r => !R.cat || r.cat === R.cat), a = agg(rows, r => r.cat), ks = names(a);
      return {
        summary: [{ l: 'Categories', v: String(ks.length) }, { l: 'Total Sale', v: cur() + ' ' + m(ks.reduce((s, k) => s + a[k].sa, 0)) }, { l: 'Total Purchase', v: cur() + ' ' + m(ks.reduce((s, k) => s + a[k].pa, 0)) }],
        cols: [{ t: 'Category', k: 'txt' }].concat(itemCols.slice(1)), rows: ks.map(k => [k, a[k].sq || '', a[k].sa || '', a[k].pq || '', a[k].pa || '']), empty: 'Nothing in this period.'
      };
    }
  });
  def('scat', {
    title: 'Stock Summary By Item Category', group: 'Item / Stock', period: false, asof: true, defaults: { asof: '' },
    build(R) {
      const AS = R && R.asof && R.asof < day(new Date()) ? R.asof : '', SM = AS ? stockOn(AS) : null;
      const o = {}; C().products.forEach(p => { const k = p.category || 'Uncategorised', a = o[k] = o[k] || { n: 0, q: 0, v: 0 }, q = SM ? (SM.get(p.id) || 0) : (Number(p.stock) || 0); a.n++; a.q += q; a.v += q * (Number(p.cost) || 0); });
      const ks = names(o);
      return {
        subtitle: ['As of ' + K.dmy(AS || day(new Date()))],
        summary: [{ l: 'Categories', v: String(ks.length) }, { l: 'Stock Qty', v: String(r3(ks.reduce((s, k) => s + o[k].q, 0))) }, { l: 'Stock Value', v: cur() + ' ' + m(ks.reduce((s, k) => s + o[k].v, 0)) }],
        cols: [{ t: 'Category', k: 'txt' }, { t: 'Items', k: 'num', sum: 1 }, { t: 'Stock Qty', k: 'qty', sum: 1 }, { t: 'Stock Value', k: 'money', sum: 1 }], rows: ks.map(k => [k, o[k].n, r3(o[k].q), r2(o[k].v)]), empty: 'No items yet.'
      };
    }
  });

  // ---- expenses
  const expCats = () => [['', 'All categories']].concat([...new Set(E.brExp(C().expenses).map(e => e.category || e.title || 'Other'))].sort().map(c => [c, c]));
  def('exp', {
    title: 'Expense Transaction Report', group: 'Expense',
    tabs: [{ k: 'cat', label: 'Expense Category', opts: expCats }], defaults: { cat: '' },
    build(R, f, t) {
      const r = E.brExp(C().expenses).filter(e => day(e.date) >= f && day(e.date) <= t && (!R.cat || (e.category || e.title || 'Other') === R.cat)).sort((a, b) => day(a.date) < day(b.date) ? 1 : -1);
      return {
        summary: [{ l: 'No of Txns', v: String(r.length) }, { l: 'Total Expense', v: cur() + ' ' + m(r.reduce((s, e) => s + (e.amount || 0), 0)) }],
        cols: [{ t: 'Date', k: 'date', al: 'c', w: 70 }, { t: 'Category', k: 'txt', w: 110 }, { t: 'Details', k: 'txt' }, { t: 'Amount', k: 'money', sum: 1 }],
        rows: r.map(e => [day(e.date), e.category || e.title || 'Other', e.note || e.title || '', e.amount || 0]), empty: 'No expenses in this period.'
      };
    }
  });
  def('expcat', {
    title: 'Expense Category Report', group: 'Expense',
    build(R, f, t) {
      const o = {}; E.brExp(C().expenses).filter(e => day(e.date) >= f && day(e.date) <= t).forEach(e => { const k = e.category || e.title || 'Other'; const a = o[k] = o[k] || { n: 0, v: 0 }; a.n++; a.v += e.amount || 0; });
      const ks = Object.keys(o).sort((a, b) => o[b].v - o[a].v);
      return {
        summary: [{ l: 'Categories', v: String(ks.length) }, { l: 'Total Expense', v: cur() + ' ' + m(ks.reduce((s, k) => s + o[k].v, 0)) }],
        cols: [{ t: 'Category', k: 'txt' }, { t: 'Txns', k: 'num', sum: 1 }, { t: 'Amount', k: 'money', sum: 1 }], rows: ks.map(k => [k, o[k].n, r2(o[k].v)]), empty: 'No expenses in this period.'
      };
    }
  });

  // ---- accounts as of today
  const bsData = () => {
    const P = C(), nt = P.netTotals(), pay = P.totalGive(), ex = P.expenses.reduce((s, e) => s + (e.amount || 0), 0), cash = P.cashInHandBalance();
    const stock = P.products.reduce((s, p) => s + (Number(p.stock) || 0) * (Number(p.cost) || Number(p.price) || 0), 0);
    return { nt, pay, ex, cash, stock };
  };
  def('trial', {
    title: 'Trial Balance', group: 'Transaction', period: false,
    build() {
      const x = bsData(), rows = [['Cash in hand', x.cash, 0], ['Stock value', x.stock, 0], ['Receivables (You will Get)', x.nt.receivable, 0], ['Payables (You will Give)', 0, x.pay], ['Sales', 0, x.nt.revenue], ['Cost of goods sold', x.nt.cogs, 0], ['Expenses', x.ex, 0]];
      const dr = rows.reduce((s, r) => s + r[1], 0), cr = rows.reduce((s, r) => s + r[2], 0);
      return { subtitle: ['As of ' + K.dmy(day(new Date()))], summary: [{ l: 'Total Debit', v: cur() + ' ' + m(dr) }, { l: 'Total Credit', v: cur() + ' ' + m(cr) }],
        cols: [{ t: 'Account', k: 'txt' }, { t: 'Debit', k: 'money', sum: 1 }, { t: 'Credit', k: 'money', sum: 1 }], rows: rows.map(r => [r[0], r[1] || '', r[2] || '']) };
    }
  });
  def('bsheet', {
    title: 'Balance Sheet', group: 'Transaction', period: false,
    build() {
      const P = C(), x = bsData(), bank = P.banks.reduce((s, b) => s + P.bankBalance(b.id), 0), loan = P.loans.reduce((s, l) => s + (Number(l.balance != null ? l.balance : l.amount) || 0), 0);
      const assets = x.cash + bank + x.stock + x.nt.receivable, liab = x.pay + loan;
      return { subtitle: ['As of ' + K.dmy(day(new Date()))], summary: [{ l: 'Assets', v: cur() + ' ' + m(assets) }, { l: 'Liabilities', v: cur() + ' ' + m(liab) }, { l: 'Equity', v: cur() + ' ' + m(assets - liab) }],
        cols: [{ t: 'Particulars', k: 'txt' }, { t: 'Amount', k: 'money', w: 130 }],
        groups: [{ title: 'Assets', rows: [['Cash in hand', x.cash], ['Bank accounts', bank], ['Stock value', x.stock], ['Receivables', x.nt.receivable], ['Total Assets', assets]] }, { title: 'Liabilities', rows: [['Payables', x.pay], ['Loans', loan], ['Total Liabilities', liab]] }, { title: 'Equity', rows: [['Owner equity (Assets - Liabilities)', assets - liab]] }] };
    }
  });

  // ------------------------------------------------------------------ engine
  const ST = {};
  E.inputs['rk-asof'] = el => { const R = stateOf(el.dataset.ns); if (R) { R.asof = el.value; C().render(); } };
  const stateOf = k => (ST[k] = ST[k] || Object.assign({ range: 'month', from: '', to: '' }, D[k].defaults));
  const optLabel = (tab, v) => { const o = typeof tab.opts === 'function' ? tab.opts() : tab.opts; const x = (o || []).find(y => String(y[0]) === String(v)); return x ? x[1] : v; };
  const filterTexts = (d, R) => d.tabs.map(t => { const v = R[t.k]; if (v == null || v === '' || v === d.defaults[t.k]) return null; return t.label + ': ' + (t.text ? v : optLabel(t, v)); }).filter(Boolean);

  function model(key) {
    const d = D[key], R = stateOf(key), [f, t] = d.period ? K.rangeOf(R) : ['', ''], b = d.build(R, f, t);
    if (b.need) return Object.assign({ title: d.title, file: d.title }, b);
    const sub = b.subtitle || (d.period ? [K.fullDate(f) + ' to ' + K.fullDate(t)] : []);
    return Object.assign({}, b, { title: d.title, file: d.title + (d.period ? '-' + f + '-to-' + t : ''), subtitle: sub, filters: filterTexts(d, R) });
  }
  function useModel(key) { K.use(() => { const m0 = model(key); if (m0.need) throw new Error(m0.need); return m0; }); }

  function tableHTML(mo) {
    const cell = (v, c) => { if (v == null || v === '') return ''; if (c.k === 'date') return K.dmy(v); if (c.k === 'money') return m(v); if (c.k === 'qty') return String(r3(v)); return String(v); };
    const th = `<tr>${mo.cols.map(c => `<th>${h(c.t)}</th>`).join('')}</tr>`;
    let rowN = -1;
    const tr = r => { rowN++; const id = mo.ids && mo.ids[rowN]; return `<tr${id ? ` class="rp-tap" data-action="${mo.idAct || 'view-invoice'}" data-id="${h(id)}"` : ''}>${mo.cols.map((c, j) => `<td class="${c.k === 'txt' ? 'l' : 'r'} ${c.t === 'Type' && r[j] === 'Cancelled' ? 'cx' : ''}">${K.isItemCol(c) ? K.thumbName(r[j], 22) : ''}${h(cell(r[j], c))}</td>`).join('')}</tr>`; };
    let body = '', n = 0; const LIM = 200;
    if (mo.groups) { mo.groups.forEach(g => { if (n >= LIM) return; body += `<tr class="g"><td colspan="${mo.cols.length}">${K.thumbId(g.pid, 24)}${h(g.title)}${g.sub ? ' · ' + h(g.sub) : ''}</td></tr>`; g.rows.forEach(r => { if (n++ < LIM) body += tr(r); }); }); }
    else (mo.rows || []).forEach(r => { if (n++ < LIM) body += tr(r); });
    const total = mo.groups ? mo.groups.reduce((s, g) => s + g.rows.length, 0) : (mo.rows || []).length;
    if (!total) return `<div class="sr-empty">${h(mo.empty || 'Nothing to show.')}</div>`;
    return `<div class="rp-wrap"><table class="rp-t" style="min-width:${mo.cols.length > 3 ? mo.cols.length * 88 : 0}px"><thead>${th}</thead><tbody>${body}</tbody></table></div>` + (total > LIM ? `<div class="rp-more">Showing first ${LIM} of ${total} rows. PDF and Excel contain everything.</div>` : '') + (mo.note ? `<div class="rp-note">${h(mo.note)}</div>` : '');
  }

  const view = key => {
    const d = D[key];
    return {
      title: d.title, perm: d.perm,
      right: () => K.headBtns(),
      html: () => {
        const R = stateOf(key);
        if (d.pro && !isPro()) return `<div class="fade-in"><div class="empty-state"><h3>Pro feature</h3><p>${h(d.title)} is available on Pro / Lifetime.</p><button class="btn btn-primary" data-action="open-plans">Upgrade</button></div></div>`;
        useModel(key);
        let mo, err = '';
        try { mo = model(key); } catch (e) { err = e.message; }
        const spec = (K.filterSpecs[key] = K.filterSpecs[key] || {
          tabs: d.tabs, defaults: d.defaults,
          get: () => { const o = {}; d.tabs.forEach(t => { o[t.k] = stateOf(key)[t.k]; }); return o; },
          set: dd => Object.assign(stateOf(key), dd)
        });
        const chips = d.tabs.map(t => [t.k, t.label, (R[t.k] === '' || R[t.k] == null) ? 'All' : (t.text ? R[t.k] : optLabel(t, R[t.k]))]);
        const sub = mo && mo.subtitle && !d.period ? `<div class="rp-sub">${h(mo.subtitle.join(' · '))}</div>` : '';
        return `<div class="sr rp fade-in">
          ${d.period ? K.periodBar(key, R) : ''}${d.asof ? `<div class="sr-top"><div class="sr-dts" style="width:100%"><span class="sr-to" style="padding:0 8px 0 0">AS OF</span><input type="date" class="sr-dt" data-ch="rk-asof" data-ns="${key}" value="${h(R.asof || day(new Date()))}" max="${h(day(new Date()))}" aria-label="As of date"></div></div>` : ''}
          ${d.tabs.length ? K.chips(key, chips) : ''}${sub}
          <div class="sr-body">
            ${err ? `<div class="sr-empty">${h(err)}</div>` : ''}
            ${mo && mo.need ? `<div class="sr-empty">${h(mo.need)}</div>` : ''}
            ${mo && !mo.need ? `<div class="sr-sum rp-sum">${(mo.summary || []).map(x => `<div><small>${h(x.l)}</small><b>${h(x.v)}</b></div>`).join('')}</div>${tableHTML(mo)}` : ''}
          </div></div>`;
      }
    };
  };
  Object.keys(D).forEach(k => { E.views['rep-' + k] = view(k); });
  // the older screens now open the new ones, so every entry point gets Preview / PDF / Excel
  E.views['sale-report'] = view('sale');
  E.openSaleReport = key => { const S = stateOf('sale'); S.range = key || 'month'; C().setView('rep-sale'); };
  A['sr-open-month'] = () => E.openSaleReport('month'); A['sale-report-week'] = () => E.openSaleReport('lastweek'); A['report-sales'] = () => E.openSaleReport('month');
  const ALIAS = { 'profit-loss': 'pl', 'stock-summary': 'stock', 'low-stock': 'low', 'party-pl': 'ppl', 'item-pl': 'ipl', 'trial-balance': 'trial', 'balance-sheet': 'bsheet' };
  Object.keys(ALIAS).forEach(v => { E.views[v] = view(ALIAS[v]); });
  const go = k => () => C().setView('rep-' + k);
  A['report-pl'] = go('pl'); A['report-stock'] = go('stock'); A['report-low-stock'] = go('low'); A['report-party-pl'] = go('ppl');
  A['report-item-pl'] = go('ipl'); A['report-trial'] = go('trial'); A['report-balance-sheet'] = go('bsheet'); A['report-all-txn'] = go('alltxn');
  ['report-pl', 'report-stock', 'report-low-stock', 'report-party-pl', 'report-item-pl', 'report-trial', 'report-balance-sheet', 'report-all-txn'].forEach(k => { E.perms[k] = 'reports'; });
  E.reports = { defs: D, model, openParty(name) { stateOf('pstmt').party = name; C().setView('rep-pstmt'); } };

  // ------------------------------------------------------------------ Reports hub
  const IC = '<svg class="list-row-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>';
  const row = (label, attr, tag) => `<div class="list-row" ${attr}><div class="list-row-left"><div class="list-row-label">${label}${tag ? ' <span class="rp-tag">' + tag + '</span>' : ''}</div></div>${IC}</div>`;
  const rv = (k, label) => row(label || D[k].title, `data-view="rep-${k}"`, D[k].pro ? 'PRO' : '');
  E.views.reports = {
    title: 'Reports', perm: 'reports',
    html: () => {
      const P = C(), nt = P.netTotals(), ex = P.expenses.reduce((s, e) => s + (e.amount || 0), 0), profit = nt.revenue - nt.cogs - ex;
      const top = (() => { const o = {}; E.brList(P.invoices).forEach(i => { const g = sign(i); if (g) (i.items || []).forEach(it => { o[it.name] = (o[it.name] || 0) + g * (Number(it.qty) || 0); }); }); return Object.entries(o).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5); })();
      const card = (l, v, cls) => `<div class="list-row" style="cursor:default"><div class="list-row-left"><div class="list-row-label">${l}</div></div><div class="list-row-right font-semibold ${cls || ''}">${cur()} ${m(v)}</div></div>`;
      return `<div class="fade-in"><div class="list-group">${card('Total Sales', nt.revenue, 'text-success')}${card('Net Profit', profit, profit >= 0 ? 'text-success' : 'text-danger')}${card('To Collect', nt.receivable, 'text-success')}</div>
        <div class="rp-hint">Every report has a period, filters, preview, PDF and Excel.</div>
        <div class="section-header">Transaction</div><div class="list-group">${rv('sale')}${rv('purchase')}${rv('daybook')}${rv('alltxn')}${C().can('convert') ? rv('conv', 'Converted Trades') : ''}${rv('pl', 'Profit &amp; Loss')}${rv('cashflow')}${rv('trial')}${rv('bsheet')}</div>
        <div class="section-header">Party reports</div><div class="list-group">${rv('pstmt')}${rv('ppl', 'Party Wise Profit &amp; Loss')}${rv('parties')}${rv('pitem')}${rv('pparty')}</div>
        <div class="section-header">Item / Stock reports</div><div class="list-group">${rv('stock')}${rv('ibyparty')}${rv('ipl', 'Item Wise Profit &amp; Loss')}${rv('low')}${rv('idetail')}${rv('icat')}${rv('scat')}</div>
        <div class="section-header">Expense reports</div><div class="list-group">${rv('exp')}${rv('expcat')}</div>
        <div class="section-header">Taxes</div><div class="list-group">${row('Tax Report / Rates', 'data-view="tax-settings"')}</div>
        ${top.length ? `<div class="section-header">Top Selling Items</div><div class="list-group">${top.map(([n, q], i) => `<div class="list-row" style="cursor:default"><div class="list-row-left"><div class="list-row-label">${i + 1}. ${h(n)}</div></div><div class="list-row-right">${r3(q)} sold</div></div>`).join('')}</div>` : ''}</div>`;
    }
  };
})();
