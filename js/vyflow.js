/* Billaura - Vyapar-style invoice flow (Trending / Modern looks only; Standard look is untouched)
   1. Sale screen: one "Customer" search box (saved parties list + Add new party), item cards + "Add Items" button
   2. "Add Items to Sale" screen: item name search showing saved items, quantity, rate, totals, Save / Save & New;
      tap an added item to edit it on the same screen
   3. After saving an invoice: Preview screen (theme name, colour dots, previous/next theme, Print, Settings,
      share button) and the "Share transaction" popup (image / PDF, make default)
   Everything here hooks into the existing invoice form (hidden fields are kept and kept in sync). */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const A = E.actions, C = () => window.BillauraCore;
  const h = s => C().escapeHtml(s);
  const vyThumb = (pid, name) => { const u = pid && C().photoSrc ? C().photoSrc(pid) : ''; return u ? `<img class="th-img" src="${h(u)}" alt="" loading="lazy">` : `<span class="th-img th-ph">${h(String(name || '?').trim().charAt(0).toUpperCase())}</span>`; };
  const on = () => document.documentElement.classList.contains('tr-on');
  E.vyOn = on;
  const cur = () => (C().settings.currency || 'Rs');
  const m = n => C().money(n);
  const r3 = n => Math.round((Number(n) || 0) * 1000) / 1000;
  const toast = (t, ms) => C().toast(t, ms);
  const ICO = {
    plus: '<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="11" fill="#0A6CD9"/><path d="M12 6v12M6 12h12" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
    scan: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    trash: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3"/></svg>',
    chev: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#6B7287" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
    down: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#0E9F6E" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v16M6 14l6 6 6-6"/></svg>',
    up: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#E0334F" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V4M6 10l6-6 6 6"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="26" height="26" fill="#fff"><path d="M14 4l8 7-8 7v-4.2C8.5 13.8 5 15.5 2 19c.9-5.6 4.5-9 12-9.8z"/></svg>',
    print: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v6H7z"/></svg>',
    gear: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    img: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#E8203C" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2" fill="#fff"/><circle cx="9" cy="10" r="1.6" fill="#E8203C"/><path d="M4 18l5-5 4 4 3-3 4 4"/></svg>'
  };

  // =====================================================================
  // 1. SALE SCREEN
  // =====================================================================
  const qtyTxt = n => String(r3(n));
  // item cards + totals summary + "Add Items" button (called from renderLines in the invoice form)
  E.vyLines = function (lines, x) {
    const addRow = `<div class="vy-addrow"><button type="button" class="vy-addmore" data-action="vy-add">${ICO.plus}<span>Add Items${lines.length ? '' : ' <small>(Optional)</small>'}</span></button><button type="button" class="vy-scan" data-action="scan-invoice-barcode" aria-label="Scan barcode">${ICO.scan}</button></div>`;
    if (!lines.length) return addRow;
    const qty = r3(lines.reduce((s, l) => s + (Number(l.qty) || 0), 0));
    const sub = x.round2(lines.reduce((s, l) => s + (Number(l.price) || 0) * (Number(l.qty) || 0), 0));
    const cards = lines.map((l, i) => {
      const p = x.products.find(q => q.id === l.productId);
      const unit = l.unit || (p && p.unit) || '';
      const amt = (Number(l.price) || 0) * (Number(l.qty) || 0);
      const short = p && !x.isRet && !x.isEst && !x.isPur && (p.stock || 0) < l.qty;
      const warn = short ? ` <em class="vy-w">${(p.stock || 0) <= 0 ? 'Out of stock' : 'Low stock'}</em>` : '';
      return `<div class="vy-it" data-action="vy-edit" data-i="${i}"><div class="vy-it1"><span>${vyThumb(l.productId, l.name)}<i>#${i + 1}</i> ${h(l.name)}${warn}</span><b>${h(x.cur)} ${m(amt)}</b></div><div class="vy-it2"><span>Item Subtotal</span><span>${qtyTxt(l.qty)}${unit ? ' ' + h(unit) : ''} x ${m(l.price)} = ${h(x.cur)} ${m(amt)}</span></div></div>`;
    }).join('');
    return `<div class="sf-bi vy-bi"><b>Billed Items</b></div>${cards}<div class="vy-sum"><span>Total Disc: <b id="vySd">0.00</b></span><span>Total Tax Amt: <b id="vySt">0.00</b></span><span>Total Qty: <b>${qty}</b></span><span>Subtotal: <b id="vySs">${m(sub)}</b></span></div>${addRow}`;
  };
  E.vySum = function (c, money) {
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set('vySd', money(c.discount || 0)); set('vySt', money(c.tax || 0)); set('vySs', money(c.sub || 0));
  };
  A['vy-add'] = () => { if (window._vyCtx) E.vyOpenAdd(window._vyCtx); };
  A['vy-edit'] = t => { if (window._vyCtx) E.vyOpenAdd(window._vyCtx, +t.dataset.i); };

  // ---- customer / supplier search ----
  function enhanceSale() {
    const form = document.getElementById('invoiceForm');
    if (!form || form.dataset.vy) return;
    const hid = form.querySelector('[name="customerId"]'), nameIn = document.getElementById('customerNameInput'), phIn = document.getElementById('customerPhoneInput');
    const ctx = window._vyCtx;
    if (!hid || !nameIn || !ctx) return;
    form.dataset.vy = '1';
    const isPur = !!ctx.isPur;
    const card = hid.closest('.doc-card');
    [hid.closest('.pm-f'), nameIn.closest('.pm-f'), phIn && phIn.closest('.pm-f')].forEach(f => f && f.classList.add('vy-orig'));
    { const ab = document.getElementById('addItemsBtn'), hd = ab && ab.closest('.doc-card-head'); if (hd) hd.classList.add('vy-orig'); }
    const wrap = document.createElement('div');
    wrap.className = 'vy-cust';
    wrap.innerHTML = `<div class="vy-pb" id="vyPb" hidden></div>
      <div class="pm-f vy-cf"><span class="pm-fl">${isPur ? 'Supplier' : 'Customer'}</span><input id="vyCust" type="text" autocomplete="off" placeholder="${isPur ? 'Select supplier' : 'Walk-in Customer'}"><button type="button" class="vy-clr" id="vyClr" hidden aria-label="Clear">&times;</button></div>
      <div class="vy-dd" id="vyDd" hidden></div>
      <div class="pm-f" id="vyPhW" hidden><span class="pm-fl">Phone Number (optional)</span><input id="vyPh" type="tel" inputmode="tel" autocomplete="off"></div>`;
    card.insertBefore(wrap, card.firstChild);
    const inp = wrap.querySelector('#vyCust'), dd = wrap.querySelector('#vyDd'), clr = wrap.querySelector('#vyClr'), phW = wrap.querySelector('#vyPhW'), ph = wrap.querySelector('#vyPh'), pb = wrap.querySelector('#vyPb');
    let picked = null, lim = 30, noOpen = 0;
    // purchases pick from ALL parties: saved suppliers plus customers (a supplier record is made silently on first use)
    const list = () => {
      if (!isPur) return C().customers || [];
      const sup = C().suppliers || [], names = new Set(sup.map(x => (x.name || '').trim().toLowerCase()));
      return sup.concat((C().customers || []).filter(x => !names.has((x.name || '').trim().toLowerCase())).map(x => Object.assign({}, x, { _cust: true })));
    };
    const bal = x => {
      if (isPur) { if (x._cust) { const o = Math.max(0, -C().openSigned(x)); return { amt: o, dir: 'up' }; } const b = C().supplierBalance(x); return { amt: b.due || 0, dir: 'up' }; }          // you owe them
      const b = C().customerBalance(x.id, x.name, x.phone);
      return b.due > 0.001 ? { amt: b.due, dir: 'down' } : b.credit > 0.001 ? { amt: b.credit, dir: 'up' } : { amt: 0, dir: '' };   // down = you will get
    };
    const balHtml = b => b.amt > 0.001 ? `${b.dir === 'down' ? ICO.down : ICO.up} <span class="${b.dir === 'down' ? 'g' : 'r'}">${m(b.amt)}</span>` : `<span>0.00</span>`;
    function matches() {
      const q = inp.value.trim().toLowerCase();
      return list().filter(x => !q || (x.name || '').toLowerCase().includes(q) || (x.phone || '').includes(q));
    }
    function paint(keepScroll) {
      const arr = matches(), sc = dd.scrollTop;
      const typed = inp.value.trim(), exact = typed && list().some(x => (x.name || '').trim().toLowerCase() === typed.toLowerCase());
      dd.innerHTML = `<div class="vy-dh"><b>Showing Saved Parties</b><button type="button" class="vy-link" data-vy="newparty">Add new party</button></div>` +
        (typed && !exact ? `<div class="vy-dr vy-addtyped" data-vy="addtyped"><span class="vy-dn">＋ Add “${h(typed)}” as a new ${isPur ? 'supplier' : 'customer'}</span></div>` : '') +
        (arr.length ? arr.slice(0, lim).map(x => `<div class="vy-dr" data-id="${h(x.id)}"><span class="vy-dn">${h(x.name)}</span><span class="vy-bal">${balHtml(bal(x))}</span>${ICO.chev}</div>`).join('') + (arr.length > lim ? `<div class="vy-more">${arr.length - lim} more, keep scrolling or type to search</div>` : '')
          : `<div class="vy-more">No saved parties match. Tap "Add new party"</div>`);
      dd.hidden = false;
      if (keepScroll) dd.scrollTop = sc;
    }
    function showBal(x) {
      if (!x) { pb.hidden = true; return; }
      const b = bal(x);
      pb.hidden = false;
      pb.innerHTML = `Party Balance: <b class="${b.amt > 0.001 ? (b.dir === 'down' ? 'g' : 'r') : ''}">${h(cur())}${m(b.amt)}</b>`;
    }
    function pick(x) {
      if (isPur && x && (x._cust || (C().customers.some(q => q.id === x.id) && !C().suppliers.some(q => q.id === x.id)))) {
        const cu = C().customers.find(q => q.id === x.id) || x;
        x = (E.pty && E.pty.ensureSupplier) ? E.pty.ensureSupplier(cu) : x;
      }
      picked = x;
      hid.value = x.id; nameIn.value = '';
      if (phIn) phIn.value = x.phone || '';
      hid.dispatchEvent(new Event('change', { bubbles: true }));
      inp.value = x.name; clr.hidden = false; phW.hidden = true; dd.hidden = true; noOpen = Date.now() + 900;
      try { inp.blur(); } catch (e) {}
      showBal(x);
      try { if (window._docRender) window._docRender(); } catch (e) {}
    }
    window._vyPick = pick;
    function freeText() {
      picked = null; hid.value = ''; showBal(null);
      nameIn.value = inp.value.trim();
      const t = inp.value.trim();
      phW.hidden = !t; clr.hidden = !t;
      try { hid.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
    }
    inp.addEventListener('focus', () => { if (Date.now() < noOpen) return; lim = 30; paint(); try { inp.select(); } catch (e) {} });
    autoHide(inp, dd);
    inp.addEventListener('input', () => { lim = 30; freeText(); paint(); });
    inp.addEventListener('click', () => { if (dd.hidden) { lim = 30; paint(); } });
    inp.addEventListener('blur', () => {
      setTimeout(() => {
        dd.hidden = true;
        if (!picked) {                                    // typed a saved name exactly: use that party
          const t = inp.value.trim().toLowerCase();
          const ex = t && list().find(x => (x.name || '').toLowerCase() === t);
          if (ex) pick(ex);
        }
      }, 180);
    });
    tapOnly(dd, e => {
      const at = e.target.closest('[data-vy="addtyped"]'), r = e.target.closest('.vy-dr:not(.vy-addtyped)'), nb = e.target.closest('[data-vy="newparty"]');
      if (at) {
        const nm = inp.value.trim(); if (!nm) return;
        const c = C().findOrCreateCustomer(nm, (ph.value || '').trim());
        if (!c) { toast('Free plan customer limit reached'); return; }
        C().persist(); pick(c); toast('"' + nm + '" saved to your parties', 1800);
      } else if (r) { const x = list().find(q => q.id === r.dataset.id); if (x) { pick(x); inp.blur(); } }
      else if (nb) { dd.hidden = true; inp.blur(); newParty(inp.value.trim()); }
    });
    dd.addEventListener('scroll', () => { if (dd.scrollTop + dd.clientHeight >= dd.scrollHeight - 30 && matches().length > lim) { lim += 30; paint(true); } });
    ph.addEventListener('input', () => { if (phIn) phIn.value = ph.value; });
    clr.addEventListener('click', () => { inp.value = ''; freeText(); inp.focus(); });
  }
  // hide a dropdown when the user taps or focuses anything outside it (a plain tap on empty screen does not blur in WebViews)
  function autoHide(inp, dd) {
    const away = e => {
      if (dd.hidden || e.target === inp || dd.contains(e.target)) return;
      dd.hidden = true;
      try { if (document.activeElement === inp && !(e.target.closest && e.target.closest('input,textarea,select'))) inp.blur(); } catch (x) {}
    };
    document.addEventListener('pointerdown', away, true); document.addEventListener('focusin', away, true);
    const iv = setInterval(() => { if (!document.body.contains(inp)) { document.removeEventListener('pointerdown', away, true); document.removeEventListener('focusin', away, true); clearInterval(iv); } }, 1500);
  }
  // select a dropdown row only on a real tap: scrolling the list with a finger must never pick anything
  function tapOnly(dd, handler) {
    let sx = 0, sy = 0, moved = false, st = 0;
    dd.addEventListener('mousedown', e => e.preventDefault());
    dd.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; moved = false; st = dd.scrollTop; });
    dd.addEventListener('pointermove', e => { if (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8) moved = true; });
    dd.addEventListener('pointercancel', () => { moved = true; });
    dd.addEventListener('scroll', () => { moved = true; });
    dd.addEventListener('pointerup', e => { if (moved || Math.abs(dd.scrollTop - st) > 3) return; handler(e); });
  }
  function newParty(name) {
    E.helpers.modal('Add new party', `<div class="modal-body">
      <div class="form-group"><label class="form-label">Party name</label><input class="form-input" id="vyNpName" value="${h(name || '')}" autocomplete="off"></div>
      <div class="form-group"><label class="form-label">Phone number (optional)</label><input class="form-input" id="vyNpPhone" type="tel" inputmode="tel" autocomplete="off"></div>
      <button class="btn btn-primary btn-block" data-action="vy-save-party">Save</button></div>`);
  }
  A['vy-save-party'] = () => {
    const name = (document.getElementById('vyNpName').value || '').trim(), phone = (document.getElementById('vyNpPhone').value || '').trim();
    if (!name) return toast('Enter party name');
    const c = C().findOrCreateCustomer(name, phone);
    if (!c) return toast('Free plan customer limit reached');
    C().closeModal();
    if (window._vyPick) window._vyPick(c);
    C().persist();
  };
  E.perms['vy-save-party'] = null;

  // =====================================================================
  // 2. "ADD ITEMS TO SALE" SCREEN
  // =====================================================================
  let OV = null, selfBack = false;
  function ovClose(viaUi) {
    const el = document.getElementById('vyAdd');
    if (el) el.remove();
    const had = !!OV; OV = null;
    if (had && viaUi && history.state && history.state.vy) { selfBack = true; setTimeout(() => { selfBack = false; }, 700); try { history.back(); } catch (e) { selfBack = false; } }
  }
  const prevPop = E.drawerPop;
  E.drawerPop = (st, curView) => {
    if (selfBack) { selfBack = false; return 'handled'; }
    if (OV) { ovClose(false); return 'handled'; }
    return prevPop ? prevPop(st, curView) : undefined;
  };

  const COMMON_UNITS = ['pcs', 'kg', 'g', 'ltr', 'ml', 'box', 'pack', 'dozen', 'set', 'pair', 'bag', 'bottle', 'carton', 'meter', 'ft', 'sq ft', 'roll', 'tray'];
  const unitOpts = ctx => { const u = new Set(COMMON_UNITS); (ctx.products || []).forEach(p => { if (p.unit) u.add(p.unit); }); return [...u].map(x => `<option value="${h(x)}">`).join(''); };
  E.vyOpenAdd = function (ctx, idx) {
    if (document.getElementById('vyAdd')) return;   // a double tap must not stack a second screen (and a second history step)
    ovClose(false);
    const edit = Number.isInteger(idx) && ctx.lines[idx] ? ctx.lines[idx] : null;
    const word = ctx.isPur ? 'Purchase' : ctx.isRet ? 'Return' : ctx.isEst ? 'Estimate' : 'Sale';
    OV = { ctx, edit, idx: edit ? idx : -1, prod: edit ? (ctx.products.find(p => p.id === edit.productId) || null) : null, lim: 40 };
    const el = document.createElement('div');
    el.id = 'vyAdd'; el.className = 'vy-add';
    el.innerHTML = `<div class="vy-ah"><button type="button" class="vy-ab" data-vy="back" aria-label="Back">${ICO.back}</button><b>Add Items to ${word}</b>${edit ? `<button type="button" class="vy-ad" data-vy="del" aria-label="Delete item">${ICO.trash}</button>` : ''}</div>
      <div class="vy-abody" id="vyBody">
        <div class="vy-fld"><label for="vyName">Item Name</label><input id="vyName" type="text" autocomplete="off" placeholder="e.g. Chocolate Cake" value="${edit ? h(edit.name) : ''}"></div>
        <div class="vy-dd vy-idd" id="vyIdd" hidden></div>
        <div class="vy-r2"><div class="vy-fld"><label for="vyQty">Quantity</label><input id="vyQty" type="number" inputmode="decimal" min="0" step="any" value="${edit ? edit.qty : ''}"></div>
          <div class="vy-fld"><label for="vyUnit">Unit</label><input id="vyUnit" type="text" list="vyUnitList" autocomplete="off" placeholder="pcs" maxlength="12" value="${h((edit && edit.unit) || (OV.prod && OV.prod.unit) || '')}"><datalist id="vyUnitList">${unitOpts(ctx)}</datalist></div></div>
        <div class="vy-fld"><label for="vyRate">Rate (Price/Unit)</label><input id="vyRate" type="number" inputmode="decimal" min="0" step="any" value="${edit ? edit.price : ''}"></div>
        <div class="vy-fld"><label for="vyDesc">Description <small>(optional)</small></label><textarea id="vyDesc" rows="2" maxlength="160" placeholder="Short note about this item, printed under its name">${edit ? h(edit.desc || '') : ''}</textarea></div>
        <div class="vy-card"><div class="vy-ch">Totals &amp; Taxes</div>
          <div class="vy-tr"><span>Subtotal <small>(Rate x Qty)</small></span><span id="vySub">${h(cur())} 0.00</span></div>
          <div class="vy-tr vy-gt"><b>Total Amount:</b><b id="vyTot">${h(cur())} 0.00</b></div></div>
      </div>
      <div class="vy-af"><button type="button" class="vy-sn" data-vy="savenew">Save &amp; New</button><button type="button" class="vy-sv" data-vy="save">Save</button></div>`;
    document.body.appendChild(el);
    try { history.pushState({ v: C().view, n: ((history.state && history.state.n) || 0) + 1, vy: 1 }, '', '#' + C().view); } catch (e) {}
    const q = id => el.querySelector('#' + id), name = q('vyName'), qty = q('vyQty'), rate = q('vyRate'), dd = q('vyIdd');

    const totals = () => {
      const t = (parseFloat(qty.value) || 0) * (parseFloat(rate.value) || 0);
      q('vySub').textContent = cur() + ' ' + m(t); q('vyTot').textContent = cur() + ' ' + m(t);
    };
    function matches() {
      const s = name.value.trim().toLowerCase();
      let arr = ctx.products.filter(p => (!ctx.allow || ctx.allow(p)) && (!s || (p.name || '').toLowerCase().includes(s) || (p.barcode || '').toLowerCase().includes(s)));
      arr.sort((a, b) => { const an = (a.name || '').toLowerCase(), bn = (b.name || '').toLowerCase(); if (s) { const as = an.startsWith(s) ? 0 : 1, bs = bn.startsWith(s) ? 0 : 1; if (as !== bs) return as - bs; } return an < bn ? -1 : an > bn ? 1 : 0; });
      return arr;
    }
    function paint(keepScroll) {
      const arr = matches(), sc = dd.scrollTop;
      dd.innerHTML = `<div class="vy-dh"><b>Showing Saved Items</b><button type="button" class="vy-link" data-vy="newitem">Add New Item</button></div>` +
        (arr.length ? arr.slice(0, OV.lim).map(p => `<div class="vy-ir" data-pid="${h(p.id)}">${vyThumb(p.id, p.name)}<div class="vy-in"><span class="vy-iname">${h(p.name)}</span><div class="vy-is"><span>${ctx.isPur ? 'Sale' : 'Purchase'} Price: ${m(ctx.isPur ? p.price : p.cost)}</span><span class="vy-sep"></span><span>In Stock: <b class="${(p.stock || 0) <= 0 ? 'neg' : ''}">${qtyTxt(p.stock || 0)}</b></span></div></div>${ICO.chev}</div>`).join('') + (arr.length > OV.lim ? `<div class="vy-more">${arr.length - OV.lim} more, keep scrolling or type to narrow down</div>` : '')
          : '<div class="vy-more">No saved item matches. Tap "Add New Item"</div>');
      dd.hidden = false;
      if (keepScroll) dd.scrollTop = sc;
    }
    function choose(p) {
      OV.prod = p;
      name.value = p.name;
      q('vyUnit').value = p.unit || '';
      q('vyDesc').value = p.desc || '';
      rate.value = ctx.priceOf(p);
      dd.hidden = true; totals();
      qty.focus();
    }
    OV.choose = choose; OV.paint = paint; OV.totals = totals;
    name.addEventListener('focus', () => { if (!OV.prod || name.value !== OV.prod.name) { OV.lim = 40; paint(); } });
    autoHide(name, dd);
    name.addEventListener('input', () => { OV.prod = null; OV.lim = 40; paint(); });
    name.addEventListener('click', () => { if (dd.hidden) { OV.lim = 40; paint(); } });
    tapOnly(dd, e => {
      const r = e.target.closest('.vy-ir'), nb = e.target.closest('[data-vy="newitem"]');
      if (r) { const p = ctx.products.find(x => x.id === r.dataset.pid); if (p) { choose(p); name.blur(); } }
      else if (nb) { dd.hidden = true; name.blur(); newItem(name.value.trim()); }
    });
    dd.addEventListener('scroll', () => { if (dd.scrollTop + dd.clientHeight >= dd.scrollHeight - 40 && matches().length > OV.lim) { OV.lim += 40; paint(true); } });
    qty.addEventListener('input', totals); rate.addEventListener('input', totals);
    qty.addEventListener('focus', () => { try { qty.select(); } catch (e) {} });
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-vy]'); if (!b) return;
      const k = b.dataset.vy;
      if (k === 'back') ovClose(true);
      else if (k === 'save') { if (commit()) ovClose(true); }
      else if (k === 'savenew') { if (commit()) { toast('Item added', 1200); reset(); } }
      else if (k === 'del') { ctx.lines.splice(OV.idx, 1); ctx.renderLines(); ovClose(true); }
    });
    totals();
    setTimeout(() => { if (edit) { qty.focus(); } else { name.focus(); } }, 80);

    function reset() {
      OV.edit = null; OV.idx = -1; OV.prod = null; OV.lim = 40;
      name.value = ''; qty.value = ''; rate.value = ''; q('vyUnit').value = ''; q('vyDesc').value = ''; totals();
      const d = el.querySelector('.vy-ad'); if (d) d.remove();
      name.focus(); paint();
    }
    function commit() {
      const p = OV.prod, edit0 = OV.edit;
      const custom = edit0 && !edit0.productId;
      const typed = name.value.trim();
      if (!p && !custom && !typed) { toast('Type or select an item'); name.focus(); return false; }
      const n = r3(parseFloat(qty.value));
      if (!(n > 0)) { toast('Enter quantity'); qty.focus(); return false; }
      const rt = parseFloat(rate.value), unitV = (q('vyUnit').value || '').trim().slice(0, 12);
      const price = isNaN(rt) ? 0 : Math.max(0, rt);
      const descV = (q('vyDesc').value || '').trim().slice(0, 160);
      // an item that is not saved yet: save it to the item list right here
      if (!p && !custom) {
        const same = ctx.products.find(x => (x.name || '').toLowerCase() === typed.toLowerCase());
        if (same) { OV.prod = same; return commit(); }
        if (C().enforceLimit && !C().enforceLimit('products', C().products.length)) return false;
        const now = new Date().toISOString();
        const np = { id: C().uid(), name: typed, price: ctx.isPur ? 0 : price, cost: ctx.isPur ? price : 0, stock: 0, unit: unitV || 'pcs', createdAt: now, updatedAt: now };
        if (descV) np.desc = descV;
        C().products.unshift(np); C().persist();
        if (ctx.products !== C().products && !ctx.products.includes(np)) ctx.products.unshift(np);
        OV.prod = np; toast('"' + typed + '" saved to your item list', 1800);
        return commit();
      }
      const ex = p ? ctx.lines.find(x => x.productId === p.id && x !== edit0) : null;
      const total = r3(n + (ex && !edit0 ? ex.qty : 0));
      if (ctx.isRet && p && total > ctx.capOf(p)) { toast('More than was sold on that invoice'); return false; }
      if (edit0) {
        edit0.qty = n; edit0.price = price; edit0.unit = unitV; edit0.desc = descV || undefined;
        if (p && edit0.productId !== p.id) { edit0.productId = p.id; edit0.name = p.name; edit0.cost = p.cost || 0; }
      } else if (ex) { ex.qty = total; ex.price = price; if (unitV) ex.unit = unitV; if (descV) ex.desc = descV; }
      else ctx.lines.push({ productId: p.id, name: p.name, price, cost: p.cost || 0, qty: n, unit: unitV, desc: descV || undefined });
      if (p && !ctx.isRet && !ctx.isEst && !ctx.isPur && (p.stock || 0) < (ex ? total : n)) toast((p.stock || 0) <= 0 ? (p.name + ' is out of stock') : (p.name + ' - only ' + p.stock + ' in stock'), 2200);
      ctx.renderLines();
      return true;
    }
  };
  // a new item without leaving the screen
  function newItem(name) {
    E.helpers.modal('Add New Item', `<div class="modal-body">
      <div class="form-group"><label class="form-label">Item name</label><input class="form-input" id="vyNiName" value="${h(name || '')}" autocomplete="off"></div>
      <div class="form-row"><div class="form-group"><label class="form-label">Sale price</label><input class="form-input" id="vyNiPrice" type="number" inputmode="decimal" min="0" step="any"></div>
        <div class="form-group"><label class="form-label">Purchase price</label><input class="form-input" id="vyNiCost" type="number" inputmode="decimal" min="0" step="any"></div></div>
      <div class="form-row"><div class="form-group"><label class="form-label">Opening stock</label><input class="form-input" id="vyNiStock" type="number" inputmode="decimal" min="0" step="any" value="0"></div>
        <div class="form-group"><label class="form-label">Unit</label><input class="form-input" id="vyNiUnit" value="pcs" autocomplete="off"></div></div>
      <div class="form-group"><label class="form-label">Category (optional)</label><input class="form-input" id="vyNiCat" list="vyNiCatList" maxlength="40" autocomplete="off" placeholder="Pick or type a new category"><datalist id="vyNiCatList">${(C().categoryList ? C().categoryList() : []).map(c => `<option value="${h(c)}">`).join('')}</datalist></div>
      <div class="form-group"><label class="form-label">Description (optional)</label><input class="form-input" id="vyNiDesc" maxlength="160" autocomplete="off"></div>
      <div class="form-group"><label class="form-label">Location (optional)</label><input class="form-input" id="vyNiLoc" maxlength="40" autocomplete="off" placeholder="Rack / shelf"></div>
      <button class="btn btn-primary btn-block" data-action="vy-save-item">Save</button></div>`);
  }
  A['vy-save-item'] = () => {
    const v = id => (document.getElementById(id) || {}).value || '';
    const name = v('vyNiName').trim();
    if (!name) return toast('Enter item name');
    const ex = C().products.find(p => (p.name || '').toLowerCase() === name.toLowerCase());
    if (ex) { C().closeModal(); if (OV && OV.choose) OV.choose(ex); return toast('Item already exists'); }
    if (C().enforceLimit && !C().enforceLimit('products', C().products.length)) return;
    const now = new Date().toISOString(), stock = r3(parseFloat(v('vyNiStock')) || 0);
    const p = { id: C().uid(), name, price: Math.max(0, parseFloat(v('vyNiPrice')) || 0), cost: Math.max(0, parseFloat(v('vyNiCost')) || 0), stock, unit: v('vyNiUnit').trim() || 'pcs', createdAt: now, updatedAt: now };
    if (v('vyNiCat').trim()) p.category = C().normalizeCategory ? C().normalizeCategory(v('vyNiCat')) : v('vyNiCat').trim();
    if (v('vyNiDesc').trim()) p.desc = v('vyNiDesc').trim();
    if (v('vyNiLoc').trim()) p.location = v('vyNiLoc').trim();
    C().products.unshift(p);
    if (stock > 0) C().stockMovements.unshift({ id: C().uid(), productId: p.id, productName: p.name, type: 'in', qty: stock, date: now, note: 'Opening stock' });
    C().persist(); C().closeModal();
    if (OV && OV.choose) OV.choose(p);
  };
  E.perms['vy-save-item'] = null;

  // =====================================================================
  // 3. PREVIEW SCREEN + SHARE POPUP
  // =====================================================================
  let VP = null, vpZoom = 1;
  const LEVELS = [1, 1.5, 2, 2.5, 3, 4];
  const T = () => window.BillauraTemplates;
  const invOf = () => VP && C().invoices.find(x => x.id === VP.id);
  const tplId = () => VP.tpl || C().settings.invoiceTemplate || 'modern';
  const colId = () => VP.color || C().settings.invoiceColor || (T() && T().COLORS[0]);
  const tplName = () => { const l = T().INVOICE_TEMPLATES.find(x => x.id === tplId()); return l ? l.name : 'Theme'; };

  E.vyPreview = function (d) {
    VP = { id: d.id, tpl: null, color: null }; vpZoom = 1;
    try { C().closeModal(); } catch (e) {}
    C().setView('vy-prev');
  };
  E.views['vy-prev'] = { title: 'Preview', perm: null, html() {
    const d = invOf();
    if (!d || !T()) return '<div class="art-empty" style="padding:30px">Preview is not available.</div>';
    return `<div class="vy-pv fade-in">
      <div class="vy-pv-top"><div class="vy-pv-name" id="vyTplName">${h(tplName())}</div>
        <div class="vy-sw" id="vySw">${T().COLORS.map(c => `<button type="button" class="vy-c${c === colId() ? ' on' : ''}" style="background:${c}" data-action="vy-color" data-c="${c}" aria-label="Theme colour"></button>`).join('')}</div></div>
      <div class="pv-hint">Pinch with two fingers to zoom &middot; double-tap to fit</div>
      <div class="vy-stage"><button type="button" class="vy-nav l" data-action="vy-tpl" data-d="-1" aria-label="Previous theme">&lsaquo;</button><button type="button" class="vy-nav r" data-action="vy-tpl" data-d="1" aria-label="Next theme">&rsaquo;</button><div class="vy-box" id="vyBox"><div id="vyPage"></div></div></div>
</div>
      <div class="vy-tip" id="vyTip" hidden></div>
      <button type="button" class="vy-fab" data-action="vy-share" aria-label="Share">${ICO.share}</button>
      <div class="vy-closebar"><button type="button" data-action="vy-close">Close</button></div>`;
  } };
  function tip() {
    const el = document.getElementById('vyTip'); if (!el || !VP) return;
    const s = C().settings, diff = tplId() !== (s.invoiceTemplate || 'modern') || colId() !== (s.invoiceColor || T().COLORS[0]);
    el.hidden = !diff;
    if (diff) el.innerHTML = `<span>Use <b>${h(tplName())}</b> as your invoice theme?</span><button type="button" data-action="vy-default">Make default</button>`;
  }
  function paint() {
    const d = invOf(), page = document.getElementById('vyPage'), box = document.getElementById('vyBox');
    if (!d || !page || !T()) return;
    try {
      const r = T().build(d, C().tplCtx(), { template: tplId(), color: colId() });
      const cs = getComputedStyle(box), w = Math.max(200, (box.clientWidth || 340) - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)), k = Math.min(1, w / r.W) * vpZoom;
      box.style.overflowX = vpZoom > 1 ? 'auto' : 'visible';
      page.innerHTML = `<div class="tv-paper" data-w="${r.W}" data-h="${r.H}" data-fit="${Math.min(1, w / r.W)}" style="width:${r.W * k}px;height:${r.H * k}px"><iframe sandbox="allow-same-origin" scrolling="no" style="width:${r.W}px;height:${r.H}px;transform:scale(${k});transform-origin:0 0;border:0;background:#fff;pointer-events:none" srcdoc="${h(r.html)}"></iframe></div>`;
      if (E.pinchZoom) E.pinchZoom(box, () => vpZoom, v => { vpZoom = v; });
    } catch (e) { page.innerHTML = '<div class="art-empty">Could not build the preview.</div>'; console.error(e); }
    tip();
  }
  const prevAfter = E.afterRender;
  E.afterRender = function (view, el) {
    if (prevAfter) { try { prevAfter(view, el); } catch (e) { console.error(e); } }
    if (OV && view !== 'create-invoice') ovClose(false);
    if (view === 'create-invoice' && on()) { try { enhanceSale(); } catch (e) { console.error(e); } }
    if (view === 'vy-prev') {
      if (el.title) el.title.textContent = 'Preview';
      if (el.right) el.right.innerHTML = `<button type="button" class="vy-hb" data-action="vy-print" aria-label="Print">${ICO.print}<span>Print</span></button><button type="button" class="vy-hb" data-action="vy-settings" aria-label="Settings">${ICO.gear}<span>Settings</span></button>`;
      setTimeout(paint, 30);
    }
    if (view === 'txn-settings' && on()) {
      const c = C().settings.vyShare || '';
      const seg = (v, l) => `<button type="button" class="seg-b ${c === v ? 'active' : ''}" data-action="vy-share-def" data-v="${v}">${l}</button>`;
      if (el.content && !el.content.querySelector('#vyShareDef')) el.content.insertAdjacentHTML('beforeend', `<div id="vyShareDef" style="padding:6px 16px 24px"><div class="section-title" style="padding-left:0">Share button (after saving)</div><div class="seg">${seg('', 'Ask each time')}${seg('image', 'Image')}${seg('pdf', 'PDF')}</div></div>`);
    }
  };
  // after a new sale is saved the app asks for the preview tab: show the Preview screen instead
  const prevOpen = E.openDoc;
  E.openDoc = function (kind, d) {
    if (on() && kind === 'inv' && window._tvTab === 'preview' && d && d.id && T()) { window._tvTab = null; E.vyPreview(d); return true; }
    return prevOpen ? prevOpen(kind, d) : false;
  };

  const stepTpl = dir => { const l = T().INVOICE_TEMPLATES, i = Math.max(0, l.findIndex(x => x.id === tplId())); VP.tpl = l[(i + dir + l.length) % l.length].id; const n = document.getElementById('vyTplName'); if (n) n.textContent = tplName(); paint(); };
  A['vy-tpl'] = t => { if (VP) stepTpl(+t.dataset.d || 1); };
  A['vy-color'] = t => { if (!VP) return; VP.color = t.dataset.c; document.querySelectorAll('#vySw .vy-c').forEach(b => b.classList.toggle('on', b.dataset.c === VP.color)); paint(); };
  A['vy-default'] = () => { if (!VP) return; const s = C().settings; s.invoiceTemplate = tplId(); s.invoiceColor = colId(); C().persist(); tip(); toast('Default invoice theme updated'); };
  const zoomTo = z => { vpZoom = z; paint(); };
  A['vy-zoom-in'] = () => { const i = Math.max(0, LEVELS.indexOf(vpZoom)); zoomTo(LEVELS[Math.min(LEVELS.length - 1, i + 1)]); };
  A['vy-zoom-out'] = () => { const i = Math.max(0, LEVELS.indexOf(vpZoom)); zoomTo(LEVELS[Math.max(0, i - 1)]); };
  A['vy-zoom-fit'] = () => zoomTo(1);
  A['vy-print'] = () => { const d = invOf(); if (!d || !T()) return; const native = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()); if (native && !window.BillauraPrint) { toast('Printing needs the updated app - sharing as PDF instead'); return doShare('pdf'); } T().printDoc(d, C().tplCtx(), { template: tplId(), color: colId() }).catch(() => toast('Printing is not available here')); };
  A['vy-settings'] = () => { if (VP) { VP.tpl = null; VP.color = null; } C().setView('print-settings'); };
  A['vy-close'] = () => { const b = document.getElementById('backBtn'); if (b) b.click(); else C().setView('invoices', { replace: true }); };

  async function doShare(type) {
    const d = invOf(); if (!d || !T()) return;
    const o = { template: tplId(), color: colId() }, ctx = C().tplCtx();
    try {
      if (type === 'image') {
        toast('Preparing image…');
        const blob = await T().image(d, ctx, o);
        const f = new File([blob], `Invoice-${d.number}.png`, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'Invoice ' + d.number }); return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); toast('Image downloaded');
      } else {
        toast('Preparing PDF…');
        const fn = `Invoice-${d.number}.pdf`;
        const blob = await T().pdf(d, ctx, Object.assign({ __blob: 1 }, o), fn);
        const f = new File([blob], fn, { type: 'application/pdf' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'Invoice ' + d.number }); return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fn; document.body.appendChild(a); a.click(); a.remove(); toast('PDF downloaded');
      }
    } catch (e) { if (e && e.name !== 'AbortError') { console.error(e); toast('Could not create the file'); } }
  }
  A['vy-share'] = () => {
    const def = C().settings.vyShare;
    if (def === 'image' || def === 'pdf') return doShare(def);
    document.getElementById('modalRoot').innerHTML = `<div class="modal-overlay vy-ov"><div class="vy-bd" data-action="vy-share-x"></div><div class="vy-shsheet">
      <h3>Share transaction</h3>
      <div class="vy-shbtns"><button type="button" class="vy-sb img" data-action="vy-do-share" data-t="image"><span class="vy-sbi">${ICO.img}</span>Share as Image</button><button type="button" class="vy-sb pdf" data-action="vy-do-share" data-t="pdf"><span class="vy-sbi">PDF</span>Share as PDF</button></div>
      <label class="vy-def"><input type="checkbox" id="vyDef"> <span>Make this as default</span></label>
      <div class="vy-note">To change later go to transaction settings*</div></div></div>`;
  };
  A['vy-share-x'] = () => C().closeModal();
  A['vy-do-share'] = t => {
    const type = t.dataset.t, def = document.getElementById('vyDef');
    if (def && def.checked) { C().settings.vyShare = type; C().persist(); }
    C().closeModal(); doShare(type);
  };
  A['vy-share-def'] = t => { C().settings.vyShare = t.dataset.v || ''; C().persist(); C().render(); };
  ['vy-add', 'vy-edit', 'vy-tpl', 'vy-color', 'vy-default', 'vy-zoom-in', 'vy-zoom-out', 'vy-zoom-fit', 'vy-print', 'vy-settings', 'vy-close', 'vy-share', 'vy-share-x', 'vy-do-share', 'vy-share-def'].forEach(k => { E.perms[k] = null; });
})();
