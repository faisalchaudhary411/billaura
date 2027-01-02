/* Billaura — Convert Purchase <-> Sale ("trades").
   A trade is goods that pass straight through: bought at 10, sold at 20 (or sold at 20 first, then bought at 10).
   Converting keeps the original document and creates the opposite document, linked to it:
     Purchase -> Sale : a new SALE invoice (stock out) whose lines carry the purchase rate as their cost
     Sale -> Purchase : a new PURCHASE (stock in); the sale's lines get that purchase rate as their cost
   The purchase put the goods in and the sale takes them out, so stock levels itself — no extra stock is created.
   Profit is simply (sale rate - cost) x qty on the sale lines, which every report already uses (P&L, party / item profit,
   Daily Ledger, dashboards), so nothing else needs special handling.
   Link data (all inside the documents, so it syncs with them):  result.meta.trade = { id, dir: 'p2s' | 's2p', fromId, fromNo, fromKind, fromParty, lines:[{k,sale}] }
   The source document is found by scanning, so deleting / restoring / cancelling a result needs no extra bookkeeping. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, H = () => E.helpers, A = E.actions;
  const h = s => C().escapeHtml(s == null ? '' : String(s));
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const r3 = n => Math.round((Number(n) || 0) * 1000) / 1000;
  const r4 = n => Math.round((Number(n) || 0) * 10000) / 10000;
  const cur = () => (C().settings && C().settings.currency) || 'Rs';
  const m = n => C().money(n);
  const toast = (t, ms) => C().toast(t, ms);
  const KEY = it => (it && it.productId) || ('n:' + String((it && it.name) || '').trim().toLowerCase());
  const tradeOf = d => (d && d.meta && d.meta.trade) || null;
  const isCx = d => !!(d && d.meta && d.meta.cancelled);
  const canSee = () => { try { return C().can('convert'); } catch (e) { return true; } };
  const day = d => { const x = new Date(d); return isNaN(x) ? '' : x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };

  ['tr-conv-sale', 'tr-conv-pur', 'tr-go', 'tr-open', 'tr-undo'].forEach(k => { E.perms[k] = 'convert'; });
  E.perms['tr-open'] = 'reports';

  // ------------------------------------------------------------------ the link between documents
  const docById = id => C().invoices.find(x => x.id === id) || C().purchases.find(x => x.id === id) || null;
  const docByNo = no => C().invoices.find(x => x.number === no) || C().purchases.find(x => x.number === no) || null;
  // live documents made from `src`
  const resultsOf = src => {
    const out = [];
    C().invoices.forEach(i => { const t = tradeOf(i); if (t && t.fromId === src.id && !isCx(i)) out.push(i); });
    C().purchases.forEach(p => { const t = tradeOf(p); if (t && t.fromId === src.id) out.push(p); });
    return out;
  };
  const doneMap = src => { const o = {}; resultsOf(src).forEach(r => (r.items || []).forEach(it => { o[KEY(it)] = r3((o[KEY(it)] || 0) + (Number(it.qty) || 0)); })); return o; };
  // the lines of `src` that can still be converted
  const remaining = src => {
    const done = doneMap(src), out = [];
    (src.items || []).forEach(it => { const q = Number(it.qty) || 0, left = r3(q - (done[KEY(it)] || 0)); if (left > 0) out.push({ it, left }); });
    return out;
  };
  const isPurchase = d => !!d && C().purchases.some(x => x.id === d.id);
  const canConvert = d => { if (!d || isCx(d)) return false; if (isPurchase(d)) return (d.items || []).length > 0; return (d.docType || 'sale') === 'sale' && (d.items || []).length > 0; };

  // ------------------------------------------------------------------ profit records (one per converted document)
  function record(res) {
    const t = tradeOf(res); if (!t) return null;
    const purRes = isPurchase(res), src = docById(t.fromId);
    let lines = [], party = '', from = '';
    if (!purRes) {          // purchase -> sale: the sale lines carry price and cost
      lines = (res.items || []).map(it => ({ k: KEY(it), name: it.name, qty: Number(it.qty) || 0, cost: Number(it.cost) || 0, sale: Number(it.price) || 0, pid: it.productId }));
      party = res.customerName || 'Walk-in Customer'; from = t.fromParty || (src && src.supplierName) || '';
    } else {                // sale -> purchase: cost is the new purchase rate, sale is the sale line price
      const snap = {}; (t.lines || []).forEach(l => { snap[l.k] = l.sale; });
      const sl = {}; if (src) (src.items || []).forEach(it => { sl[KEY(it)] = Number(it.price) || 0; });
      lines = (res.items || []).map(it => ({ k: KEY(it), name: it.name, qty: Number(it.qty) || 0, cost: Number(it.price) || 0, sale: sl[KEY(it)] != null ? sl[KEY(it)] : (snap[KEY(it)] || 0), pid: it.productId }));
      party = t.fromParty || (src && src.customerName) || 'Walk-in Customer'; from = res.supplierName || '';
    }
    const qty = r3(lines.reduce((s, l) => s + l.qty, 0)), cost = r2(lines.reduce((s, l) => s + l.qty * l.cost, 0)), sale = r2(lines.reduce((s, l) => s + l.qty * l.sale, 0));
    return { id: res.id, date: res.date, day: day(res.date), dir: t.dir, label: t.dir === 'p2s' ? 'Purchase → Sale' : 'Sale → Purchase', kind: purRes ? 'pur' : 'inv',
      fromNo: t.fromNo, toNo: res.number, buyer: t.dir === 'p2s' ? party : (src && src.customerName) || t.fromParty || '', seller: t.dir === 'p2s' ? from : (res.supplierName || ''),
      partyText: t.dir === 'p2s' ? 'Bought from ' + (from || '—') + ' · Sold to ' + party : 'Sold to ' + party + ' · Bought from ' + (from || '—'),
      lines, qty, cost, sale, profit: r2(sale - cost), n: lines.length, branch: res.meta && res.meta.branchId };
  }
  E.tradeCan = d => canConvert(d) && remaining(d).length > 0;
  E.tradeRecords = function () {
    const out = [];
    E.brList(C().invoices).forEach(i => { if (tradeOf(i) && !isCx(i)) { const r = record(i); if (r) out.push(r); } });
    E.brList(C().purchases).forEach(p => { if (tradeOf(p)) { const r = record(p); if (r) out.push(r); } });
    return out.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : String(b.toNo).localeCompare(String(a.toNo))));
  };

  // ------------------------------------------------------------------ stamps used by screens and reports
  // short text for a report cell: "From PUR-1002" on a result, "To INV-1004" on a source
  E.tradeStamp = function (d) {
    const t = tradeOf(d); if (t) return 'Converted from ' + t.fromNo;
    if (!d || !d.id) return '';
    const rs = resultsOf(d); if (!rs.length) return '';
    return 'Converted to ' + rs.map(r => r.number).join(', ');
  };
  let memo = { at: 0, map: null };
  const noMap = () => {
    if (memo.map && Date.now() - memo.at < 700) return memo.map;
    const map = {}, add = d => { const s = E.tradeStamp(d); if (s) map[d.number] = s; };
    C().invoices.forEach(i => { if (tradeOf(i)) add(i); });
    C().purchases.forEach(p => { if (tradeOf(p)) add(p); });
    // sources: documents that have results
    const srcIds = new Set();
    C().invoices.forEach(i => { const t = tradeOf(i); if (t && !isCx(i)) srcIds.add(t.fromId); });
    C().purchases.forEach(p => { const t = tradeOf(p); if (t) srcIds.add(t.fromId); });
    srcIds.forEach(id => { const d = docById(id); if (d) add(d); });
    memo = { at: Date.now(), map };
    return map;
  };
  // the stock-movement note looks like "Invoice INV-1003" / "Purchase PUR-1002" / "Cancelled INV-1003"
  const noteNo = note => String(note || '').replace(/^\s*[A-Za-z]+\s+/, '').trim().split(/\s+/)[0] || '';
  E.tradeStampFor = note => { const no = noteNo(note); return no ? (noMap()[no] || '') : ''; };
  E.tradeIsConv = note => !!E.tradeStampFor(note);
  // banner for the document page
  E.tradeBanner = function (d) {
    const t = tradeOf(d), money = canSee();
    if (t) {
      const r = record(d), src = docById(t.fromId), link = src ? ` <a class="tr-lnk" data-action="tr-open" data-id="${h(src.id)}">open</a>` : '';
      return `<div class="tr-stamp"><b>↔ Converted from ${h(t.fromKind === 'pur' ? 'Purchase' : 'Sale')} ${h(t.fromNo)}</b>${link}${money && r ? `<span class="${r.profit < 0 ? 'neg' : 'pos'}">${r.profit < 0 ? 'Loss' : 'Profit'} ${cur()} ${m(Math.abs(r.profit))}</span>` : ''}</div>`;
    }
    const rs = resultsOf(d); if (!rs.length) return '';
    const left = remaining(d).reduce((s, x) => s + x.left, 0);
    return rs.map(r => { const rr = record(r); return `<div class="tr-stamp"><b>↔ Converted to ${isPurchase(r) ? 'Purchase' : 'Sale'} ${h(r.number)}</b> <a class="tr-lnk" data-action="tr-open" data-id="${h(r.id)}">open</a>${money && rr ? `<span class="${rr.profit < 0 ? 'neg' : 'pos'}">${rr.profit < 0 ? 'Loss' : 'Profit'} ${cur()} ${m(Math.abs(rr.profit))}</span>` : ''}</div>`; }).join('') + (left > 0 ? `<div class="tr-stamp tr-left">Still to convert: ${r3(left)}</div>` : '');
  };
  A['tr-open'] = t => {
    const d = docById(t.dataset.id); if (!d) return toast('Document not found');
    try { C().closeModal(); } catch (e) {}
    if (E.openDoc) E.openDoc(isPurchase(d) ? 'pur' : 'inv', d); else (isPurchase(d) ? C().openPurchaseDetail : C().openInvoiceDetail)(d);
  };

  // ------------------------------------------------------------------ keep the sale's cost right (sale -> purchase)
  // A sale that was bought-in later gets the purchase rate as its line cost. Recomputed from the live results every time
  // data is saved, so deleting / restoring a converted purchase always puts the profit right again.
  function reconcile() {
    try {
      const inv = C().invoices, pur = C().purchases;
      const byS = {};
      pur.forEach(p => { const t = tradeOf(p); if (t && t.dir === 's2p') (byS[t.fromId] = byS[t.fromId] || []).push(p); });
      inv.forEach(s => {
        const res = byS[s.id], base = s.meta && s.meta.tradeBase;
        if (!res && !base) return;
        if (!res) {     // nothing converted any more: give the original costs back
          (s.items || []).forEach(it => { const b = base[KEY(it)]; if (b != null && Number(it.cost) !== b) it.cost = b; });
          const mm = Object.assign({}, s.meta); delete mm.tradeBase; s.meta = mm; return;
        }
        const bs = base || {};
        if (!base) { (s.items || []).forEach(it => { bs[KEY(it)] = Number(it.cost) || 0; }); s.meta = Object.assign({}, s.meta, { tradeBase: bs }); }
        const cq = {}, cc = {};
        res.forEach(p => (p.items || []).forEach(it => { const k = KEY(it), q = Number(it.qty) || 0; cq[k] = (cq[k] || 0) + q; cc[k] = (cc[k] || 0) + q * (Number(it.price) || 0); }));
        (s.items || []).forEach(it => {
          const k = KEY(it), q = Number(it.qty) || 0; if (!(q > 0) || !cq[k]) return;
          const cv = Math.min(cq[k], q), rate = cc[k] / cq[k], nc = r4((cv * rate + (q - cv) * (bs[k] || 0)) / q);
          if (Math.abs((Number(it.cost) || 0) - nc) > 1e-6) it.cost = nc;
        });
      });
    } catch (e) { console.error('trade reconcile', e); }
  }
  E.beforePersist = reconcile;

  // ------------------------------------------------------------------ the Convert screen
  const partyNames = dir => {
    const c = C(); const names = dir === 'p2s' ? c.customers.map(x => x.name) : c.suppliers.map(x => x.name);
    return [...new Set(names.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  };
  const defaultRate = (it, dir) => {
    const p = C().products.find(x => x.id === it.productId) || {};
    if (dir === 'p2s') return Number(p.price) > 0 ? Number(p.price) : (Number(it.price) || 0);
    return Number(p.cost) > 0 ? Number(p.cost) : 0;
  };
  function openDialog(srcId, dir) {
    const src = docById(srcId); if (!src) return;
    if (!canConvert(src)) return toast('This document cannot be converted');
    const rem = remaining(src);
    if (!rem.length) return toast('Everything on ' + src.number + ' is already converted');
    const purSrc = dir === 'p2s';
    const fixedLbl = purSrc ? 'Bought at' : 'Sold at', rateLbl = purSrc ? 'Sell at' : 'Buy at';
    const lines = rem.map(({ it, left }, i) => {
      const fixed = Number(it.price) || 0, rate = defaultRate(it, dir);
      return `<div class="trc-l" data-k="${h(KEY(it))}" data-fixed="${fixed}"><div class="trc-n"><b>${h(it.name)}</b><small>${r3(left)} ${h(it.unit || '')} left to convert</small></div>
        <div class="trc-g"><label>Qty<input type="number" inputmode="decimal" class="form-input trq" data-in="tr-calc" min="0" max="${left}" step="any" value="${left}"></label>
        <label>${fixedLbl}<input class="form-input" value="${m(fixed)}" readonly tabindex="-1"></label>
        <label>${rateLbl}<input type="number" inputmode="decimal" class="form-input trr" data-in="tr-calc" min="0" step="any" value="${rate || ''}" placeholder="0"></label></div>
        <div class="trc-p" data-p></div></div>`;
    }).join('');
    const who = purSrc ? 'Customer (who buys it)' : 'Supplier (who you buy it from)';
    H().modal(purSrc ? 'Convert ' + h(src.number) + ' to Sale' : 'Convert ' + h(src.number) + ' to Purchase', `<div class="modal-body trc" data-src="${h(src.id)}" data-dir="${dir}">
      <div class="text-sm text-secondary" style="margin-bottom:10px">${purSrc ? 'The goods you bought on this purchase are sold on. A new sale is made, stock is taken out again (so stock levels out), and the profit is the sale rate minus the rate you bought at.' : 'The goods on this sale are bought in from a supplier. A new purchase is made, stock is put back in (so stock levels out), and the profit is the rate you sold at minus the rate you buy at.'}</div>
      <div class="form-group"><label class="form-label">${who}${purSrc ? '' : ' *'}</label><input class="form-input" id="trParty" list="trPL" maxlength="80" placeholder="${purSrc ? 'Walk-in Customer' : 'Supplier name'}" autocomplete="off"><datalist id="trPL">${partyNames(dir).map(n => `<option value="${h(n)}">`).join('')}</datalist></div>
      <div class="form-group"><label class="form-label">Date</label><input type="date" class="form-input" id="trDate" value="${C().localDay()}"></div>
      ${lines}
      <div class="trc-t" id="trTot"></div>
      <button class="btn btn-primary btn-block" id="trGo" data-action="tr-go" data-id="${h(src.id)}" data-dir="${dir}">${purSrc ? 'Make the Sale' : 'Make the Purchase'}</button></div>`);
    setTimeout(calc, 30);
  }
  A['tr-conv-sale'] = t => openDialog(t.dataset.id, 'p2s');
  A['tr-conv-pur'] = t => openDialog(t.dataset.id, 's2p');

  function readLines(root) {
    const dir = root.dataset.dir, out = [];
    root.querySelectorAll('.trc-l').forEach(row => {
      const q = Number(row.querySelector('.trq').value) || 0, rate = Number(row.querySelector('.trr').value) || 0, fixed = Number(row.dataset.fixed) || 0;
      out.push({ k: row.dataset.k, q, rate, fixed, el: row, sale: dir === 'p2s' ? rate : fixed, cost: dir === 'p2s' ? fixed : rate });
    });
    return out;
  }
  function calc() {
    const root = document.querySelector('.trc'); if (!root) return;
    let sale = 0, cost = 0, n = 0;
    readLines(root).forEach(l => {
      const p = r2(l.q * (l.sale - l.cost)); const e = l.el.querySelector('[data-p]');
      if (e) { e.className = 'trc-p ' + (l.q > 0 ? (p < 0 ? 'neg' : 'pos') : ''); e.textContent = l.q > 0 ? (p < 0 ? 'Loss ' : 'Profit ') + cur() + ' ' + m(Math.abs(p)) : ''; }
      if (l.q > 0) { sale += l.q * l.sale; cost += l.q * l.cost; n++; }
    });
    const t = document.getElementById('trTot'), pr = r2(sale - cost);
    if (t) t.innerHTML = n ? `<div><span>Sale</span><b>${cur()} ${m(r2(sale))}</b></div><div><span>Cost</span><b>${cur()} ${m(r2(cost))}</b></div><div class="${pr < 0 ? 'neg' : 'pos'}"><span>${pr < 0 ? 'Loss' : 'Profit'}</span><b>${cur()} ${m(Math.abs(pr))}</b></div>` : '';
  }
  E.inputs['tr-calc'] = () => calc();

  // ------------------------------------------------------------------ make the opposite document
  A['tr-go'] = async t => {
    const root = document.querySelector('.trc'), src = docById(t.dataset.id), dir = t.dataset.dir; if (!root || !src) return;
    const c = C(), rem = remaining(src), remBy = {}; rem.forEach(x => { remBy[KEY(x.it)] = x; });
    const L = readLines(root).filter(l => l.q > 0);
    if (!L.length) return toast('Enter a quantity to convert');
    for (const l of L) { const r = remBy[l.k]; if (!r || l.q > r.left + 1e-6) return toast('Quantity is more than what is left on ' + src.number); if (!(l.rate >= 0)) return toast('Enter a valid rate'); }
    const partyIn = String((document.getElementById('trParty') || {}).value || '').trim(), pick = (document.getElementById('trDate') || {}).value;
    const nowIso = new Date().toISOString(), dateIso = (pick && pick !== c.localDay()) ? new Date(pick + 'T12:00:00').toISOString() : nowIso;
    const lineOf = l => remBy[l.k].it;
    const fromKind = isPurchase(src) ? 'pur' : 'inv', fromParty = isPurchase(src) ? (src.supplierName || '') : (src.customerName || '');
    const tid = c.uid();
    const mk = { subtotal: 0, discount: 0, discType: 'amt', discValue: 0, taxName: 'Tax', taxRate: 0, taxType: 'pct', tax: 0, inclTax: false, charges: 0, roundOff: 0, paymentMode: '' };
    const trade = { id: tid, dir, fromId: src.id, fromNo: src.number, fromKind, fromParty, at: nowIso, lines: L.map(l => ({ k: l.k, sale: r2(l.sale) })) };
    let created;
    if (dir === 'p2s') {
      const num = c.nextInvoiceNumber();
      const items = L.map(l => { const it = lineOf(l); return { productId: it.productId, name: it.name, price: l.rate, cost: l.fixed, qty: l.q, unit: it.unit || undefined, desc: it.desc || undefined }; });
      items.forEach(it => {
        const p = c.products.find(x => x.id === it.productId); if (!p) return;
        p.stock = Math.round((p.stock - it.qty) * 1000) / 1000; p.updatedAt = nowIso;
        try { E.onStock && E.onStock(p, -it.qty, 'sale'); } catch (e) {}
        c.stockMovements.unshift({ id: c.uid(), productId: it.productId, productName: it.name, type: 'out', qty: it.qty, date: nowIso, note: 'Invoice ' + num });
      });
      let cid = null, cname = 'Walk-in Customer', cphone = '';
      if (partyIn) { const cu = c.findOrCreateCustomer(partyIn, ''); if (cu) { cid = cu.id; cname = cu.name; cphone = cu.phone || ''; } else cname = partyIn; }
      const total = r2(items.reduce((s, it) => s + it.price * it.qty, 0));
      const meta = Object.assign({}, mk, { subtotal: total, trade });
      try { E.stamp && E.stamp(meta); } catch (e) {}
      created = { id: c.uid(), number: num, docType: 'sale', customerId: cid, customerName: cname, customerPhone: cphone, items, total, paymentStatus: 'unpaid', paidAmount: 0, meta, date: dateIso, companyId: c.activeCoId() };
      c.invoices.unshift(created);
    } else {
      if (!partyIn) return toast('Enter the supplier you buy it from');
      let sp = c.suppliers.find(x => String(x.name || '').toLowerCase() === partyIn.toLowerCase());
      if (!sp) { if (typeof c.enforceLimit === 'function' && !c.enforceLimit('suppliers', c.suppliers.length)) return; sp = { id: c.uid(), name: partyIn, phone: '', notes: '' }; c.suppliers.push(sp); }
      const num = c.nextPurNumber();
      const items = L.map(l => { const it = lineOf(l); return { productId: it.productId, name: it.name, price: l.rate, qty: l.q, unit: it.unit || undefined, desc: it.desc || undefined }; });
      items.forEach(it => {
        const p = c.products.find(x => x.id === it.productId); if (!p) return;
        p.stock = Math.round((p.stock + it.qty) * 1000) / 1000; if (it.price > 0) p.cost = it.price; p.updatedAt = nowIso;
        try { E.onStock && E.onStock(p, it.qty, 'purchase'); } catch (e) {}
        c.stockMovements.unshift({ id: c.uid(), productId: it.productId, productName: it.name, type: 'in', qty: it.qty, date: nowIso, note: 'Purchase ' + num });
      });
      const total = r2(items.reduce((s, it) => s + it.price * it.qty, 0));
      const meta = Object.assign({}, mk, { subtotal: total, trade });
      try { E.stamp && E.stamp(meta); } catch (e) {}
      created = { id: c.uid(), number: num, supplierId: sp.id, supplierName: sp.name, supplierPhone: sp.phone || '', items, total, paymentStatus: 'unpaid', paidAmount: 0, meta, date: dateIso };
      c.purchases.unshift(created);
    }
    try { E.audit && E.audit('convert', (dir === 'p2s' ? 'Purchase ' : 'Sale ') + src.number + ' → ' + created.number); } catch (e) {}
    memo.at = 0;
    c.persist();        // reconcile() runs inside persist and sets the sale's cost for a sale -> purchase trade
    const rec = record(created);
    try { c.closeModal(); } catch (e) {}
    toast('Converted · ' + (rec && rec.profit < 0 ? 'Loss ' : 'Profit ') + cur() + ' ' + m(Math.abs(rec ? rec.profit : 0)) + '. Stock stays level.', 4200);
    setTimeout(() => A['tr-open']({ dataset: { id: created.id } }), 250);
  };

  // ------------------------------------------------------------------ the "Converted" reports' shared list helpers
  E.tradeSummary = function (f, t) {
    const rs = E.tradeRecords().filter(r => (!f || r.day >= f) && (!t || r.day <= t));
    return { n: rs.length, sale: r2(rs.reduce((s, r) => s + r.sale, 0)), cost: r2(rs.reduce((s, r) => s + r.cost, 0)), profit: r2(rs.reduce((s, r) => s + r.profit, 0)) };
  };

  // ------------------------------------------------------------------ style
  const st = document.createElement('style');
  st.textContent = '.tr-stamp{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:8px 0 2px;padding:9px 12px;border-radius:10px;background:#EEF3FF;color:#274BB5;font-size:13px}' +
    '.tr-stamp b{font-weight:700}.tr-stamp .pos{margin-left:auto;color:#0E8F5C;font-weight:700}.tr-stamp .neg{margin-left:auto;color:#D02745;font-weight:700}.tr-left{background:#FFF7E6;color:#8A5A00}' +
    '.tr-lnk{color:#1D5FD8;text-decoration:underline;cursor:pointer;font-size:12px}' +
    '.trc-l{border:1px solid #E3E7F0;border-radius:12px;padding:10px 10px 8px;margin:10px 0;background:#fff}.trc-n b{display:block;font-size:14.5px}.trc-n small{color:#6B7287;font-size:11.5px}' +
    '.trc-g{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:8px}.trc-g label{font-size:11px;color:#6B7287;display:block}.trc-g .form-input{height:40px;padding:0 8px;font-size:14px;margin-top:3px}' +
    '.trc-p{font-size:12.5px;font-weight:700;margin-top:6px;min-height:16px}.trc-p.pos,.trc-t .pos b{color:#0E8F5C}.trc-p.neg,.trc-t .neg b{color:#D02745}' +
    '.trc-t{display:flex;gap:8px;margin:12px 0}.trc-t div{flex:1;background:#F4F6FB;border-radius:10px;padding:8px 10px;font-size:11px;color:#6B7287}.trc-t b{display:block;font-size:15px;color:#1F2433}';
  document.head.appendChild(st);
})();
