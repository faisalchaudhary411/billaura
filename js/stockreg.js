/* Billaura Stock Register: per-item ledger (last 30 days) matching traditional stock books.
   Columns: # | Date | Item | Previous | In | Out/Sale | Balance | Location
   - Select any item, or add an item not in the list
   - Stock in/out updates product.stock + stockMovements
   - Manual write: fill date / prev / in / out / balance / location like paper register
   - Printable A4 with preview; maker (staff or owner) auto-filled on the sheet
   Views: sr-list, sr-item — layouts tuned for mobile + desktop */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, H = () => E.helpers, A = E.actions;
  const h = s => C().escapeHtml(s), r2 = n => C().round2(n), S = () => C().settings;
  const toast = t => C().toast(t);
  const val = id => { const e = document.getElementById(id); return e ? e.value : ''; };
  const T = () => window.BillauraTemplates;
  let Q = '', PID = null, PAGE = 1;
  const ROWS_PER_PAGE = 14;
  const DAYS = 30;

  const fmtDate = iso => {
    const d = new Date(iso);
    if (isNaN(d)) return '—';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yy = String(d.getFullYear()).slice(-2);
    return dd + '/' + mm + '/' + yy;
  };
  const qtyTxt = n => String(r2(Number(n) || 0));
  const product = id => (C().products || []).find(p => p.id === id);
  const locOf = p => (p && (p.location || p.loc || '')) || (S().defaultStockLoc || '') || '';
  const defMaker = () => {
    const c = C();
    return c.isStaff() ? (c.staffName() || '') : (S().gpMaker || S().ownerName || S().businessName || '');
  };
  const todayInput = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  const parseDateInput = s => {
    if (!s) return new Date().toISOString();
    const d = new Date(s + 'T12:00:00');
    return isNaN(d) ? new Date().toISOString() : d.toISOString();
  };
  const moveType = m => {
    const t = String(m.type || '').toLowerCase();
    if (t === 'in' || t === 'purchase' || t === 'return' || t === 'opening') return 'in';
    if (t === 'out' || t === 'sale' || t === 'adjust-out') return 'out';
    // Fallback: positive qty without explicit out → in
    return (Number(m.qty) || 0) >= 0 && t !== 'out' ? 'in' : 'out';
  };

  /** Build ledger rows for one product (last DAYS), chronological, with running balances. */
  function ledger(productId) {
    const p = product(productId);
    if (!p) return { product: null, rows: [], current: 0 };
    const now = Date.now();
    const cutoff = now - DAYS * 864e5;
    const all = (C().stockMovements || [])
      .filter(m => m && m.productId === productId)
      .map(m => {
        const type = moveType(m);
        return {
          id: m.id,
          date: m.date || new Date().toISOString(),
          type,
          qty: Math.abs(Number(m.qty) || 0),
          note: m.note || '',
          location: m.location || locOf(p),
          maker: m.maker || '',
          prevOverride: m.prev != null && m.prev !== '' ? Number(m.prev) : null,
          balOverride: m.bal != null && m.bal !== '' ? Number(m.bal) : null,
          manual: !!m.manual
        };
      })
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    const current = r2(Number(p.stock) || 0);
    const chron = all.filter(m => {
      const t = new Date(m.date).getTime();
      return !isNaN(t) && t >= cutoff;
    });

    // Walk backwards from current stock so the last row ends at product.stock
    // (unless a movement stores an explicit bal override).
    let bal = current;
    const withBal = [];
    for (let i = chron.length - 1; i >= 0; i--) {
      const m = chron[i];
      const after = (m.balOverride != null && !isNaN(m.balOverride)) ? r2(m.balOverride) : bal;
      let before;
      if (m.prevOverride != null && !isNaN(m.prevOverride)) before = r2(m.prevOverride);
      else before = m.type === 'in' ? r2(after - m.qty) : r2(after + m.qty);
      withBal.unshift({
        date: m.date,
        name: p.name,
        prev: before,
        inn: m.type === 'in' ? m.qty : 0,
        out: m.type === 'out' ? m.qty : 0,
        bal: after,
        location: m.location || locOf(p),
        note: m.note,
        maker: m.maker || '',
        id: m.id,
        manual: m.manual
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
    return out.length ? out : [[]];
  }

  // ---------- A4 printable ----------
  function buildPrintHTML(productId, pageIndex) {
    const { product: p, rows } = ledger(productId);
    if (!p) return { html: '', W: 794, H: 1123, mm: 210 };
    const pgs = pages(rows);
    const pageNo = Math.min(Math.max(0, pageIndex | 0), pgs.length - 1);
    const slice = pgs[pageNo] || [];
    const s = S();
    const biz = s.businessName || 'J.D. TRADERS';
    const itemTitle = p.name || 'Item';
    const maker = defMaker();
    const W = 794, Hh = 1123;
    const padRows = Math.max(0, ROWS_PER_PAGE - slice.length);
    const empty = Array.from({ length: padRows }, () =>
      `<tr class="e"><td class="c">&nbsp;</td><td></td><td></td><td class="q"></td><td class="q"></td><td class="q"></td><td class="q"></td><td></td></tr>`
    ).join('');
    const body = slice.map((r, i) => {
      const sn = pageNo * ROWS_PER_PAGE + i + 1;
      const who = r.maker ? `<div class="nt">By: ${h(r.maker)}</div>` : '';
      return `<tr>
        <td class="c">${sn}</td>
        <td class="d">${h(fmtDate(r.date))}</td>
        <td class="n">${h(r.name)}${r.note ? `<div class="nt">${h(r.note)}</div>` : ''}${who}</td>
        <td class="q">${h(qtyTxt(r.prev))}</td>
        <td class="q">${r.inn ? h(qtyTxt(r.inn)) : ''}</td>
        <td class="q">${r.out ? h(qtyTxt(r.out)) : ''}</td>
        <td class="q b">${h(qtyTxt(r.bal))}</td>
        <td class="loc">${h(r.location || '')}</td>
      </tr>`;
    }).join('') + empty;

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Stock Register — ${h(itemTitle)}</title><style>
*{box-sizing:border-box}html,body{margin:0;background:#fff}
body{width:${W}px;min-height:${Hh}px;padding:18px 22px 16px;font-family:'Segoe UI',Roboto,Arial,'Noto Naskh Arabic','Noto Nastaliq Urdu',sans-serif;color:#111;font-size:12.5px}
@page{size:A4;margin:0}
.top{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px}
.top .pg{font-size:13px;font-weight:700;direction:rtl}
.biz{text-align:center;flex:1}
.biz .name{font-size:20px;font-weight:800;letter-spacing:.02em}
.biz .sub{font-size:14px;font-weight:700;margin-top:2px;direction:rtl}
.biz .ttl{font-size:15px;font-weight:700;margin-top:4px;direction:rtl}
.maker{text-align:center;font-size:12px;margin-top:4px;color:#333}
table{width:100%;border-collapse:collapse;margin-top:8px;border:1.5px solid #222}
th{background:#f0f0f0;border:1px solid #333;padding:6px 4px;font-size:11px;font-weight:700;text-align:center;vertical-align:middle;line-height:1.25}
th .en{display:block;font-size:10px;font-weight:600;color:#333}
td{border:1px solid #444;padding:5px 4px;vertical-align:middle;font-size:12px}
td.c{text-align:center;width:36px;font-weight:700}
td.d{text-align:center;width:72px;white-space:nowrap}
td.n{text-align:right;direction:rtl}
td.q{text-align:center;width:70px}
td.q.b{font-weight:800}
td.loc{text-align:right;direction:rtl;font-size:11px;width:110px}
tr.e td{height:28px}
.nt{font-size:10px;color:#555;margin-top:1px}
.sigs{display:flex;justify-content:space-between;margin-top:28px;gap:24px;direction:rtl}
.sigs div{flex:1;border-top:1.5px solid #222;padding-top:6px;text-align:center;font-size:12px;font-weight:600}
.sigs b{display:block;min-height:16px;font-size:13px;color:#111}
.foot{margin-top:10px;font-size:11px;color:#555;text-align:center}
</style></head><body>
<div class="top">
  <div class="pg">صفحہ نمبر ${pageNo + 1}</div>
  <div class="biz">
    <div class="name">${h(biz)}</div>
    <div class="sub">سٹاک تفصیل ${h(itemTitle)}</div>
    <div class="ttl">سٹاک رجسٹر</div>
    ${maker ? `<div class="maker">Prepared by / تیار کنندہ: <b>${h(maker)}</b></div>` : ''}
  </div>
  <div style="width:72px"></div>
</div>
<table>
  <thead>
    <tr>
      <th>نمبر<br><span class="en">No</span></th>
      <th>تاریخ<br><span class="en">Date</span></th>
      <th>تفصیل آئٹم<br><span class="en">Item</span></th>
      <th>سابقہ سٹاک<br><span class="en">Previous</span></th>
      <th>آمد سٹاک<br><span class="en">In</span></th>
      <th>اخراج/فروخت<br><span class="en">Out / Sale</span></th>
      <th>بقایا سٹاک<br><span class="en">Balance</span></th>
      <th>لوکیشن سٹاک<br><span class="en">Location</span></th>
    </tr>
  </thead>
  <tbody>${body}</tbody>
</table>
<div class="sigs">
  <div>دستخط چیک کرنے والا: ____________________</div>
  <div>دستخط سٹور انچارج:<b>${h(maker || '')}</b></div>
</div>
<div class="foot">Current stock: <b>${h(qtyTxt(Number(p.stock) || 0))}</b>${p.unit ? ' ' + h(p.unit) : ''} · Last ${DAYS} days · Page ${pageNo + 1} of ${pgs.length}${maker ? ' · By ' + h(maker) : ''}</div>
</body></html>`;
    return { html, W, H: Hh, mm: 210, page: 'A4', pages: pgs.length };
  }

  function printAll(productId) {
    const { product: p, rows } = ledger(productId);
    if (!p) return;
    const pgs = pages(rows);
    const parts = pgs.map((_, i) => buildPrintHTML(productId, i).html);
    const combined = parts.length === 1 ? parts[0] : parts.join('<div style="page-break-after:always"></div>');
    if (T() && T().printHTML) T().printHTML(combined).catch(() => toast('Print failed'));
    else {
      const w = window.open('', '_blank');
      if (w) { w.document.write(combined); w.document.close(); w.focus(); setTimeout(() => w.print(), 400); }
    }
  }

  // Shared inline styles for mobile-safe layout (no extra CSS file required)
  const SR_CSS = `<style id="sr-css">
.sr-wrap{padding:12px 16px;padding-bottom:calc(96px + env(safe-area-inset-bottom,0px))}
.sr-actions{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}
.sr-actions .btn{flex:1 1 auto;min-width:calc(50% - 8px);max-width:100%}
@media(min-width:640px){.sr-actions .btn{flex:0 1 auto;min-width:0}}
.sr-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:10px}
.sr-head .t{font-weight:800;font-size:1.05rem;line-height:1.25;word-break:break-word}
.sr-cards{display:flex;flex-direction:column;gap:8px}
.sr-card{background:var(--surface,#fff);border:1px solid var(--border,#e5e7eb);border-radius:12px;padding:10px 12px}
.sr-card .r1{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px}
.sr-card .sn{font-weight:700;color:var(--text-secondary,#6b7280);font-size:.75rem}
.sr-card .dt{font-weight:600;font-size:.875rem}
.sr-card .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center}
.sr-card .grid b{display:block;font-size:.7rem;font-weight:600;color:var(--text-secondary,#6b7280);text-transform:uppercase;letter-spacing:.02em}
.sr-card .grid span{font-size:.9rem;font-weight:700}
.sr-card .in{color:var(--success,#059669)}
.sr-card .out{color:var(--danger,#dc2626)}
.sr-card .meta{margin-top:6px;font-size:.75rem;color:var(--text-secondary,#6b7280);word-break:break-word}
.sr-table-wrap{display:none;overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid var(--border,#e5e7eb);border-radius:12px}
.sr-table{width:100%;border-collapse:collapse;font-size:.8125rem;min-width:560px}
.sr-table th{background:var(--surface-2,#f5f6f8);padding:8px 6px;text-align:left;font-weight:700;white-space:nowrap}
.sr-table th.r,.sr-table td.r{text-align:right}
.sr-table th.c,.sr-table td.c{text-align:center}
.sr-table td{padding:8px 6px;border-top:1px solid var(--border,#e5e7eb);vertical-align:top}
@media(min-width:768px){
  .sr-cards{display:none}
  .sr-table-wrap{display:block}
  .sr-actions .btn{min-width:auto}
}
.sr-empty{padding:28px 16px;text-align:center;color:#888;font-size:.875rem}
.sr-new{border:1.5px dashed var(--primary,#2A5BD7)!important;margin-bottom:8px}
</style>`;

  // ---------- views ----------
  E.views['sr-list'] = {
    title: 'Stock Register',
    perm: 'items_edit',
    right: () => `<button class="icon-btn" data-action="sr-add-item" aria-label="Add item">${C().ico('plus') || '+'}</button>`,
    html() {
      const q = Q.trim().toLowerCase();
      const list = (C().products || [])
        .filter(p => !q || (p.name || '').toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q))
        .slice()
        .sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }));
      const showNew = q.length > 0 && !list.some(p => (p.name || '').toLowerCase() === q);
      return `${SR_CSS}<div class="fade-in sr-wrap">
        <input class="search-input" id="srQ" data-in="sr-q" type="search" placeholder="Search item…" value="${h(Q)}" autocomplete="off" enterkeyhint="search">
        <div class="sr-actions" style="margin-top:10px">
          <button class="btn btn-primary" data-action="sr-add-item">+ Add item not in list</button>
        </div>
        <p class="text-sm text-secondary" style="margin:0 0 10px">Select an item for its 30-day stock register. Add/remove stock, write a row manually, or print A4.</p>
        ${showNew ? `<div class="list-row sr-new" data-action="sr-add-item-named" data-name="${h(Q.trim())}">
          <div class="list-row-left"><div>
            <div class="list-row-label">Add “${h(Q.trim())}” as a new item</div>
            <div class="text-sm text-secondary">Not in your list — create it and open the register</div>
          </div></div><span class="list-item-badge badge-ok">＋</span>
        </div>` : ''}
        ${list.length ? list.map(p => `<div class="list-row" data-action="sr-open" data-id="${h(p.id)}">
          <div class="list-row-left"><div>
            <div class="list-row-label">${h(p.name)}</div>
            <div class="text-sm text-secondary">Stock ${h(qtyTxt(p.stock || 0))}${p.unit ? ' ' + h(p.unit) : ''}${locOf(p) ? ' · ' + h(locOf(p)) : ''}</div>
          </div></div>
          <span class="list-item-badge ${(Number(p.stock) || 0) <= 0 ? 'badge-low' : 'badge-ok'}">${h(qtyTxt(p.stock || 0))}</span>
        </div>`).join('') : '<div class="doc-empty">No items found. Use “Add item not in list” to create one.</div>'}
      </div>`;
    }
  };
  E.inputs['sr-q'] = el => {
    Q = el.value;
    const keep = el.selectionStart;
    H().redraw();
    const n = document.getElementById('srQ');
    if (n) { n.focus(); try { n.setSelectionRange(keep, keep); } catch (e) {} }
  };

  E.views['sr-item'] = {
    title: () => {
      const p = product(PID);
      return p ? ('Register · ' + (p.name || 'Item')) : 'Stock Register';
    },
    perm: 'items_edit',
    right: () => `<button class="icon-btn" data-action="sr-preview" aria-label="Preview">${C().ico('print') || '🖨'}</button>`,
    html() {
      const { product: p, rows, current } = ledger(PID);
      if (!p) {
        return `${SR_CSS}<div class="fade-in sr-wrap"><div class="doc-empty">Item not found.</div>
          <button class="btn btn-outline btn-block" data-view="sr-list">Back to list</button></div>`;
      }
      const pgs = pages(rows);
      const pageNo = Math.min(Math.max(1, PAGE), pgs.length) - 1;
      const slice = pgs[pageNo] || [];
      const loc = locOf(p);
      const maker = defMaker();

      const cards = slice.length ? slice.map((r, i) => {
        const sn = pageNo * ROWS_PER_PAGE + i + 1;
        return `<div class="sr-card">
          <div class="r1"><span class="sn">#${sn}</span><span class="dt">${h(fmtDate(r.date))}</span></div>
          <div class="grid">
            <div><b>Prev</b><span>${h(qtyTxt(r.prev))}</span></div>
            <div><b>In</b><span class="in">${r.inn ? h(qtyTxt(r.inn)) : '—'}</span></div>
            <div><b>Out</b><span class="out">${r.out ? h(qtyTxt(r.out)) : '—'}</span></div>
            <div><b>Bal</b><span>${h(qtyTxt(r.bal))}</span></div>
          </div>
          <div class="meta">${r.location ? h(r.location) : ''}${r.note ? (r.location ? ' · ' : '') + h(r.note) : ''}${r.maker ? ((r.location || r.note) ? ' · ' : '') + h(r.maker) : ''}</div>
        </div>`;
      }).join('') : `<div class="sr-empty">No movements in the last ${DAYS} days. Use Stock In / Out or Manual write.</div>`;

      const tableRows = slice.length ? slice.map((r, i) => `<tr>
        <td class="c">${pageNo * ROWS_PER_PAGE + i + 1}</td>
        <td>${h(fmtDate(r.date))}${r.maker ? `<div class="text-sm text-secondary">${h(r.maker)}</div>` : ''}</td>
        <td class="r">${h(qtyTxt(r.prev))}</td>
        <td class="r" style="color:var(--success,#059669)">${r.inn ? h(qtyTxt(r.inn)) : ''}</td>
        <td class="r" style="color:var(--danger,#dc2626)">${r.out ? h(qtyTxt(r.out)) : ''}</td>
        <td class="r" style="font-weight:700">${h(qtyTxt(r.bal))}</td>
        <td>${h(r.location || '')}${r.note ? `<div class="text-sm text-secondary">${h(r.note)}</div>` : ''}</td>
      </tr>`).join('') : `<tr><td colspan="7" class="sr-empty">No movements in the last ${DAYS} days.</td></tr>`;

      return `${SR_CSS}<div class="fade-in sr-wrap">
        <div class="sr-head">
          <div style="min-width:0;flex:1">
            <div class="t">${h(p.name)}</div>
            <div class="text-sm text-secondary">Current: <b>${h(qtyTxt(current))}</b>${p.unit ? ' ' + h(p.unit) : ''}${loc ? ' · ' + h(loc) : ''}</div>
            ${maker ? `<div class="text-sm text-secondary">Maker: <b>${h(maker)}</b></div>` : ''}
          </div>
          <button class="btn btn-outline btn-sm" data-view="sr-list" style="flex:none">All items</button>
        </div>
        <div class="sr-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="sr-in">+ Stock In</button>
          <button type="button" class="btn btn-outline btn-sm" data-action="sr-out">− Stock Out</button>
          <button type="button" class="btn btn-outline btn-sm" data-action="sr-manual">✎ Manual write</button>
          <button type="button" class="btn btn-outline btn-sm" data-action="sr-preview">Preview / Print</button>
        </div>
        <div class="form-group" style="margin-bottom:10px">
          <label class="form-label">Default location (saved on item)</label>
          <input class="form-input" id="srLoc" data-in="sr-loc" value="${h(loc)}" placeholder="e.g. سب سے اوپر والی منزل" autocomplete="off">
        </div>
        <div class="text-sm text-secondary" style="margin-bottom:6px">Last ${DAYS} days · Page ${pageNo + 1} of ${pgs.length}</div>
        ${pgs.length > 1 ? `<div class="chip-row" style="margin-bottom:8px">${pgs.map((_, i) =>
          `<button type="button" class="cat-chip${i === pageNo ? ' active' : ''}" data-action="sr-page" data-v="${i + 1}">${i + 1}</button>`
        ).join('')}</div>` : ''}
        <div class="sr-cards">${cards}</div>
        <div class="sr-table-wrap">
          <table class="sr-table">
            <thead><tr>
              <th class="c">#</th><th>Date</th><th class="r">Prev</th><th class="r">In</th><th class="r">Out</th><th class="r">Bal</th><th>Location</th>
            </tr></thead>
            <tbody>${tableRows}</tbody>
          </table>
        </div>
      </div>`;
    }
  };
  E.inputs['sr-loc'] = el => {
    const p = product(PID);
    if (!p) return;
    p.location = el.value;
    C().persist();
  };

  A['sr-open'] = t => {
    PID = t.dataset.id;
    PAGE = 1;
    H().go('sr-item');
  };
  A['sr-page'] = t => {
    PAGE = parseInt(t.dataset.v, 10) || 1;
    H().redraw();
  };

  // ---------- Add item not in list ----------
  function openAddItemModal(preName) {
    const name = (preName || Q || '').trim();
    H().modal('Add item not in list', `<div class="modal-body">
      <p class="text-sm text-secondary" style="margin-bottom:10px">Creates a new product and opens its stock register.</p>
      <div class="form-group"><label class="form-label">Item name</label>
        <input class="form-input" id="srNewName" value="${h(name)}" placeholder="e.g. این وی ویسٹ 100 گرام" maxlength="120" autocomplete="off">
      </div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">Opening stock</label>
          <input class="form-input" id="srNewStock" type="number" inputmode="decimal" min="0" step="any" value="0" placeholder="0">
        </div>
        <div class="form-group"><label class="form-label">Unit</label>
          <input class="form-input" id="srNewUnit" value="pcs" maxlength="12" placeholder="pcs">
        </div>
      </div>
      <div class="form-group"><label class="form-label">Location (optional)</label>
        <input class="form-input" id="srNewLoc" placeholder="e.g. سب سے اوپر والی منزل" autocomplete="off">
      </div>
      <div class="form-group"><label class="form-label">Prepared by</label>
        <input class="form-input" id="srNewMaker" value="${h(defMaker())}" autocomplete="off">
      </div>
      <button class="btn btn-primary btn-block" data-action="sr-save-new-item">Create &amp; open register</button>
    </div>`);
    setTimeout(() => { const e = document.getElementById('srNewName'); if (e) { e.focus(); e.select(); } }, 80);
  }
  A['sr-add-item'] = () => openAddItemModal('');
  A['sr-add-item-named'] = t => openAddItemModal((t.dataset && t.dataset.name) || '');

  A['sr-save-new-item'] = () => {
    const name = (val('srNewName') || '').trim();
    if (!name) { toast('Enter item name'); return; }
    const stock = r2(parseFloat(val('srNewStock')) || 0);
    const unit = (val('srNewUnit') || 'pcs').trim() || 'pcs';
    const loc = (val('srNewLoc') || '').trim();
    const maker = (val('srNewMaker') || '').trim() || defMaker();
    const exists = (C().products || []).find(p => (p.name || '').toLowerCase() === name.toLowerCase());
    if (exists) {
      C().closeModal();
      toast('Item already exists — opening register');
      PID = exists.id;
      PAGE = 1;
      H().go('sr-item');
      return;
    }
    const now = new Date().toISOString();
    const np = {
      id: C().uid(),
      name,
      unit,
      stock,
      price: 0,
      cost: 0,
      location: loc,
      createdAt: now,
      updatedAt: now
    };
    C().products.unshift(np);
    if (stock > 0) {
      C().stockMovements.unshift({
        id: C().uid(),
        productId: np.id,
        productName: name,
        type: 'in',
        qty: stock,
        date: now,
        note: 'Opening stock (register)',
        location: loc,
        maker,
        prev: 0,
        bal: stock,
        manual: true
      });
    }
    try { if (E.onStock && stock > 0) E.onStock(np, stock, 'adjust'); } catch (e) {}
    C().persist();
    C().closeModal();
    toast('Item created');
    PID = np.id;
    PAGE = 1;
    Q = '';
    H().go('sr-item');
  };

  // ---------- Stock in / out ----------
  function adjust(dir) {
    const p = product(PID);
    if (!p) return;
    const title = dir === 'in' ? 'Stock In (+)' : 'Stock Out (−)';
    const maker = defMaker();
    H().modal(title, `<div class="modal-body">
      <p class="text-sm text-secondary" style="margin-bottom:10px">${h(p.name)} · current ${h(qtyTxt(p.stock || 0))}${p.unit ? ' ' + h(p.unit) : ''}</p>
      <div class="form-group"><label class="form-label">Quantity</label>
        <input class="form-input" id="srQty" type="number" inputmode="decimal" min="0" step="any" placeholder="0" autocomplete="off">
      </div>
      <div class="form-group"><label class="form-label">Location</label>
        <input class="form-input" id="srAdjLoc" value="${h(locOf(p))}" placeholder="Location" autocomplete="off">
      </div>
      <div class="form-group"><label class="form-label">Note (optional)</label>
        <input class="form-input" id="srNote" placeholder="Reason / reference" autocomplete="off">
      </div>
      <div class="form-group"><label class="form-label">Prepared by</label>
        <input class="form-input" id="srMaker" value="${h(maker)}" autocomplete="off">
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
    if (!(qty > 0)) { toast('Enter a quantity greater than 0'); return; }
    const loc = (val('srAdjLoc') || '').trim();
    const note = (val('srNote') || '').trim() || (dir === 'in' ? 'Stock register in' : 'Stock register out');
    const maker = (val('srMaker') || '').trim() || defMaker();
    const before = r2(Number(p.stock) || 0);
    const after = dir === 'in' ? r2(before + qty) : r2(before - qty);
    p.stock = after;
    if (loc) p.location = loc;
    C().stockMovements.unshift({
      id: C().uid(),
      productId: p.id,
      productName: p.name,
      type: dir,
      qty,
      date: new Date().toISOString(),
      note,
      location: loc || locOf(p),
      maker,
      prev: before,
      bal: after
    });
    try { if (E.onStock) E.onStock(p, dir === 'in' ? qty : -qty, 'adjust'); } catch (e) {}
    C().persist();
    C().closeModal();
    toast(dir === 'in' ? ('+' + qtyTxt(qty) + ' added') : ('−' + qtyTxt(qty) + ' removed'));
    H().redraw();
  };

  // ---------- Manual write ----------
  A['sr-manual'] = () => {
    const p = product(PID);
    if (!p) return;
    const cur = r2(Number(p.stock) || 0);
    const maker = defMaker();
    H().modal('Manual write (register row)', `<div class="modal-body">
      <p class="text-sm text-secondary" style="margin-bottom:10px">Fill like the paper book. Balance auto = Previous + In − Out if left blank.</p>
      <div class="form-group"><label class="form-label">Date</label>
        <input class="form-input" id="srManDate" type="date" value="${todayInput()}">
      </div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">Previous stock</label>
          <input class="form-input" id="srManPrev" type="number" inputmode="decimal" step="any" value="${h(qtyTxt(cur))}">
        </div>
        <div class="form-group"><label class="form-label">آمد In</label>
          <input class="form-input" id="srManIn" type="number" inputmode="decimal" min="0" step="any" value="0">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">اخراج / Out</label>
          <input class="form-input" id="srManOut" type="number" inputmode="decimal" min="0" step="any" value="0">
        </div>
        <div class="form-group"><label class="form-label">بقایا Balance</label>
          <input class="form-input" id="srManBal" type="number" inputmode="decimal" step="any" placeholder="auto">
        </div>
      </div>
      <div class="form-group"><label class="form-label">Location</label>
        <input class="form-input" id="srManLoc" value="${h(locOf(p))}" placeholder="لوکیشن سٹاک" autocomplete="off">
      </div>
      <div class="form-group"><label class="form-label">Note (optional)</label>
        <input class="form-input" id="srManNote" placeholder="تفصیل / reference" autocomplete="off">
      </div>
      <div class="form-group"><label class="form-label">Prepared by</label>
        <input class="form-input" id="srManMaker" value="${h(maker)}" autocomplete="off">
      </div>
      <label style="display:flex;align-items:center;gap:10px;margin:12px 0;font-size:.875rem">
        <input type="checkbox" id="srManUpdate" checked style="width:18px;height:18px;flex:none">
        <span>Also update item stock to Balance</span>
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
    let balRaw = val('srManBal');
    const bal = (balRaw === '' || balRaw == null) ? r2(prev + inn - out) : r2(parseFloat(balRaw) || 0);
    if (inn <= 0 && out <= 0) { toast('Enter In or Out quantity'); return; }
    const loc = (val('srManLoc') || '').trim();
    const note = (val('srManNote') || '').trim() || 'Manual register entry';
    const maker = (val('srManMaker') || '').trim() || defMaker();
    const dateIso = parseDateInput(val('srManDate'));
    const updateStock = !!(document.getElementById('srManUpdate') && document.getElementById('srManUpdate').checked);

    // Prefer separate movements when both in and out so columns stay clear
    if (inn > 0 && out > 0) {
      C().stockMovements.unshift({
        id: C().uid(), productId: p.id, productName: p.name, type: 'in', qty: inn,
        date: dateIso, note, location: loc || locOf(p), maker,
        prev, bal: r2(prev + inn), manual: true
      });
      C().stockMovements.unshift({
        id: C().uid(), productId: p.id, productName: p.name, type: 'out', qty: out,
        date: new Date(new Date(dateIso).getTime() + 1000).toISOString(),
        note, location: loc || locOf(p), maker,
        prev: r2(prev + inn), bal, manual: true
      });
    } else {
      const type = inn > 0 ? 'in' : 'out';
      const qty = inn > 0 ? inn : out;
      C().stockMovements.unshift({
        id: C().uid(), productId: p.id, productName: p.name, type, qty,
        date: dateIso, note, location: loc || locOf(p), maker,
        prev, bal, manual: true
      });
    }
    if (loc) p.location = loc;
    if (updateStock) {
      const before = r2(Number(p.stock) || 0);
      p.stock = bal;
      try { if (E.onStock) E.onStock(p, bal - before, 'adjust'); } catch (e) {}
    }
    C().persist();
    C().closeModal();
    toast('Register row saved');
    H().redraw();
  };

  A['sr-preview'] = () => {
    const p = product(PID);
    if (!p || !E.previewDoc) return;
    const { rows } = ledger(PID);
    const pgs = pages(rows);
    const idx = Math.min(Math.max(0, PAGE - 1), pgs.length - 1);
    E.previewDoc({
      title: 'Stock Register · ' + (p.name || ''),
      build: () => buildPrintHTML(PID, idx),
      print: () => printAll(PID),
      share: async () => {
        if (!E.slipTools) return;
        const b = buildPrintHTML(PID, idx);
        await E.slipTools.pdf(b, 'StockRegister-' + (p.name || 'item').replace(/[^\w\-]+/g, '_').slice(0, 40));
      }
    });
  };

  A['sr-from-product'] = t => {
    PID = t.dataset.id;
    PAGE = 1;
    H().go('sr-item');
  };
})();
