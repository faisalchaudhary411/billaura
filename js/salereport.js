/* Billaura: Sale Report page (like Vyapar's) - period + date range, filters, summary cards, transaction cards,
   PDF options (open / print / share / save) and Excel options (open / share / export / schedule). */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, A = E.actions;
  const h = s => C().escapeHtml(s), m = n => C().money(n), cur = () => C().settings.currency || 'Rs';
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const R = { range: 'month', from: '', to: '', party: '', type: 'both' };
  const TYPES = [['both', 'Sale & Cr. Note'], ['sale', 'Sale'], ['cr', 'Credit Note']];
  const RANGES = [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This Week'], ['lastweek', 'Last Week'], ['month', 'This Month'], ['lastmonth', 'Last Month'], ['quarter', 'This Quarter'], ['year', 'This Year'], ['custom', 'Custom']];

  function span(key) {
    const t = new Date(); t.setHours(12, 0, 0, 0);
    const dow = (t.getDay() + 6) % 7; // Monday = 0
    const add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
    let a = t, b = t;
    if (key === 'yesterday') { a = b = add(t, -1); }
    else if (key === 'week') { a = add(t, -dow); b = add(a, 6); }
    else if (key === 'lastweek') { a = add(t, -dow - 7); b = add(a, 6); }
    else if (key === 'month') { a = new Date(t.getFullYear(), t.getMonth(), 1); b = new Date(t.getFullYear(), t.getMonth() + 1, 0); }
    else if (key === 'lastmonth') { a = new Date(t.getFullYear(), t.getMonth() - 1, 1); b = new Date(t.getFullYear(), t.getMonth(), 0); }
    else if (key === 'quarter') { const q = Math.floor(t.getMonth() / 3) * 3; a = new Date(t.getFullYear(), q, 1); b = new Date(t.getFullYear(), q + 3, 0); }
    else if (key === 'year') { a = new Date(t.getFullYear(), 0, 1); b = new Date(t.getFullYear(), 11, 31); }
    return [iso(a), iso(b)];
  }
  function range() { if (R.range === 'custom') return [R.from || span('month')[0], R.to || span('month')[1]]; return span(R.range); }
  const dmy = s => { const p = String(s).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; };

  function rows() {
    const c = C(), [f, t] = range(), out = [];
    E.brList(c.invoices).forEach(i => {
      const sg = c.docSign(i); if (!sg) return;               // estimates / quotations are not sales
      if ((sg < 0 && R.type === 'sale') || (sg > 0 && R.type === 'cr')) return;
      const d = String(i.date || '').slice(0, 10); if (d < f || d > t) return;
      if (R.party && (i.customerId || i.customerName) !== R.party) return;
      const total = Number(i.total) || 0, due = sg > 0 ? Math.max(0, total - (Number(i.paidAmount) || 0)) : 0;
      out.push({ id: i.id, name: i.customerName || 'Walk-in Customer', no: i.number, date: d, sg, total, due, ret: sg < 0 });
    });
    out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    return out;
  }
  const sums = r => ({ n: r.length, sale: r.reduce((s, x) => s + x.sg * x.total, 0), due: r.reduce((s, x) => s + x.due, 0) });
  const partyName = () => { if (!R.party) return 'All Party'; const c = C().customers.find(x => x.id === R.party); return c ? c.name : R.party; };
  const typeTxt = () => (TYPES.find(x => x[0] === R.type) || TYPES[0])[1];

  E.views['sale-report'] = {
    title: 'Sale Report',
    perm: 'reports',
    right: () => '<button class="sr-ico sr-pdf" data-action="sr-pdf" aria-label="PDF options">Pdf</button><button class="sr-ico sr-xls" data-action="sr-xls" aria-label="Excel options">xls</button>',
    html: () => {
      const [f, t] = range(), r = rows(), s = sums(r);
      return `<div class="sr fade-in">
        <div class="sr-top">
          <div class="sr-selw"><select class="sr-sel" data-ch="sr-range" aria-label="Period">${RANGES.map(x => `<option value="${x[0]}" ${R.range === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></div>
          <div class="sr-dts"><input type="date" class="sr-dt" data-ch="sr-from" value="${f}" aria-label="From"><span class="sr-to">TO</span><input type="date" class="sr-dt" data-ch="sr-to" value="${t}" aria-label="To"></div>
        </div>
        <div class="sr-fl"><span>Filters Applied:</span><button class="sr-fbtn" data-action="sr-filters"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="22 3 2 3 10 12.5 10 19 14 21 14 12.5"/></svg>Filters</button></div>
        <div class="sr-chips"><button type="button" class="sr-chip" data-action="sr-filters" data-tab="type"><b>Txns Type</b> - ${typeTxt()}</button><button type="button" class="sr-chip" data-action="sr-filters" data-tab="party"><b>Party</b> - ${h(partyName())}</button></div>
        <div class="sr-body">
          <div class="sr-sum"><div><small>No of Txns</small><b>${s.n}</b></div><div><small>Total Sale</small><b>${cur()} ${m(s.sale)}</b></div><div class="due"><small>Balance Due</small><b>${cur()} ${m(s.due)}</b></div></div>
          ${r.length ? r.map(x => `<div class="sr-card" data-action="view-invoice" data-id="${h(x.id)}"><div class="sr-r"><b>${h(x.name)}</b><span>${x.ret ? 'RETURN' : 'SALE'} ${h(String(x.no).replace(/^[A-Za-z]+-/, ''))}<br>${h(C().formatDate(x.date).toUpperCase())}</span></div>
            <div class="sr-r2"><div><small>Amount</small><div>${cur()} ${m(x.total)}</div></div><div><small>Balance</small><div>${cur()} ${m(x.due)}</div></div></div></div>`).join('')
            : '<div class="sr-empty">No sales in this period.</div>'}
        </div></div>`;
    }
  };

  const redraw = () => C().render();
  E.inputs['sr-range'] = el => { R.range = el.value; if (R.range !== 'custom') { R.from = R.to = ''; } redraw(); };
  E.inputs['sr-from'] = el => { R.range = 'custom'; R.from = el.value; if (!R.to) R.to = range()[1]; redraw(); };
  E.inputs['sr-to'] = el => { R.range = 'custom'; R.to = el.value; if (!R.from) R.from = range()[0]; redraw(); };
  // other screens (notifications, home card) can open the report on a chosen period
  E.openSaleReport = function (key) { R.range = key || 'month'; R.from = R.to = ''; R.party = ''; C().setView('sale-report'); };
  A['sr-open-month'] = () => E.openSaleReport('month');
  A['sale-report-week'] = () => E.openSaleReport('lastweek');

  let FD = null;   // draft while the filter sheet is open
  const radio = (k, v, label, on) => `<div class="sr-opt" data-action="sr-pick" data-k="${k}" data-v="${h(v)}"><span>${h(label)}</span><i class="sr-rd ${on ? 'on' : ''}"></i></div>`;
  function filterSheet() {
    const c = C();
    const body = FD.tab === 'type' ? TYPES.map(x => radio('type', x[0], x[1], FD.type === x[0])).join('')
      : radio('party', '', 'All Party', !FD.party) + c.customers.slice().sort((a, b) => a.name.localeCompare(b.name)).map(x => radio('party', x.id, x.name, FD.party === x.id)).join('');
    document.getElementById('modalRoot').innerHTML = c.modalShell('Filters', `<div class="sr-fs"><div class="sr-fl2"><div class="sr-ft ${FD.tab === 'type' ? 'on' : ''}" data-action="sr-ftab" data-tab="type">By Txns Type</div><div class="sr-ft ${FD.tab === 'party' ? 'on' : ''}" data-action="sr-ftab" data-tab="party">By Party</div></div><div class="sr-fr">${body}</div></div>
      <div class="sr-fbar"><button class="btn btn-outline" data-action="sr-reset">Reset</button><button class="btn btn-primary" data-action="sr-apply">Apply</button></div>`);
  }
  A['sr-filters'] = t => { FD = { tab: (t && t.dataset && t.dataset.tab) || 'type', type: R.type, party: R.party }; filterSheet(); };
  A['sr-ftab'] = t => { if (!FD) return; FD.tab = t.dataset.tab; filterSheet(); };
  A['sr-pick'] = t => { if (!FD) return; FD[t.dataset.k] = t.dataset.v; filterSheet(); };
  A['sr-reset'] = () => { if (!FD) return; FD.type = 'both'; FD.party = ''; filterSheet(); };
  A['sr-apply'] = () => { if (FD) { R.type = FD.type; R.party = FD.party; } FD = null; C().closeModal(); redraw(); };

  const sheetOf = (title, items) => {
    document.getElementById('modalRoot').innerHTML = C().modalShell(title, `<div class="sheet-list">${items.map(x => `<div class="list-row" data-action="${x[0]}"><div class="list-row-left"><div class="list-row-icon">${x[2] || ''}</div><div class="list-row-label">${x[1]}</div></div></div>`).join('')}</div>`);
  };
  const I = {
    doc: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h9l4 4v14H6z"/><line x1="9" y1="12" x2="16" y2="12"/><line x1="9" y1="16" x2="14" y2="16"/></svg>',
    print: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 9V3h12v6M6 18H4v-7h16v7h-2"/><rect x="6" y="14" width="12" height="7"/></svg>',
    share: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 12v7h16v-7M12 3v12M7 8l5-5 5 5"/></svg>',
    save: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v12M7 10l5 5 5-5M4 19h16"/></svg>',
    cal: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="8" y1="3" x2="8" y2="7"/><line x1="16" y1="3" x2="16" y2="7"/></svg>'
  };
  A['sr-pdf'] = () => sheetOf('PDF Options', [['sr-pdf-open', 'Open PDF', I.doc], ['sr-pdf-print', 'Print PDF', I.print], ['sr-pdf-share', 'Share PDF', I.share], ['sr-pdf-save', 'Save PDF to Phone', I.save]]);
  A['sr-xls'] = () => sheetOf('Excel Options', [['sr-xls-open', 'Open Excel', I.doc], ['sr-xls-share', 'Share Excel', I.share], ['sr-xls-save', 'Export to Excel', I.save], ['sr-schedule', 'Schedule Report', I.cal]]);
  A['sr-schedule'] = () => { C().closeModal(); C().setView('notifications'); C().toast('Turn on "Weekly sale report" below'); };

  // ---------- PDF ----------
  function reportHTML() {
    const [f, t] = range(), r = rows(), s = sums(r), S = C().settings;
    const td = 'padding:7px 8px;border-bottom:1px solid #e5e7eb;font-size:12px';
    return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:36px 40px;font-family:Inter,Roboto,Arial,sans-serif;color:#1f2937;width:714px}h1{margin:0 0 2px;font-size:22px}.s{color:#6b7280;font-size:12px;margin-bottom:14px}table{width:100%;border-collapse:collapse}th{background:#f3f4f6;text-align:left;${td};font-weight:700}.n{text-align:right}.sm{display:flex;gap:12px;margin:14px 0}.sm div{flex:1;border:1px solid #e5e7eb;border-radius:8px;padding:10px}.sm small{color:#6b7280;display:block;font-size:11px}.sm b{font-size:15px}</style></head><body>
      <h1>${h(S.businessName || 'Billaura')}</h1><div class="s">Sale Report · ${dmy(f)} to ${dmy(t)} · ${typeTxt()} · ${h(partyName())}</div>
      <div class="sm"><div><small>No of Txns</small><b>${s.n}</b></div><div><small>Total Sale</small><b>${cur()} ${m(s.sale)}</b></div><div><small>Balance Due</small><b>${cur()} ${m(s.due)}</b></div></div>
      <table><thead><tr><th>Date</th><th>Invoice</th><th>Party</th><th class="n">Amount</th><th class="n">Balance</th></tr></thead><tbody>${r.map(x => `<tr><td style="${td}">${dmy(x.date)}</td><td style="${td}">${x.ret ? 'RET ' : ''}${h(x.no)}</td><td style="${td}">${h(x.name)}</td><td style="${td};text-align:right">${x.ret ? '-' : ''}${m(x.total)}</td><td style="${td};text-align:right">${m(x.due)}</td></tr>`).join('')}</tbody></table></body></html>`;
  }
  async function pdfBlob() {
    const T = window.BillauraTemplates; if (!T || !window.jspdf || !window.html2canvas) throw new Error('PDF tools are not loaded yet - connect to the internet once');
    const W = 794, H = 1123, r = await T.renderRaw({ html: reportHTML(), W, H, land: false }, 2);
    const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'mm', format: 'a4' }), cw = r.canvas.width, ch = r.canvas.height, pageH = Math.round(cw * 297 / 210), pages = Math.max(1, Math.ceil(ch / pageH));
    for (let p = 0; p < pages; p++) {
      const sl = document.createElement('canvas'); sl.width = cw; sl.height = Math.min(pageH, ch - p * pageH);
      const g = sl.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, sl.width, sl.height); g.drawImage(r.canvas, 0, p * pageH, cw, sl.height, 0, 0, cw, sl.height);
      if (p) doc.addPage('a4'); doc.addImage(sl.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, sl.height * 210 / cw);
    }
    return doc.output('blob');
  }
  const fname = ext => `Sale-Report-${range()[0]}_to_${range()[1]}.${ext}`;
  function saveBlob(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800); }
  async function shareBlob(blob, name, type) {
    try { const f = new File([blob], name, { type }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    saveBlob(blob, name);
  }
  const busy = fn => async () => { C().closeModal(); C().toast('Preparing…'); try { await fn(); } catch (e) { C().toast(e.message || 'Could not create the file', 4000); } };
  A['sr-pdf-open'] = busy(async () => { const b = await pdfBlob(); if (E.openPdfBlob) return E.openPdfBlob(b, fname('pdf')); if (window.BillauraNative) return BillauraNative.openBlob(b, fname('pdf'), 'application/pdf'); if (window.Capacitor) return saveBlob(b, fname('pdf')); const u = URL.createObjectURL(b); if (!window.open(u, '_blank')) saveBlob(b, fname('pdf')); });
  A['sr-pdf-save'] = busy(async () => saveBlob(await pdfBlob(), fname('pdf')));
  A['sr-pdf-share'] = busy(async () => shareBlob(await pdfBlob(), fname('pdf'), 'application/pdf'));
  A['sr-pdf-print'] = busy(async () => window.BillauraTemplates.printHTML(reportHTML()));

  // ---------- Excel ----------
  function loadXlsx() { return new Promise((res, rej) => { if (window.XLSX) return res(); const s = document.createElement('script'); s.src = 'js/xlsx.mini.min.js'; s.onload = res; s.onerror = () => rej(new Error('Excel tool could not load - connect to the internet once')); document.head.appendChild(s); }); }
  async function xlsBlob() {
    await loadXlsx();
    const r = rows(), s = sums(r), [f, t] = range();
    const aoa = [[(C().settings.businessName || 'Billaura') + ' - Sale Report'], [dmy(f) + ' to ' + dmy(t), typeTxt(), partyName()], [], ['Date', 'Type', 'Invoice No', 'Party', 'Amount', 'Balance']]
      .concat(r.map(x => [dmy(x.date), x.ret ? 'Sale Return' : 'Sale', x.no, x.name, x.sg * x.total, x.due])).concat([[], ['', '', '', 'Total', s.sale, s.due]]);
    const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 28 }, { wch: 14 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Sale Report');
    return new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  const XT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  A['sr-xls-open'] = busy(async () => { const b = await xlsBlob(); if (window.BillauraNative) return BillauraNative.openBlob(b, fname('xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); saveBlob(b, fname('xlsx')); });
  A['sr-xls-save'] = busy(async () => saveBlob(await xlsBlob(), fname('xlsx')));
  A['sr-xls-share'] = busy(async () => shareBlob(await xlsBlob(), fname('xlsx'), XT));
})();
