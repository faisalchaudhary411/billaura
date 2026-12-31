/* Billaura report kit: one model -> Preview, PDF (A4, many pages), Excel.
   Any report builds a model and calls E.reportKit.use(() => model); the header Pdf / xls buttons then work.
   model = { title, file, subtitle:[], filters:[], summary:[{l,v}],
             cols:[{t, k:'txt|date|qty|money|num', al:'l|c|r', w, sum}],
             rows:[[..]]  or  groups:[{title, sub, rows:[[..]]}], note } */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, A = E.actions, T = () => window.BillauraTemplates;
  const h = s => C().escapeHtml(s == null ? '' : String(s));
  const r3 = n => Math.round((Number(n) || 0) * 1000) / 1000;
  const pad = n => String(n).padStart(2, '0');
  const dmy = iso => { if (!iso) return ''; const s = String(iso); const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T12:00:00') : new Date(s); return isNaN(d) ? '' : pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(-2); };
  const cell = (v, col) => {
    if (v == null || v === '') return '';
    switch (col.k) {
      case 'date': return dmy(v);
      case 'qty': return String(r3(v));
      case 'money': return C().money(v);
      case 'num': return String(v);
      default: return String(v);
    }
  };
  // item pictures: shown next to item names in tables when the item has a photo and "Item picture" is on in print settings
  const photoOn = () => C().settings.printItemImg !== false;
  const thumbId = (pid, px) => { if (!pid || !photoOn() || !C().photoSrc) return ''; const u = C().photoSrc(pid); return u ? `<img src="${h(u)}" crossorigin="anonymous" alt="" style="float:left;width:${px}px;height:${px}px;object-fit:cover;border-radius:4px;margin:0 6px 0 0">` : ''; };
  let _nm = null, _nmN = -1;
  const thumbName = (v, px) => { if (!v || !photoOn()) return ''; const ps = C().products; if (!_nm || _nmN !== ps.length) { _nm = new Map(); ps.forEach(p => { const k = String(p.name || '').trim().toLowerCase(); if (k && !_nm.has(k)) _nm.set(k, p.id); }); _nmN = ps.length; } return thumbId(_nm.get(String(v).trim().toLowerCase()), px); };
  const isItemCol = c => c && c.k === 'txt' && (c.img || /^item(\s*name)?$/i.test(c.t || ''));
  const allRows = m => m.groups ? m.groups.reduce((a, g) => a.concat(g.rows), []) : (m.rows || []);

  // ---------- A4 pages ----------
  const ROWS = 26;
  // when branches are on, every report / statement says which branch it is for
  const brSub = m => { try { if (E.brActive && E.brActive() && !m._br) { m._br = 1; m.subtitle = (m.subtitle || []).concat('Branch: ' + E.brName()); } } catch (e) {} return m; };
  function pagesHTML(m) {
    brSub(m);
    const s = C().settings, col = s.invoiceColor || '#2A5BD7', biz = s.businessName || 'My Business', W = 794, H = 1123;
    // flat list of lines so groups and rows paginate together
    const lines = [];
    if (m.groups) m.groups.forEach(g => { lines.push({ t: 'g', g }); g.rows.forEach(r => lines.push({ t: 'r', r })); if (g.foot) lines.push({ t: 'f', foot: g.foot }); });
    else (m.rows || []).forEach(r => lines.push({ t: 'r', r }));
    const rowsAll = allRows(m);
    const totals = m.cols.some(c => c.sum) && rowsAll.length ? m.cols.map((c, i) => c.sum ? rowsAll.reduce((a, r) => a + (Number(r[i]) || 0), 0) : null) : null;
    const pages = []; for (let i = 0; i < lines.length; i += ROWS) pages.push(lines.slice(i, i + ROWS)); if (!pages.length) pages.push([]);
    const css = `*{box-sizing:border-box}html,body{margin:0;background:#fff}body{width:${W}px;font-family:'Segoe UI',Roboto,Arial,sans-serif;color:#111;font-size:12px}@page{size:A4;margin:0}
.pg{width:${W}px;height:${H}px;padding:22px 24px;position:relative;overflow:hidden}
.hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid ${col};padding-bottom:8px;margin-bottom:8px}.hd .n{font-size:20px;font-weight:800}.hd .s{font-size:11.5px;color:#555}.hd .t{font-size:18px;font-weight:800;color:${col};text-align:right}.hd .d{font-size:11.5px;color:#555;text-align:right}
.fl{font-size:11.5px;color:#444;margin:0 0 8px}.fl b{color:#111}
.sm{display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap}.sm div{flex:1;min-width:100px;border:1px solid #d6dbe6;border-radius:8px;padding:6px 10px;background:${col}10}.sm span{display:block;font-size:10.5px;color:#555}.sm b{font-size:14px}
table{width:100%;border-collapse:collapse;border:1.5px solid ${col}}th{background:${col};color:#fff;padding:6px 4px;font-size:10.5px;text-align:center}td{border:1px solid #cfd5e0;padding:5px 5px;font-size:11px;vertical-align:top;word-break:break-word}
td.l{text-align:left}td.c{text-align:center}td.r{text-align:right}tr.g td{background:${col}1f;font-weight:800;font-size:11.5px}tr.f td{background:#f4f6fa;font-weight:700}tr.t td{background:${col}26;font-weight:800}
.ft{position:absolute;left:24px;right:24px;bottom:14px;font-size:10.5px;color:#666;display:flex;justify-content:space-between}.nt{font-size:11px;color:#666;margin-top:8px}`;
    const head = i => `<div class="hd"><div><div class="n">${h(biz)}</div><div class="s">${h([s.phone, s.address, s.city].filter(Boolean).join(' · '))}</div></div><div><div class="t">${h(m.title.toUpperCase())}</div><div class="d">${h((m.subtitle || []).join(' · '))}</div></div></div>${i === 0 && m.filters && m.filters.length ? `<div class="fl">${m.filters.map(f => { const p = String(f).split(': '); return p.length > 1 ? `<b>${h(p[0])}:</b> ${h(p.slice(1).join(': '))}` : h(f); }).join(' &nbsp;|&nbsp; ')}</div>` : ''}`;
    const sum = m.summary && m.summary.length ? `<div class="sm">${m.summary.map(x => `<div><span>${h(x.l)}</span><b>${h(x.v)}</b></div>`).join('')}</div>` : '';
    const thead = `<thead><tr>${m.cols.map(c => `<th style="${c.w ? 'width:' + c.w + 'px' : ''}">${h(c.t)}</th>`).join('')}</tr></thead>`;
    const body = pages.map((pg, i) => {
      const trs = pg.map(l => {
        if (l.t === 'g') return `<tr class="g"><td colspan="${m.cols.length}">${thumbId(l.g.pid, 26)}${h(l.g.title)}${l.g.sub ? ` <span style="font-weight:500;color:#555">· ${h(l.g.sub)}</span>` : ''}</td></tr>`;
        if (l.t === 'f') return `<tr class="f"><td colspan="${m.cols.length}" class="r">${h(l.foot)}</td></tr>`;
        return `<tr>${m.cols.map((c, j) => `<td class="${c.al || (c.k === 'txt' ? 'l' : 'r')}">${isItemCol(c) ? thumbName(l.r[j], 22) : ''}${h(cell(l.r[j], c))}</td>`).join('')}</tr>`;
      }).join('');
      const tot = i === pages.length - 1 && totals ? `<tr class="t">${m.cols.map((c, j) => `<td class="${c.al || 'r'}">${j === 0 ? 'Total' : (totals[j] != null ? h(cell(totals[j], c)) : '')}</td>`).join('')}</tr>` : '';
      return `<div class="pg" ${i ? 'style="page-break-before:always"' : ''}>${head(i)}${i === 0 ? sum : ''}<table>${thead}<tbody>${trs}${tot}</tbody></table>${i === pages.length - 1 && m.note ? `<div class="nt">${h(m.note)}</div>` : ''}
        <div class="ft"><span>${h(biz)} · ${h(m.title)}</span><span>Page ${i + 1} / ${pages.length} · Printed ${h(new Date().toLocaleString('en-GB'))}</span></div></div>`;
    });
    return { html: `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${h(m.title)}</title><style>${css}</style></head><body>${body.join('')}</body></html>`, W, H: H * pages.length, count: pages.length };
  }

  // ---------- files ----------
  async function pdfBlob(m) {
    if (!T() || !window.jspdf || !window.html2canvas) throw new Error('PDF tools are not loaded yet - connect to the internet once');
    const b = pagesHTML(m), r = await T().renderRaw({ html: b.html, W: b.W, H: b.H, land: false }, 2);
    const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'mm', format: 'a4' }), cw = r.canvas.width, pageH = Math.round(cw * 297 / 210), pages = b.count;
    for (let p = 0; p < pages; p++) {
      const sl = document.createElement('canvas'); sl.width = cw; sl.height = Math.min(pageH, r.canvas.height - p * pageH);
      const g = sl.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, sl.width, sl.height); g.drawImage(r.canvas, 0, p * pageH, cw, sl.height, 0, 0, cw, sl.height);
      if (p) doc.addPage('a4'); doc.addImage(sl.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, sl.height * 210 / cw);
    }
    return doc.output('blob');
  }
  const loadXlsx = () => new Promise((res, rej) => { if (window.XLSX) return res(); const s = document.createElement('script'); s.src = 'js/xlsx.mini.min.js'; s.onload = res; s.onerror = () => rej(new Error('Excel tool could not load - connect to the internet once')); document.head.appendChild(s); });
  async function xlsBlob(m) {
    brSub(m);
    await loadXlsx();
    const s = C().settings, aoa = [[(s.businessName || 'Billaura') + ' - ' + m.title]];
    if (m.subtitle && m.subtitle.length) aoa.push([m.subtitle.join('  |  ')]);
    if (m.filters && m.filters.length) aoa.push([m.filters.join('  |  ')]);
    (m.summary || []).forEach(x => aoa.push([x.l, x.v]));
    aoa.push([]);
    const hdr = m.cols.map(c => c.t), fmtOf = c => c.k === 'money' ? '#,##0.00' : c.k === 'qty' ? '0.###' : null;
    const val = (v, c) => v == null || v === '' ? '' : c.k === 'date' ? dmy(v) : (c.k === 'qty' || c.k === 'money' || c.k === 'num') ? (isNaN(Number(v)) ? String(v) : Number(v)) : String(v);
    const fmtRows = [];
    const pushRow = r => { aoa.push(m.cols.map((c, j) => val(r[j], c))); fmtRows.push(aoa.length - 1); };
    aoa.push(hdr); const hRow = aoa.length - 1;
    if (m.groups) m.groups.forEach(g => { aoa.push([g.title + (g.sub ? '  (' + g.sub + ')' : '')]); g.rows.forEach(pushRow); if (g.foot) aoa.push([g.foot]); });
    else (m.rows || []).forEach(pushRow);
    const rowsAll = allRows(m);
    if (m.cols.some(c => c.sum) && rowsAll.length) { aoa.push([]); aoa.push(m.cols.map((c, j) => j === 0 ? 'Total' : (c.sum ? r3(rowsAll.reduce((a, r) => a + (Number(r[j]) || 0), 0)) : ''))); fmtRows.push(aoa.length - 1); }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = m.cols.map(c => ({ wch: Math.max(10, Math.min(40, Math.round((c.w || 80) / 6.5))) }));
    fmtRows.forEach(ri => m.cols.forEach((c, j) => { const f = fmtOf(c), a = XLSX.utils.encode_cell({ r: ri, c: j }); if (f && ws[a] && ws[a].t === 'n') ws[a].z = f; }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, String(m.title).replace(/[\\/?*\[\]:]/g, ' ').slice(0, 30) || 'Report');
    return new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  const XT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  function saveBlob(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800); }
  async function shareBlob(blob, name, type) {
    try { const f = new File([blob], name, { type }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    saveBlob(blob, name);
  }

  // ---------- UI ----------
  let CUR = null;
  const model = o => { const m = CUR && CUR(o); if (!m) throw new Error('Nothing to export'); return m; };
  const fname = (m, ext) => (m.file || m.title).replace(/[^\w\-]+/g, '-') + '.' + ext;
  const busy = fn => async () => { C().closeModal(); C().toast('Preparing…'); try { await fn(); } catch (e) { C().toast(e.message || 'Could not create the file', 4000); } };
  const IC = {
    doc: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h9l4 4v14H6z"/><line x1="9" y1="12" x2="16" y2="12"/><line x1="9" y1="16" x2="14" y2="16"/></svg>',
    eye: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    print: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 9V3h12v6M6 18H4v-7h16v7h-2"/><rect x="6" y="14" width="12" height="7"/></svg>',
    share: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 12v7h16v-7M12 3v12M7 8l5-5 5 5"/></svg>',
    save: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v12M7 10l5 5 5-5M4 19h16"/></svg>'
  };
  const sheetOf = (title, items) => { document.getElementById('modalRoot').innerHTML = C().modalShell(title, `<div class="sheet-list">${items.map(x => `<div class="list-row" data-action="${x[0]}"><div class="list-row-left"><div class="list-row-icon">${x[2] || ''}</div><div class="list-row-label">${x[1]}</div></div></div>`).join('')}</div>`); };
  const kit = E.reportKit = {
    thumbId, thumbName, isItemCol,
    use(fn) { CUR = fn; },
    model, pagesHTML, pdfBlob, xlsBlob, saveBlob, shareBlob, dmy,
    headBtns: () => '<button class="sr-ico sr-pdf" data-action="rk-pdf" aria-label="PDF options">Pdf</button><button class="sr-ico sr-xls" data-action="rk-xls" aria-label="Excel options">xls</button>',
    preview() {
      if (!E.previewDoc) return;
      const m0 = model();
      E.previewDoc({ title: m0.title, build: () => pagesHTML(model()), print: () => { try { T().printHTML(pagesHTML(model()).html); } catch (e) { C().toast('Print failed'); } },
        share: async () => { try { const m = model({ share: true }); shareBlob(await pdfBlob(m), fname(m, 'pdf'), 'application/pdf'); } catch (e) { C().toast(e.message || 'Could not create the PDF', 4000); } } });
    }
  };
  A['rk-pdf'] = () => sheetOf('PDF Options', [['rk-preview', 'Preview', IC.eye], ['rk-pdf-open', 'Open PDF', IC.doc], ['rk-pdf-print', 'Print PDF', IC.print], ['rk-pdf-share', 'Share PDF', IC.share], ['rk-pdf-save', 'Save PDF to Phone', IC.save]]);
  A['rk-xls'] = () => sheetOf('Excel Options', [['rk-preview', 'Preview', IC.eye], ['rk-xls-open', 'Open Excel', IC.doc], ['rk-xls-share', 'Share Excel', IC.share], ['rk-xls-save', 'Export to Excel', IC.save]]);
  A['rk-preview'] = () => { C().closeModal(); kit.preview(); };
  A['rk-pdf-open'] = busy(async () => {
    const m = model(), b = await pdfBlob(m), n = fname(m, 'pdf');
    // In-app PDF.js viewer (Share on that screen). No third-party app required.
    if (E.openPdfBlob) return E.openPdfBlob(b, n);
    if (window.BillauraNative) return BillauraNative.openBlob(b, n, 'application/pdf');
    if (window.Capacitor) return saveBlob(b, n);
    const u = URL.createObjectURL(b); if (!window.open(u, '_blank')) saveBlob(b, n);
  });
  A['rk-pdf-save'] = busy(async () => { const m = model(); saveBlob(await pdfBlob(m), fname(m, 'pdf')); });
  A['rk-pdf-share'] = busy(async () => { const m = model({ share: true }); shareBlob(await pdfBlob(m), fname(m, 'pdf'), 'application/pdf'); });
  A['rk-pdf-print'] = busy(async () => { T().printHTML(pagesHTML(model()).html); });
  A['rk-xls-open'] = busy(async () => { const m = model(), b = await xlsBlob(m); if (window.BillauraNative) return BillauraNative.openBlob(b, fname(m, 'xlsx'), XT); saveBlob(b, fname(m, 'xlsx')); });
  A['rk-xls-save'] = busy(async () => { const m = model(); saveBlob(await xlsBlob(m), fname(m, 'xlsx')); });
  A['rk-xls-share'] = busy(async () => { const m = model({ share: true }); shareBlob(await xlsBlob(m), fname(m, 'xlsx'), XT); });

  // ---------- shared screen parts: period bar + filter sheet (same look as Sale Report) ----------
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  kit.RANGES = [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This Week'], ['lastweek', 'Last Week'], ['month', 'This Month'], ['lastmonth', 'Last Month'], ['quarter', 'This Quarter'], ['year', 'This Year'], ['all', 'All Time'], ['custom', 'Custom']];
  kit.span = key => {
    const t = new Date(); t.setHours(12, 0, 0, 0);
    const dow = (t.getDay() + 6) % 7, add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
    let a = t, b = t;
    if (key === 'yesterday') { a = b = add(t, -1); }
    else if (key === 'week') { a = add(t, -dow); b = add(a, 6); }
    else if (key === 'lastweek') { a = add(t, -dow - 7); b = add(a, 6); }
    else if (key === 'month') { a = new Date(t.getFullYear(), t.getMonth(), 1); b = new Date(t.getFullYear(), t.getMonth() + 1, 0); }
    else if (key === 'lastmonth') { a = new Date(t.getFullYear(), t.getMonth() - 1, 1); b = new Date(t.getFullYear(), t.getMonth(), 0); }
    else if (key === 'quarter') { const q = Math.floor(t.getMonth() / 3) * 3; a = new Date(t.getFullYear(), q, 1); b = new Date(t.getFullYear(), q + 3, 0); }
    else if (key === 'year') { a = new Date(t.getFullYear(), 0, 1); b = new Date(t.getFullYear(), 11, 31); }
    else if (key === 'all') return ['2000-01-01', iso(t)];
    return [iso(a), iso(b)];
  };
  kit.states = {};
  kit.rangeOf = R => R.range === 'custom' ? [R.from || kit.span('month')[0], R.to || kit.span('month')[1]] : kit.span(R.range);
  kit.fullDate = s => { const p = String(s).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; };
  kit.periodBar = (ns, R) => {
    kit.states[ns] = R; const [f, t] = kit.rangeOf(R);
    return `<div class="sr-top"><div class="sr-selw"><select class="sr-sel" data-ch="rk-range" data-ns="${ns}" aria-label="Period">${kit.RANGES.map(x => `<option value="${x[0]}" ${R.range === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></div>
      <div class="sr-dts"><input type="date" class="sr-dt" data-ch="rk-from" data-ns="${ns}" value="${f}" aria-label="From"><span class="sr-to">TO</span><input type="date" class="sr-dt" data-ch="rk-to" data-ns="${ns}" value="${t}" aria-label="To"></div></div>`;
  };
  E.inputs['rk-range'] = el => { const R = kit.states[el.dataset.ns]; if (!R) return; R.range = el.value; if (R.range !== 'custom') { R.from = R.to = ''; } C().render(); };
  E.inputs['rk-from'] = el => { const R = kit.states[el.dataset.ns]; if (!R) return; R.range = 'custom'; R.from = el.value; if (!R.to) R.to = kit.rangeOf(R)[1]; C().render(); };
  E.inputs['rk-to'] = el => { const R = kit.states[el.dataset.ns]; if (!R) return; R.range = 'custom'; R.to = el.value; if (!R.from) R.from = kit.rangeOf(R)[0]; C().render(); };
  kit.chips = (ns, list) => `<div class="sr-fl"><span>Filters Applied:</span><button class="sr-fbtn" data-action="rk-filters" data-ns="${ns}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="22 3 2 3 10 12.5 10 19 14 21 14 12.5"/></svg>Filters</button></div>
    <div class="sr-chips">${list.map(x => `<button type="button" class="sr-chip" data-action="rk-filters" data-ns="${ns}" data-tab="${h(x[0])}"><b>${h(x[1])}</b> - ${h(x[2])}</button>`).join('')}</div>`;
  // spec per screen: kit.filterSpecs[ns] = { tabs:[{k,label,opts:[[v,label]] | text:true, ph}], get(), set(draft), defaults }
  kit.filterSpecs = {};
  let FDX = null;
  const radio = (k, v, label, on) => `<div class="sr-opt" data-action="rk-fpick" data-k="${h(k)}" data-v="${h(v)}"><span>${h(label)}</span><i class="sr-rd ${on ? 'on' : ''}"></i></div>`;
  function fsheet() {
    const sp = kit.filterSpecs[FDX.ns], tab = sp.tabs.find(t => t.k === FDX.tab) || sp.tabs[0];
    const body = tab.text
      ? `<div style="padding:14px 16px"><input class="form-input" id="rkFText" data-k="${h(tab.k)}" value="${h(FDX.d[tab.k] || '')}" placeholder="${h(tab.ph || 'Type to filter')}" autocomplete="off"></div>`
      : (typeof tab.opts === 'function' ? tab.opts() : tab.opts).map(o => radio(tab.k, o[0], o[1], String(FDX.d[tab.k]) === String(o[0]))).join('');
    document.getElementById('modalRoot').innerHTML = C().modalShell('Filters', `<div class="sr-fs"><div class="sr-fl2">${sp.tabs.map(t => `<div class="sr-ft ${t.k === tab.k ? 'on' : ''}" data-action="rk-ftab" data-tab="${h(t.k)}">${h(t.label)}</div>`).join('')}</div><div class="sr-fr">${body}</div></div>
      <div class="sr-fbar"><button class="btn btn-outline" data-action="rk-freset">Reset</button><button class="btn btn-primary" data-action="rk-fapply">Apply</button></div>`);
    const t = document.getElementById('rkFText'); if (t) t.addEventListener('input', () => { FDX.d[t.dataset.k] = t.value; });
  }
  A['rk-filters'] = t => { const ns = t.dataset.ns, sp = kit.filterSpecs[ns]; if (!sp) return; FDX = { ns, tab: t.dataset.tab || sp.tabs[0].k, d: Object.assign({}, sp.get()) }; fsheet(); };
  A['rk-ftab'] = t => { if (FDX) { FDX.tab = t.dataset.tab; fsheet(); } };
  A['rk-fpick'] = t => { if (FDX) { FDX.d[t.dataset.k] = t.dataset.v; fsheet(); } };
  A['rk-freset'] = () => { if (FDX) { FDX.d = Object.assign({}, kit.filterSpecs[FDX.ns].defaults); fsheet(); } };
  A['rk-fapply'] = () => { if (FDX) { const t = document.getElementById('rkFText'); if (t) FDX.d[t.dataset.k] = t.value; kit.filterSpecs[FDX.ns].set(FDX.d); } FDX = null; C().closeModal(); C().render(); };
  ['rk-filters', 'rk-ftab', 'rk-fpick', 'rk-freset', 'rk-fapply'].forEach(k => { E.perms[k] = null; });
  ['rk-pdf', 'rk-xls', 'rk-preview', 'rk-pdf-open', 'rk-pdf-save', 'rk-pdf-share', 'rk-pdf-print', 'rk-xls-open', 'rk-xls-save', 'rk-xls-share'].forEach(k => { E.perms[k] = null; });
})();
