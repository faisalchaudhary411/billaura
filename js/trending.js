/* Billaura "Trending" look: hamburger + side drawer, Parties/Transactions/Items tabs, grouped "+" sheet and a full Party Details page.
   Active only while <html data-look="trending" or "modern"> (Settings -> General -> Change Billaura Theme) and not in the simple/easy mode. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, A = E.actions;
  const h = s => C().escapeHtml(s), m = n => C().money(n), cur = () => C().settings.currency || 'Rs';
  const thumb = p => { const u = C().photoSrc ? C().photoSrc(p.id) : ''; return u ? `<img class="th-img" src="${h(u)}" alt="" loading="lazy">` : `<span class="th-img th-ph">${h(String(p.name || '?').trim().charAt(0).toUpperCase())}</span>`; };
  const on = () => ['trending', 'modern'].includes(document.documentElement.dataset.look) && !(E.simple && E.simple());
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
  E.trTab = k => { TAB = k; Q = ''; };
  function listHTML() {
    const c = C(), q = Q.trim().toLowerCase(), LZ = E.lazy || { first: (r, s, b) => r.map(b).join(''), reset() {}, flush() {} };
    LZ.reset();
    if (TAB === 'party') {
      const P = E.pty, rows0 = P ? P.rows(q) : [];
      // walk-in (no party) sales that are not paid in full still count in "You'll Get": show them as one row so the list adds up
      let wDue = 0, wLast = '';
      c.invoices.forEach(i => { const g = c.docSign(i); if (!g) return; if (i.customerId || (i.customerName && i.customerName !== 'Walk-in Customer')) return; wDue += g * Math.max(0, (i.total || 0) - (i.paidAmount || 0)); const d = String(i.date || '').slice(0, 10); if (d > wLast) wLast = d; });
      const walk = wLast && wDue > 0.5 && (!q || 'walk-in customer'.includes(q)) ? `<div class="tr-row" data-action="tr-walkin"><div class="tr-av">W</div><div class="tr-grow"><b>Walk-in Customer</b><small>${h(c.formatDate(wLast))}</small></div><div class="tr-amt"><b style="color:#13B97A">${cur()} ${m(wDue)}</b><small style="color:#13B97A">You'll Get</small></div></div>` : '';
      const rowOf = r => {
        const p = { x: r.x, t: r.t }, amt = Math.abs(r.net), get1 = r.net > 0;
        const col = amt ? (get1 ? '#13B97A' : '#EF1A3C') : '#8F95A8';
        const sub = r.last ? c.formatDate(r.last) : (r.t === 'c' ? 'Party' : 'Supplier');
        return `<div class="tr-row" data-action="${p.t === 'c' ? 'view-customer' : 'view-supplier'}" data-id="${h(p.x.id)}"><div class="tr-av">${h(c.initials ? c.initials(p.x.name) : p.x.name.slice(0, 1))}</div><div class="tr-grow"><b>${h(p.x.name)}</b><small>${h(sub)}${p.x.phone ? ' · ' + h(p.x.phone) : ''}</small></div><div class="tr-amt"><b style="color:${col}">${cur()} ${m(amt)}</b>${amt ? `<small style="color:${col}">${get1 ? "You'll Get" : "You'll Give"}</small>` : ''}</div></div>`;
      };
      const rows = LZ.first(rows0, '#trList', rowOf);
      return (walk || rows ? walk + rows : '<div class="art-empty"><div>' + (P && P.filterCount() ? 'No parties match this filter.' : 'No parties yet.') + '</div></div>');
    }
    if (TAB === 'items') {
      const ps = c.products.filter(p => !q || p.name.toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
      return ps.length ? LZ.first(ps, '#trList', p => `<div class="tr-row" data-action="tr-item" data-id="${h(p.id)}">${thumb(p)}<div class="tr-grow"><b>${h(p.name)}</b><small>Sale ${cur()} ${m(p.price)}${can('items_edit') ? ' · Cost ' + cur() + ' ' + m(p.cost || 0) : ''}</small></div><div style="text-align:right"><div class="tr-lbl">In stock</div><b style="color:${(p.stock || 0) <= 0 ? '#EF1A3C' : '#13B97A'}">${p.stock || 0}${p.unit ? ' ' + h(p.unit) : ''}</b></div></div>`) : '<div class="art-empty"><div>No items yet.</div></div>';
    }
    const l = txns().filter(t => !q || t.name.toLowerCase().includes(q) || String(t.no).toLowerCase().includes(q)).slice(0, 80);
    return l.length ? l.map(txnCard).join('') : `<div class="art-empty">${ico('receipt')}<div>No transactions yet.<br>Tap <b>Add Sale</b> to create your first invoice.</div></div>`;
  }
  function homeHTML() {
    const tab = (k, label, ok) => ok === false ? '' : `<button class="tr-tab${TAB === k ? ' active' : ''}" data-action="tr-tab" data-v="${k}">${label}</button>`;
    const addBtn = TAB === 'party' ? `<button class="tr-new" data-action="add-customer">+ New Party</button>` : TAB === 'items' ? (can('items_edit') ? `<button class="tr-new" data-action="add-product">+ New Item</button>` : '') : '';
    const c = C(), now = new Date(); let get = 0, sale = 0;
    try { get = c.netTotals().receivable; } catch (e) { c.customers.forEach(x => { try { get += c.customerBalance(x.id, x.name, x.phone).due || 0; } catch (e2) {} }); }   // includes walk-in invoices that are not paid in full
    c.invoices.forEach(i => { const d = new Date(i.date), g = c.docSign(i); if (g && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) sale += g * (i.total || 0); });
    const cards = `<div class="tr-stats"><div class="tr-stat"><span class="tr-stat-l"><svg viewBox="0 0 24 24" fill="none" stroke="#13B97A" stroke-width="2.4"><line x1="7" y1="7" x2="17" y2="17"/><polyline points="17 8 17 17 8 17"/></svg>You'll Get</span><b>${cur()} ${m(get)}</b></div>
      <div class="tr-stat tr-stat-tap" ${can('reports') ? 'data-action="sr-open-month" role="button"' : ''}><span class="tr-stat-l"><svg viewBox="0 0 24 24" fill="none" stroke="#F5A524" stroke-width="2.2"><path d="M6 3h9l4 4v14H6z"/><line x1="9" y1="12" x2="16" y2="12"/><line x1="9" y1="16" x2="14" y2="16"/></svg>Sale (${now.toLocaleString('en-US', { month: 'short' })})</span><b>${cur()} ${m(sale)}</b></div></div>`;
    const dueR = E.pty ? E.pty.dueReminders().slice(0, 3) : [];
    const remBox = dueR.map(x => { const b = c.customerBalance(x.id, x.name, x.phone); return `<div class="pty-rem"><div><b>Reminder: ${h(x.name)}</b><small>${b.due > 0 ? h(cur()) + ' ' + m(b.due) + ' pending' : 'Follow up'}</small></div><button data-action="pty-rem-open" data-id="${h(x.id)}">Send</button><button class="x" data-action="pty-rem-skip" data-id="${h(x.id)}" aria-label="Dismiss">×</button></div>`; }).join('');
    return `<div class="tr-home fade-in">${(function(){try{const c=C();return (c.planBannerHTML&&c.planBannerHTML())||'';}catch(e){return'';}})()}${remBox}${can('reports') || can('sales') ? cards : ''}<div class="tr-tabs">${tab('party', 'Parties', can('parties') || can('sales'))}${tab('txn', 'Transactions')}${tab('items', 'Items', can('items_view') || can('sales'))}</div>
      <div class="tr-searchrow"><div class="tr-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><input type="search" id="trQ" data-in="tr-q" placeholder="Search ${TAB === 'txn' ? 'transactions' : TAB === 'party' ? 'parties' : 'items'}…" value="${h(Q)}" autocomplete="off">${TAB === 'party' ? `<span class="pty-sdiv"></span><button class="pty-ib" data-action="pty-filter" aria-label="Filter">${E.pty && E.pty.filterCount() ? '<i class="pty-dot"></i>' : ''}<svg viewBox="0 0 24 24" fill="none" stroke="#1B6FD8" stroke-width="2.2"><path d="M3 5h18l-7 8v6l-4-2v-4z"/></svg></button><button class="pty-ib" data-action="pty-more" aria-label="More"><svg viewBox="0 0 24 24" fill="#555"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg></button>` : ''}</div>${addBtn}</div>
      ${TAB === 'items' && can('items_view') ? `<div class="tr-chips">${can('items_edit') ? `<button class="tr-chip" data-action="bulk-tools">Bulk import / export</button><button class="tr-chip" data-action="bulk-restock-go">Restock</button><button class="tr-chip" data-view="barcode-gen">Labels</button>` : ''}<button class="tr-chip" data-view="products">Full items page</button></div>` : ''}
      <div id="trList">${listHTML()}</div></div>
      <div class="tr-fabs tr-pfabs">${can('receive_payment') ? '<button class="tr-pay-btn" data-action="pay-in">Take Payment</button>' : '<span></span>'}${can('sales') ? `<button class="tr-plus" data-action="sheet-add-txn" aria-label="More transactions">${ico('plus')}</button><button class="tr-sale" data-view="create-invoice">Add Sale</button>` : '<span></span>'}</div>`;
  }
  A['tr-tab'] = t => { TAB = t.dataset.v; Q = ''; C().render(); };
  E.inputs['tr-q'] = el => { Q = el.value; const l = document.getElementById('trList'); if (l) { l.innerHTML = listHTML(); if (E.lazy) E.lazy.flush(); } };

  // ---------------- drawer ----------------
  const menuExtra = () => { // rows added by other modules (Counter Pack etc.)
    try { const doc = new DOMParser().parseFromString((E.menuCard ? E.menuCard() : ''), 'text/html'); return [...doc.querySelectorAll('[data-view],[data-action]')].filter(n => n.dataset.view !== 'about').map(n => { const lab = (n.querySelector('.list-row-label') || n).textContent.trim().replace(/\s+/g, ' '); const a = n.dataset.view ? `data-view="${n.dataset.view}"` : `data-action="${n.dataset.action}"` + (n.dataset.kind ? ` data-kind="${n.dataset.kind}"` : ''); return lab ? [h(lab), a] : null; }).filter(Boolean); } catch (e) { return []; }
  };
  const drawerRows = () => {
    const S = C().settings, g = (k, ic, label, subs) => { subs = subs.filter(Boolean); return subs.length ? `<div class="tr-dr-row" data-action="tr-grp" data-g="${k}">${ico(ic)}<span>${label}</span><svg class="tr-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg></div><div class="tr-dr-sub" id="trg-${k}" hidden>${subs.map(x => `<div class="tr-dr-subrow" ${x[1]}>${x[0]}</div>`).join('')}</div>` : ''; };
    const r = (ic, label, attr, ok, plus) => ok === false ? '' : `<div class="tr-dr-row" ${attr}>${ico(ic)}<span>${label}</span>${plus ? `<span class="tr-plus-c" data-action="${plus}">+</span>` : ''}</div>`;
    const sep = '<div class="tr-dr-sep"></div>', stf = C().isStaff();
    const desk = location.protocol === 'billaura:' ? '' : '<div class="tr-dr-foot" data-action="desktop-info"><span>&#9635;</span> Get Desktop billing software</div>';
    if (stf) {
      const out = (window.HisablyCloud && HisablyCloud.staffProfile && HisablyCloud.staffProfile()) ? r('lock', 'Sign out', 'data-action="sa-signout"') : r('lock', 'Lock app / switch user', 'data-action="lock-now"');
      const ex = []; try { (E.staffRows ? E.staffRows() : []).forEach(x => { if (x[0] !== 'Sign out') ex.push(x); }); } catch (e) {}
      return [
        r('home', 'Home', 'data-view="home"'),
        r('users', 'Parties', 'data-action="tr-parties"', can('parties')),
        r('box', 'Items', 'data-action="tr-items"', can('items_view') || can('sales')),
        r('chart', 'Business Dashboard', 'data-view="dashboard"', can('reports')),
        r('report', 'Sale report', 'data-view="sale-report"', can('reports')),
        r('wallet', 'Expenses', 'data-view="expenses"', can('expenses')),
        r('cart', 'Purchases', 'data-view="purchases"', can('purchases')),
        r('bank', 'Bank accounts', 'data-view="banks"', can('banks')),
        ex.length ? g('stx', 'inbox', 'More', ex.map(x => [h(x[0]), x[1]])) : '',
        sep, r('sync', 'Sync now', 'data-action="cloud-sync-now"'), out
      ].join('');
    }
    const extra = menuExtra();
    return [
      g('party', 'users', 'Parties', [['All Parties', 'data-action="tr-parties"'], ['+ Add party', 'data-action="add-customer"'], ['Import Parties', 'data-action="import-parties"'], ['Import from Contacts', 'data-action="pty-contacts"']]),
      r('box', 'Items', 'data-action="tr-items"'),
      r('chart', 'Business Dashboard', 'data-view="dashboard"', can('reports')),
      r('report', 'Reports', 'data-view="reports"', can('reports')),
      g('sale', 'sale', 'Sale', [['Sale Invoice', 'data-action="list-sales"'], ['Payment-In', 'data-view="payments-in"'], S.enableGoodsReturn !== false && ['Sale Return (Credit Note)', 'data-action="list-returns"'], S.enableEstimate !== false && ['Estimate/Quotation', 'data-action="list-estimates"'], S.enableEstimate !== false && ['Sale Order', 'data-action="new-estimate" data-kind="order"'], S.enableEstimate !== false && ['Proforma Invoice', 'data-action="new-estimate" data-kind="proforma"'], ['Gate Pass', 'data-view="gp-list"'], ['Delivery Challan', 'data-view="dc-list"'], ['Stock Register', 'data-view="stk-list"'], S.enableDeliveryNote !== false && ['Delivery Note', 'data-action="list-sales-dn"'], ['Mobile POS', 'data-view="pos"']]),
      g('pur', 'cart', 'Purchase', [['Purchase Bills', 'data-view="purchases"'], ['Payment-Out', 'data-view="payments-out"'], ['New purchase', 'data-action="new-purchase"']]),
      r('wallet', 'Expense', 'data-view="expenses"', true, 'add-expense'),
      r('chart', 'Other Income', 'data-view="other-income"'),
      r('box', 'Stock Register', 'data-view="stk-list"', can('stock_register')),
      r('box', 'Daily Stock Ledger', 'data-view="stk-daily"', can('stock_register')),
      r('docs', 'Booking Register', 'data-view="bk-list"', can('booking')),
      r('box', 'Stock Adjustment', 'data-view="stock-adjust"'),
      r('box', 'Restock by Category', 'data-view="bulk-restock"'),
      g('bank', 'bank', 'Cash & Bank', [['Bank Accounts', 'data-view="banks"'], ['Cash In-Hand', 'data-view="cash-in-hand"'], ['Cheques', 'data-view="cheques"'], ['Loan Accounts', 'data-view="loans"'], ['Day book', 'data-view="daybook-detail"']]),
      r('store', 'My Online Store', 'data-view="online-store"'),
      extra.length ? g('cp', 'inbox', 'Counter Pack', extra) : '',
      sep,
      r('users', 'Cloud account', 'data-action="cloud-auth"'),
      r('sync', 'Sync &amp; Share', 'data-view="sync"'),
      r('store', 'My Businesses', 'data-view="companies"'),
      r('gear', 'Settings', 'data-view="settings"'),
      g('bk', 'sync', 'Backup/Restore', [['Auto Backup', 'data-action="auto-backup"'], ['Backup to phone', 'data-action="export-backup"'], ['Backup to e-mail', 'data-action="backup-email"'], ['Restore backup', 'data-action="import-data"']]),
      g('util', 'inbox', 'Utilities', [['Verify my data', 'data-view="verify"'], ['Open Calculator', 'data-action="open-calc"'], ['Import Items', 'data-action="bulk-tools"'], ['Bulk Update Tax Slab', 'data-action="bulk-tax"'], ['Export Items', 'data-action="bulk-export"'], ['Import Parties', 'data-action="import-parties"'], ['Recycle Bin', 'data-view="recycle"'], ['Close Financial Year', 'data-action="close-fy"'], ['Barcode Generator', 'data-view="barcode-gen"']]),
      g('grow', 'sync', 'Grow Your Business', [['Payment Reminders', 'data-view="reminders"'], ['Business Card &amp; Profile', 'data-view="business-profile"'], ['Share Catalog', 'data-view="online-store"'], ['Shopify Sync', 'data-action="open-shopify"']]),
      r('users', 'Account &amp; Data', 'data-view="account"'),
      r('lock', 'App Lock &amp; Staff PIN', 'data-view="app-lock"'),
      r('crown', 'Billaura Plans', 'data-action="open-plans"'),
      r('company', 'About &amp; Legal', 'data-view="about"')
    ].join('') + sep + (location.protocol === 'billaura:' ? '' : '<div class="tr-dr-row tr-dr-desk" data-action="desktop-info"><span class="tr-win">&#9635;</span><span>Get Desktop billing software</span></div>');
  };
  function verBlock() {
    let u = null; try { u = C().updateInfo(); } catch (e) {}
    return `<div class="tr-dr-ver">${u ? `<button type="button" class="tr-dr-upd" data-action="note-cta" data-id="${h(u.id)}">${h(u.title)} &ndash; tap to download</button>` : ''}<div><b>Billaura</b> <span id="verLbl">${h(C().versionText())}</span></div><small>&copy; ${new Date().getFullYear()} Billaura. All rights reserved.</small></div>`;
  }
  // The drawer is a step in the back history: Home > Menu > Utilities > Verify my data; Back returns to the open menu (same group), Back again returns to the page below
  let selfBack = false;
  const removeDrawer = () => { const d = document.getElementById('trDrawer'); if (d) d.remove(); };
  function openDrawer(opts) {
    const restore = !!(opts && opts.restore === true);
    removeDrawer();
    if (!restore) { try { const st = history.state || {}, n0 = st.n || 0, v = st.v || 'home'; if (!st.drawer) history.pushState({ v, n: n0 + 1, drawer: 1 }, '', '#' + v); } catch (e) {} }
    const s = C().settings; let email = ''; try { const ss = window.HisablyCloud && HisablyCloud.getSession && HisablyCloud.getSession(); email = (ss && ss.user && ss.user.email) || ''; } catch (e) {}
    const d = document.createElement('div'); d.id = 'trDrawer'; d.className = 'tr-drawer';
    d.innerHTML = `<div class="tr-dr-bg" data-action="tr-close"></div><div class="tr-dr-panel"><div class="tr-dr-head"><div class="tr-dr-top"><div class="tr-dr-logo" ${C().isStaff() ? '' : 'data-view="business-profile" title="Business details"'}>${s.logo ? `<img src="${h(s.logo)}" alt="">` : ico('store')}${C().isStaff() ? '' : '<i class="tr-dr-ed">&#9998;</i>'}</div>${C().isStaff() ? '' : '<button type="button" class="tr-dr-co" data-view="companies">My Companies</button>'}</div><b ${C().isStaff() ? '' : 'data-view="business-profile"'}>${h(s.businessName || 'My Business')}</b><span ${C().isStaff() ? '' : 'data-action="open-account"'}>${h(C().isStaff() ? (C().staffName() || email) : email)}</span></div>
      <div class="tr-dr-list">${drawerRows()}</div>${verBlock()}</div>`;
    try { C().ensureLatestTag(); } catch (e) {}
    d.addEventListener('click', e => { const t = e.target.closest('[data-view],[data-action]'); if (t && t.dataset.action !== 'tr-grp' && t.dataset.action !== 'tr-close') setTimeout(removeDrawer, 0); });
    document.getElementById('app').appendChild(d); requestAnimationFrame(() => d.classList.add('open'));
  }
  // closing the menu by tapping outside / the shade steps back over its history entry; opening a page from it keeps the entry (that is what Back returns to)
  function closeDrawer() { if (!document.getElementById('trDrawer')) return; if (history.state && history.state.drawer) { selfBack = true; history.back(); setTimeout(() => { selfBack = false; removeDrawer(); }, 400); } else removeDrawer(); }
  A['tr-drawer'] = () => openDrawer(); A['tr-close'] = closeDrawer;
  A['tr-grp'] = t => { const el = document.getElementById('trg-' + t.dataset.g); if (el) { el.hidden = !el.hidden; t.classList.toggle('open', !el.hidden); try { if (history.state && history.state.drawer) history.replaceState(Object.assign({}, history.state, { g: el.hidden ? '' : t.dataset.g }), ''); } catch (e) {} } };
  E.drawerPop = (st, cur) => {
    if (selfBack) { selfBack = false; removeDrawer(); return 'handled'; }
    if (st && st.drawer) return 'restore';
    if (document.getElementById('trDrawer')) { removeDrawer(); if (!st || st.v === cur) return 'handled'; }
  };
  E.drawerShow = st => { openDrawer({ restore: true }); const g = st && st.g; if (g) { const el = document.getElementById('trg-' + g), row = document.querySelector('#trDrawer [data-action="tr-grp"][data-g="' + g + '"]'); if (el) { el.hidden = false; if (row) row.classList.add('open'); } } };
  A['tr-walkin'] = () => { TAB = 'txn'; Q = 'Walk-in'; C().render(); };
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
      ${sec('Other Transactions', [T('wallet', 'Expenses', 'data-action="add-expense"', 'expenses'), T('chart', 'Other Income', 'data-view="other-income"', 'expenses'), T('box', 'Stock Register', 'data-view="stk-list"', 'stock_register'), T('docs', 'Booking Register', 'data-view="bk-list"', 'booking'), T('report', 'Daily Stock Ledger', 'data-view="stk-daily"', 'stock_register'), T('box', 'Stock Adjust', 'data-view="stock-adjust"', 'items_edit')])}
      <button class="tr-x" data-action="close-modal" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div></div>`;
    return true;
  };

  // ---------------- Party details page ----------------
  let PD = null;
  let PQ = '';
  const pdList = cu => {
    const c = C(), q = PQ.trim().toLowerCase(), TF = (E.pty && E.pty.TF) || new Set();
    const kindOf = i => i.docType === 'return' ? 'return' : (i.docType === 'estimate' ? 'estimate' : 'sale');
    let l = c.invoices.filter(i => belongs(i, cu)).map(i => ({ kind: kindOf(i), doc: i, date: i.date, name: cu.name, no: i.number, total: i.total || 0, paid: i.paidAmount || 0 }));
    const tw = E.pty && E.pty.twin(cu);
    if (tw) c.purchases.forEach(p => { if (p.supplierId === tw.id || (!p.supplierId && (p.supplierName || '').trim().toLowerCase() === (tw.name || '').trim().toLowerCase())) l.push({ kind: 'purchase', doc: p, date: p.date, name: cu.name, no: p.number, total: p.total || 0, paid: p.paidAmount || 0 }); });
    if (TF.size) l = l.filter(t => TF.has(t.kind));
    l = l.filter(t => !q || String(t.no || '').toLowerCase().includes(q) || t.kind.includes(q) || String(t.total || '').includes(q)).sort((a, z) => new Date(z.date) - new Date(a.date));
    return l.length ? l.map(t => txnCard(t).replace(/<div class="tr-card-top"><div class="tr-card-name">[^<]*<\/div>/, '<div class="tr-card-top"><div class="tr-card-name">' + KIND[t.kind] + '</div>').replace(/<span class="tr-kind[^>]*>[^<]*<\/span>/, '<span></span>')).join('') : '<div class="art-empty"><div>No transactions found.</div></div>';
  };
  E.inputs['tr-pq'] = el => { PQ = el.value; const cu = C().customers.find(x => x.id === PD), l = document.getElementById('trPList'); if (l && cu) l.innerHTML = pdList(cu); };
  E.partyPage = function (c) { if (!on() || !c) return false; PD = c.id; PQ = ''; C().setView('party-detail'); return true; };
  E.views['party-detail'] = {
    title: 'Party Details', perm: null,
    html() {
      const c = C(), cu = c.customers.find(x => x.id === PD); if (!cu) return '<div class="doc-empty" style="padding:24px">Party not found.</div>';
      const b = c.customerBalance(cu.id, cu.name, cu.phone), docs = c.invoices.filter(i => belongs(i, cu)).sort((a, z) => new Date(z.date) - new Date(a.date));
      const net = E.pty ? E.pty.netOf(cu) : (b.due - b.credit), tw = E.pty && E.pty.twin(cu);
      const amtTxt = net < -0.001 ? `<span class="tr-pay">Payable: ${cur()} ${m(-net)}</span>` : `<span class="tr-get">${net > 0.001 ? 'Receivable' : 'Balance Clear'}: ${cur()} ${m(net > 0 ? net : 0)}</span>`;
      const rem = cu.remindOn ? `<div class="pty-remtag">Reminder: ${h(c.formatDate(cu.remindOn))}</div>` : '';
      const lim = Number(cu.creditLimit) > 0 ? 'Credit limit: ' + cur() + ' ' + m(cu.creditLimit) : 'No Credit Limit Set';
      const np = cu.prices ? Object.keys(cu.prices).length : 0;
      return `<div class="fade-in tr-pd"><div class="tr-pcard"><div class="tr-pcard-top"><div><div class="tr-pname">${h(cu.name)}</div>${cu.phone ? `<div class="tr-pphone">${h(cu.phone)}</div>` : `<button class="tr-link" data-action="edit-customer" data-id="${h(cu.id)}">Add Phone</button>`}</div><div style="text-align:right">${amtTxt}<div class="tr-lim">${h(lim)}</div>${rem}</div></div>
        <div class="tr-pcard-act"><button data-action="pty-remind" data-id="${h(cu.id)}" ${net > 0.001 ? '' : 'class="tr-dis"'}>${ico('bell')} Send Reminder</button><i></i><button data-action="pty-stmt" data-id="${h(cu.id)}">${ico('docs')} Send Statement</button></div></div>
        ${can('items_edit') || can('parties') ? `<div class="tr-prow" data-action="pp-open" data-id="${h(cu.id)}"><span>Special prices${np ? ' (' + np + ')' : ''}</span><span>›</span></div>` : ''}
        ${can('parties') ? `<div class="tr-prow" data-action="edit-customer" data-id="${h(cu.id)}"><span>Booking name</span><span style="margin-left:auto;margin-right:8px;color:${cu.bookName ? '#1F2433' : '#9AA3B5'};font-weight:${cu.bookName ? 600 : 400}">${h(cu.bookName || 'Add')}</span><span>›</span></div><div class="tr-prow" data-action="edit-customer" data-id="${h(cu.id)}"><span>Booking adda (stop)</span><span style="margin-left:auto;margin-right:8px;color:${cu.bookAdda ? '#1F2433' : '#9AA3B5'};font-weight:${cu.bookAdda ? 600 : 400}">${h(cu.bookAdda || 'Add')}</span><span>›</span></div>` : ''}
        <div class="tr-search tr-psearch"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.6" y2="16.6"/></svg><input data-in="tr-pq" placeholder="Search Transactions" value="${h(PQ)}" autocomplete="off"><span class="pty-sdiv"></span><button class="pty-ib" data-action="pty-tf" aria-label="Filter">${E.pty && E.pty.TF.size ? '<i class="pty-dot"></i>' : ''}<svg viewBox="0 0 24 24" fill="none" stroke="#1B6FD8" stroke-width="2.2"><path d="M3 5h18l-7 8v6l-4-2v-4z"/></svg></button></div>
        <div id="trPList">${pdList(cu)}</div>
        <div style="height:90px"></div></div>
        <div class="tr-fabs tr-pfabs">${b.due > 0 && can('receive_payment') ? `<button class="tr-pay-btn" data-action="receive-payment" data-id="${h(cu.id)}">Take Payment</button>` : (net < -0.001 && can('purchases') ? `<button class="tr-pay-btn" data-action="pty-pay" data-id="${h(cu.id)}">Make Payment</button>` : '<span></span>')}<button class="tr-plus" data-action="sheet-add-txn" aria-label="More">${ico('plus')}</button>${can('sales') ? '<button class="tr-sale" data-view="create-invoice">Add Sale</button>' : '<span></span>'}</div>`;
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
      c.invoices.forEach(i => (i.items || []).forEach(l => { if (l.productId === p.id && i.docType !== 'estimate') rows.push({ k: 'inv', no: i.number, n: i.docType === 'return' ? 'Sale Return' : 'Sale', d: i.date, q: l.qty, a: (l.price || 0) * l.qty, u: p.unit }); }));
      c.purchases.forEach(i => (i.items || []).forEach(l => { if (l.productId === p.id) rows.push({ k: 'pur', no: i.number, n: 'Purchase', d: i.date, q: l.qty, a: (l.price || 0) * l.qty, u: p.unit }); }));
      c.stockMovements.forEach(mv => { if (mv.productId === p.id && !/^(Invoice|Return|Purchase|Sale)/.test(mv.note || '')) rows.push({ k: (E.docRef && E.docRef(mv.note)) ? E.docRef(mv.note).kind : 'reg', no: (E.docRef && E.docRef(mv.note)) ? E.docRef(mv.note).no : '', n: /^Edit/.test(mv.note || '') ? 'Edit' : 'Adjustment', d: mv.date, q: (mv.type === 'in' ? '+' : '-') + mv.qty, a: null, u: p.unit }); });
      rows.sort((a, z) => new Date(z.d) - new Date(a.d));
      const st = Number(p.stock) || 0, canEdit = can('items_edit');
      return `<div class="fade-in tr-itd"><div class="tr-itd-top"><div class="tr-itd-name">${(() => { const u = c.photoSrc ? c.photoSrc(p.id) : ''; return u ? `<span class="tr-zimg" data-action="img-view" data-pid="${h(p.id)}" data-title="${h(p.name)}">${thumb(p)}</span>` : thumb(p); })()}${h(p.name)}</div><div class="tr-itd-grid">
        <div><span>Sale Price</span><b>${cur()} ${m(p.price)}</b></div>${canEdit ? `<div><span>Purchase Price</span><b>${cur()} ${m(p.cost || 0)}</b></div>` : '<div></div>'}<div><span>In Stock</span><b style="color:${st < 0 ? '#E0334F' : '#1F2433'}">${st}</b></div>
        ${canEdit ? `<div><span>Stock Value</span><b>${cur()} ${m(Math.max(0, st) * (p.cost || 0))}</b></div>` : ''}</div></div>
        <div class="tr-itd-h">Stock Transactions</div><div class="tr-itd-cols"><span>Transactions</span><span>Quantity</span><span>Total Amount</span></div>
        ${rows.length ? rows.slice(0, 100).map(r => `<div class="tr-itd-row" ${r.k === 'reg' ? `data-action="stk-open" data-id="${h(p.id)}"` : `data-action="dl-doc" data-k="${r.k}" data-no="${h(r.no)}"`}><div><b>${h(r.n)}${r.no ? ' ' + h(r.no) : ''}</b><small>${h(new Date(r.d).toLocaleDateString('en-GB'))}</small></div><b>${h(String(r.q))}${r.u ? ' ' + h(r.u) : ''}</b><b>${r.a == null ? '' : cur() + ' ' + m(r.a)}</b></div>`).join('') : '<div class="art-empty"><div>No transactions yet.</div></div>'}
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


  // ---------------- Manage Companies ----------------
  let COF = 'all';
  A['tr-co-f'] = t => { COF = t.dataset.v; C().render(); };
  A['tr-co-more'] = () => E.helpers.modal('More Options', `<div class="modal-body"><div class="tr-opt" data-action="tr-co-rename">Rename Company</div><div class="tr-opt" data-action="tr-co-details">View All Details</div><div class="tr-opt" data-action="add-company">Add another Company</div>${(function () { try { const a = C().activeCoId ? C().activeCoId() : null; return a && a !== 'main' ? `<div class="tr-opt" data-action="co-delete" data-id="${a}" style="color:#D92D20">Delete this Company</div>` : ''; } catch (e) { return ''; } })()}</div>`);
  A['tr-co-rename'] = () => { E.helpers.modal('Rename Company', `<div class="modal-body"><div class="form-group"><label class="form-label">Company name</label><input class="form-input" id="trCoName" value="${h(C().settings.businessName || '')}" maxlength="80"></div><button class="btn btn-primary btn-block" data-action="tr-co-save">Save</button></div>`); };
  A['tr-co-save'] = () => { const v = (document.getElementById('trCoName') || {}).value || ''; if (!v.trim()) { C().toast('Enter a name'); return; } C().settings.businessName = v.trim(); C().persist(); C().closeModal(); C().toast('Renamed'); C().render(); };
  A['tr-co-details'] = () => { const c = C(), last = c.invoices.slice().sort((a, z) => new Date(z.date) - new Date(a.date))[0], wk = c.invoices.filter(i => Date.now() - new Date(i.date) < 7 * 864e5 && c.docSign(i) > 0).length; E.helpers.modal('View All Details', `<div class="modal-body tr-det"><p><span>Company</span> <b>${h(c.settings.businessName || '')}</b></p><p><span>Sales in last week</span> <b>${wk}</b></p><p><span>Last transaction date</span> <b>${last ? h(new Date(last.date).toLocaleDateString('en-GB')) : '—'}</b></p><p><span>Company type</span> <b>Original Company</b></p></div>`); };
  ['tr-co-f', 'tr-co-more', 'tr-co-rename', 'tr-co-save', 'tr-co-details', 'co-delete'].forEach(k => { E.perms[k] = 'settings'; });
  E.inputs['tr-co-q'] = el => { const q = el.value.trim().toLowerCase(); document.querySelectorAll('.tr-co-list .co-card').forEach(x => { x.style.display = !q || x.innerText.toLowerCase().includes(q) ? '' : 'none'; }); };
  function decorateCompanies(el) {
    const box = el.content; if (!box || box.querySelector('.tr-co-tools')) return;
    const cards = [...box.querySelectorAll('.co-card')]; if (!cards.length) return;
    const card = cards[0], act = cards.find(c => c.querySelector('.co-tag.on')) || card;   // the ⋯ menu acts on the open company
    const more = document.createElement('button'); more.className = 'tr-co-dots'; more.dataset.action = 'tr-co-more'; more.setAttribute('aria-label', 'More'); more.innerHTML = ST.dots; act.querySelector('.tags').appendChild(more);
    const tools = document.createElement('div'); tools.className = 'tr-co-tools';
    tools.innerHTML = `<div class="tr-search" style="margin:0"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.6" y2="16.6"/></svg><input data-in="tr-co-q" placeholder="Search Companies" autocomplete="off"></div>
      <div class="tr-co-pills">${[['all', 'All'], ['mine', 'My Companies'], ['shared', 'Shared Companies']].map(x => `<button class="${COF === x[0] ? 'on' : ''}" data-action="tr-co-f" data-v="${x[0]}">${x[1]}</button>`).join('')}</div>`;
    card.parentNode.insertBefore(tools, card); const wrap = document.createElement('div'); wrap.className = 'tr-co-list'; card.parentNode.insertBefore(wrap, card); cards.forEach(c => wrap.appendChild(c));
    if (COF === 'shared') { wrap.innerHTML = '<div class="art-empty"><div>No shared companies.</div></div>'; }
  }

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
    if (view === 'companies') decorateCompanies(el);
    if (view === 'notifications') {
      const bx = el.content; if (bx && !bx.querySelector('.tr-pills')) {
        const inner = bx.innerHTML;
        bx.innerHTML = `<div class="tr-pills"><button class="on" data-action="tr-nt" data-v="app">App Notifications</button><button data-action="tr-nt" data-v="txn">All Transactions</button></div><div id="trNt">${inner}</div><div id="trNt2" hidden><div class="art-empty"><div>Transactions with your supplier who is also a Billaura user will appear here</div></div></div>`;
      }
    }
    if (view === 'create-invoice') { const sb = document.getElementById('saveBar'); if (sb) sb.classList.add('tr-savebar'); if (el.right) el.right.innerHTML = `<button class="icon-btn" data-action="tr-sfmenu" aria-label="More">${ST.dots}</button>`; }
    if (view === 'item-detail' && IT) {
      el.right.innerHTML = C().can('items_edit') ? `<button class="icon-btn" data-action="edit-product" data-id="${h(IT)}" aria-label="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="#0A6FE0" stroke-width="2.2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button>` : '';
    }
    if (view === 'party-detail' && PD) {
      el.right.innerHTML = `<button class="icon-btn" data-action="edit-customer" data-id="${h(PD)}" aria-label="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button><button class="icon-btn" data-action="tr-pmenu" aria-label="More">${ST.dots}</button>`;
    }
  };
  A['tr-pmenu'] = () => { const cu = C().customers.find(x => x.id === PD); if (cu) A['pty-actions']({ dataset: { id: cu.id } }); };
  E.perms['tr-pmenu'] = null;
  A['tr-sfmenu'] = () => {
    const b = (a, l, x) => `<button class="tv-mi" data-action="${a}" ${x || ''}>${l}</button>`, v = (view, l) => `<button class="tv-mi" data-view="${view}">${l}</button>`;
    document.getElementById('modalRoot').innerHTML = `<div class="modal-overlay"><div class="modal-sheet"><div class="modal-handle"></div><div class="modal-header"><h3 class="modal-title">Options</h3><button class="modal-close" data-action="close-modal">&times;</button></div>
      ${b('tr-sf-clear', 'Clear all items')}${can('settings') ? v('txn-settings', 'Transaction settings') + v('print-settings', 'Print settings') + b('open-theme', 'Invoice theme &amp; colours') : ''}</div></div>`;
  };
  A['tr-sf-clear'] = () => { const L = window._docLines; if (L && L.length) { L.length = 0; if (window._docRender) window._docRender(); } C().closeModal(); C().toast('Items cleared'); };
  E.perms['tr-sfmenu'] = null; E.perms['tr-sf-clear'] = null;
  sync();
})();
