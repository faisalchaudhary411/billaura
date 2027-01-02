/* Billaura: edit any saved sale / purchase / return / estimate — also when it is already fully paid.
   Stock is corrected by the difference, balances follow because they are derived from the document. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, A = E.actions;
  const h = s => C().escapeHtml(s), r2 = n => C().round2(n), m = n => C().money(n), cur = () => C().settings.currency || 'Rs';
  const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
  let ED = null;

  const find = (kind, id) => (kind === 'pur' ? C().purchases : C().invoices).find(x => x.id === id);

  function totals() {
    const c = C().calcDoc(ED.lines, { discType: ED.discType, discValue: ED.discValue, taxRate: ED.taxRate, taxType: ED.taxType, inclTax: ED.inclTax, charges: ED.charges, roundOff: ED.round });
    return Object.assign({ due: Math.max(0, r2(c.total - num(ED.paid))) }, c);
  }

  A['edit-doc'] = t => {
    const kind = t.dataset.kind === 'pur' ? 'pur' : 'inv', d = find(kind, t.dataset.id); if (!d) return;
    const need = kind === 'pur' ? 'purchases' : (d.docType === 'return' ? 'returns' : 'sales');
    if (!C().can(need)) { C().toast('You do not have permission to edit this'); return; }
    if (kind === 'inv' && d.meta && d.meta.cancelled) { C().toast('This invoice is cancelled. Use Undo cancel first.', 3000); return; }
    const mt = d.meta || {};
    ED = {
      kind, id: d.id, type: kind === 'pur' ? 'purchase' : (d.docType || 'sale'),
      lines: (d.items || []).map(l => Object.assign({}, l)),
      date: String(d.date || '').slice(0, 10), origDate: d.date,
      party: kind === 'pur' ? (d.supplierName || '') : (d.customerName === 'Walk-in Customer' ? '' : (d.customerName || '')),
      phone: kind === 'pur' ? (d.supplierPhone || '') : (d.customerPhone || ''),
      discType: mt.discType === 'pct' ? 'pct' : 'amt', discValue: mt.discValue != null ? mt.discValue : (mt.discount || 0),
      taxType: (mt.taxType === 'amt' || (!mt.taxRate && mt.tax)) ? 'amt' : 'pct', taxRate: mt.taxRate ? mt.taxRate : (mt.tax || 0),
      charges: mt.charges || 0, chargeLabel: mt.chargeLabel || '', round: !!mt.roundOff, inclTax: !!mt.inclTax, q: '',
      paid: d.paidAmount || 0, mode: mt.paymentMode || 'Cash', dueDate: mt.dueDate || '', billNo: mt.billNo || '', validUntil: mt.validUntil || '', note: mt.note || '', refImg: !!mt.refImg
    };
    C().closeModal();
    try {
      const vs = C().viewStack;
      if (Array.isArray(vs)) {
        for (let i = vs.length - 1; i >= 0; i--) if (vs[i] === 'edit-doc' || vs[i] === 'vy-prev' || vs[i] === 'txn-view') vs.splice(i, 1);
      }
    } catch (e) {}
    /* Remember return target so Back never lands on a dead Document page */
    window._edReturn = { kind: ED.kind, id: ED.id, from: C().view };
    C().setView('edit-doc', { replace: true });
  };
  E.perms['edit-doc'] = null; E.perms['ed-add'] = null; E.perms['ed-del'] = null; E.perms['ed-save'] = null; E.perms['ed-seg'] = null; E.perms['ed-pick'] = null; E.perms['ed-scan'] = null; E.perms['ed-cancel'] = null;

  const lineHTML = (l, i) => {
    const lock = !C().can('discount') && C().isStaff();
    return `<div class="ed-line"><div class="ed-nm">${l.productId ? h(l.name) : `<input class="form-input" data-in="ed-f" data-i="${i}" data-f="name" value="${h(l.name)}" placeholder="Item name">`}</div>
      <div class="ed-row"><label>Qty<input class="form-input" type="number" inputmode="decimal" min="0" step="any" data-in="ed-f" data-i="${i}" data-f="qty" value="${l.qty}"></label>
      <label>Rate<input class="form-input" type="number" inputmode="decimal" min="0" step="any" data-in="ed-f" data-i="${i}" data-f="price" value="${l.price}" ${lock ? 'readonly' : ''}></label>
      <b class="ed-amt" id="edA${i}">${m(num(l.qty) * num(l.price))}</b><button type="button" class="ed-x" data-action="ed-del" data-i="${i}" aria-label="Remove">✕</button></div></div>`;
  };
  const sumHTML = () => { const t = totals(), c = cur(), row = (l, v, k) => `<div class="tot-row${k ? ' ' + k : ''}"><span>${l}</span><b>${v}</b></div>`;
    return row('Subtotal', c + ' ' + m(t.sub)) + (t.discount ? row('Discount', '− ' + c + ' ' + m(t.discount)) : '') + (t.tax ? row(ED.inclTax ? 'Tax (included in prices)' : 'Tax (added)', (ED.inclTax ? '' : '+ ') + c + ' ' + m(t.tax)) : '')
      + (t.charges ? row('Charges', '+ ' + c + ' ' + m(t.charges)) : '') + (t.roundOff ? row('Round off', (t.roundOff > 0 ? '+ ' : '− ') + c + ' ' + m(Math.abs(t.roundOff))) : '')
      + row('Total', c + ' ' + m(t.total), 'tot-grand') + row(ED.kind === 'pur' ? 'Balance payable' : 'Balance due', c + ' ' + m(t.due)); };
  const seg = (f, v, opts) => `<span class="seg ed-seg">${opts.map(o => `<button type="button" data-action="ed-seg" data-f="${f}" data-v="${o[0]}" class="${String(v) === String(o[0]) ? 'on' : ''}">${o[1]}</button>`).join('')}</span>`;
  const field = (lbl, f, v, extra) => `<label class="ed-f"><span>${lbl}</span><input class="form-input" type="number" inputmode="decimal" step="any" data-in="ed-g" data-f="${f}" value="${v === 0 ? '' : v}" placeholder="0" ${extra || ''}></label>`;

  // ---- Vyapar-style item cards + the same "Add Items" screen as a new sale ----
  const vy = () => !!(E.vyOn && E.vyOn() && E.vyLines && E.vyOpenAdd);
  const vyHTML = () => E.vyLines(ED.lines, { cur: cur(), isRet: ED.type === 'return', isEst: ED.type === 'estimate', isPur: ED.kind === 'pur', products: C().products, money: m, round2: r2, escapeHtml: h }).replace('scan-invoice-barcode', 'ed-scan');
  const vyCtx = () => ({
    lines: ED.lines, products: C().products, cur: cur(), docType: ED.type,
    isRet: ED.type === 'return', isEst: ED.type === 'estimate', isPur: ED.kind === 'pur',
    priceOf: p => ED.kind === 'pur' ? (p.cost || 0) : (p.price || 0),
    capOf: () => Infinity, allow: null,
    addProduct: p => addProd(p),
    renderLines() { const b = document.getElementById('edLines'); if (b) b.innerHTML = vyHTML(); refresh(); },
    recalc: () => refresh()
  });
  E.views['edit-doc'] = {
    title: 'Edit', perm: null,
    html() {
      if (!ED) {
        setTimeout(() => {
          try {
            const c = C();
            if (c && c.view === 'edit-doc') {
              try { if (Array.isArray(c.viewStack)) c.viewStack = c.viewStack.filter(v => v !== 'edit-doc' && v !== 'vy-prev'); } catch (e) {}
              c.setView('invoices', { replace: true });
            }
          } catch (e) {}
        }, 0);
        return '<div class="doc-empty" style="padding:24px">Closing…</div>';
      }
      const d = find(ED.kind, ED.id); if (!d) return '<div class="doc-empty" style="padding:24px">Document not found.</div>';
      const pur = ED.kind === 'pur', est = ED.type === 'estimate', lock = !C().can('discount') && C().isStaff();
      const names = (pur ? C().suppliers : C().customers).map(x => `<option value="${h(x.name)}">`).join('');
      const label = pur ? 'Purchase' : (ED.type === 'return' ? 'Sale return' : est ? 'Estimate' : 'Sale invoice');
      return `<div class="fade-in doc-form ed-form">
        <div class="doc-card"><div class="ed-title">Edit ${label} ${h(d.number)}</div>
          <div class="pm-f"><span class="pm-fl">Date</span><input type="date" data-in="ed-g" data-f="date" value="${h(ED.date)}"></div>
          <div class="pm-f"><span class="pm-fl">${pur ? 'Supplier' : 'Customer'}</span><input type="text" list="edNames" data-in="ed-g" data-f="party" value="${h(ED.party)}" placeholder="${pur ? 'Supplier name' : 'Walk-in Customer'}" autocomplete="off"><datalist id="edNames">${names}</datalist></div>
          <div class="pm-f"><span class="pm-fl">Phone (optional)</span><input type="tel" data-in="ed-g" data-f="phone" value="${h(ED.phone)}"></div>
          ${pur ? `<div class="pm-f"><span class="pm-fl">Supplier bill no.</span><input type="text" data-in="ed-g" data-f="billNo" value="${h(ED.billNo)}"></div>` : ''}</div>
        ${vy() ? `<div class="doc-card ed-vy"><div class="doc-label">Items</div><div id="edLines">${vyHTML()}</div></div>` : `<div class="doc-card"><div class="doc-label">Items</div><div id="edLines">${ED.lines.map(lineHTML).join('')}</div>
          <div class="ed-find"><input class="form-input" type="search" id="edQ" data-in="ed-q" placeholder="Search item or barcode" autocomplete="off"><button type="button" class="chip-btn" data-action="ed-scan">Scan</button><button type="button" class="chip-btn" data-action="ed-add" data-k="custom">+ Custom</button></div>
          <div id="edRes"></div></div>`}
        <div class="doc-card">
          <div class="ed-ln"><span>Discount</span>${seg('discType', ED.discType, [['amt', cur()], ['pct', '%']])}<input class="form-input" type="number" inputmode="decimal" step="any" min="0" data-in="ed-g" data-f="discValue" value="${ED.discValue || ''}" placeholder="0" ${lock ? 'readonly' : ''}></div>
          <div class="ed-ln"><span>Tax</span>${seg('taxType', ED.taxType, [['amt', cur()], ['pct', '%']])}<input class="form-input" type="number" inputmode="decimal" step="any" min="0" data-in="ed-g" data-f="taxRate" value="${ED.taxRate || ''}" placeholder="0" ${lock ? 'readonly' : ''}></div>
          <div class="ed-ln"><span>Tax is</span>${seg('inclTax', ED.inclTax ? 1 : 0, [[0, 'Added'], [1, 'Included']])}</div>
          <div class="ed-ln"><span><input class="form-input ed-chl" type="text" maxlength="30" data-in="ed-g" data-f="chargeLabel" value="${h(ED.chargeLabel)}" placeholder="Additional charges" ${lock ? 'readonly' : ''}></span><input class="form-input" type="number" inputmode="decimal" step="any" min="0" data-in="ed-g" data-f="charges" value="${ED.charges || ''}" placeholder="0" ${lock ? 'readonly' : ''}></div>
          <label class="ed-ln ed-chk"><span>Round off to whole number</span><input type="checkbox" data-in="ed-g" data-f="round" ${ED.round ? 'checked' : ''} ${lock ? 'disabled' : ''}></label>
          <div id="edSum" class="ed-sum">${sumHTML()}</div></div>
        ${window.BillauraExt && BillauraExt.docExtraForm ? BillauraExt.docExtraForm('edit:' + ED.id, { note: ED.note, has: ED.refImg, id: ED.id }) : ''}
        ${est ? `<div class="doc-card"><div class="pm-f"><span class="pm-fl">Valid until</span><input type="date" data-in="ed-g" data-f="validUntil" value="${h(ED.validUntil)}"></div></div>` : `<div class="doc-card"><div class="ed-grid">${field(pur ? 'Paid to supplier' : ED.type === 'return' ? 'Refunded' : 'Received', 'paid', ED.paid)}
          <label class="ed-f"><span>Payment type</span><select data-in="ed-g" data-f="mode">${['Cash', 'Bank', 'Online', 'Cheque'].map(x => `<option${x === ED.mode ? ' selected' : ''}>${x}</option>`).join('')}</select></label></div>
          <div class="pm-f" style="margin-top:10px"><span class="pm-fl">Due date (optional)</span><input type="date" data-in="ed-g" data-f="dueDate" value="${h(ED.dueDate)}"></div></div>`}
        <div class="save-bar tr-savebar" id="edBar"><div></div><button type="button" class="btn vs-savenew" style="display:flex" data-action="ed-cancel">Cancel</button><button type="button" class="btn btn-primary" data-action="ed-save">Save changes</button></div></div>`;
    }
  };

  const refresh = () => { const s = document.getElementById('edSum'); if (s) s.innerHTML = sumHTML(); ED.lines.forEach((l, i) => { const a = document.getElementById('edA' + i); if (a) a.textContent = m(num(l.qty) * num(l.price)); }); };
  E.inputs['ed-f'] = el => { const l = ED && ED.lines[+el.dataset.i]; if (!l) return; const f = el.dataset.f; l[f] = f === 'name' ? el.value : num(el.value); refresh(); };
  E.inputs['ed-g'] = el => { if (!ED) return; const f = el.dataset.f; ED[f] = ['date', 'party', 'phone', 'billNo', 'mode', 'dueDate', 'validUntil', 'chargeLabel'].includes(f) ? el.value : (el.type === 'checkbox' ? el.checked : num(el.value)); if (el.tagName === 'SELECT' || f === 'date') return; refresh(); };
  A['ed-seg'] = t => { if (!ED) return; const f = t.dataset.f, v = t.dataset.v; ED[f] = f === 'inclTax' ? v === '1' : v; t.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === t)); refresh(); };
  const addProd = p => {
    const ex = ED.lines.find(l => l.productId === p.id);
    if (ex) ex.qty = num(ex.qty) + 1; else ED.lines.push({ productId: p.id, name: p.name, price: ED.kind === 'pur' ? (p.cost || 0) : (p.price || 0), cost: p.cost || 0, qty: 1 });
    ED.q = ''; C().render(); C().toast('+1 ' + p.name);
  };
  E.inputs['ed-q'] = el => {
    const q = el.value.trim().toLowerCase(), r = document.getElementById('edRes'); if (!r) return;
    const hits = C().products.filter(x => x.name.toLowerCase().includes(q) || (x.barcode || '').toLowerCase() === q || (x.category || '').toLowerCase().includes(q)).slice(0, E.pickLim(el));
    r.innerHTML = '<div class="ip-res">' + hits.map(x => `<div class="ip-hit" data-action="ed-pick" data-id="${h(x.id)}"><div><b>${h(x.name)}</b><small>Stock ${x.stock != null ? x.stock : '-'} · ${cur()} ${m(ED.kind === 'pur' ? (x.cost || 0) : (x.price || 0))}</small></div><span>+</span></div>`).join('')
      + (q ? `<div class="ip-hit new" data-action="ed-add" data-k="custom" data-name="${h(el.value.trim())}"><div><b>Add “${h(el.value.trim())}” as a custom line</b><small>Not in your item list</small></div><span>+</span></div>` : '') + '</div>';
  };
  A['ed-pick'] = t => { const p = C().products.find(x => x.id === t.dataset.id); if (p && ED) addProd(p); };
  A['ed-scan'] = () => C().startScanner(code => {
    const p = C().products.find(x => (x.barcode || '').toLowerCase() === String(code).toLowerCase());
    if (p) addProd(p); else C().toast('Barcode not found in your items');
  });
  A['ed-add'] = t => {
    if (!ED) return;
    ED.lines.push({ name: (t.dataset.name || ''), price: 0, qty: 1, custom: true }); C().render();
  };
  A['ed-del'] = t => { if (!ED) return; ED.lines.splice(+t.dataset.i, 1); C().render(); };
  const prevAR = E.afterRender;
  E.afterRender = function (view, el) {
    if (prevAR) { try { prevAR(view, el); } catch (e) { console.error(e); } }
    if (view === 'edit-doc' && ED && vy()) window._vyCtx = vyCtx();
    if (view === 'edit-doc') {
      const b = document.getElementById('backBtn');
      if (b && !b.dataset.edBack) {
        b.dataset.edBack = '1';
        const go = () => {
          try { delete b.dataset.edBack; } catch (e) {}
          leaveEdit();
        };
        /* Prefer a clean exit over walking a polluted history stack (parties → empty edit) */
        b.addEventListener('click', function edBackOnce(ev) {
          if (C().view !== 'edit-doc') return;
          ev.preventDefault(); ev.stopImmediatePropagation();
          b.removeEventListener('click', edBackOnce, true);
          go();
        }, true);
      }
    } else {
      const b = document.getElementById('backBtn');
      if (b) try { delete b.dataset.edBack; } catch (e) {}
    }
    /* Clear draft only when leaving the edit flow entirely (keep through vy-prev / overlays) */
    if (ED && view !== 'edit-doc' && view !== 'vy-prev') {
      ED = null; try { window._vyCtx = null; } catch (e) {}
    }
  };
  
  window._edLeave = function leaveEdit() {
    const ret = window._edReturn || {};
    const k = (ED && ED.kind) || ret.kind;
    ED = null;
    try { window._vyCtx = null; window._edReturn = null; } catch (e) {}
    try {
      if (Array.isArray(C().viewStack)) {
        C().viewStack = C().viewStack.filter(v => v !== 'edit-doc' && v !== 'vy-prev' && v !== 'txn-view' && v !== 'invoices' && v !== 'purchases');
      }
    } catch (e) {}
    const dest = k === 'pur' ? 'purchases' : 'invoices';
    /* the edit screen took the document page's place in the history: show that document again in the same place */
    const d = ret.id ? find(k, ret.id) : null;
    if (d) {
      window._tvReplace = true;
      try { k === 'pur' ? C().openPurchaseDetail(d) : C().openInvoiceDetail(d); } catch (e) {}
      window._tvReplace = false;
      if (C().view !== 'edit-doc') return;
    }
    C().setView(dest, { replace: true });
  }

  A['ed-cancel'] = () => { try { BillauraExt.docExtraReset && BillauraExt.docExtraReset(); } catch (e) {} window._edLeave(); };

  // Rewrite a document's own stock-register rows from its lines: one row per item, note "Invoice N" / "Return N" / "Purchase N".
  function rebuildMoves(d, lines, pur) {
    const mv = C().stockMovements, num = d.number;
    const word = pur ? 'Purchase' : (d.docType === 'return' ? 'Return' : 'Invoice');
    const re = new RegExp('^(Invoice|Return|Purchase|Edit)\\s+' + String(num).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$');
    let when = null;
    for (let i = mv.length - 1; i >= 0; i--) if (re.test(String(mv[i].note || ''))) { if (!when || String(mv[i].date) < when) when = mv[i].date; mv.splice(i, 1); }
    const sum = {}; (lines || []).forEach(l => { if (l.productId) sum[l.productId] = (sum[l.productId] || 0) + (Number(l.qty) || 0); });
    Object.keys(sum).forEach(id => {
      const p = C().products.find(x => x.id === id), q = Math.round(sum[id] * 1000) / 1000; if (!p || !(q > 0)) return;
      mv.unshift({ id: C().uid(), productId: id, productName: p.name, type: (pur || d.docType === 'return') ? 'in' : 'out', qty: q, date: when || new Date().toISOString(), note: word + ' ' + num });
    });
  }
  E.rebuildDocMoves = rebuildMoves;
  // one-time clean-up of "Edit N" rows made by older versions
  E.fixEditRows = function () {
    const c = window.BillauraCore; if (!c || !c.settings || !c.stockMovements || !c.invoices) return false;
    if (c.settings.editRowsFixed) return true;
    const nums = new Set(); c.stockMovements.forEach(m => { const x = /^Edit\s+(\S+)$/.exec(String(m.note || '')); if (x) nums.add(x[1]); });
    nums.forEach(n => {
      const inv = c.invoices.find(x => x.number === n), pu = !inv && c.purchases.find(x => x.number === n), d = inv || pu; if (!d) return;
      if (inv && inv.meta && inv.meta.cancelled) return;
      if (inv && inv.docType === 'estimate') return;
      rebuildMoves(d, d.items, !!pu);
    });
    c.settings.editRowsFixed = true; if (nums.size) c.persist();
    return true;
  };
  (function () { let tries = 0; const t = setInterval(() => { if (++tries > 40 || E.fixEditRows()) clearInterval(t); }, 500); })();
  A['ed-save'] = () => {
    if (!ED) return; const d = find(ED.kind, ED.id); if (!d) return;
    const pur = ED.kind === 'pur', est = ED.type === 'estimate';
    const lines = ED.lines.filter(l => num(l.qty) > 0 || l.name);
    if (!lines.length) { C().toast('Add at least one item'); return; }
    if (lines.some(l => !(num(l.qty) > 0) || num(l.price) < 0 || !String(l.name || '').trim())) { C().toast('Every line needs a name and a quantity'); return; }
    const t = totals();
    // ---- stock: apply only the difference between old and new ----
    if (!est) {
      const eff = (ls, s) => { const o = {}; (ls || []).forEach(l => { if (l.productId) o[l.productId] = (o[l.productId] || 0) + s * num(l.qty); }); return o; };
      const s = pur || d.docType === 'return' ? 1 : -1, oldE = eff(d.items, s), newE = eff(lines, s), ids = new Set([...Object.keys(oldE), ...Object.keys(newE)]);
      const now = new Date().toISOString();
      ids.forEach(id => {
        const delta = r2((newE[id] || 0) - (oldE[id] || 0)); if (!delta) return;
        const p = C().products.find(x => x.id === id); if (!p) return;
        p.stock = r2((p.stock || 0) + delta); p.updatedAt = now;
      });
      // the register shows the document once, with its current quantities (no separate "Edit" rows)
      rebuildMoves(d, lines, pur);
    }
    // ---- party ----
    const name = ED.party.trim(), phone = ED.phone.trim();
    if (pur) {
      let sp = name && C().suppliers.find(x => x.name.toLowerCase() === name.toLowerCase());
      if (name && !sp) { sp = { id: C().uid(), name, phone, notes: '' }; C().suppliers.push(sp); }
      d.supplierId = sp ? sp.id : d.supplierId; d.supplierName = sp ? sp.name : (name || d.supplierName); d.supplierPhone = phone || (sp && sp.phone) || '';
    } else if (!name) { d.customerId = null; d.customerName = 'Walk-in Customer'; d.customerPhone = phone; }
    else {
      let cu = C().customers.find(x => x.name.toLowerCase() === name.toLowerCase());
      if (!cu) { try { cu = C().findOrCreateCustomer(name, phone); } catch (e) {} }
      d.customerId = cu ? cu.id : null; d.customerName = cu ? cu.name : name; d.customerPhone = phone || (cu && cu.phone) || '';
    }
    // ---- amounts ----
    d.items = lines.map(l => { const o = { productId: l.productId, name: String(l.name).trim(), price: num(l.price), qty: num(l.qty) }; if (l.unit) o.unit = l.unit; if (l.desc) o.desc = l.desc; if (!pur) o.cost = l.cost; if (l.custom) o.custom = true; return o; });
    const mt = Object.assign({}, d.meta);
    Object.assign(mt, { subtotal: t.sub, discount: t.discount, discType: ED.discType, discValue: num(ED.discValue), tax: t.tax, taxType: ED.taxType, taxRate: num(ED.taxRate), inclTax: !!ED.inclTax, charges: t.charges, roundOff: t.roundOff });
    { const cl = String(ED.chargeLabel || '').trim(); if (cl && t.charges) mt.chargeLabel = cl; else delete mt.chargeLabel; }
    try { if (window.BillauraExt && BillauraExt.docExtraRead) BillauraExt.docExtraApply(mt, BillauraExt.docExtraRead()); } catch (e) {}
    if (!ED.inclTax) delete mt.inclTax;
    d.total = t.total;
    if (!est) {
      d.paidAmount = Math.max(0, num(ED.paid));
      const sumPay = (mt.payments || []).reduce((s, q) => s + num(q.amount), 0);
      if (mt.payments && d.paidAmount + 0.001 < sumPay) mt.payments = [];
      d.paymentStatus = d.paidAmount >= d.total - 0.005 && d.total > 0 ? 'paid' : (d.paidAmount > 0 ? 'partial' : 'unpaid');
      mt.paymentMode = d.paidAmount > 0 ? ED.mode : '';
      if (ED.dueDate && d.paymentStatus !== 'paid') mt.dueDate = ED.dueDate; else delete mt.dueDate;
    } else if (ED.validUntil) mt.validUntil = ED.validUntil; else delete mt.validUntil;
    if (pur) { if (ED.billNo.trim()) mt.billNo = ED.billNo.trim(); else delete mt.billNo; }
    mt.edited = new Date().toISOString();
    d.meta = mt;
    if (ED.date && ED.date !== String(d.date || '').slice(0, 10)) d.date = new Date(ED.date + 'T12:00:00').toISOString();
    d.updatedAt = new Date().toISOString();
    C().persist();
    try { if (window.BillauraExt && BillauraExt.docExtraSaved) BillauraExt.docExtraSaved(d); } catch (e) {}
    C().toast('Saved');
    const kind = ED.kind; ED = null;
    // The edit screen took the place of the document's own page in the history, so the saved document takes the
    // edit screen's place: Back then goes straight to where you came from (no list pages in between).
    try { if (Array.isArray(C().viewStack)) C().viewStack = C().viewStack.filter(v => v !== 'edit-doc' && v !== 'txn-view' && v !== 'vy-prev'); } catch (e) {}
    window._tvReplace = true;
    try { kind === 'pur' ? C().openPurchaseDetail(d) : C().openInvoiceDetail(d); } catch (e) {}
    window._tvReplace = false;
    if (C().view === 'edit-doc') C().setView(kind === 'pur' ? 'purchases' : 'invoices', { replace: true });
  };
})();
