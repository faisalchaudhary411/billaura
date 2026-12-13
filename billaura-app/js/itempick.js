/* Billaura item picker for Gate Pass / Delivery Challan: search, scan, add an item that is not in your list.
   E.itemPicker({ p:'gp', doc:()=>doc, keep:()=>{}, priceOn:()=>bool, change:()=>{} }) -> { html(), lines() } and registers its own actions. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, A = E.actions;
  const h = s => C().escapeHtml(s), r2 = n => C().round2(n), toast = t => C().toast(t), cur = () => C().settings.currency || 'Rs';
  const qtxt = n => String(r2(Number(n) || 0));
  // how many search results an item box shows: 40 at first, 40 more each time the list is scrolled to its end (the whole catalogue is reachable)
  E.pickLim = el => (el && el._lim) || 40;
  E.itemPicker = function (cfg) {
    const p = cfg.p, D = () => cfg.doc(), el = id => document.getElementById(p + id);
    const rowsHTML = () => {
      const L = D().lines, P = cfg.priceOn();
      return L.length ? L.map((l, i) => `<div class="ip-line"><div class="ip-nm">${h(l.name)}${l.productId ? '' : ' <em>new</em>'}</div>
        <div class="ip-ctl">${P ? `<label class="ip-f">Rate<input type="number" min="0" step="any" inputmode="decimal" value="${h(l.price || 0)}" data-in="${p}-price" data-i="${i}"></label>` : ''}
        <div class="pz-q"><button type="button" data-action="${p}-dec" data-i="${i}">−</button><input type="number" min="0" step="any" inputmode="decimal" value="${h(qtxt(l.qty))}" data-in="${p}-qty" data-i="${i}"><button type="button" data-action="${p}-inc" data-i="${i}">+</button></div>
        <label class="ip-f u"><input type="text" maxlength="10" value="${h(l.unit || '')}" placeholder="unit" data-in="${p}-unit" data-i="${i}"></label>
        <button type="button" class="ip-x" data-action="${p}-rm" data-i="${i}" aria-label="Remove">✕</button></div></div>`).join('')
        : '<div class="ip-empty">No items yet. Search, scan, or add a new item.</div>';
    };
    const redraw = () => { const a = el('Lines'); if (a) a.innerHTML = rowsHTML(); cfg.change && cfg.change(); };
    const clear = () => { const q = el('IQ'); if (q) q.value = ''; const r = el('Res'); if (r) r.innerHTML = ''; };
    const addProduct = pr => {
      cfg.keep(); const L = D().lines, l = L.find(x => x.productId === pr.id);
      if (l) l.qty = r2((Number(l.qty) || 0) + 1); else L.push({ productId: pr.id, name: pr.name, qty: 1, unit: pr.unit || '', price: Number(pr.price) || 0 });
      clear(); redraw(); toast('+1 ' + pr.name);
    };
    E.inputs[p + '-iq'] = inp => {
      const q = inp.value.trim().toLowerCase(), r = el('Res'); if (!r) return;
      const hits = C().products.filter(x => x.name.toLowerCase().includes(q) || (x.barcode || '').toLowerCase() === q || (x.category || '').toLowerCase().includes(q)).slice(0, E.pickLim(inp));
      r.innerHTML = `<div class="ip-res">${hits.map(x => `<div class="ip-hit" data-action="${p}-add" data-id="${x.id}"><div><b>${h(x.name)}</b><small>${x.stock != null ? 'Stock ' + qtxt(x.stock) + (x.unit ? ' ' + h(x.unit) : '') : ''}</small></div><span>＋</span></div>`).join('')}
        ${q ? `<div class="ip-hit new" data-action="${p}-addnew" data-name="${h(inp.value.trim())}"><div><b>Add “${h(inp.value.trim())}” as a new item</b><small>Not in your item list</small></div><span>＋</span></div>` : ''}</div>`;
    };
    A[p + '-add'] = t => { const pr = C().products.find(x => x.id === t.dataset.id); if (pr) addProduct(pr); };
    A[p + '-scan'] = () => C().startScanner(code => {
      const pr = C().products.find(x => (x.barcode || '').toLowerCase() === String(code).toLowerCase());
      if (pr) return addProduct(pr);
      toast('Barcode not in your items – add it as a new item'); A[p + '-addnew']({ dataset: { name: '', barcode: String(code) } });
    });
    A[p + '-addnew'] = t => {
      cfg.keep(); const name = (t.dataset && t.dataset.name) || (el('IQ') ? el('IQ').value.trim() : ''), bc = (t.dataset && t.dataset.barcode) || '';
      E.helpers.modal('Add item', `<div class="modal-body"><div class="form-group"><label class="form-label">Item name</label><input class="form-input" id="${p}nName" value="${h(name)}" placeholder="e.g. Golden Cap 18MM" maxlength="80" autocomplete="off"></div>
        <div class="form-row"><div class="form-group"><label class="form-label">Quantity</label><input class="form-input" id="${p}nQty" type="number" min="0" step="any" inputmode="decimal" value="1"></div><div class="form-group"><label class="form-label">Unit</label><input class="form-input" id="${p}nUnit" value="pcs" maxlength="10"></div></div>
        ${cfg.priceOn() ? `<div class="form-group"><label class="form-label">Rate (${h(cur())})</label><input class="form-input" id="${p}nPrice" type="number" min="0" step="any" inputmode="decimal" placeholder="0"></div>` : ''}
        ${bc ? `<div class="text-sm text-secondary">Barcode: <b>${h(bc)}</b></div>` : ''}
        <label style="display:flex;gap:8px;align-items:center;margin:8px 0 12px;font-size:14px"><input type="checkbox" id="${p}nSave"> Also save to my items list</label>
        <button class="btn btn-primary btn-block" data-action="${p}-addnew-ok" data-bc="${h(bc)}">Add to list</button></div>`);
      setTimeout(() => { const n = document.getElementById(p + 'nName'); if (n) n.focus(); }, 200);
    };
    A[p + '-addnew-ok'] = t => {
      const g = id => { const e = document.getElementById(p + id); return e ? e.value : ''; };
      const name = g('nName').trim(); if (!name) return toast('Enter the item name');
      const qty = Math.max(0, parseFloat(g('nQty')) || 0) || 1, unit = g('nUnit').trim(), price = Math.max(0, parseFloat(g('nPrice')) || 0), bc = t.dataset.bc || '';
      let pid;
      if (document.getElementById(p + 'nSave') && document.getElementById(p + 'nSave').checked) {
        if (C().products.find(x => x.name.toLowerCase() === name.toLowerCase())) { toast('An item with this name already exists – pick it from search'); return; }
        if (C().enforceLimit && !C().enforceLimit('products', C().products.length)) return;
        const np = { id: C().uid(), name, price, cost: 0, stock: 0, unit }; if (bc) np.barcode = bc; C().products.push(np); pid = np.id; C().persist();
      }
      const L = D().lines; L.push(Object.assign({ name, qty, unit, price }, pid ? { productId: pid } : {}));
      C().closeModal(); clear(); redraw(); toast('Added ' + name);
    };
    E.inputs[p + '-qty'] = i => { D().lines[+i.dataset.i].qty = Math.max(0, parseFloat(i.value) || 0); cfg.change && cfg.change(); };
    E.inputs[p + '-price'] = i => { D().lines[+i.dataset.i].price = Math.max(0, parseFloat(i.value) || 0); cfg.change && cfg.change(); };
    E.inputs[p + '-unit'] = i => { D().lines[+i.dataset.i].unit = i.value.trim(); };
    A[p + '-inc'] = t => { cfg.keep(); const l = D().lines[+t.dataset.i]; l.qty = r2((Number(l.qty) || 0) + 1); redraw(); };
    A[p + '-dec'] = t => { cfg.keep(); const l = D().lines[+t.dataset.i]; l.qty = Math.max(0, r2((Number(l.qty) || 0) - 1)); redraw(); };
    A[p + '-rm'] = t => { cfg.keep(); D().lines.splice(+t.dataset.i, 1); redraw(); };
    return {
      lines: rowsHTML, redraw,
      html: () => `<div class="ip"><div class="ip-bar"><input class="form-input" id="${p}IQ" data-in="${p}-iq" type="search" placeholder="Search item…" autocomplete="off"><button type="button" class="btn btn-outline ip-scan" data-action="${p}-scan">Scan</button></div>
        <div id="${p}Res"></div><button type="button" class="btn btn-secondary btn-block ip-new" data-action="${p}-addnew" data-name="">＋ Add item not in my list</button><div id="${p}Lines">${rowsHTML()}</div></div>`
    };
  };

  // Tapping an item search box shows the item list straight away (like the invoice "Add Items" sheet); it hides again when left empty
  const PICK = /^(?:[a-z]+-iq|ed-q|pp-q|trf-q|po-q)$/;
  const resOf = n => { const id = n.id || ''; return id ? document.getElementById(id.replace(/I?Q$/, '') + 'Res') : null; };
  const boxOf = c => [...document.querySelectorAll('[data-in]')].find(n => PICK.test(n.dataset.in || '') && resOf(n) && resOf(n).contains(c));
  document.addEventListener('input', ev => { const n = ev.target; if (n && n.dataset && PICK.test(n.dataset.in || '')) n._lim = 0; }, true);
  document.addEventListener('scroll', ev => {
    const c = ev.target; if (!c || !c.matches || !c.matches('.ip-res, #trRes, #poRes')) return;
    if (c.scrollTop + c.clientHeight < c.scrollHeight - 80) return;
    const n = boxOf(c); if (!n || !E.inputs[n.dataset.in]) return;
    const had = c.querySelectorAll('[data-id]').length; if (had < (n._lim || 40)) return;   // everything is already shown
    n._lim = (n._lim || 40) + 40; const top = c.scrollTop;
    E.inputs[n.dataset.in](n);
    const c2 = resOf(n) && (resOf(n).querySelector('.ip-res') || resOf(n)); if (c2) c2.scrollTop = top;
  }, true);
  document.addEventListener('focusin', ev => { const n = ev.target; if (n && n.dataset && PICK.test(n.dataset.in || '') && !n.value && E.inputs[n.dataset.in]) E.inputs[n.dataset.in](n, ev); });
  document.addEventListener('focusout', ev => { const n = ev.target; if (n && n.dataset && PICK.test(n.dataset.in || '')) setTimeout(() => { if (!n.value && document.activeElement !== n) { const r = resOf(n); if (r) r.innerHTML = ''; } }, 250); });
})();
