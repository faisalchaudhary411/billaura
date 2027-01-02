/* Billaura: Vyapar-style document page. Tap any sale / return / estimate / purchase -> a read-only form view with
   Details | Preview tabs, share + more menu, and a Delete | Edit bar. Preview renders the real print template. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, A = E.actions;
  const h = s => C().escapeHtml(s), m = n => C().money(n), cur = () => C().settings.currency || 'Rs';
  const ZZ = '<div class="tv-zz"></div>';
  let TV = null; // { kind, id, tab, openItems }

  E.openDoc = function (kind, d) {
    if (!d || !d.id) return false;
    const was = TV && TV.id === d.id ? TV : null;
    TV = { kind, id: d.id, tab: window._tvTab || (was && was.tab) || 'details', items: was ? was.items : true };
    window._tvTab = null;
    try { C().closeModal(); } catch (e) {}
    C().setView('txn-view');
    return true;
  };
  const doc = () => TV && (TV.kind === 'pur' ? C().purchases : C().invoices).find(x => x.id === TV.id);
  const pseudo = p => Object.assign({}, p, { docType: 'sale', customerName: p.supplierName || 'Supplier', customerPhone: p.supplierPhone || '', customerId: p.supplierId });
  const wordOf = d => TV.kind === 'pur' ? 'Purchase' : (d.docType === 'return' ? 'Sale Return' : d.docType === 'estimate' ? C().docWord(d) : 'Sale');

  function body(d) {
    const pur = TV.kind === 'pur', est = !pur && d.docType === 'estimate', ret = !pur && d.docType === 'return';
    const mt = d.meta || {}, paid = d.paidAmount || 0, total = d.total || 0, due = Math.max(0, C().round2(total - paid));
    const x = C().invExtraRows(d), items = d.items || [];
    const qty = items.reduce((s, i) => s + (Number(i.qty) || 0), 0);
    let bal = null;
    try { if (pur) { const sp = C().suppliers.find(s => s.id === d.supplierId); if (sp) { const b = C().supplierBalance(sp); bal = { v: b.due || b.owed || b, red: true }; } } else if (!est && d.customerId) { const b = C().customerBalance(d.customerId, d.customerName, d.customerPhone); bal = { v: b.due > 0 ? b.due : -(b.credit || 0), red: b.due > 0 }; } } catch (e) {}
    const row = (l, v, st) => `<div class="tv-r"><span>${l}</span><b ${st ? `style="${st}"` : ''}>${v}</b></div>`;
    const disc = x.rows.find(r => /^Discount/.test(r.label)), taxr = x.rows.find(r => r.amt > 0 && !/charges|Round/i.test(r.label) && r.label !== (mt.chargeLabel || '') && !/^Discount/.test(r.label));
    const pays = (mt.payments || []);
    const first = C().round2(paid - pays.reduce((s, q) => s + (Number(q.amount) || 0), 0));
    return `<div class="tv-wrap fade-in">
      <div class="tv-tabs"><button class="${TV.tab === 'details' ? 'on' : ''}" data-action="tv-tab" data-v="details">Details</button><button class="${TV.tab === 'preview' ? 'on' : ''}" data-action="tv-tab" data-v="preview">Preview</button></div>
      <div id="tvDetails" ${TV.tab === 'details' ? '' : 'hidden'}>
      <div class="tv-hdr"><div><span>${pur ? 'Bill No.' : est ? 'Ref. No.' : 'Invoice No.'}</span><b>${h(d.number)}</b></div><div class="tv-sep"></div><div><span>Date</span><b>${h(new Date(d.date).toLocaleDateString('en-GB'))}</b></div></div>
      <div class="tv-card">${bal ? `<div class="tv-pb">Party Balance: <b style="color:${bal.red ? '#E0334F' : '#13A56B'}">${cur()}${m(Math.abs(bal.v))}</b></div>` : ''}
        <div class="tv-field"><label>${pur ? 'Supplier' : 'Customer'}${est ? '' : ' *'}</label><div>${h(pur ? (d.supplierName || '—') : (d.customerName || 'Walk-in Customer'))}${(d.customerPhone || d.supplierPhone) ? `<small>${h(d.customerPhone || d.supplierPhone)}</small>` : ''}</div></div>
        ${E.tradeBanner ? E.tradeBanner(d) : ''}${mt.note ? `<div class="tv-note"><b>Notes:</b> ${h(mt.note)}</div>` : ''}${E.refImgSrc && E.refImgSrc(d) ? `<div class="tv-note"><b>Reference</b><br><img src="${h(E.refImgSrc(d))}" alt="" data-action="img-view" data-src="${h(E.refImgSrc(d))}" data-title="Reference picture" style="margin-top:6px;max-width:100%;max-height:170px;border-radius:10px;border:1px solid #E3E7F0"></div>` : ''}${mt.refNumber ? `<div class="tv-note">Against ${h(mt.refNumber)}</div>` : ''}${mt.by ? `<div class="tv-note">Billed by ${h(mt.by)}</div>` : ''}
        <button class="tv-bi" data-action="tv-items"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3"><polyline points="${TV.items ? '6 9 12 15 18 9' : '9 6 15 12 9 18'}"/></svg>Billed Items</button>
        ${TV.items ? items.map((it, i) => `<div class="tv-it"><div class="tv-it1"><span><i>#${i + 1}</i> ${h(it.name)}</span><b>${cur()} ${m((it.price || 0) * (it.qty || 0))}</b></div><div class="tv-it2"><span>Item Subtotal</span><span>${it.qty} x ${m(it.price)} = ${cur()} ${m((it.price || 0) * (it.qty || 0))}</span></div></div>`).join('') : ''}
        <div class="tv-sum"><span>Total Disc: ${m(disc ? -disc.amt : 0)}</span><span>Total Tax Amt: ${m(taxr ? taxr.amt : 0)}</span><span>Total Qty: ${qty}</span><span>Subtotal: ${m(x.sub)}</span></div>
      </div>
      ${x.rows.length ? `<div class="tv-card"><div class="tv-h">Tax &amp; Discount</div>${x.rows.map(r => row(h(r.label), (r.amt < 0 ? '− ' : '') + cur() + ' ' + m(Math.abs(r.amt)))).join('')}</div>` : ''}
      <div class="tv-tot">${row('Total Amount', cur() + ' ' + m(total), 'font-size:1.05rem')}
        ${est ? '' : row(pur ? 'Paid' : ret ? 'Refunded' : 'Received', cur() + ' ' + m(paid))}
        ${est ? '' : row(pur ? 'Balance to pay' : ret ? 'Credit left' : 'Balance Due', cur() + ' ' + m(due), `color:${due > 0 ? '#E0334F' : '#13B97A'}`)}${ZZ}</div>
      ${est ? `<div class="tv-card">${row('Status', mt.convertedTo ? 'Converted to ' + h(mt.convertedTo) : 'Open')}${mt.validUntil ? row('Valid until', h(new Date(mt.validUntil).toLocaleDateString('en-GB'))) : ''}</div>` : `<div class="tv-card">${row('Payment Type', h(mt.paymentMode || 'Cash'))}${mt.dueDate ? row('Due date', h(new Date(mt.dueDate).toLocaleDateString('en-GB'))) : ''}${(first > 0.001 || pays.length) ? `<div class="tv-h" style="margin-top:12px">${pur ? 'Payments made' : 'Payments'}</div>${first > 0.001 ? row(h(new Date(d.date).toLocaleDateString('en-GB')) + (mt.paymentMode ? ' · ' + h(mt.paymentMode) : ''), cur() + ' ' + m(first)) : ''}${pays.map(q => row(h(new Date(q.date).toLocaleDateString('en-GB')) + ' · ' + h(q.mode || '') + (q.note ? ' · ' + h(q.note) : ''), cur() + ' ' + m(q.amount))).join('')}` : ''}</div>`}
      ${(!est && due > 0.001 && C().can(pur ? 'purchases' : 'receive_payment')) ? `<div class="tv-card"><div class="tv-h">${pur ? 'Record payment to supplier' : ret ? 'Record refund paid' : 'Record payment'}</div>
        <div class="input-with-btn"><input type="number" class="form-input" id="recordPayInput" min="0" step="any" placeholder="Amount"><button type="button" class="btn btn-primary btn-sm" style="height:48px" data-action="${pur ? 'purchase-pay' : 'record-payment'}" data-id="${d.id}">Add</button></div>
        ${C().modeChips('rpMode')}<button class="btn btn-secondary btn-block mt-8" data-action="${pur ? 'purchase-pay-full' : 'mark-paid'}" data-id="${d.id}">${ret ? 'Mark as Fully Refunded' : 'Mark as Fully Paid'}</button></div>` : ''}
      ${est && !mt.convertedTo ? `<div class="tv-card"><button class="btn btn-primary btn-block" data-action="convert-estimate" data-id="${d.id}">Convert to Invoice</button></div>` : ''}
      ${mt.edited ? `<div class="tv-note" style="padding:0 16px">Edited ${h(new Date(mt.edited).toLocaleString('en-GB'))}</div>` : ''}
      <div style="height:90px"></div></div>
      <div id="tvPrev" ${TV.tab === 'preview' ? '' : 'hidden'}><div class="tv-pv" id="tvPv"></div></div>
      <div class="save-bar tr-savebar tv-bar" id="tvBar">${TV.tab === 'preview'
        ? `<button class="btn vs-savenew" style="display:flex" data-action="tv-print">Print</button><button class="btn btn-primary" data-action="tv-share">Share</button>`
        : `<button class="btn vs-savenew" style="display:flex" data-action="tv-delete">Delete</button><button class="btn btn-primary" data-action="edit-doc" data-kind="${TV.kind}" data-id="${d.id}">Edit</button>`}</div></div>`;
  }

  E.views['txn-view'] = { title: 'Document', perm: null, html() {
    const d = doc();
    if (!d) {
      setTimeout(() => {
        try {
          const c = C();
          if (c && c.view === 'txn-view') {
            TV = null;
            try { if (Array.isArray(c.viewStack)) c.viewStack = c.viewStack.filter(v => v !== 'txn-view' && v !== 'edit-doc'); } catch (e) {}
            c.setView('invoices', { replace: true });
          }
        } catch (e) {}
      }, 0);
      return '<div class="art-empty" style="padding:30px">Closing…</div>';
    }
    const need = TV.kind === 'pur' ? 'purchases' : (d.docType === 'return' ? 'returns' : 'sales');
    if (!C().can(need) && !C().can('reports')) return '<div class="art-empty" style="padding:30px">You do not have permission to view this.</div>';
    return body(d);
  } };

  function renderPreview() {
    const box = document.getElementById('tvPv'); const d = doc(); if (!box || !d) return;
    const T = window.BillauraTemplates; if (!T || !T.build) { box.innerHTML = '<div class="art-empty">Preview module not loaded.</div>'; return; }
    try {
      const inv = TV.kind === 'pur' ? pseudo(d) : d;
      const r = T.build(inv, C().tplCtx(), TV.kind === 'pur' ? { title: 'Purchase Bill' } : {});
      const w = box.clientWidth || 340, k = Math.min(1, w / r.W);
      box.innerHTML = `<div class="tv-paper" data-w="${r.W}" data-h="${r.H}" data-fit="${Math.min(1, w / r.W)}" style="width:${r.W * k}px;height:${r.H * k}px"><iframe sandbox="allow-same-origin" style="width:${r.W}px;height:${r.H}px;transform:scale(${k});transform-origin:0 0;border:0;background:#fff" srcdoc="${r.html.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></iframe></div><div class="tv-hint">Template &amp; colour: Settings → Print / Invoice theme</div>`;
      if (E.pinchZoom) { let z = 1; E.pinchZoom(box, () => z, v => { z = v; }); }
    } catch (e) { box.innerHTML = '<div class="art-empty">Could not build the preview.</div>'; console.error(e); }
  }

  const prev = E.afterRender;
  E.afterRender = function (view, el) {
    if (prev) { try { prev(view, el); } catch (e) { console.error(e); } }
    if (view !== 'txn-view') { if (TV && view !== 'doc-preview') TV = null; return; }
    const d = doc(); if (!d) return;
    if (el.title) el.title.textContent = wordOf(d);
    const sh = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M14 4l8 7-8 7v-4.2C8.5 13.8 5 15.5 2 19c.9-5.6 4.5-9 12-9.8z"/></svg>', dots = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
    if (el.right) el.right.innerHTML = `<button class="icon-btn" data-action="tv-share" aria-label="Share" style="color:#6B7287">${sh}</button><button class="icon-btn" data-action="tv-menu" aria-label="More">${dots}</button>`;
    if (TV.tab === 'preview') setTimeout(renderPreview, 30);
  };

  A['tv-tab'] = t => { TV.tab = t.dataset.v; C().render(); };
  A['tv-items'] = () => { TV.items = !TV.items; C().render(); };
  A['tv-share'] = () => { const d = doc(); if (!d) return; if (TV.kind === 'pur') { const T = window.BillauraTemplates; E.helpers.shareAny(`${C().settings.businessName || ''}\nPurchase ${d.number}\nSupplier: ${d.supplierName || ''}\nTotal ${cur()} ${m(d.total)}\nPaid ${cur()} ${m(d.paidAmount || 0)}`); } else C().openShareSheet(d); };
  A['tv-print'] = () => { const d = doc(); if (!d) return; const T = window.BillauraTemplates; if (!T) return; T.printDoc(TV.kind === 'pur' ? pseudo(d) : d, C().tplCtx(), TV.kind === 'pur' ? { title: 'Purchase Bill' } : {}).catch(() => C().toast('Print failed')); };
  A['tv-pdf'] = () => { const d = doc(); if (!d) return; const T = window.BillauraTemplates; C().toast('Preparing PDF…'); T.pdf(TV.kind === 'pur' ? pseudo(d) : d, C().tplCtx(), TV.kind === 'pur' ? { title: 'Purchase Bill' } : {}, (TV.kind === 'pur' ? 'Purchase-' : 'Invoice-') + d.number + '.pdf').then(() => C().toast('PDF saved')).catch(() => C().toast('PDF failed – try Print')); C().closeModal(); };
  A['tv-open-pdf'] = () => { TV.tab = 'preview'; C().closeModal(); C().render(); };
  A['tv-menu'] = () => {
    const d = doc(); if (!d) return; const pur = TV.kind === 'pur', est = !pur && d.docType === 'estimate', sale = !pur && (d.docType || 'sale') === 'sale', due = Math.max(0, (d.total || 0) - (d.paidAmount || 0));
    const b = (a, l, extra) => `<button class="tv-mi" data-action="${a}" data-id="${d.id}" ${extra || ''}>${l}</button>`;
    const rows = [
      !pur ? b('duplicate-invoice', 'Duplicate') : '',
      est && !(d.meta && d.meta.convertedTo) ? b('convert-estimate', 'Convert to Invoice') : '',
      sale && due > 0 ? b('quick-receive', 'Receive Payment') : '',
      sale ? b('return-from-invoice', 'Return') : '',
      !pur ? b('delivery-note', 'Delivery Note') : '', !pur ? b('gp-from-inv', 'Gate Pass (no prices)') : '', !pur && C().can('booking') ? b('bk-from-inv', 'Booking Register (no prices)') : '',
      C().can('convert') && E.tradeCan && E.tradeCan(d) ? (pur ? b('tr-conv-sale', 'Convert to Sale (profit)') : b('tr-conv-pur', 'Convert to Purchase (profit)')) : '',
      b('tv-open-pdf', 'Open PDF'), b('tv-print', 'Print PDF'), !pur ? b('share-image', 'Share PDF / image') : '', b('tv-pdf', 'Save PDF to Phone'),
      !pur ? b('share-sms', 'Send SMS') : '', !pur ? b('share-whatsapp-text', 'Share as WhatsApp text') : '',
      sale && due > 0 ? b('remind-invoice', 'Send payment reminder') : ''
    ].join('');
    E.helpers.modal('More Options', `<div class="modal-body">${rows}</div>`);
  };
  ['tv-tab', 'tv-items', 'tv-share', 'tv-print', 'tv-pdf', 'tv-open-pdf', 'tv-menu'].forEach(k => { E.perms[k] = null; });

  A['tv-delete'] = async () => {
    const d = doc(); if (!d) return; const pur = TV.kind === 'pur';
    if (!C().can('delete')) { C().toast('You do not have permission to delete'); return; }
    if (!(await C().askConfirm('Delete ' + wordOf(d).toLowerCase() + ' ' + d.number + '? Stock will be adjusted.'))) return;
    const prods = C().products;
    if (pur) {
      (d.items || []).forEach(it => { const p = prods.find(x => x.id === it.productId); if (p) p.stock = C().round2((p.stock || 0) - (it.qty || 0)); });
      try { const k = 'sb_recycle_v1', t = JSON.parse(localStorage.getItem(k) || '[]'); t.unshift({ id: C().uid(), kind: 'purchase', obj: d, at: new Date().toISOString() }); localStorage.setItem(k, JSON.stringify(t.slice(0, 200))); } catch (e) {}
      const i = C().purchases.findIndex(x => x.id === d.id); if (i >= 0) C().purchases.splice(i, 1); C().purgeMoves(d.number);
    } else {
      if (d.docType !== 'estimate') (d.items || []).forEach(it => { const p = prods.find(x => x.id === it.productId); if (p) p.stock = (p.stock || 0) + (d.docType === 'return' ? -it.qty : it.qty); });
      C().trashInvoice(d); C().purgeMoves(d.number);
    }
    C().persist(); C().toast('Deleted'); const k = TV.kind; TV = null; C().setView(k === 'pur' ? 'purchases' : 'invoices');
  };
  E.perms['tv-delete'] = null;

  // ---- generic in-app preview for other documents (delivery challan, gate pass, ...) ----
  let PV = null, pvZoom = 1;
  const PV_LEVELS = [1, 1.5, 2, 2.5, 3, 4];
  E.previewDoc = function (cfg) { PV = cfg; pvZoom = 1; C().closeModal(); C().setView('doc-preview'); };
  E.views['doc-preview'] = { title: 'Preview', perm: null, html() {
    if (!PV) return '<div class="art-empty" style="padding:30px">Nothing to preview.</div>';
    return `<div class="fade-in tv-wrap"><div class="pv-hint">Pinch with two fingers to zoom &middot; double-tap to fit</div><div class="tv-pv" id="pvBox"></div><div class="tv-hint">Zoom in to read small text, then drag to move around. Paper size &amp; printer: Settings &rarr; Print</div>
      <div class="save-bar tr-savebar tv-bar"><div></div>${PV.print ? '<button class="btn vs-savenew" style="display:flex" data-action="pv-print">Print</button>' : ''}<button class="btn btn-primary" data-action="pv-share">Share</button></div></div>`;
  } };
  const pvPaint = () => {
    const box = document.getElementById('pvBox'); if (!box || !PV) return;
    try {
      const r = PV.build(), w = box.clientWidth - 24 || 330, k = Math.min(1, w / r.W) * pvZoom;
      box.style.overflowX = pvZoom > 1 ? 'auto' : 'visible';
      box.innerHTML = `<div class="tv-paper" data-w="${r.W}" data-h="${r.H}" data-fit="${Math.min(1, w / r.W)}" style="width:${r.W * k}px;height:${r.H * k}px"><iframe sandbox="allow-same-origin" style="width:${r.W}px;height:${r.H}px;transform:scale(${k});transform-origin:0 0;border:0;background:#fff;pointer-events:none" srcdoc="${r.html.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></iframe></div>`;
      if (E.pinchZoom) E.pinchZoom(box, () => pvZoom, v => { pvZoom = v; });
      // a long document (many items, big pictures) is taller than its paper size: grow the page to the real content so
      // nothing is cut off and the screen scrolls
      const fr = box.querySelector('iframe'), pp = box.querySelector('.tv-paper');
      const grow = () => {
        try {
          const dd = fr.contentDocument, need = Math.max(dd.documentElement.scrollHeight, dd.body ? dd.body.scrollHeight : 0);
          if (need > r.H + 2) { const kk = Number(pp.style.width.replace('px', '')) / r.W; fr.style.height = need + 'px'; pp.style.height = Math.ceil(need * kk) + 'px'; pp.dataset.h = need; }
        } catch (e) {}
      };
      fr.addEventListener('load', () => { grow(); setTimeout(grow, 400); setTimeout(grow, 1200); });
      grow();
    } catch (e) { box.innerHTML = '<div class="art-empty">Could not build the preview.</div>'; console.error(e); }
  };
  const prevPV = E.afterRender;
  E.afterRender = function (view, el) {
    if (prevPV) { try { prevPV(view, el); } catch (e) { console.error(e); } }
    if (view !== 'doc-preview') return;
    if (el.title && PV) el.title.textContent = PV.title || 'Preview';
    if (el.right) el.right.innerHTML = '';
    setTimeout(pvPaint, 30);
  };
  const pvStep = d => { const i = Math.max(0, PV_LEVELS.indexOf(pvZoom)); pvZoom = PV_LEVELS[Math.min(PV_LEVELS.length - 1, Math.max(0, i + d))]; pvPaint(); };
  A['pv-zoom-in'] = () => pvStep(1);
  A['pv-zoom-out'] = () => pvStep(-1);
  A['pv-zoom-fit'] = () => { pvZoom = 1; pvPaint(); };
  E.perms['pv-zoom-in'] = null; E.perms['pv-zoom-out'] = null; E.perms['pv-zoom-fit'] = null;
  A['pv-print'] = () => { if (PV && PV.print) PV.print(); };
  A['pv-share'] = () => { if (PV && PV.share) PV.share(); };
  E.perms['pv-print'] = null; E.perms['pv-share'] = null;

  // ---- Payment-In / Payment-Out receipt page (read-only; payments are recorded on their invoice) ----
  let PR = null;
  const prDoc = () => PR && (PR.pur ? C().purchases : C().invoices).find(x => x.id === PR.doc);
  A['pay-view'] = t => { PR = { doc: t.dataset.doc, pur: t.dataset.pur === '1', amt: Number(t.dataset.amt) || 0, date: t.dataset.date, mode: t.dataset.mode, dir: t.dataset.dir }; C().setView('pay-receipt'); };
  E.perms['pay-view'] = null;
  const prBuild = () => {
    const d = prDoc(), s = C().settings, c = cur(), party = d ? (PR.pur ? d.supplierName : d.customerName) : '';
    const row = (l, v) => `<tr><td style="color:#6B7287;padding:6px 0">${l}</td><td style="text-align:right;font-weight:600;padding:6px 0">${v}</td></tr>`;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;width:420px;padding:26px;font-family:Segoe UI,Roboto,Arial,sans-serif;color:#1F2433;background:#fff}h1{font-size:20px;margin:0}h2{font-size:15px;letter-spacing:.08em;margin:18px 0 8px;color:#0A6FE0}table{width:100%;border-collapse:collapse}.big{font-size:26px;font-weight:800;margin:14px 0}</style></head><body>
      <h1>${C().escapeHtml(s.businessName || 'My Business')}</h1><div style="font-size:12px;color:#6B7287">${C().escapeHtml([s.address, s.phone].filter(Boolean).join(' · '))}</div>
      <h2>${PR.dir === 'in' ? 'PAYMENT RECEIPT' : 'PAYMENT VOUCHER'}</h2><div class="big">${c} ${m(PR.amt)}</div>
      <table>${row(PR.dir === 'in' ? 'Received from' : 'Paid to', C().escapeHtml(party || '—'))}${row('Date', C().formatDate(PR.date))}${row('Payment type', C().escapeHtml(PR.mode))}${d ? row(PR.pur ? 'Against bill' : 'Against invoice', C().escapeHtml(d.number)) + row('Document total', c + ' ' + m(d.total || 0)) + row('Balance on document', c + ' ' + m(Math.max(0, (d.total || 0) - (d.paidAmount || 0)))) : ''}</table>
      <div style="margin-top:40px;font-size:11px;color:#8A94A6;text-align:center">Generated with Billaura</div></body></html>`;
    return { html, W: 420, H: 420 };
  };
  E.views['pay-receipt'] = { title: 'Payment', perm: null, html() {
    if (!PR) return '<div class="art-empty" style="padding:30px">Nothing to show.</div>';
    const d = prDoc(), c = cur(), party = d ? (PR.pur ? d.supplierName : d.customerName) : '';
    const bal = d ? Math.max(0, (d.total || 0) - (d.paidAmount || 0)) : 0;
    const r = (l, v) => `<div class="tv-r"><span>${l}</span><b>${v}</b></div>`;
    return `<div class="fade-in tv-wrap"><div class="tv-card">${r(PR.dir === 'in' ? 'Payment-In' : 'Payment-Out', h(C().formatDate(PR.date)))}
      <div class="tv-field" style="margin-top:14px"><label>${PR.dir === 'in' ? 'Received from' : 'Paid to'}</label><div>${h(party || '—')}</div></div></div>
      <div class="tv-tot">${r('Amount', c + ' ' + m(PR.amt))}${r('Payment Type', h(PR.mode))}${d ? r((PR.pur ? 'Bill ' : 'Invoice ') + h(d.number) + ' total', c + ' ' + m(d.total || 0)) + r('Balance on it', c + ' ' + m(bal)) : ''}${ZZ}</div>
      <div class="tv-card">${d ? `<button class="btn btn-outline btn-block" data-action="pr-open">Open ${PR.pur ? 'bill' : 'invoice'} ${h(d.number)}</button>` : ''}
      <button class="btn btn-secondary btn-block mt-8" data-action="pr-preview">Preview receipt</button><div class="tv-note">To change an amount, edit it on the ${PR.pur ? 'bill' : 'invoice'}.</div></div></div>`;
  } };
  A['pr-open'] = () => { const d = prDoc(); if (!d) return; PR.pur ? C().openPurchaseDetail(d) : C().openInvoiceDetail(d); };
  A['pr-preview'] = () => { if (E.previewDoc && PR) E.previewDoc({ title: 'Receipt', build: prBuild, share: () => { const d = prDoc(); E.helpers.shareAny(`${C().settings.businessName || ''}\n${PR.dir === 'in' ? 'Payment received' : 'Payment paid'}: ${cur()} ${m(PR.amt)}\n${PR.dir === 'in' ? 'From' : 'To'}: ${d ? (PR.pur ? d.supplierName : d.customerName) : ''}\nDate: ${C().formatDate(PR.date)}\nMode: ${PR.mode}`); } }); };
  E.perms['pr-open'] = null; E.perms['pr-preview'] = null;

  // Delivery Note: open it in the app (preview with Print / Share) instead of firing the print dialog blindly
  A['delivery-note'] = t => {
    const inv = C().invoices.find(x => x.id === (t.dataset.id || (TV && TV.id))); const T = window.BillauraTemplates; if (!inv || !T) return;
    const o = { deliveryNote: true };
    E.previewDoc({ title: 'Delivery Note ' + inv.number, build: () => T.build(inv, C().tplCtx(), o),
      print: () => T.printDoc(inv, C().tplCtx(), o).catch(() => C().toast('Print failed')),
      share: () => { C().toast('Preparing PDF…'); T.pdf(inv, C().tplCtx(), o, 'DeliveryNote-' + inv.number + '.pdf').then(() => C().toast('PDF saved')).catch(() => C().toast('PDF failed – try Print')); } });
  };
  E.perms['delivery-note'] = 'sales';

  // Delivery Note: its own page (pick a sale, get the delivery note straight away) instead of the generic sales list
  let DNQ = '';
  const dnRows = () => {
    const q = DNQ.trim().toLowerCase(), c = cur();
    const L = C().invoices.filter(x => (x.docType || 'sale') === 'sale' && !x.deleted && (!q || (x.number || '').toLowerCase().includes(q) || (x.customerName || '').toLowerCase().includes(q)))
      .sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 60);
    return L.length ? L.map(x => `<div class="td-row" data-action="delivery-note" data-id="${h(x.id)}"><div><div class="n">${h(x.customerName || 'Walk-in Customer')}</div><div class="d">${h(x.number)} &middot; ${h(C().formatDate(x.date))} &middot; ${(x.items || []).length} items</div></div><div class="a">${c} ${m(x.total || 0)}</div></div>`).join('')
      : '<div class="art-empty" style="padding:30px;text-align:center;color:#8A94A6">No sale invoices found.</div>';
  };
  E.views['dn-list'] = { title: 'Delivery Note', perm: 'docs', html() {
    return `<div class="fade-in tv-wrap"><div class="tv-note" style="margin:0 0 10px">Pick a sale to open its Delivery Note (same items, no prices).</div>
      <input class="form-input" type="search" id="dnQ" data-in="dn-q" placeholder="Search invoice no. or party" value="${h(DNQ)}" autocomplete="off" style="margin-bottom:10px"><div id="dnRows">${dnRows()}</div></div>`;
  } };
  E.inputs['dn-q'] = el => { DNQ = el.value; const r = document.getElementById('dnRows'); if (r) r.innerHTML = dnRows(); };
  A['list-sales-dn'] = () => { DNQ = ''; C().setView('dn-list'); };
  E.perms['list-sales-dn'] = 'sales';
})();
