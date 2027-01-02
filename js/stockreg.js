/* Billaura Stock Register — per-item stock book (like Gate Pass / Challan).
   - List items (search filters in place, no full redraw)
   - Open any item → 30-day ledger, stock in/out, manual row, print A4
   - Saved register sheets listed and re-openable
   - Theme uses settings.invoiceColor (same as invoices / gate pass)
   Views: stk-list, stk-item, stk-sheet (own prefix: 'sr-' is already used by Party Report and Sale Report) */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, H = () => E.helpers, A = E.actions;
  const h = s => C().escapeHtml(s), r2 = n => Math.round((Number(n) || 0) * 1000) / 1000, S = () => C().settings;
  const toast = t => C().toast(t);
  const val = id => { const e = document.getElementById(id); return e ? e.value : ''; };
  const T = () => window.BillauraTemplates;
  let Q = '', PID = null, PAGE = 1, SHEET_ID = null, locT = null;
  const ROWS_PER_PAGE = 14;
  const DAYS = 30;
  let RG = { from: '', to: '' };   // chosen period on the item register; empty = last 30 days
  const dk = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const periodLabel = () => RG.all ? 'All dates' : (RG.from || RG.to) ? (RG.from || 'start') + ' to ' + (RG.to || 'today') : 'Last ' + DAYS + ' days';

  ['stk-open', 'stk-page', 'stk-add-item', 'stk-add-item-named', 'stk-save-new-item',
    'stk-in', 'stk-out', 'stk-save-adj', 'stk-manual', 'stk-save-manual',
    'stk-del-move', 'stk-preview', 'stk-print', 'stk-save-sheet', 'stk-open-sheet', 'stk-del-sheet', 'stk-from-product'
  ].forEach(k => { E.perms[k] = 'items_edit'; });
  // viewing, printing and saving a statement sheet only need the register permission; changing stock still needs items_edit
  ['stk-open', 'stk-page', 'stk-open-sheet', 'stk-preview', 'stk-print', 'stk-save-sheet'].forEach(k => { E.perms[k] = 'stock_register'; });

  const fmtDate = iso => {
    const d = new Date(iso);
    if (isNaN(d)) return '—';
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getFullYear()).slice(-2);
  };
  const fmtDateLong = iso => {
    const d = new Date(iso);
    if (isNaN(d)) return '—';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };
  const qtyTxt = n => String(r2(Number(n) || 0));
  const product = id => (C().products || []).find(p => p.id === id);
  // A sale / return / purchase stamps its stock movement with the moment it was SAVED, but the document has its own (maybe back-dated) date.
  // Everything that reads stock history uses the document date so the register, the daily ledger and the reports agree.
  E.moveDateFn = () => {
    const c = C(), map = new Map(), put = (pre, num, d) => { if (num != null && d) map.set(pre + String(num), /^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? d + 'T12:00:00' : d); };
    const who = new Map(), phoneOf = (list, id, name) => { const x = (list || []).find(q => (id && q.id === id) || (!id && name && (q.name || '').trim().toLowerCase() === String(name).trim().toLowerCase())); return x ? (x.phone || '') : ''; };
    (c.invoices || []).forEach(i => { put('I:', i.number, i.date); who.set('I:' + i.number, { party: i.customerName || '', partyNo: phoneOf(c.customers, i.customerId, i.customerName) }); });
    (c.purchases || []).forEach(p => { put('P:', p.number, p.date); who.set('P:' + p.number, { party: p.supplierName || '', partyNo: phoneOf(c.suppliers, p.supplierId, p.supplierName) || phoneOf(c.customers, null, p.supplierName) }); });
    const f = m => {
      const mm = /^(Invoice|Return|Purchase)\s+(\S+)/.exec((m && m.note) || '');
      if (mm) { const d = map.get((mm[1] === 'Purchase' ? 'P:' : 'I:') + mm[2]); if (d) return d; }
      return m.date;
    };
    // who the stock moved with: a sale / purchase knows its party; manual rows carry the party typed on the register
    f.info = m => {
      if (m && (m.party || m.partyNo)) return { party: m.party || '', partyNo: m.partyNo || '' };
      const mm = /^(Invoice|Return|Purchase)\s+(\S+)/.exec((m && m.note) || '');
      return (mm && who.get((mm[1] === 'Purchase' ? 'P:' : 'I:') + mm[2])) || { party: '', partyNo: '' };
    };
    return f;
  };
  const locOf = p => (p && (p.location || p.loc || '')) || (S().defaultStockLoc || '') || '';
  const defMaker = () => {
    const c = C();
    return c.isStaff() ? (c.staffName() || '') : (S().gpMaker || S().ownerName || S().businessName || '');
  };
  const theme = () => S().invoiceColor || '#2A5BD7';
  const sheets = () => (S().stockRegisters = Array.isArray(S().stockRegisters) ? S().stockRegisters : []);
  const todayInput = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  const parseDateInput = s => {
    if (!s) return new Date().toISOString();
    const d = new Date(s + 'T12:00:00');
    return isNaN(d) ? new Date().toISOString() : d.toISOString();
  };
  const dayKey = iso => {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  const moveType = m => {
    const t = String(m.type || '').toLowerCase();
    if (t === 'in' || t === 'purchase' || t === 'return' || t === 'opening') return 'in';
    if (t === 'out' || t === 'sale' || t === 'adjust-out') return 'out';
    return 'out';
  };

  function ledger(productId, full) {
    const p = product(productId);
    if (!p) return { product: null, rows: [], current: 0 };
    // one register row per stock movement (never merged by day): Prev = balance before it, Bal = balance after it
    const mdate = E.moveDateFn();
    const raw = E.brMoves(C().stockMovements || [])
      .map((m, idx) => ({ m, idx }))
      .filter(x => x.m && x.m.productId === productId)
      .map(({ m, idx }) => {
        const both = m.innQty != null || m.outQty != null;   // older rows that held In and Out together
        const inn = both ? (Number(m.innQty) || 0) : (moveType(m) === 'in' ? Math.abs(Number(m.qty) || 0) : 0);
        const out = both ? (Number(m.outQty) || 0) : (moveType(m) === 'out' ? Math.abs(Number(m.qty) || 0) : 0);
        return {
          idx, mid: m.id, date: mdate(m) || new Date().toISOString(), inn: r2(inn), out: r2(out),
          note: m.note || '', location: m.location || locOf(p), maker: m.maker || '', ...(mdate.info(m))
        };
      })
      .filter(x => (x.inn || x.out) && !isNaN(new Date(x.date).getTime()))
      // oldest first; the movements list is newest-first, so for equal times a higher index is older
      .sort((a, b) => (new Date(a.date) - new Date(b.date)) || (b.idx - a.idx));

    const current = r2(Number(p.stock) || 0);
    const cutoff = Date.now() - DAYS * 864e5;
    let bal = current;
    const all = [];
    for (let i = raw.length - 1; i >= 0; i--) {
      const g = raw[i];
      const after = bal;
      const before = r2(after - g.inn + g.out);
      all.unshift({ mid: g.mid, date: g.date, name: p.name, prev: before, inn: g.inn, out: g.out, bal: after, location: g.location, note: g.note, maker: g.maker, party: g.party || '', partyNo: g.partyNo || '' });
      bal = before;
    }
    const withBal = full || RG.all ? all : (RG.from || RG.to) ? all.filter(r => { const k = dk(r.date); return (!RG.from || k >= RG.from) && (!RG.to || k <= RG.to); }) : all.filter(r => new Date(r.date).getTime() >= cutoff);
    return { product: p, rows: withBal, current };
  }

  function pages(rows) {
    if (!rows.length) return [[]];
    const n = Math.ceil(rows.length / ROWS_PER_PAGE);
    const out = [];
    for (let i = 0; i < n; i++) out.push(rows.slice(i * ROWS_PER_PAGE, (i + 1) * ROWS_PER_PAGE));
    return out;
  }

  // a saved sheet prints exactly what it showed when it was saved (snap); a live register prints the current last-30-days ledger
  E.stkLedger = productId => ledger(productId, true).rows;   // every row ever, used by the statements
  function dataFor(productId, sheetMeta) {
    if (sheetMeta && sheetMeta.snap) {
      const sn = sheetMeta.snap, live = product(productId);
      return { product: { name: sn.name || (live && live.name) || 'Item', unit: sn.unit || (live && live.unit) || '', location: sn.location || '' }, rows: sn.rows || [], current: sn.current };
    }
    return ledger(productId);
  }
  function buildParts(productId, pageIndex, sheetMeta, noParty) {
    const { product: p, rows, current } = dataFor(productId, sheetMeta);
    if (!p) return null;
    const pgs = pages(rows);
    const pageNo = Math.min(Math.max(0, pageIndex | 0), pgs.length - 1);
    const slice = pgs[pageNo] || [];
    const s = S();
    const col = theme();
    const biz = s.businessName || 'My Business';
    const itemTitle = (sheetMeta && sheetMeta.itemName) || p.name || 'Item';
    const maker = (sheetMeta && sheetMeta.maker) || defMaker();
    const W = 794, Hh = 1123;
    const padRows = Math.max(0, ROWS_PER_PAGE - slice.length);
    const empty = Array.from({ length: padRows }, () =>
      '<tr class="e"><td class="c">&nbsp;</td><td></td><td></td>' + (noParty ? '' : '<td></td>') + '<td class="q"></td><td class="q"></td><td class="q"></td><td class="q"></td><td></td></tr>'
    ).join('');
    const rowsHtml = slice.map((r, i) => {
      const sn = pageNo * ROWS_PER_PAGE + i + 1;
      return `<tr>
        <td class="c">${sn}</td>
        <td class="d">${h(fmtDate(r.date))}</td>
        <td class="n">${h(r.name)}${r.note ? `<div class="nt">${h(r.note)}${E.tradeStampFor && E.tradeStampFor(r.note) ? ' · ' + h(E.tradeStampFor(r.note)) : ''}</div>` : ''}</td>
        ${noParty ? '' : `<td class="pt">${h(r.party || '')}${r.partyNo ? `<div class="nt">${h(r.partyNo)}</div>` : ''}</td>`}
        <td class="q">${h(qtyTxt(r.prev))}</td>
        <td class="q">${r.inn ? h(qtyTxt(r.inn)) : ''}</td>
        <td class="q">${r.out ? h(qtyTxt(r.out)) : ''}</td>
        <td class="q b">${h(qtyTxt(r.bal))}</td>
        <td class="loc">${h(r.location || '')}</td>
      </tr>`;
    }).join('') + empty;

    const addr = [s.address, s.city].filter(Boolean).join(', ');
    const logo = s.logo ? `<img src="${h(s.logo)}" alt="">` : '';
    const css = `
*{box-sizing:border-box}html,body{margin:0;background:#fff}
body{width:${W}px;padding:20px 24px 18px;font-family:'Segoe UI',Roboto,Arial,'Noto Naskh Arabic',sans-serif;color:#111;font-size:12.5px}
@page{size:A4;margin:0}
.hd{display:flex;align-items:center;gap:14px;border-bottom:3px solid ${col};padding-bottom:10px;margin-bottom:8px}
.hd img{height:56px;max-width:110px;object-fit:contain}
.hd .n{font-size:20px;font-weight:800;line-height:1.15}
.hd .sm{font-size:11.5px;color:#555;margin-top:2px}
.ttl{display:flex;justify-content:space-between;align-items:flex-end;margin:10px 0 6px}
.ttl .t{font-size:22px;font-weight:800;color:${col};letter-spacing:.03em}
.ttl .u{font-size:18px;font-weight:700;color:${col};direction:rtl}
.meta{display:flex;justify-content:space-between;gap:10px;border:1px solid #d6dbe6;border-radius:8px;padding:8px 12px;margin:6px 0 10px;background:${col}12}
.meta div{font-size:11.5px;color:#555}.meta b{display:block;font-size:13.5px;color:#111;margin-top:1px}
table{width:100%;border-collapse:collapse;border:1.5px solid ${col}}
th{background:${col};color:#fff;padding:7px 5px;font-size:11px;font-weight:700;text-align:center;line-height:1.25}
th .en{display:block;font-size:9.5px;font-weight:500;opacity:.9}
td{border:1px solid #cfd5e0;padding:6px 5px;vertical-align:middle;font-size:12px}
td.c{text-align:center;width:34px;font-weight:700}
td.d{text-align:center;width:70px;white-space:nowrap}
td.n{text-align:left}
td.q{text-align:center;width:68px}
td.q.b{font-weight:800}
td.loc{text-align:left;font-size:11px;width:100px}
td.pt{text-align:left;font-size:11px;width:110px}
tr.e td{height:28px}
.nt{font-size:10px;color:#666;margin-top:1px}
.sigs{display:flex;gap:20px;margin-top:28px}
.sigs div{flex:1;border-top:1.5px solid #333;padding-top:6px;text-align:center;font-size:11.5px;color:#444}
.sigs b{display:block;min-height:18px;font-size:13px;color:#111}
.foot{margin-top:12px;font-size:11px;color:#666;text-align:center}
`;
    const body = `<div class="hd">
  ${logo}
  <div style="flex:1;min-width:0">
    <div class="n">${h(biz)}</div>
    ${s.phone ? `<div class="sm">${h(s.phone)}</div>` : ''}
    ${addr ? `<div class="sm">${h(addr)}</div>` : ''}
  </div>
  <div style="text-align:right;font-size:12px;color:#555">Page <b>${pageNo + 1}</b> / ${pgs.length}</div>
</div>
<div class="ttl">
  <div class="t">STOCK REGISTER</div>
  <div class="u">سٹاک رجسٹر</div>
</div>
<div class="meta">
  <div>Item / آئٹم<b>${h(itemTitle)}</b></div>
  <div>Current stock<b>${h(qtyTxt(current))}${p.unit ? ' ' + h(p.unit) : ''}</b></div>
  <div>Prepared by<b>${h(maker || '—')}</b></div>
  <div>Period<b>${h(periodLabel())}</b></div>
</div>
<table>
  <thead>
    <tr>
      <th>#<span class="en">No</span></th>
      <th>Date<span class="en">تاریخ</span></th>
      <th>Item<span class="en">تفصیل</span></th>
      ${noParty ? '' : '<th>Party<span class="en">پارٹی</span></th>'}
      <th>Previous<span class="en">سابقہ</span></th>
      <th>In<span class="en">آمد</span></th>
      <th>Out<span class="en">اخراج</span></th>
      <th>Balance<span class="en">بقایا</span></th>
      <th>Location<span class="en">لوکیشن</span></th>
    </tr>
  </thead>
  <tbody>${rowsHtml}</tbody>
</table>
<div class="sigs">
  <div>Checked by / چیک کرنے والا</div>
  <div>Store in-charge / سٹور انچارج<b>${h(maker || '')}</b></div>
</div>
<div class="foot">${h(biz)} · Stock Register · ${h(fmtDateLong((sheetMeta && sheetMeta.date) || new Date().toISOString()))}</div>`;
    return { css, body, title: itemTitle, W, H: Hh, pages: pgs.length };
  }
  const wrapDoc = (css, bodies, title) => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Stock Register — ${h(title)}</title><style>${css}</style></head><body>${bodies.join('<div style="page-break-after:always"></div>')}</body></html>`;
  function buildPrintHTML(productId, pageIndex, sheetMeta, noParty) {
    const x = buildParts(productId, pageIndex, sheetMeta, noParty);
    if (!x) return { html: '', W: 794, H: 1123, mm: 210 };
    return { html: wrapDoc(x.css, [x.body], x.title), W: x.W, H: x.H, mm: 210, page: 'A4', pages: x.pages };
  }

  function printAll(productId, sheetMeta) {
    const { product: p, rows } = dataFor(productId, sheetMeta);
    if (!p) return;
    const pgs = pages(rows);
    const parts = pgs.map((_, i) => buildParts(productId, i, sheetMeta));
    const combined = wrapDoc(parts[0].css, parts.map(x => x.body), parts[0].title);
    if (T() && T().printHTML) T().printHTML(combined).catch(() => toast('Print failed'));
    else {
      const w = window.open('', '_blank');
      if (w) { w.document.write(combined); w.document.close(); w.focus(); setTimeout(() => w.print(), 400); }
    }
  }

  function productListHTML(q) {
    const qq = (q || '').trim().toLowerCase();
    const list = (C().products || [])
      .filter(p => !qq || (p.name || '').toLowerCase().includes(qq) || (p.sku || '').toLowerCase().includes(qq) || (p.barcode || '').toLowerCase().includes(qq))
      .slice()
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }));
    const showNew = qq.length > 0 && !list.some(p => (p.name || '').toLowerCase() === qq);
    let html = '';
    if (showNew) {
      html += `<div class="list-row" data-action="stk-add-item-named" data-name="${h(qq)}" style="border:1.5px dashed var(--primary,#2A5BD7);margin-bottom:6px">
        <div class="list-row-left"><div>
          <div class="list-row-label">Add “${h(qq)}” as new item</div>
          <div class="text-sm text-secondary">Not in list — create &amp; open register</div>
        </div></div><span class="list-item-badge badge-ok">＋</span>
      </div>`;
    }
    if (!list.length && !showNew) {
      html += '<div class="doc-empty" style="padding:20px">No items. Tap + to add one.</div>';
    } else {
      html += list.slice(0, 100).map(p => `<div class="list-row" data-action="stk-open" data-id="${h(p.id)}">
        <div class="list-row-left"><div>
          <div class="list-row-label">${h(p.name)}</div>
          <div class="text-sm text-secondary">Stock ${h(qtyTxt(p.stock || 0))}${p.unit ? ' ' + h(p.unit) : ''}${locOf(p) ? ' · ' + h(locOf(p)) : ''}</div>
        </div></div>
        <span class="list-item-badge ${(Number(p.stock) || 0) <= 0 ? 'badge-low' : 'badge-ok'}">${h(qtyTxt(p.stock || 0))}</span>
      </div>`).join('') + (list.length > 100 ? `<div class="doc-empty" style="padding:14px">${list.length - 100} more items - type in the search box to find them</div>` : '');
    }
    return html;
  }

  function sheetsHTML() {
    const list = sheets().slice().sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 40);
    if (!list.length) return '';
    return `<div class="section-header" style="margin-top:16px"><h2 class="section-title">Saved registers</h2></div>
      ${list.map(s => `<div class="list-row" data-action="stk-open-sheet" data-id="${h(s.id)}">
        <div class="list-row-left"><div>
          <div class="list-row-label">${h(s.number || '')} · ${h(s.itemName || 'Item')}</div>
          <div class="text-sm text-secondary">${h(fmtDateLong(s.date))} · by ${h(s.maker || '—')}</div>
        </div></div>
        <span class="list-item-badge badge-ok">Open</span>
      </div>`).join('')}`;
  }

  E.views['stk-list'] = {
    title: 'Stock Register',
    perm: 'stock_register',
    right: () => C().can('items_edit') ? `<button class="icon-btn" data-action="stk-add-item" aria-label="Add">${C().ico('plus') || '+'}</button>` : '',
    html() {
      return `<div class="fade-in xl-page" style="padding:12px 16px 40px">
        <input class="search-input" id="srQ" data-in="stk-q" type="search" placeholder="Search item…" value="${h(Q)}" autocomplete="off" enterkeyhint="search">
        <div class="xl-tiles">
          <button type="button" class="xl-tile" data-view="stk-daily"><span class="xl-ti"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3.5v3M16 3.5v3"/></svg></span><b>Daily Ledger</b><small>All items, day by day</small></button>
          <button type="button" class="xl-tile" data-action="stk-stmt-all"><span class="xl-ti"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10.5A.5.5 0 0 1 6.5 20V4a.5.5 0 0 1 .5-.5Z"/><path d="M14 3.5V8h4M9.5 13h5M9.5 16.5h5"/></svg></span><b>Statement</b><small>All items · PDF / Excel</small></button>
        </div>
        ${C().can('items_edit') ? '<button class="btn btn-primary btn-block" style="margin:10px 0 12px" data-action="stk-add-item">+ Add item not in list</button>' : ''}
        <p class="xl-hint">Tap an item to open its stock register. Saved sheets appear below.</p>
        <div id="srList">${productListHTML(Q)}</div>
        <div id="srSheets">${sheetsHTML()}</div>
      </div>`;
    }
  };
  E.inputs['stk-q'] = el => {
    Q = el.value;
    const box = document.getElementById('srList');
    if (box) box.innerHTML = productListHTML(Q);
  };

  E.views['stk-item'] = {
    title: () => {
      const p = product(PID);
      return p ? (p.name || 'Register') : 'Stock Register';
    },
    perm: 'stock_register',
    right: () => `<button class="icon-btn" data-action="stk-preview" aria-label="Preview">${C().ico('print') || '🖨'}</button>`,
    html() {
      const { product: p, rows, current } = ledger(PID);
      if (!p) {
        return `<div class="fade-in" style="padding:24px 16px">
          <div class="doc-empty">Item not found.</div>
          <button class="btn btn-primary btn-block" data-view="stk-list">Back to list</button>
        </div>`;
      }
      const pgs = pages(rows);
      const pageNo = Math.min(Math.max(1, PAGE), pgs.length) - 1;
      const slice = pgs[pageNo] || [];
      const loc = locOf(p);
      const maker = defMaker();
      const col = theme();

      const cards = slice.length ? slice.map((r, i) => {
        const sn = pageNo * ROWS_PER_PAGE + i + 1;
        return `<div class="doc-card" style="padding:10px 12px;margin-bottom:8px">
          <div style="display:flex;justify-content:space-between;margin-bottom:6px">
            <span class="text-sm text-secondary">#${sn}</span>
            <span style="font-weight:600">${h(fmtDate(r.date))}</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center;font-size:13px">
            <div><div class="text-sm text-secondary">Prev</div><b>${h(qtyTxt(r.prev))}</b></div>
            <div><div class="text-sm text-secondary">In</div><b style="color:var(--success,#059669)">${r.inn ? h(qtyTxt(r.inn)) : '—'}</b></div>
            <div><div class="text-sm text-secondary">Out</div><b style="color:var(--danger,#dc2626)">${r.out ? h(qtyTxt(r.out)) : '—'}</b></div>
            <div><div class="text-sm text-secondary">Bal</div><b>${h(qtyTxt(r.bal))}</b></div>
          </div>
          ${E.docChip ? E.docChip(r.note) : ''}${E.tradeStampFor && E.tradeStampFor(r.note) ? `<span class="tr-lnk" style="margin-left:6px;text-decoration:none;color:#274BB5">${h(E.tradeStampFor(r.note))}</span>` : ''}${C().can('items_edit') && r.mid && !(E.docRef && E.docRef(r.note)) ? `<button type="button" class="sr-delrow" data-action="stk-del-move" data-mid="${h(r.mid)}">Delete entry</button>` : ''}${(r.party || r.location || r.note || r.maker) ? `<div class="text-sm text-secondary" style="margin-top:6px">${h([r.party ? r.party + (r.partyNo ? ' (' + r.partyNo + ')' : '') : '', r.location, r.note, r.maker].filter(Boolean).join(' · '))}</div>` : ''}
        </div>`;
      }).join('') : `<div class="doc-empty" style="padding:20px">No stock moves in this period. Change the dates above${C().can('items_edit') ? ' or use Stock In / Out below' : ''}.</div>`;

      return `<div class="fade-in" style="padding:12px 16px 110px">
        <div class="doc-card" style="border-left:4px solid ${col}">
          <div style="font-weight:800;font-size:16px;word-break:break-word">${h(p.name)}</div>
          <div class="text-sm text-secondary" style="margin-top:4px">Current stock: <b>${h(qtyTxt(current))}</b>${p.unit ? ' ' + h(p.unit) : ''}${loc ? ' · ' + h(loc) : ''}</div>
          ${maker ? `<div class="text-sm text-secondary">Maker: <b>${h(maker)}</b></div>` : ''}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin:10px 0">
          ${C().can('items_edit') ? `<button type="button" class="btn btn-primary btn-sm" data-action="stk-in">+ Stock In</button>
          <button type="button" class="btn btn-outline btn-sm" data-action="stk-out">− Stock Out</button>
          <button type="button" class="btn btn-outline btn-sm" data-action="stk-manual">✎ Manual row</button>` : ''}
          <button type="button" class="btn btn-outline btn-sm" data-action="stk-preview">Preview / Print</button>
          <button type="button" class="btn btn-outline btn-sm" data-action="stk-save-sheet">Save sheet</button>
          <button type="button" class="btn btn-outline btn-sm" data-action="stk-stmt-item" data-id="${h(p.id)}">Statement PDF / Excel</button>
        </div>
        <div class="form-group">
          <label class="form-label">Location (saved on item)</label>
          <input class="form-input" id="srLoc" data-in="stk-loc" value="${h(loc)}" placeholder="Location" autocomplete="off">
        </div>
        <div class="srp-bar"><input type="date" class="sr-dt" data-in="stk-from" value="${h(RG.from)}" aria-label="From"><span class="sr-to">TO</span><input type="date" class="sr-dt" data-in="stk-to" value="${h(RG.to)}" aria-label="To"></div>
        <div class="chip-row" style="margin-bottom:6px">${[['30', 'Last 30 days'], ['month', 'This month'], ['lastmonth', 'Last month'], ['all', 'All dates']].map(x => `<button type="button" class="cat-chip${(x[0] === '30' && !RG.from && !RG.to && !RG.all) || (x[0] === 'all' && RG.all) ? ' active' : ''}" data-action="stk-pre" data-p="${x[0]}">${x[1]}</button>`).join('')}</div>
        <div class="text-sm text-secondary" style="margin:8px 0 6px">${h(periodLabel())} · page ${pageNo + 1}/${pgs.length}</div>
        ${pgs.length > 1 ? `<div class="chip-row" style="margin-bottom:8px">${pgs.map((_, i) =>
          `<button type="button" class="cat-chip${i === pageNo ? ' active' : ''}" data-action="stk-page" data-v="${i + 1}">${i + 1}</button>`
        ).join('')}</div>` : ''}
        ${cards}
        <button class="btn btn-outline btn-block" style="margin-top:12px" data-view="stk-list">← Back to all items</button>
      </div>`;
    }
  };
  E.inputs['stk-loc'] = el => {
    const p = product(PID);
    if (!p) return;
    p.location = el.value;
    clearTimeout(locT); locT = setTimeout(() => C().persist(), 500);
  };

  E.views['stk-sheet'] = {
    title: () => {
      const s = sheets().find(x => x.id === SHEET_ID);
      return s ? (s.number + ' · ' + (s.itemName || '')) : 'Register sheet';
    },
    perm: 'stock_register',
    right: () => `<button class="icon-btn" data-action="stk-preview" aria-label="Print">${C().ico('print') || '🖨'}</button>`,
    html() {
      const sh = sheets().find(x => x.id === SHEET_ID);
      if (!sh) {
        return `<div class="fade-in" style="padding:24px"><div class="doc-empty">Sheet not found.</div>
          <button class="btn btn-primary btn-block" data-view="stk-list">Back</button></div>`;
      }
      PID = sh.productId;
      const p = product(sh.productId);
      return `<div class="fade-in" style="padding:12px 16px 100px">
        <div class="doc-card">
          <div style="font-weight:800">${h(sh.number)} · ${h(sh.itemName || '')}</div>
          <div class="text-sm text-secondary">${h(fmtDateLong(sh.date))} · ${h(sh.maker || '')}</div>
          ${p ? `<div class="text-sm text-secondary">Live stock now: <b>${h(qtyTxt(p.stock || 0))}</b></div>` : ''}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0">
          <button class="btn btn-primary" data-action="stk-preview">Preview / Print</button>
          ${p ? `<button class="btn btn-outline" data-action="stk-open" data-id="${h(p.id)}">Open live register</button>` : ''}
          ${C().can('items_edit') ? `<button class="btn btn-outline" data-action="stk-del-sheet" data-id="${h(sh.id)}" style="color:var(--danger,#dc2626)">Delete sheet</button>` : ''}
        </div>
        <button class="btn btn-outline btn-block" data-view="stk-list">← Back to list</button>
      </div>`;
    }
  };

  A['stk-open'] = t => {
    if (((t.dataset && t.dataset.id) || '') !== PID) RG = { from: '', to: '' };
    const id = t.dataset && t.dataset.id;
    if (!id) return toast('Item missing');
    PID = id;
    PAGE = 1;
    SHEET_ID = null;
    C().setView('stk-item');
  };
  A['stk-page'] = t => {
    PAGE = parseInt(t.dataset.v, 10) || 1;
    H().redraw();
  };
  A['stk-open-sheet'] = t => {
    SHEET_ID = t.dataset.id;
    const sh = sheets().find(x => x.id === SHEET_ID);
    if (sh) PID = sh.productId;
    C().setView('stk-sheet');
  };
  // Delete a manual stock entry (stock in / out, opening or edited stock): puts the stock back and removes the row
  // from the register and the Daily Ledger. Rows that belong to an invoice or purchase are removed by deleting that document.
  E.inputs['stk-from'] = el => { RG.all = false; RG.from = el.value; PAGE = 1; C().render(); };
  E.inputs['stk-to'] = el => { RG.all = false; RG.to = el.value; PAGE = 1; C().render(); };
  A['stk-pre'] = t => {
    const p = t.dataset.p, d = new Date(), y = d.getFullYear(), m = d.getMonth(), f = x => dk(x.toISOString());
    RG = { from: '', to: '' }; PAGE = 1;
    if (p === 'all') RG.all = true;
    else if (p === 'month') { RG.from = dk(new Date(y, m, 1, 12).toISOString()); RG.to = dk(d.toISOString()); }
    else if (p === 'lastmonth') { RG.from = dk(new Date(y, m - 1, 1, 12).toISOString()); RG.to = dk(new Date(y, m, 0, 12).toISOString()); }
    C().render();
  };
  E.perms['stk-pre'] = 'stock_register';
  A['stk-del-move'] = async t => {
    const mv = C().stockMovements, i = mv.findIndex(x => x.id === t.dataset.mid);
    if (i < 0) { C().toast('Entry not found'); return; }
    const m = mv[i];
    if (E.docRef && E.docRef(m.note)) { C().toast('This row belongs to ' + E.docRef(m.note).no + '. Delete that document instead.'); return; }
    const inn = m.innQty != null || m.outQty != null ? (Number(m.innQty) || 0) : (m.type === 'in' ? Math.abs(Number(m.qty) || 0) : 0);
    const out = m.innQty != null || m.outQty != null ? (Number(m.outQty) || 0) : (m.type === 'out' ? Math.abs(Number(m.qty) || 0) : 0);
    const p = product(m.productId);
    const msg = 'Delete this entry? ' + (inn ? 'Stock In ' + r2(inn) : 'Stock Out ' + r2(out)) + (p ? ' of ' + p.name : '') + '. Stock will go ' + (inn ? 'down' : 'up') + ' by ' + r2(inn || out) + ' and the row is removed from the register and Daily Ledger.';
    if (C().askConfirm && !(await C().askConfirm(msg))) return;
    if (p) { p.stock = r2((Number(p.stock) || 0) - inn + out); p.updatedAt = new Date().toISOString(); }
    mv.splice(i, 1);
    C().persist(); C().toast('Entry deleted'); C().render();
  };
  A['stk-del-sheet'] = async t => {
    const id = t.dataset.id;
    const sh = sheets().find(x => x.id === id);
    if (C().askConfirm && !(await C().askConfirm('Delete ' + (sh ? sh.number : 'this sheet') + '?'))) return;
    S().stockRegisters = sheets().filter(x => x.id !== id);
    C().persist();
    toast('Sheet removed');
    C().setView('stk-list');
  };

  function openAddItemModal(preName) {
    H().modal('Add item not in list', `<div class="modal-body">
      <p class="text-sm text-secondary" style="margin-bottom:10px">Creates a product and opens its stock register.</p>
      <div class="form-group"><label class="form-label">Item name</label>
        <input class="form-input" id="srNewName" value="${h((preName || '').trim())}" placeholder="Item name" maxlength="120" autocomplete="off">
      </div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">Opening stock</label>
          <input class="form-input" id="srNewStock" type="number" inputmode="decimal" min="0" step="any" value="0">
        </div>
        <div class="form-group"><label class="form-label">Unit</label>
          <input class="form-input" id="srNewUnit" value="pcs" maxlength="12">
        </div>
      </div>
      <div class="form-group"><label class="form-label">Location (optional)</label>
        <input class="form-input" id="srNewLoc" placeholder="Location" autocomplete="off">
      </div>
      <div class="form-group"><label class="form-label">Prepared by</label>
        <input class="form-input" id="srNewMaker" value="${h(defMaker())}" autocomplete="off">
      </div>
      <button class="btn btn-primary btn-block" data-action="stk-save-new-item">Save &amp; open register</button>
    </div>`);
    setTimeout(() => { const e = document.getElementById('srNewName'); if (e) { e.focus(); e.select(); } }, 80);
  }
  A['stk-add-item'] = () => openAddItemModal(Q);
  A['stk-add-item-named'] = t => openAddItemModal((t.dataset && t.dataset.name) || Q);

  A['stk-save-new-item'] = () => {
    const name = (val('srNewName') || '').trim();
    if (!name) return toast('Enter item name');
    const stock = r2(parseFloat(val('srNewStock')) || 0);
    const unit = (val('srNewUnit') || 'pcs').trim() || 'pcs';
    const loc = (val('srNewLoc') || '').trim();
    const maker = (val('srNewMaker') || '').trim() || defMaker();
    const exists = (C().products || []).find(p => (p.name || '').toLowerCase() === name.toLowerCase());
    if (exists) {
      C().closeModal();
      PID = exists.id;
      PAGE = 1;
      SHEET_ID = null;
      toast('Item already exists');
      C().setView('stk-item');
      return;
    }
    if (C().enforceLimit && !C().enforceLimit('products', (C().products || []).length)) return;
    const now = new Date().toISOString();
    const np = { id: C().uid(), name, unit, stock, price: 0, cost: 0, location: loc, createdAt: now, updatedAt: now };
    C().products.unshift(np);
    if (stock > 0) {
      C().stockMovements.unshift({
        id: C().uid(), branchId: E.brActive() ? E.brId() : undefined, productId: np.id, productName: name, type: 'in', qty: stock,
        date: now, note: 'Opening stock', location: loc, maker, prev: 0, bal: stock, manual: true
      });
    }
    try { if (E.onStock && stock > 0) E.onStock(np, stock, 'adjust'); } catch (e) {}
    C().persist();
    C().closeModal();
    Q = '';
    PID = np.id;
    PAGE = 1;
    SHEET_ID = null;
    toast('Item saved');
    C().setView('stk-item');
  };

  // Reasons. 'go' reasons don't change stock here: they open a real invoice / purchase so money and stock stay in step.
  const REASONS = {
    out: [['go-sale', 'Sold to a customer (make invoice)'], ['Damaged / broken'], ['Used in shop'], ['Sample / gift'], ['Transferred out'], ['Correction (count mistake)'], ['Other']],
    in: [['go-purchase', 'Bought from a supplier (make purchase)'], ['Customer return'], ['Transferred in'], ['Found / count correction'], ['Other']]
  };
  const isGo = v => v === 'go-sale' || v === 'go-purchase';
  function adjust(dir) {
    const p = product(PID);
    if (!p) return;
    H().modal(dir === 'in' ? 'Stock In (+)' : 'Stock Out (−)', `<div class="modal-body">
      <p class="text-sm text-secondary" style="margin-bottom:10px">${h(p.name)} · current <b>${h(qtyTxt(p.stock || 0))}</b>${p.unit ? ' ' + h(p.unit) : ''}</p>
      <div class="form-group"><label class="form-label">Quantity</label>
        <input class="form-input" id="srQty" type="number" inputmode="decimal" min="0" step="any" placeholder="0" autocomplete="off">
      </div>
      <div class="form-group"><label class="form-label">Reason</label>
        <select class="form-input" id="srReason">
          <option value="">Select reason…</option>
          ${REASONS[dir].map(r => `<option value="${h(r[0])}">${h(r[1] || r[0])}</option>`).join('')}
        </select>
      </div>
      <div id="srGoHint" class="text-sm text-secondary" style="display:none;margin-bottom:10px"></div>
      <div id="srAdjFields">
        <div class="form-row"><div class="form-group"><label class="form-label">Party name</label>
          <input class="form-input" id="srAdjParty" placeholder="Optional" autocomplete="off"></div>
        <div class="form-group"><label class="form-label">Party number</label>
          <input class="form-input" id="srAdjPartyNo" type="tel" inputmode="tel" placeholder="Optional" autocomplete="off"></div></div>
        <div class="form-group"><label class="form-label">Location</label>
          <input class="form-input" id="srAdjLoc" value="${h(locOf(p))}" autocomplete="off">
        </div>
        <div class="form-group"><label class="form-label">Note (optional)</label>
          <input class="form-input" id="srNote" placeholder="Details" autocomplete="off">
        </div>
        <div class="form-group"><label class="form-label">Prepared by</label>
          <input class="form-input" id="srMaker" value="${h(defMaker())}" autocomplete="off">
        </div>
      </div>
      <button class="btn btn-primary btn-block" id="srAdjBtn" data-action="stk-save-adj" data-dir="${dir}">Save</button>
    </div>`);
    setTimeout(() => {
      const e = document.getElementById('srQty'); if (e) e.focus();
      const sel = document.getElementById('srReason');
      if (sel) sel.addEventListener('change', () => {
        const go = isGo(sel.value);
        const f = document.getElementById('srAdjFields'), hint = document.getElementById('srGoHint'), btn = document.getElementById('srAdjBtn');
        if (f) f.style.display = go ? 'none' : '';
        if (hint) {
          hint.style.display = go ? '' : 'none';
          hint.textContent = sel.value === 'go-sale'
            ? 'Stock is not changed here. A new invoice opens with this item and quantity, and stock goes down when you save it, so your sales and profit stay correct. If you sell more than you have, the invoice asks you to confirm.'
            : 'Stock is not changed here. A new purchase opens with this item and quantity, and stock goes up when you save it, so your supplier balance stays correct.';
        }
        if (btn) btn.textContent = sel.value === 'go-sale' ? 'Continue to invoice' : sel.value === 'go-purchase' ? 'Continue to purchase' : 'Save';
      });
    }, 80);
  }
  A['stk-in'] = () => adjust('in');
  A['stk-out'] = () => adjust('out');

  A['stk-save-adj'] = t => {
    const p = product(PID);
    if (!p) return;
    const dir = t.dataset.dir === 'in' ? 'in' : 'out';
    const qty = r2(parseFloat(val('srQty')));
    if (!(qty > 0)) return toast('Enter quantity greater than 0');
    const reason = val('srReason') || '';
    if (!reason) return toast('Select a reason');
    if (isGo(reason)) {
      // hand over to the normal screen: it records the money side and changes stock exactly once
      const buy = reason === 'go-purchase';
      const line = { productId: p.id, name: p.name, price: buy ? (Number(p.cost) || 0) : (Number(p.price) || 0), cost: Number(p.cost) || 0, qty };
      C().closeModal();
      C().setDocCtx({ type: buy ? 'purchase' : 'sale', posLines: [line] });
      C().setView('create-invoice');
      return;
    }
    const loc = (val('srAdjLoc') || '').trim();
    const extra = (val('srNote') || '').trim();
    const note = reason + (extra ? ' - ' + extra : '');
    const maker = (val('srMaker') || '').trim() || defMaker();
    const before = r2(Number(p.stock) || 0);
    if (dir === 'out' && qty > before) return toast('Only ' + qtyTxt(before) + (p.unit ? ' ' + p.unit : '') + ' in stock');
    const after = dir === 'in' ? r2(before + qty) : r2(before - qty);
    p.stock = after;
    if (loc) p.location = loc;
    C().stockMovements.unshift({
      id: C().uid(), branchId: E.brActive() ? E.brId() : undefined, productId: p.id, productName: p.name, type: dir, qty,
      date: new Date().toISOString(), note, location: loc || locOf(p), maker, prev: before, bal: after,
      party: (val('srAdjParty') || '').trim() || undefined, partyNo: (val('srAdjPartyNo') || '').trim() || undefined
    });
    try { if (E.onStock) E.onStock(p, dir === 'in' ? qty : -qty, 'adjust'); } catch (e) {}
    C().persist();
    C().closeModal();
    toast(dir === 'in' ? ('+' + qtyTxt(qty)) : ('−' + qtyTxt(qty)));
    H().redraw();
  };

  A['stk-manual'] = () => {
    const p = product(PID);
    if (!p) return;
    H().modal('Add dated row', `<div class="modal-body">
      <p class="text-sm text-secondary" style="margin-bottom:10px">Adds a row on the chosen date. Item stock changes by In minus Out, so the register always matches real stock.</p>
      <div class="form-group"><label class="form-label">Date</label>
        <input class="form-input" id="srManDate" type="date" value="${todayInput()}" max="${todayInput()}">
      </div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">In (آمد)</label>
          <input class="form-input" id="srManIn" type="number" inputmode="decimal" min="0" step="any" value="0">
        </div>
        <div class="form-group"><label class="form-label">Out (اخراج)</label>
          <input class="form-input" id="srManOut" type="number" inputmode="decimal" min="0" step="any" value="0">
        </div>
      </div>
      <div class="form-row"><div class="form-group"><label class="form-label">Party name</label>
        <input class="form-input" id="srManParty" placeholder="Optional" autocomplete="off"></div>
      <div class="form-group"><label class="form-label">Party number</label>
        <input class="form-input" id="srManPartyNo" type="tel" inputmode="tel" placeholder="Optional" autocomplete="off"></div></div>
      <div class="form-group"><label class="form-label">Location</label>
        <input class="form-input" id="srManLoc" value="${h(locOf(p))}" autocomplete="off">
      </div>
      <div class="form-group"><label class="form-label">Note</label>
        <input class="form-input" id="srManNote" placeholder="Optional" autocomplete="off">
      </div>
      <div class="form-group"><label class="form-label">Prepared by</label>
        <input class="form-input" id="srManMaker" value="${h(defMaker())}" autocomplete="off">
      </div>
      <button class="btn btn-primary btn-block" data-action="stk-save-manual">Save row</button>
    </div>`);
  };

  A['stk-save-manual'] = () => {
    const p = product(PID);
    if (!p) return;
    const inn = r2(Math.max(0, parseFloat(val('srManIn')) || 0));
    const out = r2(Math.max(0, parseFloat(val('srManOut')) || 0));
    if (inn <= 0 && out <= 0) return toast('Enter In or Out');
    const before = r2(Number(p.stock) || 0);
    const after = r2(before + inn - out);
    if (after < 0) return toast('Only ' + qtyTxt(before) + (p.unit ? ' ' + p.unit : '') + ' in stock');
    const loc = (val('srManLoc') || '').trim();
    const note = (val('srManNote') || '').trim() || 'Manual entry';
    const maker = (val('srManMaker') || '').trim() || defMaker();
    let dateIso = parseDateInput(val('srManDate'));
    if (new Date(dateIso).getTime() > Date.now()) dateIso = new Date().toISOString();
    // one ordinary movement per direction: these sync to the cloud and rebuild the same ledger on any device
    const mk = (type, qty) => ({ id: C().uid(), branchId: E.brActive() ? E.brId() : undefined, productId: p.id, productName: p.name, type, qty, date: dateIso, note, location: loc || locOf(p), maker, party: (val('srManParty') || '').trim() || undefined, partyNo: (val('srManPartyNo') || '').trim() || undefined });
    if (inn > 0) C().stockMovements.unshift(mk('in', inn));
    if (out > 0) C().stockMovements.unshift(mk('out', out));
    p.stock = after;
    if (loc) p.location = loc;
    try { if (E.onStock) E.onStock(p, inn - out, 'adjust'); } catch (e) {}
    C().persist();
    C().closeModal();
    toast('Row saved');
    H().redraw();
  };

  A['stk-save-sheet'] = () => {
    const p = product(PID);
    if (!p) return;
    const n = (S().srCounter = (S().srCounter || 1000) + 1);
    const sheet = {
      id: C().uid(),
      number: 'SR-' + n,
      productId: p.id,
      itemName: p.name,
      maker: defMaker(),
      date: new Date().toISOString(),
      location: locOf(p)
    };
    // keep what was on screen when saved, so reopening or printing later shows the same numbers
    const L = ledger(p.id);
    sheet.snap = { name: p.name, unit: p.unit || '', location: locOf(p), current: L.current, rows: L.rows };
    sheets().unshift(sheet);
    S().stockRegisters = sheets().slice(0, 200);
    C().persist();
    SHEET_ID = sheet.id;
    toast('Saved ' + sheet.number);
    C().setView('stk-sheet');
  };

  A['stk-preview'] = () => {
    const p = product(PID);
    if (!p || !E.previewDoc) return toast('Open an item first');
    const sh = SHEET_ID ? sheets().find(x => x.id === SHEET_ID) : null;
    const meta = sh && sh.productId === PID ? sh : { itemName: p.name, maker: defMaker() };
    const { rows } = dataFor(PID, meta);
    const pgs = pages(rows);
    const idx = Math.min(Math.max(0, PAGE - 1), pgs.length - 1);
    E.previewDoc({
      title: 'Stock Register · ' + (p.name || ''),
      build: () => buildPrintHTML(PID, idx, meta),
      print: () => printAll(PID, meta),
      share: async () => {
        if (!E.slipTools) return;
        await E.slipTools.pdf(buildPrintHTML(PID, idx, meta, true), 'StockRegister-' + (p.name || 'item').replace(/[^\\w\\-]+/g, '_').slice(0, 40));
      }
    });
  };

  A['stk-from-product'] = t => {
    PID = t.dataset.id;
    PAGE = 1;
    SHEET_ID = null;
    C().setView('stk-item');
  };
})();
