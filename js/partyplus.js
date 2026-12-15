/* Billaura party tools: special (party-wise) item prices, credit limit helpers, and the staff sales report.
   Data: customer.prices = { [productId]: price }, customer.creditLimit = number (blank = no limit), invoice.meta.by = staff name. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, H = () => E.helpers, A = E.actions;
  const h = s => C().escapeHtml(s), r2 = n => C().round2(n), m = n => C().money(n), S = () => C().settings, cur = () => S().currency || 'Rs';
  const toast = t => C().toast(t);
  const cust = id => C().customers.find(x => x.id === id);

  // ---------- special prices ----------
  let CU = null;
  const prices = () => (CU.prices = CU.prices || {});
  const rowsHTML = () => {
    const ids = Object.keys(prices()).filter(id => C().products.some(p => p.id === id));
    return ids.length ? ids.map(id => { const p = C().products.find(x => x.id === id); return `<div class="ip-line"><div class="ip-nm">${h(p.name)}</div><div class="ip-ctl"><span class="text-sm text-secondary">Normal ${h(m(p.price))}</span><label class="ip-f">Special<input type="number" min="0" step="any" inputmode="decimal" value="${h(prices()[id])}" data-in="pp-val" data-id="${id}"></label><button type="button" class="ip-x" data-action="pp-rm" data-id="${id}" aria-label="Remove">✕</button></div></div>`; }).join('')
      : '<div class="ip-empty">No special prices yet. Search an item below to give this party their own rate.</div>';
  };
  const redraw = () => { const a = document.getElementById('ppLines'); if (a) a.innerHTML = rowsHTML(); };
  A['pp-open'] = t => {
    CU = cust(t.dataset.id); if (!CU) return;
    H().modal('Special prices · ' + h(CU.name), `<div class="modal-body"><div class="text-sm text-secondary" style="margin-bottom:8px">These rates fill in automatically whenever you bill <b>${h(CU.name)}</b>. You can still change them on a bill.</div>
      <div id="ppLines">${rowsHTML()}</div>
      <div class="doc-label" style="margin-top:12px">Add an item</div><input class="form-input" id="ppQ" data-in="pp-q" type="search" placeholder="Search item…" autocomplete="off"><div id="ppRes"></div>
      <button class="btn btn-primary btn-block" style="margin-top:12px" data-action="pp-done">Done</button></div>`);
  };
  E.inputs['pp-q'] = el => {
    const q = el.value.trim().toLowerCase(), r = document.getElementById('ppRes'); if (!r) return;
    r.innerHTML = `<div class="ip-res">${C().products.filter(p => p.name.toLowerCase().includes(q) || (p.barcode || '').toLowerCase() === q).slice(0, E.pickLim(el)).map(p => `<div class="ip-hit" data-action="pp-add" data-id="${p.id}"><div><b>${h(p.name)}</b><small>Normal price ${h(m(p.price))}</small></div><span>＋</span></div>`).join('') || '<div class="ip-hit"><div><small>No matching item</small></div></div>'}</div>`;
  };
  A['pp-add'] = t => { const p = C().products.find(x => x.id === t.dataset.id); if (!p || !CU) return; if (prices()[p.id] == null) prices()[p.id] = Number(p.price) || 0; C().persist(); const q = document.getElementById('ppQ'); if (q) q.value = ''; const r = document.getElementById('ppRes'); if (r) r.innerHTML = ''; redraw(); };
  E.inputs['pp-val'] = el => { if (!CU) return; const v = parseFloat(el.value); prices()[el.dataset.id] = isFinite(v) && v >= 0 ? v : 0; C().persist(); };
  A['pp-rm'] = t => { if (!CU) return; delete prices()[t.dataset.id]; C().persist(); redraw(); };
  A['pp-done'] = () => { const c = CU; CU = null; C().closeModal(); if (c) setTimeout(() => C().openCustomerDetail && C().openCustomerDetail(c), 200); };

  E.partyPrice = (customerId, productId) => { const c = customerId ? cust(customerId) : null; const v = c && c.prices ? c.prices[productId] : null; return v != null && v !== '' && isFinite(v) && Number(v) > 0 ? Number(v) : null; };
  E.partyPriceByName = (name, productId) => { const n = String(name || '').trim().toLowerCase(); if (!n) return null; const c = C().customers.find(x => (x.name || '').toLowerCase() === n); return c ? E.partyPrice(c.id, productId) : null; };

  // ---------- credit limit ----------
  // newDue = the unpaid part of the bill being saved. Returns true when the sale may go ahead.
  E.creditCheck = async (c, newDue) => {
    if (!c || !(Number(c.creditLimit) > 0) || !(newDue > 0.001)) return true;
    const bal = C().customerBalance(c.id, c.name, c.phone), after = r2(bal.due + newDue), lim = Number(c.creditLimit);
    if (after <= lim + 0.001) return true;
    const msg = `${c.name} has a credit limit of ${cur()} ${m(lim)}.\nCurrent due: ${cur()} ${m(bal.due)}\nThis bill adds: ${cur()} ${m(newDue)}\nNew total due: ${cur()} ${m(after)}`;
    if (C().isStaff()) { toast('Credit limit exceeded – ask the owner (' + c.name + ': limit ' + m(lim) + ', would owe ' + m(after) + ')', 5000); return false; }
    return !!(await C().askConfirm(msg + '\n\nSell on credit anyway?', { title: 'Credit limit exceeded' }));
  };
  E.creditInfo = c => { const lim = Number(c && c.creditLimit) || 0; if (!lim) return ''; const bal = C().customerBalance(c.id, c.name, c.phone); return `<div class="text-sm" style="margin:-6px 0 10px;color:${bal.due > lim ? 'var(--danger)' : 'var(--text-muted)'}">Credit limit ${cur()} ${m(lim)} · available ${cur()} ${m(Math.max(0, r2(lim - bal.due)))}${bal.due > lim ? ' · <b>over limit</b>' : ''}</div>`; };

  // ---------- staff sales report ----------
  let PER = 'today', SR = {};
  const PERIODS = [['today', 'Today'], ['yest', 'Yesterday'], ['week', '7 days'], ['month', 'This month'], ['all', 'All time']];
  const range = () => {
    const d = new Date(), t0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), day = 86400000;
    return { today: [t0, t0 + day], yest: [t0 - day, t0], week: [t0 - 6 * day, t0 + day], month: [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), t0 + day], all: [0, 9e15] }[PER];
  };
  function compute() {
    const [a, b] = range(), out = {};
    C().invoices.forEach(i => {
      const dt = (i.docType || 'sale'); if (dt !== 'sale' && dt !== 'return') return;
      const t = new Date(i.date).getTime(); if (!(t >= a && t < b)) return;
      const who = (i.meta && i.meta.by) || 'Owner';
      const o = out[who] || (out[who] = { who, bills: 0, sales: 0, paid: 0, rets: 0, retN: 0, disc: 0, list: [] });
      if (dt === 'sale') { o.bills++; o.sales += i.total || 0; o.paid += Math.min(i.paidAmount || 0, i.total || 0); o.disc += (i.meta && i.meta.discount) || 0; }
      else { o.retN++; o.rets += i.total || 0; }
      o.list.push(i);
    });
    return Object.values(out).map(o => Object.assign(o, { sales: r2(o.sales), paid: r2(o.paid), rets: r2(o.rets), disc: r2(o.disc), net: r2(o.sales - o.rets), credit: r2(o.sales - o.paid) })).sort((x, y) => y.net - x.net);
  }
  const label = () => (PERIODS.find(p => p[0] === PER) || [])[1];
  E.views['staff-report'] = {
    title: 'Staff Sales Report', perm: 'reports',
    html() {
      const rows = compute(); SR = {}; rows.forEach(r => { SR[r.who] = r; });
      const tot = rows.reduce((a, r) => ({ bills: a.bills + r.bills, net: a.net + r.net, paid: a.paid + r.paid, rets: a.rets + r.rets }), { bills: 0, net: 0, paid: 0, rets: 0 });
      return `<div class="fade-in" style="padding:12px 16px 40px"><div class="chip-row">${PERIODS.map(p => `<button class="cat-chip${PER === p[0] ? ' active' : ''}" data-action="sr-per" data-v="${p[0]}">${p[1]}</button>`).join('')}</div>
        <div class="stats-grid" style="margin:12px 0"><div class="stat-card"><div class="stat-label">Net sales</div><div class="stat-value primary">${h(cur())} ${h(m(tot.net))}</div></div><div class="stat-card"><div class="stat-label">Bills</div><div class="stat-value">${tot.bills}</div></div></div>
        ${rows.length ? rows.map(r => `<div class="list-row" data-action="sr-open" data-who="${h(r.who)}"><div class="list-row-left"><div><div class="list-row-label">${h(r.who)}</div><div class="text-sm text-secondary">${r.bills} bill${r.bills === 1 ? '' : 's'} · collected ${h(m(r.paid))}${r.credit > 0 ? ' · on credit ' + h(m(r.credit)) : ''}${r.retN ? ' · returns ' + h(m(r.rets)) : ''}</div></div></div><b>${h(cur())} ${h(m(r.net))}</b></div>`).join('') : '<div class="doc-empty" style="padding:24px">No sales in this period.</div>'}
        ${rows.length ? '<button class="btn btn-outline btn-block" style="margin-top:12px" data-action="sr-share">Share summary</button>' : ''}
        <div class="text-sm text-secondary" style="margin-top:12px">Sales made by the owner (no staff login) are shown as “Owner”. Net = sales − returns.</div></div>`;
    }
  };
  A['sr-per'] = t => { PER = t.dataset.v; H().redraw(); };
  A['sr-open'] = t => {
    const r = SR[t.dataset.who]; if (!r) return;
    H().modal(h(r.who) + ' · ' + h(label()), `<div class="modal-body"><div class="stats-grid" style="margin-bottom:10px"><div class="stat-card"><div class="stat-label">Sales</div><div class="stat-value primary">${h(m(r.sales))}</div></div><div class="stat-card"><div class="stat-label">Collected</div><div class="stat-value">${h(m(r.paid))}</div></div></div>
      ${r.disc > 0 ? `<div class="text-sm text-secondary" style="margin-bottom:6px">Discounts given: ${h(m(r.disc))}</div>` : ''}
      <div class="list">${r.list.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 80).map(i => `<div class="list-item" data-action="view-invoice" data-id="${i.id}"><div class="list-item-body"><div class="list-item-title">${i.docType === 'return' ? 'Return ' : ''}${h(i.number)}</div><div class="list-item-sub">${h(new Date(i.date).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }))} · ${h(i.customerName || 'Walk-in')}</div></div><div class="list-item-right"><div class="list-item-price"${i.docType === 'return' ? ' style="color:var(--danger)"' : ''}>${i.docType === 'return' ? '−' : ''}${h(m(i.total))}</div></div></div>`).join('')}</div></div>`);
  };
  A['sr-share'] = () => {
    const rows = compute(); if (!rows.length) return;
    const t = `*${S().businessName || 'Sales'} – staff sales (${label()})*\n\n` + rows.map(r => `${r.who}: ${cur()} ${m(r.net)} · ${r.bills} bills · collected ${m(r.paid)}${r.credit > 0 ? ' · credit ' + m(r.credit) : ''}${r.retN ? ' · returns ' + m(r.rets) : ''}`).join('\n');
    (H().shareAny || (x => navigator.clipboard && navigator.clipboard.writeText(x)))(t);
  };
})();
