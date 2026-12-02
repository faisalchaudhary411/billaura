/* Billaura "Trending" look: hamburger + side drawer, Parties/Transactions/Items tabs, grouped "+" sheet and a full Party Details page.
   Active only while <html data-look="trending"> (Settings -> General -> Change Billaura Theme) and not in the simple/easy mode. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, A = E.actions;
  const h = s => C().escapeHtml(s), m = n => C().money(n), cur = () => C().settings.currency || 'Rs';
  const on = () => document.documentElement.dataset.look === 'trending' && !(E.simple && E.simple());
  const ico = n => C().ico(n) || '';
  const can = p => !p || C().can(p);
  const sync = () => document.documentElement.classList.toggle('tr-on', on());
  new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['data-look'] });

  let TAB = 'txn', Q = '';
  const ST = { dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>' };

  // ---------------- data helpers ----------------
  const belongs = (i, c) => (i.customerId && i.customerId === c.id) || (!i.customerId && (i.customerName || '').trim().toLowerCase() === (c.name || '').trim().toLowerCase());
  const supBal = s => { let due = 0; C().purchases.forEach(p => { if (p.supplierId === s.id || (!p.supplierId && (p.supplierName || '').toLowerCase() === (s.name || '').toLowerCase())) due += (p.total || 0) - (p.paidAmount || 0); }); return Math.max(0, C().round2(due)); };
  const txns = () => {
    const c = C(), l = c.invoices.map(i => ({ kind: i.docType === 'return' ? 'return' : (i.docType === 'estimate' ? 'estimate' : 'sale'), doc: i, date: i.date, name: i.customerName || 'Walk-in Customer', no: i.number, total: i.total || 0, paid: i.paidAmount || 0 }));
    c.purchases.forEach(p => l.push({ kind: 'purchase', doc: p, date: p.date, name: p.supplierName || 'Supplier', no: p.number, total: p.total || 0, paid: p.paidAmount || 0 }));
    return l.sort((a, b) => new Date(b.date) - new Date(a.date));
  };
  const dshort = d => { const x = new Date(d); return x.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) + ', ' + String(x.getFullYear()).slice(2); };
  const KIND = { sale: 'Sale', return: 'Sale Return', estimate: 'Estimate', purchase: 'Purchase' };

  function txnCard(t) {
    const bal = Math.max(0, t.total - t.paid), isInv = t.kind !== 'purchase';
    return `<div class="tr-card" data-action="${isInv ? 'view-invoice' : 'view-purchase'}" data-id="${h(t.doc.id)}">
      <div class="tr-card-top"><div class="tr-card-name">${h(t.name)}</div><div class="tr-card-no">#${h(String(t.no).replace(/^[A-Za-z]+-/, ''))}</div></div>
      <div class="tr-card-top"><span class="tr-kind tr-k-${t.kind}">${KIND[t.kind]}</span><span class="tr-card-date">${h(dshort(t.date))}</span></div>
      <div class="tr-card-bot"><div><div class="tr-lbl">Total</div><div class="tr-val">${cur()} ${m(t.total)}</div></div>
        <div><div class="tr-lbl">Balance</div><div class="tr-val">${t.kind === 'estimate' ? '—' : cur() + ' ' + m(bal)}</div></div>
        ${isInv ? `<div class="tr-acts"><button data-action="print-invoice" data-id="${h(t.doc.id)}" aria-label="Print">${ico('print')}</button><button data-action="share-txn" data-id="${h(t.doc.id)}" aria-label="Share">${ico('share')}</button><button data-action="txn-more" data-id="${h(t.doc.id)}" aria-label="More">${ST.dots}</button></div>` : ''}</div></div>`;
  }
  function listHTML() {
    const c = C(), q = Q.trim().toLowerCase();
    if (TAB === 'party') {
      const ps = [...c.customers.map(x => ({ x, t: 'c' })), ...c.suppliers.map(x => ({ x, t: 's' }))].filter(p => !q || p.x.name.toLowerCase().includes(q) || (p.x.phone || '').includes(q)).sort((a, b) => a.x.name.localeCompare(b.x.name));
      let get = 0, pay = 0;
      c.customers.forEach(x => { const b = c.customerBalance(x.id, x.name, x.phone); get += b.due || 0; pay += b.credit || 0; });
      c.suppliers.forEach(x => { pay += supBal(x); });
      const head = `<div class="tr-sum"><div><span>You'll get</span><b style="color:#13B97A">${cur()} ${m(get)}</b></div><div><span>You'll give</span><b style="color:#EF1A3C">${cur()} ${m(pay)}</b></div></div>`;
      return head + (ps.length ? ps.map(p => { let amt = 0, get1 = true; if (p.t === 'c') { const b = c.customerBalance(p.x.id, p.x.name, p.x.phone); amt = b.due || b.credit; get1 = b.due > 0 || !b.credit; } else { amt = supBal(p.x); get1 = false; }
        return `<div class="tr-row" data-action="${p.t === 'c' ? 'view-customer' : 'view-supplier'}" data-id="${h(p.x.id)}"><div class="tr-av">${h(c.initials ? c.initials(p.x.name) : p.x.name.slice(0, 1))}</div><div class="tr-grow"><b>${h(p.x.name)}</b><small>${p.t === 'c' ? 'Customer' : 'Supplier'}${p.x.phone ? ' · ' + h(p.x.phone) : ''}</small></div><span style="font-weight:700;color:${amt ? (get1 ? '#13B97A' : '#EF1A3C') : '#8F95A8'}">${amt ? cur() + ' ' + m(amt) : '—'}</span></div>`; }).join('') : '<div class="art-empty"><div>No parties yet.</div></div>');
    }
    if (TAB === 'items') {
      const ps = c.products.filter(p => !q || p.name.toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
      return ps.length ? ps.map(p => `<div class="tr-row" data-action="tr-item" data-id="${h(p.id)}"><div class="tr-grow"><b>${h(p.name)}</b><small>Sale ${cur()} ${m(p.price)}${can('items_edit') ? ' · Cost ' + cur() + ' ' + m(p.cost || 0) : ''}</small></div><div style="text-align:right"><div class="tr-lbl">In stock</div><b style="color:${(p.stock || 0) <= 0 ? '#EF1A3C' : '#13B97A'}">${p.stock || 0}${p.unit ? ' ' + h(p.unit) : ''}</b></div></div>`).join('') : '<div class="art-empty"><div>No items yet.</div></div>';
    }
    const l = txns().filter(t => !q || t.name.toLowerCase().includes(q) || String(t.no).toLowerCase().includes(q)).slice(0, 80);
    return l.length ? l.map(txnCard).join('') : `<div class="art-empty">${ico('receipt')}<div>No transactions yet.<br>Tap <b>Add Sale</b> to create your first invoice.</div></div>`;
  }
  function homeHTML() {
    const tab = (k, label, ok) => ok === false ? '' : `<button class="tr-tab${TAB === k ? ' active' : ''}" data-action="tr-tab" data-v="${k}">${label}</button>`;
    const addBtn = TAB === 'party' ? `<button class="tr-new" data-action="add-customer">+ New Party</button>` : TAB === 'items' ? (can('items_edit') ? `<button class="tr-new" data-action="add-product">+ New Item</button>` : '') : '';
    return `<div class="tr-home fade-in"><div class="tr-tabs">${tab('party', 'Parties', can('parties') || can('sales'))}${tab('txn', 'Transactions')}${tab('items', 'Items', can('items_view') || can('sales'))}</div>
      <div class="tr-searchrow"><div class="tr-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><input type="search" id="trQ" data-in="tr-q" placeholder="Search ${TAB === 'txn' ? 'transactions' : TAB === 'party' ? 'parties' : 'items'}…" value="${h(Q)}" autocomplete="off"></div>${addBtn}</div>
      <div id="trList">${listHTML()}</div></div>
      <div class="tr-fabs">${can('sales') ? `<button class="tr-plus" data-action="sheet-add-txn" aria-label="More transactions">${ico('plus')}</button><button class="tr-sale" data-view="create-invoice">Add Sale</button>` : ''}</div>`;
  }
  A['tr-tab'] = t => { TAB = t.dataset.v; Q = ''; C().render(); };
  E.inputs['tr-q'] = el => { Q = el.value; const l = document.getElementById('trList'); if (l) l.innerHTML = listHTML(); };

  // ---------------- drawer ----------------
  const drawerRows = () => {
    const s = C().settings, g = (k, ic, label, subs) => `<div class="tr-dr-row" data-action="tr-grp" data-g="${k}">${ico(ic)}<span>${label}</span><svg class="tr-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg></div><div class="tr-dr-sub" id="trg-${k}" hidden>${subs.filter(Boolean).map(x => `<div class="tr-dr-subrow" ${x[1]}>${x[0]}</div>`).join('')}</div>`;
    const r = (ic, label, attr, ok, plus) => ok === false ? '' : `<div class="tr-dr-row" ${attr}>${ico(ic)}<span>${label}</span>${plus ? `<span class="tr-plus-c" data-action="${plus}">+</span>` : ''}</div>`;
    const sale = can('sales');
    return [
      g('party', 'users', 'Parties', [['Customers & suppliers', 'data-action="tr-parties"'], can('parties') ? ['+ Add customer', 'data-action="add-customer"'] : null]),
      r('box', 'Items', 'data-action="tr-items"', can('items_view') || can('sales')),
      r('chart', 'Business Dashboard', 'data-view="dashboard"', can('reports')),
      r('report', 'Reports', 'data-view="reports"', can('reports')),
      sale ? g('sale', 'sale', 'Sale', [['Sale invoices', 'data-view="invoices"'], ['Payment-In', 'data-view="payments-in"'], ['Sale return (credit note)', 'data-action="new-return"'], ['Sale order', 'data-action="new-estimate" data-kind="order"'], ['Estimate / quotation', 'data-action="new-estimate" data-kind="quotation"'], ['Proforma invoice', 'data-action="new-estimate" data-kind="proforma"'], ['Delivery challan', 'data-view="dc-list"'], ['Gate pass', 'data-view="gp-list"']]) : '',
      can('purchases') ? g('pur', 'cart', 'Purchase', [['Purchase bills', 'data-view="purchases"'], ['Payment-Out', 'data-view="payments-out"'], ['New purchase', 'data-action="new-purchase"']]) : '',
      r('wallet', 'Expense', 'data-view="expenses"', can('expenses'), 'add-expense'),
      can('banks') ? g('bank', 'bank', 'Cash & Bank', [['Bank accounts', 'data-view="banks"'], ['Cash in-hand', 'data-view="cash-in-hand"'], ['Day book', 'data-view="daybook-detail"']]) : '',
      r('store', 'My Online Store', 'data-view="online-store"', can('settings')),
      '<div class="tr-dr-sep"></div>',
      r('sync', 'Sync &amp; Share', 'data-action="cloud-sync-now"'),
      r('gear', 'Settings', 'data-view="settings"', can('settings')),
      (can('export') || can('settings')) ? g('bk', 'sync', 'Backup/Restore', [['Auto Backup', 'data-action="auto-backup"'], ['Backup to phone', 'data-action="export-backup"'], ['Backup to e-mail', 'data-action="backup-email"'], ['Restore backup', 'data-action="import-data"']]) : '',
      r('users', 'Account', 'data-view="account"', can('export') || can('settings')),
      '<div class="tr-dr-sep"></div>',
      r('crown', 'Plans &amp; Pricing', 'data-action="open-plans"', !C().isStaff())
    ].join('');
  };
  function openDrawer() {
    closeDrawer();
    const s = C().settings; let email = ''; try { const ss = window.HisablyCloud && HisablyCloud.getSession && HisablyCloud.getSession(); email = (ss && ss.user && ss.user.email) || ''; } catch (e) {}
    const d = document.createElement('div'); d.id = 'trDrawer'; d.className = 'tr-drawer';
    d.innerHTML = `<div class="tr-dr-bg" data-action="tr-close"></div><div class="tr-dr-panel"><div class="tr-dr-head"><div class="tr-dr-logo">${ico('store')}</div><b>${h(s.businessName || 'My Business')}</b><span>${h(email)}</span></div>
      <div class="tr-dr-list">${drawerRows()}</div><div class="tr-dr-foot" data-action="desktop-info"><span>▣</span> Get Desktop billing software</div></div>`;
    d.addEventListener('click', e => { const t = e.target.closest('[data-view],[data-action]'); if (t && t.dataset.action !== 'tr-grp' && t.dataset.action !== 'tr-close') setTimeout(closeDrawer, 0); });
    document.getElementById('app').appendChild(d); requestAnimationFrame(() => d.classList.add('open'));
  }
  function closeDrawer() { const d = document.getElementById('trDrawer'); if (d) d.remove(); }
  A['tr-drawer'] = openDrawer; A['tr-close'] = closeDrawer;
  A['tr-grp'] = t => { const el = document.getElementById('trg-' + t.dataset.g); if (el) { el.hidden = !el.hidden; t.classList.toggle('open', !el.hidden); } };
  A['tr-parties'] = () => { TAB = 'party'; Q = ''; C().setView('home', { replace: true }); };
  A['tr-items'] = () => { TAB = 'items'; Q = ''; C().setView('home', { replace: true }); };
  A['tr-nt'] = t => { const a = document.getElementById('trNt'), b = document.getElementById('trNt2'); if (!a || !b) return; const app = t.dataset.v === 'app'; a.hidden = !app; b.hidden = app; document.querySelectorAll('.tr-pills button').forEach(x => x.classList.toggle('on', x === t)); };
  ['tr-nt', 'tr-drawer', 'tr-close', 'tr-grp', 'tr-tab', 'tr-parties', 'tr-items'].forEach(k => { E.perms[k] = null; });

  // ---------------- "+" sheet ----------------
  E.addSheet = function () {
    if (!on()) return false;
    const T = (ic, label, attr, perm) => !can(perm) ? '' : `<button class="tr-tile" ${attr}><span class="tr-tile-ic">${ico(ic)}</span><span>${label}</span></button>`;
    const sec = (title, tiles) => tiles.join('').trim() ? `<div class="tr-sec">${title}</div><div class="tr-tiles">${tiles.join('')}</div>` : '';
    document.getElementById('modalRoot').innerHTML = `<div class="modal-overlay tr-ov"><div class="tr-sheet">
      ${sec('Sale Transactions', [T('sale', 'Sale invoices', 'data-view="create-invoice"', 'sales'), T('cash', 'Payment-In', 'data-action="pay-in"', 'receive_payment'), T('docs', 'Cr. Note/ Sale Return', 'data-action="new-return"', 'returns'), T('docs', 'Sale Order', 'data-action="new-estimate" data-kind="order"', 'sales'), T('report', 'Estimate/ Quotation', 'data-action="new-estimate" data-kind="quotation"', 'sales'), T('report', 'Proforma Invoice', 'data-action="new-estimate" data-kind="proforma"', 'sales'), T('docs', 'Delivery Challan', 'data-view="dc-list"', 'sales'), T('print', 'Gate Pass', 'data-view="gp-list"', 'sales'), T('sale', 'Mobile POS', 'data-view="pos"', 'sales')])}
      ${sec('Purchase Transactions', [T('cart', 'Purchase', 'data-action="new-purchase"', 'purchases'), T('wallet', 'Payment-Out', 'data-action="pay-out"', 'purchases')])}
      ${sec('Other Transactions', [T('wallet', 'Expenses', 'data-action="add-expense"', 'expenses'), T('chart', 'Other Income', 'data-view="other-income"', 'expenses'), T('box', 'Stock Adjust', 'data-view="stock-adjust"', 'items_edit')])}
      <button class="tr-x" data-action="close-modal" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div></div>`;
    return true;
  };

  // ---------------- Party details page ----------------
  let PD = null;
  let PQ = '';
  const pdList = cu => {
    const c = C(), q = PQ.trim().toLowerCase();
    const docs = c.invoices.filter(i => belongs(i, cu)).sort((a, z) => new Date(z.date) - new Date(a.date)).filter(i => !q || String(i.number || '').toLowerCase().includes(q) || String(i.docType || 'sale').includes(q) || String(i.total || '').includes(q));
    return docs.length ? docs.map(i => { const t = { kind: i.docType === 'return' ? 'return' : (i.docType === 'estimate' ? 'estimate' : 'sale'), doc: i, date: i.date, name: cu.name, no: i.number, total: i.total || 0, paid: i.paidAmount || 0 }; return txnCard(t).replace(/<div class="tr-card-top"><div class="tr-card-name">[^<]*<\/div>/, '<div class="tr-card-top"><div class="tr-card-name">' + KIND[t.kind] + '</div>').replace(/<span class="tr-kind[^>]*>[^<]*<\/span>/, '<span></span>'); }).join('') : '<div class="art-empty"><div>No transactions found.</div></div>';
  };
  E.inputs['tr-pq'] = el => { PQ = el.value; const cu = C().customers.find(x => x.id === PD), l = document.getElementById('trPList'); if (l && cu) l.innerHTML = pdList(cu); };
  E.partyPage = function (c) { if (!on() || !c) return false; PD = c.id; PQ = ''; C().setView('party-detail'); return true; };
  E.views['party-detail'] = {
    title: 'Party Details', perm: null,
    html() {
      const c = C(), cu = c.customers.find(x => x.id === PD); if (!cu) return '<div class="doc-empty" style="padding:24px">Party not found.</div>';
      const b = c.customerBalance(cu.id, cu.name, cu.phone), docs = c.invoices.filter(i => belongs(i, cu)).sort((a, z) => new Date(z.date) - new Date(a.date));
      const amtTxt = b.credit > 0 ? `<span class="tr-pay">Payable: ${cur()} ${m(b.credit)}</span>` : `<span class="tr-get">Receivable: ${cur()} ${m(b.due)}</span>`;
      const lim = Number(cu.creditLimit) > 0 ? 'Credit limit: ' + cur() + ' ' + m(cu.creditLimit) : 'No Credit Limit Set';
      const np = cu.prices ? Object.keys(cu.prices).length : 0;
      return `<div class="fade-in tr-pd"><div class="tr-pcard"><div class="tr-pcard-top"><div><div class="tr-pname">${h(cu.name)}</div>${cu.phone ? `<div class="tr-pphone">${h(cu.phone)}</div>` : `<button class="tr-link" data-action="edit-customer" data-id="${h(cu.id)}">Add Phone</button>`}</div><div style="text-align:right">${amtTxt}<div class="tr-lim">${h(lim)}</div></div></div>
        <div class="tr-pcard-act"><button data-action="remind-customer" data-id="${h(cu.id)}">${ico('bell')} Send Reminder</button><i></i><button data-action="open-statement" data-id="${h(cu.id)}">${ico('docs')} Send Statement</button></div></div>
        ${can('items_edit') || can('parties') ? `<div class="tr-prow" data-action="pp-open" data-id="${h(cu.id)}"><span>Special prices${np ? ' (' + np + ')' : ''}</span><span>›</span></div>` : ''}
        <div class="tr-search tr-psearch"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.6" y2="16.6"/></svg><input data-in="tr-pq" placeholder="Search Transactions" value="${h(PQ)}" autocomplete="off"></div>
        <div id="trPList">${pdList(cu)}</div>
        <div style="height:90px"></div></div>
        <div class="tr-fabs tr-pfabs">${b.due > 0 && can('receive_payment') ? `<button class="tr-pay-btn" data-action="receive-payment" data-id="${h(cu.id)}">Take Payment</button>` : '<span></span>'}<button class="tr-plus" data-action="sheet-add-txn" aria-label="More">${ico('plus')}</button>${can('sales') ? '<button class="tr-sale" data-view="create-invoice">Add Sale</button>' : '<span></span>'}</div>`;
    }
  };


  // ---------------- Item details ----------------
  let IT = null;
  A['tr-item'] = t => { IT = t.dataset.id; C().setView('item-detail'); };
  E.perms['tr-item'] = null;
  E.views['item-detail'] = {
    title: 'Item Details', perm: null,
    html() {
      const c = C(), p = c.products.find(x => x.id === IT); if (!p) return '<div class="doc-empty" style="padding:24px">Item not found.</div>';
      const rows = [];
      c.invoices.forEach(i => (i.items || []).forEach(l => { if (l.productId === p.id && i.docType !== 'estimate') rows.push({ n: i.docType === 'return' ? 'Sale Return' : 'Sale', d: i.date, q: l.qty, a: (l.price || 0) * l.qty, u: p.unit }); }));
      c.purchases.forEach(i => (i.items || []).forEach(l => { if (l.productId === p.id) rows.push({ n: 'Purchase', d: i.date, q: l.qty, a: (l.price || 0) * l.qty, u: p.unit }); }));
      c.stockMovements.forEach(mv => { if (mv.productId === p.id && !/^(Invoice|Return|Purchase|Sale)/.test(mv.note || '')) rows.push({ n: /^Edit/.test(mv.note || '') ? 'Edit' : 'Adjustment', d: mv.date, q: (mv.type === 'in' ? '+' : '-') + mv.qty, a: null, u: p.unit }); });
      rows.sort((a, z) => new Date(z.d) - new Date(a.d));
      const st = Number(p.stock) || 0, canEdit = can('items_edit');
      return `<div class="fade-in tr-itd"><div class="tr-itd-top"><div class="tr-itd-name">${h(p.name)}</div><div class="tr-itd-grid">
        <div><span>Sale Price</span><b>${cur()} ${m(p.price)}</b></div>${canEdit ? `<div><span>Purchase Price</span><b>${cur()} ${m(p.cost || 0)}</b></div>` : '<div></div>'}<div><span>In Stock</span><b style="color:${st < 0 ? '#E0334F' : '#1F2433'}">${st}</b></div>
        ${canEdit ? `<div><span>Stock Value</span><b>${cur()} ${m(Math.max(0, st) * (p.cost || 0))}</b></div>` : ''}</div></div>
        <div class="tr-itd-h">Stock Transactions</div><div class="tr-itd-cols"><span>Transactions</span><span>Quantity</span><span>Total Amount</span></div>
        ${rows.length ? rows.slice(0, 100).map(r => `<div class="tr-itd-row"><div><b>${h(r.n)}</b><small>${h(new Date(r.d).toLocaleDateString('en-GB'))}</small></div><b>${h(String(r.q))}${r.u ? ' ' + h(r.u) : ''}</b><b>${r.a == null ? '' : cur() + ' ' + m(r.a)}</b></div>`).join('') : '<div class="art-empty"><div>No transactions yet.</div></div>'}
        <div style="height:90px"></div></div>
        ${canEdit ? `<div class="tr-fabs" style="justify-content:center"><button class="tr-pay-btn" data-action="tr-adjust" data-id="${h(p.id)}">Adjust Stock</button></div>` : ''}`;
    }
  };
  A['tr-adjust'] = t => { C().setView('stock-adjust'); setTimeout(() => { const s = document.getElementById('saProduct'); if (s) s.value = t.dataset.id; }, 60); };
  E.perms['tr-adjust'] = 'items_edit';

  // ---------------- full-screen forms (party, item, payment, expense) ----------------
  const FULL = ['customerForm', 'supplierForm', 'productForm', 'receiveForm', 'expenseForm', 'paySupForm'];
  let newFlag = null;
  function fullify() {
    const root = document.getElementById('modalRoot'); if (!root) return;
    const sheet = root.querySelector('.modal-sheet'), form = sheet && sheet.querySelector('form');
    if (newFlag && !sheet) { const f = newFlag; newFlag = null; if (C().customers.length > f.n) setTimeout(() => { const b = document.createElement('button'); b.dataset.action = 'add-customer'; b.style.display = 'none'; document.body.appendChild(b); b.click(); b.remove(); }, 80); }
    if (!on() || !sheet || !form || !FULL.includes(form.id) || sheet.classList.contains('tr-full')) return;
    sheet.classList.add('tr-full'); sheet.parentElement.classList.add('tr-full-ov');
    const x = sheet.querySelector('.modal-close'); if (x) x.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>';
    const sub = form.querySelector('[type=submit]'); if (!sub) return;
    sub.classList.add('tr-fsave');
    if (form.id === 'customerForm' && !sheet.querySelector('.tr-fnew') && /Save party/i.test(sub.textContent)) {
      sub.textContent = 'Save Party';
      const sn = document.createElement('button'); sn.type = 'submit'; sn.className = 'tr-fnew'; sn.textContent = 'Save & New';
      sn.addEventListener('click', () => { newFlag = { n: C().customers.length }; }); sub.parentNode.insertBefore(sn, sub);
      sub.addEventListener('click', () => { newFlag = null; });
    }
    if (form.id === 'customerForm' && /Save changes/i.test(sub.textContent)) sub.textContent = 'Update';
    if (form.id === 'receiveForm') sheet.classList.add('tr-blue');
  }
  try { new MutationObserver(fullify).observe(document.getElementById('modalRoot'), { childList: true, subtree: true }); } catch (e) {}

  // ---------------- header / page wiring ----------------
  const prev = E.afterRender;
  E.afterRender = function (view, el) {
    if (prev) { try { prev(view, el); } catch (e) { console.error(e); } }
    sync();
    const left = document.querySelector('.header-left'); let mb = document.getElementById('trMenuBtn');
    if (!on()) { if (mb) mb.remove(); return; }
    if (!mb && left) { mb = document.createElement('button'); mb.id = 'trMenuBtn'; mb.className = 'icon-btn'; mb.dataset.action = 'tr-drawer'; mb.setAttribute('aria-label', 'Menu'); mb.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>'; const back = document.getElementById('backBtn'); left.insertBefore(mb, back ? back.nextSibling : left.firstChild); }
    if (view === 'home') {
      el.content.innerHTML = homeHTML();
      el.right.innerHTML = `<button class="icon-btn ${C().unread() ? 'header-dot' : ''}" data-view="notifications" aria-label="Notifications">${ico('bell')}</button>`;
    }
    document.documentElement.dataset.trView = view;
    if (view === 'notifications') {
      const bx = el.content; if (bx && !bx.querySelector('.tr-pills')) {
        const inner = bx.innerHTML;
        bx.innerHTML = `<div class="tr-pills"><button class="on" data-action="tr-nt" data-v="app">App Notifications</button><button data-action="tr-nt" data-v="txn">All Transactions</button></div><div id="trNt">${inner}</div><div id="trNt2" hidden><div class="art-empty"><div>Transactions with your supplier who is also a Billaura user will appear here</div></div></div>`;
      }
    }
    if (view === 'create-invoice') { const sb = document.getElementById('saveBar'); if (sb) sb.classList.add('tr-savebar'); }
    if (view === 'item-detail' && IT) {
      el.right.innerHTML = C().can('items_edit') ? `<button class="icon-btn" data-action="edit-product" data-id="${h(IT)}" aria-label="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="#0A6FE0" stroke-width="2.2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button>` : '';
    }
    if (view === 'party-detail' && PD) {
      el.right.innerHTML = `<button class="icon-btn" data-action="edit-customer" data-id="${h(PD)}" aria-label="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button>`;
    }
  };
  sync();
})();
