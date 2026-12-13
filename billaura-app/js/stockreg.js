/* Billaura Stock Register — per-item stock book (like Gate Pass / Challan).
   - List items (search filters in place, no full redraw)
   - Open any item → 30-day ledger, stock in/out, manual row, print A4
   - Saved register sheets listed and re-openable
   - Theme uses settings.invoiceColor (same as invoices / gate pass)
   Views: sr-list, sr-item, sr-sheet */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, H = () => E.helpers, A = E.actions;
  const h = s => C().escapeHtml(s), r2 = n => C().round2(n), S = () => C().settings;
  const toast = t => C().toast(t);
  const val = id => { const e = document.getElementById(id); return e ? e.value : ''; };
  const T = () => window.BillauraTemplates;
  let Q = '', PID = null, PAGE = 1, SHEET_ID = null;
  const ROWS_PER_PAGE = 14;
  const DAYS = 30;

  ['sr-open', 'sr-page', 'sr-add-item', 'sr-add-item-named', 'sr-save-new-item',
    'sr-in', 'sr-out', 'sr-save-adj', 'sr-manual', 'sr-save-manual',
    'sr-preview', 'sr-print', 'sr-save-sheet', 'sr-open-sheet', 'sr-del-sheet', 'sr-from-product'
  ].forEach(k => { E.perms[k] = 'items_edit'; });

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

  function ledger(productId) {
    const p = product(productId);
    if (!p) return { product: null, rows: [], current: 0 };
    const cutoff = Date.now() - DAYS * 864e5;
    const raw = (C().stockMovements || [])
      .filter(m => m && m.productId === productId)
      .map(m => ({
        id: m.id,
        date: m.date || new Date().toISOString(),
        type: moveType(m),
        qty: Math.abs(Number(m.qty) || 0),
        note: m.note || '',
        location: m.location || locOf(p),
        maker: m.maker || '',
        innQty: m.innQty != null ? Number(m.innQty) : null,
        outQty: m.outQty != null ? Number(m.outQty) : null
      }))
      .filter(m => {
        const t = new Date(m.date).getTime();
        return !isNaN(t) && t >= cutoff;
      })
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    const byDay = new Map();
    raw.forEach(m => {
      const k = dayKey(m.date);
      if (!byDay.has(k)) byDay.set(k, { date: m.date, inn: 0, out: 0, notes: [], locations: [], makers: [] });
      const g = byDay.get(k);
      if (m.innQty != null || m.outQty != null) {
        g.inn += Number(m.innQty) || 0;
        g.out += Number(m.outQty) || 0;
      } else if (m.type === 'in') g.inn += m.qty;
      else g.out += m.qty;
      if (m.note) g.notes.push(m.note);
      if (m.location) g.locations.push(m.location);
      if (m.maker) g.makers.push(m.maker);
      if (new Date(m.date) < new Date(g.date)) g.date = m.date;
    });

    const days = [...byDay.values()].sort((a, b) => new Date(a.date) - new Date(b.date));
    const current = r2(Number(p.stock) || 0);
    let bal = current;
    const withBal = [];
    for (let i = days.length - 1; i >= 0; i--) {
      const g = days[i];
      const inn = r2(g.inn), out = r2(g.out);
      const after = bal;
      const before = r2(after - inn + out);
      withBal.unshift({
        date: g.date,
        name: p.name,
        prev: before,
        inn,
        out,
        bal: after,
        location: g.locations[g.locations.length - 1] || locOf(p),
        note: [...new Set(g.notes)].slice(0, 2).join(' · '),
        maker: g.makers[g.makers.length - 1] || ''
      });
      bal = before;
    }
    return { product: p, rows: withBal, current };
  }

  function pages(rows) {
    if (!rows.length) return [[]];
    const n = Math.ceil(rows.length / ROWS_PER_PAGE);
    const out = [];
    for (let i = 0; i < n; i++) out.push(rows.slice(i * ROWS_PER_PAGE, (i + 1) * ROWS_PER_PAGE));
    return out;
  }

  function buildPrintHTML(productId, pageIndex, sheetMeta) {
    const { product: p, rows, current } = ledger(productId);
    if (!p) return { html: '', W: 794, H: 1123, mm: 210 };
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
      '<tr class="e"><td class="c">&nbsp;</td><td></td><td></td><td class="q"></td><td class="q"></td><td class="q"></td><td class="q"></td><td></td></tr>'
    ).join('');
    const body = slice.map((r, i) => {
      const sn = pageNo * ROWS_PER_PAGE + i + 1;
      return `<tr>
        <td class="c">${sn}</td>
        <td class="d">${h(fmtDate(r.date))}</td>
        <td class="n">${h(r.name)}${r.note ? `<div class="nt">${h(r.note)}</div>` : ''}</td>
        <td class="q">${h(qtyTxt(r.prev))}</td>
        <td class="q">${r.inn ? h(qtyTxt(r.inn)) : ''}</td>
        <td class="q">${r.out ? h(qtyTxt(r.out)) : ''}</td>
        <td class="q b">${h(qtyTxt(r.bal))}</td>
        <td class="loc">${h(r.location || '')}</td>
      </tr>`;
    }).join('') + empty;

    const addr = [s.address, s.city].filter(Boolean).join(', ');
    const logo = s.logo ? `<img src="${h(s.logo)}" alt="">` : '';
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Stock Register — ${h(itemTitle)}</title><style>
*{box-sizing:border-box}html,body{margin:0;background:#fff}
body{width:${W}px;min-height:${Hh}px;padding:20px 24px 18px;font-family:'Segoe UI',Roboto,Arial,'Noto Naskh Arabic',sans-serif;color:#111;font-size:12.5px}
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
tr.e td{height:28px}
.nt{font-size:10px;color:#666;margin-top:1px}
.sigs{display:flex;gap:20px;margin-top:28px}
.sigs div{flex:1;border-top:1.5px solid #333;padding-top:6px;text-align:center;font-size:11.5px;color:#444}
.sigs b{display:block;min-height:18px;font-size:13px;color:#111}
.foot{margin-top:12px;font-size:11px;color:#666;text-align:center}
</style></head><body>
<div class="hd">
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
  <div>Period<b>Last ${DAYS} days</b></div>
</div>
<table>
  <thead>
    <tr>
      <th>#<span class="en">No</span></th>
      <th>Date<span class="en">تاریخ</span></th>
      <th>Item<span class="en">تفصیل</span></th>
      <th>Previous<span class="en">سابقہ</span></th>
      <th>In<span class="en">آمد</span></th>
      <th>Out<span class="en">اخراج</span></th>
      <th>Balance<span class="en">بقایا</span></th>
      <th>Location<span class="en">لوکیشن</span></th>
    </tr>
  </thead>
  <tbody>${body}</tbody>
</table>
<div class="sigs">
  <div>Checked by / چیک کرنے والا</div>
  <div>Store in-charge / سٹور انچارج<b>${h(maker || '')}</b></div>
</div>
<div class="foot">${h(biz)} · Stock Register · ${h(fmtDateLong(new Date().toISOString()))}</div>
</body></html>`;
    return { html, W, H: Hh, mm: 210, page: 'A4', pages: pgs.length };
  }

  function printAll(productId, sheetMeta) {
    const { product: p, rows } = ledger(productId);
    if (!p) return;
    const pgs = pages(rows);
    const parts = pgs.map((_, i) => buildPrintHTML(productId, i, sheetMeta).html);
    const combined = parts.length === 1 ? parts[0] : parts.join('<div style="page-break-after:always"></div>');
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
      html += `<div class="list-row" data-action="sr-add-item-named" data-name="${h(qq)}" style="border:1.5px dashed var(--primary,#2A5BD7);margin-bottom:6px">
        <div class="list-row-left"><div>
          <div class="list-row-label">Add “${h(qq)}” as new item</div>
          <div class="text-sm text-secondary">Not in list — create &amp; open register</div>
        </div></div><span class="list-item-badge badge-ok">＋</span>
      </div>`;
    }
    if (!list.length && !showNew) {
      html += '<div class="doc-empty" style="padding:20px">No items. Tap + to add one.</div>';
    } else {
      html += list.map(p => `<div class="list-row" data-action="sr-open" data-id="${h(p.id)}">
        <div class="list-row-left"><div>
          <div class="list-row-label">${h(p.name)}</div>
          <div class="text-sm text-secondary">Stock ${h(qtyTxt(p.stock || 0))}${p.unit ? ' ' + h(p.unit) : ''}${locOf(p) ? ' · ' + h(locOf(p)) : ''}</div>
        </div></div>
        <span class="list-item-badge ${(Number(p.stock) || 0) <= 0 ? 'badge-low' : 'badge-ok'}">${h(qtyTxt(p.stock || 0))}</span>
      </div>`).join('');
    }
    return html;
  }

  function sheetsHTML() {
    const list = sheets().slice().sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 40);
    if (!list.length) return '';
    return `<div class="section-header" style="margin-top:16px"><h2 class="section-title">Saved registers</h2></div>
      ${list.map(s => `<div class="list-row" data-action="sr-open-sheet" data-id="${h(s.id)}">
        <div class="list-row-left"><div>
          <div class="list-row-label">${h(s.number || '')} · ${h(s.itemName || 'Item')}</div>
          <div class="text-sm text-secondary">${h(fmtDateLong(s.date))} · by ${h(s.maker || '—')}</div>
        </div></div>
        <span class="list-item-badge badge-ok">Open</span>
      </div>`).join('')}`;
  }

  E.views['sr-list'] = {
    title: 'Stock Register',
    perm: 'items_edit',
    right: () => `<button class="icon-btn" data-action="sr-add-item" aria-label="Add">${C().ico('plus') || '+'}</button>`,
    html() {
      return `<div class="fade-in" style="padding:12px 16px 40px">
        <input class="search-input" id="srQ" data-in="sr-q" type="search" placeholder="Search item…" value="${h(Q)}" autocomplete="off" enterkeyhint="search">
        <button class="btn btn-primary btn-block" style="margin:10px 0" data-action="sr-add-item">+ Add item not in list</button>
        <p class="text-sm text-secondary" style="margin:0 0 8px">Tap an item to open its stock register. Saved sheets appear below.</p>
        <div id="srList">${productListHTML(Q)}</div>
        <div id="srSheets">${sheetsHTML()}</div>
      </div>`;
    }
  };
  E.inputs['sr-q'] = el => {
    Q = el.value;
    const box = document.getElementById('srList');
    if (box) box.innerHTML = productListHTML(Q);
  };

  E.views['sr-item'] = {
    title: () => {
      const p = product(PID);
      return p ? (p.name || 'Register') : 'Stock Register';
    },
    perm: 'items_edit',
    right: () => `<button class="icon-btn" data-action="sr-preview" aria-label="Preview">${C().ico('print') || '🖨'}</button>`,
    html() {
      const { product: p, rows, current } = ledger(PID);
      if (!p) {
        return `<div class="fade-in" style="padding:24px 16px">
          <div class="doc-empty">Item not found.</div>
          <button class="btn btn-primary btn-block" data-view="sr-list">Back to list</button>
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
          ${(r.location || r.note || r.maker) ? `<div class="text-sm text-secondary" style="margin-top:6px">${h([r.location, r.note, r.maker].filter(Boolean).join(' · '))}</div>` : ''}
        </div>`;
      }).join('') : `<div class="doc-empty" style="padding:20px">No stock moves in the last ${DAYS} days. Use Stock In / Out below.</div>`;

      return `<div class="fade-in" style="padding:12px 16px 110px">
        <div class="doc-card" style="border-left:4px solid ${col}">
          <div style="font-weight:800;font-size:16px;word-break:break-word">${h(p.name)}</div>
          <div class="text-sm text-secondary" style="margin-top:4px">Current stock: <b>${h(qtyTxt(current))}</b>${p.unit ? ' ' + h(p.unit) : ''}${loc ? ' · ' + h(loc) : ''}</div>
          ${maker ? `<div class="text-sm text-secondary">Maker: <b>${h(maker)}</b></div>` : ''}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin:10px 0">
          <button type="button" class="btn btn-primary btn-sm" data-action="sr-in">+ Stock In</button>
          <button type="button" class="btn btn-outline btn-sm" data-action="sr-out">− Stock Out</button>
          <button type="button" class="btn btn-outline btn-sm" data-action="sr-manual">✎ Manual row</button>
          <button type="button" class="btn btn-outline btn-sm" data-action="sr-preview">Preview / Print</button>
          <button type="button" class="btn btn-outline btn-sm" data-action="sr-save-sheet">Save sheet</button>
        </div>
        <div class="form-group">
          <label class="form-label">Location (saved on item)</label>
          <input class="form-input" id="srLoc" data-in="sr-loc" value="${h(loc)}" placeholder="Location" autocomplete="off">
        </div>
        <div class="text-sm text-secondary" style="margin:8px 0 6px">Last ${DAYS} days · page ${pageNo + 1}/${pgs.length}</div>
        ${pgs.length > 1 ? `<div class="chip-row" style="margin-bottom:8px">${pgs.map((_, i) =>
          `<button type="button" class="cat-chip${i === pageNo ? ' active' : ''}" data-action="sr-page" data-v="${i + 1}">${i + 1}</button>`
        ).join('')}</div>` : ''}
        ${cards}
        <button class="btn btn-outline btn-block" style="margin-top:12px" data-view="sr-list">← Back to all items</button>
      </div>`;
    }
  };
  E.inputs['sr-loc'] = el => {
    const p = product(PID);
    if (!p) return;
    p.location = el.value;
    C().persist();
  };

  E.views['sr-sheet'] = {
    title: () => {
      const s = sheets().find(x => x.id === SHEET_ID);
      return s ? (s.number + ' · ' + (s.itemName || '')) : 'Register sheet';
    },
    perm: 'items_edit',
    right: () => `<button class="icon-btn" data-action="sr-preview" aria-label="Print">${C().ico('print') || '🖨'}</button>`,
    html() {
      const sh = sheets().find(x => x.id === SHEET_ID);
      if (!sh) {
        return `<div class="fade-in" style="padding:24px"><div class="doc-empty">Sheet not found.</div>
          <button class="btn btn-primary btn-block" data-view="sr-list">Back</button></div>`;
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
          <button class="btn btn-primary" data-action="sr-preview">Preview / Print</button>
          ${p ? `<button class="btn btn-outline" data-action="sr-open" data-id="${h(p.id)}">Open live register</button>` : ''}
          <button class="btn btn-outline" data-action="sr-del-sheet" data-id="${h(sh.id)}" style="color:var(--danger,#dc2626)">Delete sheet</button>
        </div>
        <button class="btn btn-outline btn-block" data-view="sr-list">← Back to list</button>
      </div>`;
    }
  };

  A['sr-open'] = t => {
    const id = t.dataset && t.dataset.id;
    if (!id) return toast('Item missing');
    PID = id;
    PAGE = 1;
    SHEET_ID = null;
    C().setView('sr-item');
  };
  A['sr-page'] = t => {
    PAGE = parseInt(t.dataset.v, 10) || 1;
    H().redraw();
  };
  A['sr-open-sheet'] = t => {
    SHEET_ID = t.dataset.id;
    const sh = sheets().find(x => x.id === SHEET_ID);
    if (sh) PID = sh.productId;
    C().setView('sr-sheet');
  };
  A['sr-del-sheet'] = t => {
    const id = t.dataset.id;
    S().stockRegisters = sheets().filter(x => x.id !== id);
    C().persist();
    toast('Sheet removed');
    C().setView('sr-list');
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
      <button class="btn btn-primary btn-block" data-action="sr-save-new-item">Save &amp; open register</button>
    </div>`);
    setTimeout(() => { const e = document.getElementById('srNewName'); if (e) { e.focus(); e.select(); } }, 80);
  }
  A['sr-add-item'] = () => openAddItemModal(Q);
  A['sr-add-item-named'] = t => openAddItemModal((t.dataset && t.dataset.name) || Q);

  A['sr-save-new-item'] = () => {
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
      C().setView('sr-item');
      return;
    }
    const now = new Date().toISOString();
    const np = { id: C().uid(), name, unit, stock, price: 0, cost: 0, location: loc, createdAt: now, updatedAt: now };
    C().products.unshift(np);
    if (stock > 0) {
      C().stockMovements.unshift({
        id: C().uid(), productId: np.id, productName: name, type: 'in', qty: stock,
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
    C().setView('sr-item');
  };

  function adjust(dir) {
    const p = product(PID);
    if (!p) return;
    H().modal(dir === 'in' ? 'Stock In (+)' : 'Stock Out (−)', `<div class="modal-body">
      <p class="text-sm text-secondary" style="margin-bottom:10px">${h(p.name)} · current <b>${h(qtyTxt(p.stock || 0))}</b>${p.unit ? ' ' + h(p.unit) : ''}</p>
      <div class="form-group"><label class="form-label">Quantity</label>
        <input class="form-input" id="srQty" type="number" inputmode="decimal" min="0" step="any" placeholder="0" autocomplete="off">
      </div>
      <div class="form-group"><label class="form-label">Location</label>
        <input class="form-input" id="srAdjLoc" value="${h(locOf(p))}" autocomplete="off">
      </div>
      <div class="form-group"><label class="form-label">Note (optional)</label>
        <input class="form-input" id="srNote" placeholder="Reason" autocomplete="off">
      </div>
      <div class="form-group"><label class="form-label">Prepared by</label>
        <input class="form-input" id="srMaker" value="${h(defMaker())}" autocomplete="off">
      </div>
      <button class="btn btn-primary btn-block" data-action="sr-save-adj" data-dir="${dir}">Save</button>
    </div>`);
    setTimeout(() => { const e = document.getElementById('srQty'); if (e) e.focus(); }, 80);
  }
  A['sr-in'] = () => adjust('in');
  A['sr-out'] = () => adjust('out');

  A['sr-save-adj'] = t => {
    const p = product(PID);
    if (!p) return;
    const dir = t.dataset.dir === 'in' ? 'in' : 'out';
    const qty = r2(parseFloat(val('srQty')));
    if (!(qty > 0)) return toast('Enter quantity greater than 0');
    const loc = (val('srAdjLoc') || '').trim();
    const note = (val('srNote') || '').trim() || (dir === 'in' ? 'Stock in' : 'Stock out');
    const maker = (val('srMaker') || '').trim() || defMaker();
    const before = r2(Number(p.stock) || 0);
    const after = dir === 'in' ? r2(before + qty) : r2(before - qty);
    p.stock = after;
    if (loc) p.location = loc;
    C().stockMovements.unshift({
      id: C().uid(), productId: p.id, productName: p.name, type: dir, qty,
      date: new Date().toISOString(), note, location: loc || locOf(p), maker, prev: before, bal: after
    });
    try { if (E.onStock) E.onStock(p, dir === 'in' ? qty : -qty, 'adjust'); } catch (e) {}
    C().persist();
    C().closeModal();
    toast(dir === 'in' ? ('+' + qtyTxt(qty)) : ('−' + qtyTxt(qty)));
    H().redraw();
  };

  A['sr-manual'] = () => {
    const p = product(PID);
    if (!p) return;
    const cur = r2(Number(p.stock) || 0);
    H().modal('Manual register row', `<div class="modal-body">
      <p class="text-sm text-secondary" style="margin-bottom:10px">One row for the day. Balance = Prev + In − Out if left blank.</p>
      <div class="form-group"><label class="form-label">Date</label>
        <input class="form-input" id="srManDate" type="date" value="${todayInput()}">
      </div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">Previous</label>
          <input class="form-input" id="srManPrev" type="number" inputmode="decimal" step="any" value="${h(qtyTxt(cur))}">
        </div>
        <div class="form-group"><label class="form-label">In (آمد)</label>
          <input class="form-input" id="srManIn" type="number" inputmode="decimal" min="0" step="any" value="0">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">Out (اخراج)</label>
          <input class="form-input" id="srManOut" type="number" inputmode="decimal" min="0" step="any" value="0">
        </div>
        <div class="form-group"><label class="form-label">Balance</label>
          <input class="form-input" id="srManBal" type="number" inputmode="decimal" step="any" placeholder="auto">
        </div>
      </div>
      <div class="form-group"><label class="form-label">Location</label>
        <input class="form-input" id="srManLoc" value="${h(locOf(p))}" autocomplete="off">
      </div>
      <div class="form-group"><label class="form-label">Note</label>
        <input class="form-input" id="srManNote" placeholder="Optional" autocomplete="off">
      </div>
      <div class="form-group"><label class="form-label">Prepared by</label>
        <input class="form-input" id="srManMaker" value="${h(defMaker())}" autocomplete="off">
      </div>
      <label style="display:flex;align-items:center;gap:10px;margin:12px 0;font-size:.875rem">
        <input type="checkbox" id="srManUpdate" checked style="width:18px;height:18px">
        <span>Update item stock to Balance</span>
      </label>
      <button class="btn btn-primary btn-block" data-action="sr-save-manual">Save row</button>
    </div>`);
    setTimeout(() => {
      const recalc = () => {
        const prev = parseFloat(val('srManPrev')) || 0;
        const inn = parseFloat(val('srManIn')) || 0;
        const out = parseFloat(val('srManOut')) || 0;
        const balEl = document.getElementById('srManBal');
        if (balEl && (balEl.value === '' || balEl.dataset.auto === '1')) {
          balEl.value = String(r2(prev + inn - out));
          balEl.dataset.auto = '1';
        }
      };
      ['srManPrev', 'srManIn', 'srManOut'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', () => {
          const b = document.getElementById('srManBal');
          if (b) b.dataset.auto = '1';
          recalc();
        });
      });
      const bal = document.getElementById('srManBal');
      if (bal) bal.addEventListener('input', () => { bal.dataset.auto = '0'; });
      recalc();
    }, 60);
  };

  A['sr-save-manual'] = () => {
    const p = product(PID);
    if (!p) return;
    const prev = r2(parseFloat(val('srManPrev')) || 0);
    const inn = r2(Math.max(0, parseFloat(val('srManIn')) || 0));
    const out = r2(Math.max(0, parseFloat(val('srManOut')) || 0));
    const balRaw = val('srManBal');
    const bal = (balRaw === '' || balRaw == null) ? r2(prev + inn - out) : r2(parseFloat(balRaw) || 0);
    if (inn <= 0 && out <= 0) return toast('Enter In or Out');
    const loc = (val('srManLoc') || '').trim();
    const note = (val('srManNote') || '').trim() || 'Manual entry';
    const maker = (val('srManMaker') || '').trim() || defMaker();
    const dateIso = parseDateInput(val('srManDate'));
    const updateStock = !!(document.getElementById('srManUpdate') && document.getElementById('srManUpdate').checked);

    const type = inn >= out ? 'in' : 'out';
    const qty = Math.max(inn, out) || inn || out;
    C().stockMovements.unshift({
      id: C().uid(), productId: p.id, productName: p.name, type, qty,
      date: dateIso, note, location: loc || locOf(p), maker,
      prev, bal, manual: true, innQty: inn, outQty: out
    });
    if (loc) p.location = loc;
    if (updateStock) {
      const before = r2(Number(p.stock) || 0);
      p.stock = bal;
      try { if (E.onStock) E.onStock(p, bal - before, 'adjust'); } catch (e) {}
    }
    C().persist();
    C().closeModal();
    toast('Row saved');
    H().redraw();
  };

  A['sr-save-sheet'] = () => {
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
    sheets().unshift(sheet);
    S().stockRegisters = sheets().slice(0, 200);
    C().persist();
    SHEET_ID = sheet.id;
    toast('Saved ' + sheet.number);
    C().setView('sr-sheet');
  };

  A['sr-preview'] = () => {
    const p = product(PID);
    if (!p || !E.previewDoc) return toast('Open an item first');
    const sh = SHEET_ID ? sheets().find(x => x.id === SHEET_ID) : null;
    const meta = sh && sh.productId === PID ? sh : { itemName: p.name, maker: defMaker() };
    const { rows } = ledger(PID);
    const pgs = pages(rows);
    const idx = Math.min(Math.max(0, PAGE - 1), pgs.length - 1);
    E.previewDoc({
      title: 'Stock Register · ' + (p.name || ''),
      build: () => buildPrintHTML(PID, idx, meta),
      print: () => printAll(PID, meta),
      share: async () => {
        if (!E.slipTools) return;
        await E.slipTools.pdf(buildPrintHTML(PID, idx, meta), 'StockRegister-' + (p.name || 'item').replace(/[^\\w\\-]+/g, '_').slice(0, 40));
      }
    });
  };

  A['sr-from-product'] = t => {
    PID = t.dataset.id;
    PAGE = 1;
    SHEET_ID = null;
    C().setView('sr-item');
  };
})();
