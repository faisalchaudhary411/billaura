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
    const sub = r2(ED.lines.reduce((s, l) => s + num(l.price) * num(l.qty), 0));
    const t = ED.inclTax ? 0 : num(ED.tax);
    const total = r2(sub - num(ED.discount) + t + num(ED.charges) + num(ED.roundOff));
    return { sub, total, due: Math.max(0, r2(total - num(ED.paid))) };
  }

  A['edit-doc'] = t => {
    const kind = t.dataset.kind === 'pur' ? 'pur' : 'inv', d = find(kind, t.dataset.id); if (!d) return;
    const need = kind === 'pur' ? 'purchases' : (d.docType === 'return' ? 'returns' : 'sales');
    if (!C().can(need)) { C().toast('You do not have permission to edit this'); return; }
    const mt = d.meta || {};
    ED = {
      kind, id: d.id, type: kind === 'pur' ? 'purchase' : (d.docType || 'sale'),
      lines: (d.items || []).map(l => Object.assign({}, l)),
      date: String(d.date || '').slice(0, 10), origDate: d.date,
      party: kind === 'pur' ? (d.supplierName || '') : (d.customerName === 'Walk-in Customer' ? '' : (d.customerName || '')),
      phone: kind === 'pur' ? (d.supplierPhone || '') : (d.customerPhone || ''),
      discount: mt.discount || 0, tax: mt.tax || 0, charges: mt.charges || 0, roundOff: mt.roundOff || 0, inclTax: !!mt.inclTax,
      paid: d.paidAmount || 0, mode: mt.paymentMode || 'Cash', dueDate: mt.dueDate || '', billNo: mt.billNo || '', validUntil: mt.validUntil || ''
    };
    C().closeModal(); C().setView('edit-doc');
  };
  E.perms['edit-doc'] = null; E.perms['ed-add'] = null; E.perms['ed-del'] = null; E.perms['ed-save'] = null; E.perms['ed-cancel'] = null;

  const lineHTML = (l, i) => {
    const lock = !C().can('discount') && C().isStaff();
    return `<div class="ed-line"><div class="ed-nm">${l.productId ? h(l.name) : `<input class="form-input" data-in="ed-f" data-i="${i}" data-f="name" value="${h(l.name)}" placeholder="Item name">`}</div>
      <div class="ed-row"><label>Qty<input class="form-input" type="number" inputmode="decimal" min="0" step="any" data-in="ed-f" data-i="${i}" data-f="qty" value="${l.qty}"></label>
      <label>Rate<input class="form-input" type="number" inputmode="decimal" min="0" step="any" data-in="ed-f" data-i="${i}" data-f="price" value="${l.price}" ${lock ? 'readonly' : ''}></label>
      <b class="ed-amt" id="edA${i}">${m(num(l.qty) * num(l.price))}</b><button type="button" class="ed-x" data-action="ed-del" data-i="${i}" aria-label="Remove">✕</button></div></div>`;
  };
  const sumHTML = () => { const t = totals(); return `<div class="tot-row"><span>Subtotal</span><b>${cur()} ${m(t.sub)}</b></div><div class="tot-row tot-grand"><span>Total</span><b>${cur()} ${m(t.total)}</b></div><div class="tot-row"><span>${ED.kind === 'pur' ? 'Balance payable' : 'Balance due'}</span><b>${cur()} ${m(t.due)}</b></div>`; };
  const field = (lbl, f, v, extra) => `<label class="ed-f"><span>${lbl}</span><input class="form-input" type="number" inputmode="decimal" step="any" data-in="ed-g" data-f="${f}" value="${v === 0 ? '' : v}" placeholder="0" ${extra || ''}></label>`;

  E.views['edit-doc'] = {
    title: 'Edit', perm: null,
    html() {
      if (!ED) return '<div class="doc-empty" style="padding:24px">Nothing to edit.</div>';
      const d = find(ED.kind, ED.id); if (!d) return '<div class="doc-empty" style="padding:24px">Document not found.</div>';
      const pur = ED.kind === 'pur', est = ED.type === 'estimate', lock = !C().can('discount') && C().isStaff();
      const names = (pur ? C().suppliers : C().customers).map(x => `<option value="${h(x.name)}">`).join('');
      const opts = C().products.map(p => `<option value="${h(p.id)}">${h(p.name)}</option>`).join('');
      const label = pur ? 'Purchase' : (ED.type === 'return' ? 'Sale return' : est ? 'Estimate' : 'Sale invoice');
      return `<div class="fade-in doc-form ed-form">
        <div class="doc-card"><div class="ed-title">Edit ${label} ${h(d.number)}</div>
          <div class="pm-f"><span class="pm-fl">Date</span><input type="date" data-in="ed-g" data-f="date" value="${h(ED.date)}"></div>
          <div class="pm-f"><span class="pm-fl">${pur ? 'Supplier' : 'Customer'}</span><input type="text" list="edNames" data-in="ed-g" data-f="party" value="${h(ED.party)}" placeholder="${pur ? 'Supplier name' : 'Walk-in Customer'}" autocomplete="off"><datalist id="edNames">${names}</datalist></div>
          <div class="pm-f"><span class="pm-fl">Phone (optional)</span><input type="tel" data-in="ed-g" data-f="phone" value="${h(ED.phone)}"></div>
          ${pur ? `<div class="pm-f"><span class="pm-fl">Supplier bill no.</span><input type="text" data-in="ed-g" data-f="billNo" value="${h(ED.billNo)}"></div>` : ''}</div>
        <div class="doc-card"><div class="doc-label">Items</div><div id="edLines">${ED.lines.map(lineHTML).join('')}</div>
          <div class="ed-add"><select id="edPick"><option value="">+ Add item from list…</option>${opts}</select><button type="button" class="chip-btn" data-action="ed-add" data-k="pick">Add</button><button type="button" class="chip-btn" data-action="ed-add" data-k="custom">Custom line</button></div></div>
        <div class="doc-card"><div class="ed-grid">${field('Discount', 'discount', ED.discount, lock ? 'readonly' : '')}${field('Tax', 'tax', ED.tax)}${field('Charges', 'charges', ED.charges)}${field('Round off', 'roundOff', ED.roundOff)}</div>
          <div id="edSum" class="ed-sum">${sumHTML()}</div></div>
        ${est ? `<div class="doc-card"><div class="pm-f"><span class="pm-fl">Valid until</span><input type="date" data-in="ed-g" data-f="validUntil" value="${h(ED.validUntil)}"></div></div>` : `<div class="doc-card"><div class="ed-grid">${field(pur ? 'Paid to supplier' : ED.type === 'return' ? 'Refunded' : 'Received', 'paid', ED.paid)}
          <label class="ed-f"><span>Payment type</span><select data-in="ed-g" data-f="mode">${['Cash', 'Bank', 'Online', 'Cheque'].map(x => `<option${x === ED.mode ? ' selected' : ''}>${x}</option>`).join('')}</select></label></div>
          <div class="pm-f" style="margin-top:10px"><span class="pm-fl">Due date (optional)</span><input type="date" data-in="ed-g" data-f="dueDate" value="${h(ED.dueDate)}"></div></div>`}
        <div class="save-bar tr-savebar" id="edBar"><div></div><button type="button" class="btn vs-savenew" style="display:flex" data-action="ed-cancel">Cancel</button><button type="button" class="btn btn-primary" data-action="ed-save">Save changes</button></div></div>`;
    }
  };

  const refresh = () => { const s = document.getElementById('edSum'); if (s) s.innerHTML = sumHTML(); ED.lines.forEach((l, i) => { const a = document.getElementById('edA' + i); if (a) a.textContent = m(num(l.qty) * num(l.price)); }); };
  E.inputs['ed-f'] = el => { const l = ED && ED.lines[+el.dataset.i]; if (!l) return; const f = el.dataset.f; l[f] = f === 'name' ? el.value : num(el.value); refresh(); };
  E.inputs['ed-g'] = el => { if (!ED) return; const f = el.dataset.f; ED[f] = ['date', 'party', 'phone', 'billNo', 'mode', 'dueDate', 'validUntil'].includes(f) ? el.value : num(el.value); if (el.tagName === 'SELECT' || f === 'date') return; refresh(); };
  A['ed-add'] = t => {
    if (!ED) return;
    if (t.dataset.k === 'custom') ED.lines.push({ name: '', price: 0, qty: 1, custom: true });
    else {
      const id = (document.getElementById('edPick') || {}).value, p = C().products.find(x => x.id === id); if (!p) { C().toast('Choose an item first'); return; }
      ED.lines.push({ productId: p.id, name: p.name, price: ED.kind === 'pur' ? (p.cost || 0) : (p.price || 0), cost: p.cost || 0, qty: 1 });
    }
    C().render();
  };
  A['ed-del'] = t => { if (!ED) return; ED.lines.splice(+t.dataset.i, 1); C().render(); };
  A['ed-cancel'] = () => { const k = ED && ED.kind; ED = null; C().setView(k === 'pur' ? 'purchases' : 'invoices'); };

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
        C().stockMovements.unshift({ id: C().uid(), productId: id, productName: p.name, type: delta > 0 ? 'in' : 'out', qty: Math.abs(delta), date: now, note: 'Edit ' + d.number });
      });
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
    d.items = lines.map(l => { const o = { productId: l.productId, name: String(l.name).trim(), price: num(l.price), qty: num(l.qty) }; if (!pur) o.cost = l.cost; if (l.custom) o.custom = true; return o; });
    const mt = Object.assign({}, d.meta);
    Object.assign(mt, { subtotal: t.sub, discount: num(ED.discount), discType: 'amt', discValue: num(ED.discount), tax: num(ED.tax), taxType: 'amt', taxRate: num(ED.tax), charges: num(ED.charges), roundOff: num(ED.roundOff) });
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
    C().persist(); C().toast('Saved');
    const kind = ED.kind; ED = null;
    C().setView(kind === 'pur' ? 'purchases' : 'invoices');
    try { kind === 'pur' ? C().openPurchaseDetail(d) : C().openInvoiceDetail(d); } catch (e) {}
  };
})();
