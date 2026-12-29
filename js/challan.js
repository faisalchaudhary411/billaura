/* Billaura Delivery Challan: a standalone "goods sent" document (not an invoice).
   Prices are optional on the printout. Stock and customer balance do NOT change until the challan is converted to an invoice.
   Challans live in settings.challans (syncs with the shop data). Printing helpers come from gatepass.js (E.slipTools). */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, H = () => E.helpers, A = E.actions;
  const h = s => C().escapeHtml(s), r2 = n => C().round2(n), S = () => C().settings, cur = () => S().currency || 'Rs';
  const toast = t => C().toast(t), m = n => C().money(n);
  const nextNo = () => { let mx = 1000; (arr() || []).forEach(g => { const m = String(g.number).match(/(\d+)\s*$/); if (m) mx = Math.max(mx, +m[1]); }); return Math.max(mx + 1, (S().dcCounter || 1001)); };
  const arr = () => (S().challans = Array.isArray(S().challans) ? S().challans : []);
  const val = id => { const e = document.getElementById(id); return e ? e.value : ''; };
  const TL = () => E.slipTools;
  let DC = null, F = 'open', Q = '';
  const find = id => arr().find(x => x.id === id);
  const defMaker = () => { const c = C(); return c.isStaff() ? c.staffName() : (S().gpMaker || S().ownerName || ''); };
  const blank = () => ({ customerName: '', customerPhone: '', customerAddress: '', maker: defMaker(), vehicle: '', note: '', showPrices: false, lines: [] });
  const total = d => r2(d.lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.price) || 0), 0));
  const fd = i => TL().fmtDate(i), ft = i => TL().fmtTime(i), qt = n => TL().qtyTxt(n);

  function slip(d) {
    const PPx = E.paper();
    if (PPx.th) {
      const s = S();
      return E.thermalHTML({ title: 'DELIVERY CHALLAN', number: d.number, date: d.date, who: [['To', d.customerName], ...(d.customerPhone ? [['Phone', d.customerPhone]] : []), ...(d.customerAddress ? [['Address', d.customerAddress]] : [])],
        lines: d.lines, price: d.showPrices, total: total(d), notes: [['Vehicle', d.vehicle], ['Note', d.note]], sigs: ['Prepared by: ' + (d.maker || ''), 'Driver:', 'Received by:'] });
    }
    return slipPaged(d);
  }
  function slipPaged(d) {
    const PP = E.paper(), s = S(), col = s.invoiceColor || '#2A5BD7', W = PP.w, Hh = PP.h, K = PP.w / 559, P = d.showPrices;
    const logo = s.logo ? `<img src="${h(s.logo)}" style="height:60px;max-width:120px;object-fit:contain" alt="">` : '';
    const addr = [s.address, s.city].filter(Boolean).join(', ');
    const rows = d.lines.map((l, i) => `<tr><td class="c">${i + 1}</td><td>${E.itemImg ? E.itemImg(l) : ''}${h(l.name)}</td><td class="q">${h(qt(l.qty))}${l.unit ? ' <small>' + h(l.unit) + '</small>' : ''}</td>${P ? `<td class="q">${h(m(l.price || 0))}</td><td class="q">${h(m((Number(l.qty) || 0) * (Number(l.price) || 0)))}</td>` : ''}</tr>`).join('');
    const pad = Math.max(0, Math.floor(7 - (794 - Hh / K) / 31) - d.lines.length), cols = P ? 5 : 3;
    const empty = Array.from({ length: pad }, () => `<tr class="e">${'<td>&nbsp;</td>'.repeat(cols)}</tr>`).join('');
    const totQty = r2(d.lines.reduce((a, l) => a + (Number(l.qty) || 0), 0));
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Delivery Challan ${h(d.number)}</title><style>
*{box-sizing:border-box}html,body{margin:0;background:#fff}body{width:${W}px;min-height:${Hh}px;padding:0;font-family:'Segoe UI',Roboto,Arial,'Noto Naskh Arabic',sans-serif;color:#111;font-size:13.5px}
@page{size:${PP.page};margin:0}.pg{zoom:${K};width:559px;padding:18px}.box{border:2px solid ${col};border-radius:10px;padding:16px 16px 12px;min-height:${Hh / K - 36}px;display:flex;flex-direction:column}
.hd{display:flex;align-items:center;gap:12px;border-bottom:3px solid ${col};padding-bottom:10px}.hd .n{font-size:21px;font-weight:800;line-height:1.15}.hd .sm{font-size:11.5px;color:#555;margin-top:2px}
.ttl{margin:12px 0 4px;font-size:25px;font-weight:800;color:${col};letter-spacing:.04em}
.meta{display:flex;justify-content:space-between;border:1px solid #d6dbe6;border-radius:8px;padding:8px 12px;margin:8px 0;background:${col}0d}.meta div{font-size:12px;color:#555}.meta b{display:block;font-size:14.5px;color:#111}
.to{border-bottom:1.5px solid #222;padding:2px 0 6px;margin:6px 0 10px}.to .l{font-size:11px;color:#666;text-transform:uppercase;letter-spacing:.05em}.to b{font-size:16px}.to div{font-size:12.5px;color:#444}
table{width:100%;border-collapse:collapse}th{background:${col};color:#fff;text-align:left;padding:7px 8px;font-size:12.5px}th.c,td.c{width:32px;text-align:center}th.q,td.q{text-align:right;white-space:nowrap}
td{padding:7px 8px;border-bottom:1px solid #cfd5e0;font-size:14px;vertical-align:top}tr.e td{height:30px}td.q{font-weight:600}td small{font-weight:400;color:#555}
.tot{display:flex;justify-content:space-between;padding:8px 8px 0;font-weight:700}.note{margin-top:10px;border:1px dashed #9aa3b5;border-radius:8px;padding:7px 10px;font-size:13px}.note i{font-style:normal;color:#666;font-size:11px;display:block}
.fill{flex:1}.sig{display:flex;gap:14px;margin-top:26px}.sig div{flex:1;border-top:1.5px solid #222;text-align:center;font-size:11.5px;padding-top:4px;color:#444}.sig b{display:block;color:#111;font-size:13px;min-height:16px}
.ft{margin-top:12px;text-align:center;font-size:11px;color:#666;border-top:1px solid #d6dbe6;padding-top:6px}.nt{text-align:center;font-size:11px;color:#555;margin-top:6px}
</style></head><body><div class="pg"><div class="box">
<div class="hd">${logo}<div><div class="n">${h(s.businessName || 'My Business')}</div>${s.businessDesc ? `<div class="sm">${h(String(s.businessDesc).slice(0, 70))}</div>` : ''}${s.phone ? `<div class="sm">${h(s.phone)}</div>` : ''}</div></div>
<div class="ttl">DELIVERY CHALLAN</div>
<div class="meta"><div>No.<b>${h(d.number)}</b></div><div>Date<b>${h(fd(d.date))}</b></div><div>Time<b>${h(ft(d.date))}</b></div></div>
<div class="to"><span class="l">Deliver to</span><br><b>${h(d.customerName || '—')}</b>${d.customerPhone ? `<div>${h(d.customerPhone)}</div>` : ''}${d.customerAddress ? `<div>${h(d.customerAddress)}</div>` : ''}</div>
<table><thead><tr><th class="c">#</th><th>Item</th><th class="q">Qty</th>${P ? '<th class="q">Rate</th><th class="q">Amount</th>' : ''}</tr></thead><tbody>${rows}${empty}</tbody></table>
<div class="tot"><span>${d.lines.length} item${d.lines.length === 1 ? '' : 's'} · Qty ${h(qt(totQty))}</span>${P ? `<span>Total: ${h(cur())} ${h(m(total(d)))}</span>` : '<span></span>'}</div>
${d.vehicle ? `<div class="note"><i>Vehicle / driver</i>${h(d.vehicle)}</div>` : ''}${d.note ? `<div class="note"><i>Note</i>${h(d.note)}</div>` : ''}
<div class="fill"></div>
<div class="sig"><div><b>${h(d.maker || '')}</b>Prepared by</div><div><b>&nbsp;</b>Driver</div><div><b>&nbsp;</b>Received by (sign &amp; stamp)</div></div>
<div class="nt">Goods received in good condition. This is not a tax invoice.</div>
${addr ? `<div class="ft">${h(addr)}</div>` : ''}
</div></div></body></html>`;
    return { html, W, H: Hh, mm: PP.mm };
  }
  const text = d => `*DELIVERY CHALLAN ${d.number}*\n${S().businessName || ''}\n${fd(d.date)} ${ft(d.date)}\nTo: ${d.customerName || '-'}${d.customerAddress ? '\n' + d.customerAddress : ''}\n\n` + d.lines.map((l, i) => `${i + 1}. ${l.name} × ${qt(l.qty)}${l.unit ? ' ' + l.unit : ''}${d.showPrices ? ' @ ' + m(l.price || 0) : ''}`).join('\n') + (d.showPrices ? `\n\nTotal: ${cur()} ${m(total(d))}` : '') + (d.vehicle ? `\nVehicle: ${d.vehicle}` : '') + (d.note ? `\nNote: ${d.note}` : '');

  // ---------- list ----------
  E.views['dc-list'] = {
    title: 'Delivery Challan', perm: 'sales',
    right: () => `<button class="icon-btn" data-action="dc-new" aria-label="New challan">${C().ico('plus') || '+'}</button>`,
    html() {
      const q = Q.trim().toLowerCase();
      const all = arr(), nOpen = all.filter(d => d.status !== 'invoiced').length;
      const list = all.filter(d => (F === 'all' || (F === 'open') === (d.status !== 'invoiced')) && (!q || (d.customerName || '').toLowerCase().includes(q) || (d.number || '').toLowerCase().includes(q)));
      return `<div class="fade-in" style="padding:12px 16px 40px"><div class="chip-row">${[['open', 'Open (' + nOpen + ')'], ['invoiced', 'Invoiced'], ['all', 'All']].map(x => `<button class="cat-chip${F === x[0] ? ' active' : ''}" data-action="dc-f" data-v="${x[0]}">${x[1]}</button>`).join('')}</div>
        <input class="search-input" id="dcQ" data-in="dc-q" type="search" placeholder="Search customer or number…" value="${h(Q)}" autocomplete="off" style="margin-top:8px">
        <button class="btn btn-primary btn-block" style="margin:10px 0" data-action="dc-new">+ New Delivery Challan</button>
        ${list.length ? list.map(d => `<div class="list-row" data-action="dc-open" data-id="${d.id}"><div class="list-row-left"><div><div class="list-row-label">${h(d.number)} · ${h(d.customerName || 'No customer')}</div><div class="text-sm text-secondary">${h(fd(d.date))} · ${d.lines.length} item${d.lines.length === 1 ? '' : 's'}${d.showPrices ? ' · ' + h(cur()) + ' ' + h(m(total(d))) : ''}</div>${d.status === 'invoiced' ? '' : `<button class="btn btn-primary btn-sm" style="margin-top:6px" data-action="dc-convert" data-id="${d.id}">Convert to Invoice</button>`}</div></div><span class="list-item-badge ${d.status === 'invoiced' ? 'badge-ok' : 'badge-low'}">${d.status === 'invoiced' ? 'Invoiced · ' + h(d.invoiceNo || '') : 'Open'}</span></div>`).join('') : '<div class="doc-empty" style="padding:24px">Nothing here yet. A challan goes with the goods when you deliver now and bill later.</div>'}</div>`;
    }
  };
  A['dc-f'] = t => { F = t.dataset.v; H().redraw(); };
  E.inputs['dc-q'] = el => { Q = el.value; const k = el.selectionStart; H().redraw(); const n = document.getElementById('dcQ'); if (n) { n.focus(); try { n.setSelectionRange(k, k); } catch (e) {} } };
  A['dc-new'] = () => { DC = blank(); H().go('dc-edit'); };

  // ---------- edit ----------
  const keep = () => { if (!DC) return; DC.customerName = val('dcCust'); DC.customerPhone = val('dcPh'); DC.customerAddress = val('dcAddr'); DC.maker = val('dcMaker'); DC.vehicle = val('dcVeh'); DC.note = val('dcNote'); const p = document.getElementById('dcPrices'); if (p) DC.showPrices = p.checked; };
  const tot = () => { const t = document.getElementById('dcTot'); if (t) t.textContent = DC.showPrices ? cur() + ' ' + m(total(DC)) : DC.lines.length + ' items'; };
  const PK = E.itemPicker({ p: 'dc', doc: () => DC, keep: () => keep(), priceOn: () => !!DC.showPrices, change: tot });
  E.views['dc-edit'] = {
    title: () => DC && DC.id ? 'Edit ' + DC.number : 'New Delivery Challan', perm: 'sales',
    html() {
      if (!DC) DC = blank();
      const info = DC.id ? `${DC.number} · ${fd(DC.date)} ${ft(DC.date)}` : `${'DC-' + nextNo()} · date &amp; time added automatically`;
      return `<div class="fade-in" style="padding:12px 16px 100px">
        <div class="doc-card"><div class="text-sm text-secondary">From: <b>${h(S().businessName || 'My Business')}</b> · ${info}</div></div>
        <div class="doc-card"><label class="form-label">Customer</label><input class="form-input" id="dcCust" list="dcCustL" value="${h(DC.customerName)}" placeholder="Customer name" data-in="dc-cust" autocomplete="off"><datalist id="dcCustL">${C().customers.slice(0, 400).map(x => `<option value="${h(x.name)}">`).join('')}</datalist>
          <div class="form-group" style="margin-top:10px"><label class="form-label">Phone (optional)</label><input class="form-input" id="dcPh" type="tel" inputmode="tel" value="${h(DC.customerPhone)}"></div>
          <div class="form-group" style="margin-top:10px"><label class="form-label">Made by</label><input class="form-input" id="dcMaker" value="${h(DC.maker)}" maxlength="40"></div>
          <input class="form-input" id="dcAddr" placeholder="Delivery address (optional)" value="${h(DC.customerAddress)}" maxlength="140" style="margin-top:4px"></div>
        <div class="doc-card"><div class="doc-label">Items</div><label style="display:flex;gap:8px;align-items:center;margin:0 0 10px;font-size:14px"><input type="checkbox" id="dcPrices" data-action="dc-prices" ${DC.showPrices ? 'checked' : ''}> Show prices on the challan</label>${PK.html()}</div>
        <div class="doc-card"><input class="form-input" id="dcVeh" placeholder="Vehicle / driver (optional)" value="${h(DC.vehicle)}" maxlength="60"><input class="form-input" id="dcNote" style="margin-top:8px" placeholder="Note (optional)" value="${h(DC.note)}" maxlength="140"></div>
        <button type="button" class="btn btn-outline btn-block" style="margin:0 0 10px" data-action="dc-save" data-then="invoice">Save &amp; make invoice</button>
        <div class="pos-cart"><div class="pos-cart-info"><span>${'Total'}</span><strong id="dcTot">${DC.showPrices ? cur() + ' ' + m(total(DC)) : DC.lines.length + ' items'}</strong></div><button class="btn btn-primary" data-action="dc-save">Save challan</button></div></div>`;
    }
  };
  A['dc-prices'] = t => { keep(); DC.showPrices = t.checked; PK.redraw(); };
  E.inputs['dc-cust'] = el => { const c = C().customers.find(x => (x.name || '').toLowerCase() === el.value.trim().toLowerCase()); if (c) { const ph = document.getElementById('dcPh'), ad = document.getElementById('dcAddr'); if (ph && !ph.value) ph.value = c.phone || ''; if (ad && !ad.value) ad.value = c.address || ''; } };
  A['dc-save'] = t => {
    const thenInv = !!(t && t.dataset && t.dataset.then === 'invoice');
    keep(); DC.lines = DC.lines.filter(l => (Number(l.qty) || 0) > 0);
    if (!DC.lines.length) return toast('Add at least one item');
    if (!DC.customerName.trim()) return toast('Enter the customer name');
    DC.customerName = DC.customerName.trim(); DC.maker = (DC.maker || '').trim(); if (!C().isStaff() && DC.maker) S().gpMaker = DC.maker;
    if (DC.id) { const i = arr().findIndex(x => x.id === DC.id); if (i >= 0) arr()[i] = DC; }
    else { DC.id = C().uid(); { const n = nextNo(); DC.number = 'DC-' + n; S().dcCounter = n + 1; } DC.date = new Date().toISOString(); DC.status = 'open'; arr().unshift(DC); }
    const saved = DC; DC = null; try { E.audit && E.audit('challan', 'Delivery challan ' + saved.number + ' for ' + saved.customerName); } catch (e) {}
    C().persist(); toast('Saved ' + saved.number); if (thenInv) { A['dc-convert']({ dataset: { id: saved.id } }); return; } C().setView('dc-list', { replace: true }); setTimeout(() => A['dc-open']({ dataset: { id: saved.id } }), 250);
  };

  // ---------- open / print / convert ----------
  A['dc-open'] = t => {
    const d = find(t.dataset.id); if (!d) return; const open = d.status !== 'invoiced';
    H().modal(h(d.number), `<div class="modal-body"><div class="text-sm text-secondary">${h(d.customerName)} · ${h(fd(d.date))} ${h(ft(d.date))} · <span class="list-item-badge ${open ? 'badge-low' : 'badge-ok'}">${open ? 'Open' : 'Invoiced ' + h(d.invoiceNo || '')}</span></div>
      <div class="doc-card" style="margin:10px 0">${d.lines.map(l => `<div class="tot-row"><span>${h(l.name)} × ${h(qt(l.qty))}</span>${d.showPrices ? `<b>${h(m((Number(l.qty) || 0) * (Number(l.price) || 0)))}</b>` : ''}</div>`).join('')}${d.showPrices ? `<div class="tot-row"><span><b>Total</b></span><b>${h(cur())} ${h(m(total(d)))}</b></div>` : ''}</div>
      ${open ? `<button class="btn btn-primary btn-block" style="margin-bottom:8px" data-action="dc-convert" data-id="${d.id}">Convert to Invoice</button>` : ''}
      ${E.paperChips()}
      <button class="btn btn-secondary btn-block" style="margin-bottom:8px" data-action="dc-preview" data-id="${d.id}">Preview</button>
      <div class="form-row"><button class="btn btn-outline" data-action="dc-print" data-id="${d.id}">Print</button><button class="btn btn-outline" data-action="dc-pdf" data-id="${d.id}">PDF</button></div>
      <div class="form-row" style="margin-top:8px"><button class="btn btn-outline" data-action="dc-img" data-id="${d.id}">Image</button><button class="btn btn-outline" data-action="dc-wa" data-id="${d.id}">WhatsApp</button></div>
      <div class="form-row" style="margin-top:8px">${open ? `<button class="btn btn-secondary" data-action="dc-edit-go" data-id="${d.id}">Edit</button>` : ''}<button class="btn btn-secondary" data-action="dc-del" data-id="${d.id}"><span style="color:#EF1A3C">Delete</span></button></div></div>`);
  };
  A['dc-preview'] = t => { const d = find(t.dataset.id); if (!d || !E.previewDoc) return; E.previewDoc({ title: 'Delivery Challan ' + d.number, build: () => slip(d), print: () => A['dc-print']({ dataset: { id: d.id } }), share: () => A['dc-pdf']({ dataset: { id: d.id } }) }); };
  A['dc-print'] = t => { const d = find(t.dataset.id); if (d) TL().print(slip(d).html).catch(() => toast('Print failed')); };
  A['dc-pdf'] = async t => { const d = find(t.dataset.id); if (!d) return; toast('Making PDF…'); try { await TL().pdf(slip(d), 'Challan-' + d.number); toast('PDF downloaded'); } catch (e) { console.error(e); toast('PDF failed – try Print'); } };
  A['dc-img'] = async t => { const d = find(t.dataset.id); if (!d) return; toast('Making image…'); try { await TL().image(slip(d), 'Challan-' + d.number); } catch (e) { console.error(e); toast('Image failed – try PDF'); } };
  A['dc-wa'] = t => { const d = find(t.dataset.id); if (!d) return; if (d.customerPhone) C().sendWhatsApp(d.customerPhone, text(d)); else H().shareAny(text(d)); };
  A['dc-edit-go'] = t => { const d = find(t.dataset.id); if (!d) return; DC = JSON.parse(JSON.stringify(d)); C().closeModal(); H().go('dc-edit'); };
  A['dc-del'] = async t => { const d = find(t.dataset.id); if (!d) return; if (!(await C().askConfirm('Delete ' + d.number + '?'))) return; S().challans = arr().filter(x => x.id !== d.id); C().persist(); C().closeModal(); H().redraw(); };
  A['dc-convert'] = t => {
    const d = find(t.dataset.id); if (!d) return;
    const cust = C().customers.find(x => (x.name || '').toLowerCase() === (d.customerName || '').toLowerCase());
    const from = { id: 'dc:' + d.id, challanId: d.id, number: d.number, customerId: cust ? cust.id : null, customerName: d.customerName, customerPhone: d.customerPhone || (cust && cust.phone) || '', meta: {},
      items: d.lines.map(l => { const p = C().products.find(x => x.id === l.productId); return { productId: l.productId || null, name: l.name, qty: l.qty, price: Number(l.price) || (p ? Number(p.price) : 0) || 0, cost: p ? p.cost : 0 }; }) };
    C().closeModal(); C().setDocCtx({ type: 'sale', from }); C().setView('create-invoice');
    const nc = d.lines.filter(l => !l.productId && !(Number(l.price) > 0)).length;
    if (nc) setTimeout(() => toast(nc + ' item(s) not in your list have no rate – enter them before saving', 4500), 600);
  };
  // Sale order / quotation -> delivery challan
  A['dc-from-doc'] = t => {
    const inv = C().invoices.find(x => x.id === t.dataset.id); if (!inv) return;
    DC = blank(); DC.customerName = inv.customerName && inv.customerName !== 'Walk-in Customer' ? inv.customerName : ''; DC.customerPhone = inv.customerPhone || ''; DC.sourceNo = inv.number;
    DC.lines = (inv.items || []).filter(it => (Number(it.qty) || 0) > 0).map(it => { const p = C().products.find(x => x.id === it.productId); return { productId: it.productId, name: it.name, qty: it.qty, unit: (p && p.unit) || it.unit || '', price: Number(it.price) || 0 }; });
    C().closeModal(); H().go('dc-edit');
  };
  E.onChallanInvoiced = (id, inv) => { const d = find(id); if (!d) return; d.status = 'invoiced'; d.invoiceNo = inv.number; d.invoiceId = inv.id; C().persist(); };
})();
