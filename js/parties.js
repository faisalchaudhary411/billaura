/* Billaura Parties: one list for customers and suppliers, party filters / sort / bulk messages,
   Party Details actions (More Actions, Send Reminder, Send Statement, Filter Transactions, Schedule Reminder).
   A party is the customer record. A supplier "twin" with the same name is created silently the first time you buy from the party,
   so purchases keep working and nobody has to add the same person twice. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const localDay = d => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const C = () => window.BillauraCore, A = E.actions;
  const h = s => C().escapeHtml(s), m = n => C().money(n), cur = () => C().settings.currency || 'Rs';
  const lc = s => String(s || '').trim().toLowerCase();
  const can = p => !p || C().can(p);
  const today = () => localDay();

  // ---------- state (kept while the app is open) ----------
  const PF = { recv: false, pay: false, groups: [] };   // All Parties filter
  let SORTAZ = false;                                   // Sort by name [A-Z]
  const TF = new Set();                                 // Party Details "Filter Transactions" kinds
  E.pty = { PF, TF, get sortAZ() { return SORTAZ; } };

  // ---------- supplier twin ----------
  const twin = cu => C().suppliers.find(s => lc(s.name) === lc(cu.name));
  E.pty.twin = twin;
  E.pty.ensureSupplier = cu => {
    let s = twin(cu);
    if (!s) { s = { id: C().uid(), name: cu.name, phone: cu.phone || '', address: cu.address || '', notes: '' }; C().suppliers.push(s); C().persist(); }
    else if (cu.phone && !s.phone) { s.phone = cu.phone; C().persist(); }
    return s;
  };
  const supDue = s => { if (!s) return 0; try { return C().supplierBalance(s).due || 0; } catch (e) { return 0; } };

  // net: + they owe you (You'll Get), - you owe them (You'll Give)
  E.pty.netOf = cu => {
    const b = C().customerBalance(cu.id, cu.name, cu.phone);
    return Math.round(((b.due || 0) - (b.credit || 0) - supDue(twin(cu))) * 100) / 100;
  };
  E.pty.rows = q => {
    const c = C(); q = lc(q);
    const custNames = new Set(c.customers.map(x => lc(x.name)));
    let rows = c.customers.map(x => {
      let last = ''; try { c.custDocs(x).forEach(i => { const d = String(i.date || '').slice(0, 10); if (d > last) last = d; }); } catch (e) {}
      const tw = twin(x);
      if (tw) c.purchases.forEach(p => { if (p.supplierId === tw.id || (!p.supplierId && lc(p.supplierName) === lc(tw.name))) { const d = String(p.date || '').slice(0, 10); if (d > last) last = d; } });
      return { x, t: 'c', net: E.pty.netOf(x), last, group: x.group || '' };
    });
    c.suppliers.forEach(s => {
      if (custNames.has(lc(s.name))) return;              // already shown as a party
      rows.push({ x: s, t: 's', net: -supDue(s), last: '', group: '' });
    });
    rows = rows.filter(r => !q || lc(r.x.name).includes(q) || String(r.x.phone || '').includes(q));
    if (PF.recv || PF.pay) rows = rows.filter(r => (PF.recv && r.net > 0.001) || (PF.pay && r.net < -0.001));
    if (PF.groups.length) rows = rows.filter(r => PF.groups.includes(r.group || 'General'));
    rows.sort((a, b) => SORTAZ ? lc(a.x.name).localeCompare(lc(b.x.name)) : ((b.last || '').localeCompare(a.last || '') || lc(a.x.name).localeCompare(lc(b.x.name))));
    return rows;
  };
  E.pty.filterCount = () => (PF.recv ? 1 : 0) + (PF.pay ? 1 : 0) + PF.groups.length;
  const groupsList = () => { const g = new Set(); C().customers.forEach(x => g.add(x.group || 'General')); g.add('General'); return [...g].sort(); };

  // ---------- generic sheets ----------
  const sheet = (title, inner, cls) => {
    document.getElementById('modalRoot').innerHTML = `<div class="modal-overlay"><div class="modal-sheet pty-sheet ${cls || ''}"><div class="modal-handle"></div>
      <div class="modal-header"><h3 class="modal-title">${h(title)}</h3><button class="modal-close" data-action="close-modal" aria-label="Close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div>${inner}</div></div>`;
  };
  const chk = (key, label, on) => `<label class="pty-chk"><span>${h(label)}</span><input type="checkbox" data-pty-k="${h(key)}" ${on ? 'checked' : ''}></label>`;
  const reopen = () => C().render();

  // ---------- All Parties: filter, more options, bulk ----------
  A['pty-filter'] = () => {
    sheet('Filter By', `<div class="pty-body">${chk('recv', 'Receivable', PF.recv)}${chk('pay', 'Payable', PF.pay)}
      <div class="pty-h">Party Groups</div>${groupsList().map(g => chk('g:' + g, g, PF.groups.includes(g))).join('')}</div>
      <div class="pty-foot"><button class="pty-btn pty-btn-l" data-action="pty-filter-clear">Clear</button><button class="pty-btn pty-btn-r" data-action="pty-filter-apply">Apply</button></div>`);
  };
  A['pty-filter-clear'] = () => { PF.recv = PF.pay = false; PF.groups = []; C().closeModal(); reopen(); };
  A['pty-filter-apply'] = () => {
    const bx = [...document.querySelectorAll('#modalRoot [data-pty-k]')];
    PF.recv = bx.some(b => b.dataset.ptyK === 'recv' && b.checked); PF.pay = bx.some(b => b.dataset.ptyK === 'pay' && b.checked);
    PF.groups = bx.filter(b => b.dataset.ptyK.startsWith('g:') && b.checked).map(b => b.dataset.ptyK.slice(2));
    C().closeModal(); reopen();
  };
  A['pty-more'] = () => {
    sheet('More Options', `<div class="pty-body"><div class="pty-opt" data-action="pty-bulk-rem">Bulk Payment Reminder</div><div class="pty-opt" data-action="pty-bulk-msg">Bulk Message</div><div class="pty-opt" data-action="pty-contacts">Import from Contacts</div>
      <label class="pty-chk"><span>Sort by Name [A-Z]</span><input type="checkbox" id="ptySort" ${SORTAZ ? 'checked' : ''} data-action="pty-sort"></label></div>`);
  };
  A['pty-sort'] = t => { SORTAZ = !!t.checked; C().closeModal(); reopen(); };
  const bulkRow = (r, kind) => {
    const x = r.x, ph = x.phone ? '' : ' pty-nophone';
    return `<div class="pty-brow${ph}" data-id="${h(x.id)}"><div><b>${h(x.name)}</b><small>${x.phone ? h(x.phone) : 'No phone number'}${kind === 'rem' ? ' · ' + h(cur()) + ' ' + m(r.net) : ''}</small></div>
      <button class="pty-send" data-action="pty-bulk-send" data-id="${h(x.id)}" data-kind="${kind}" ${x.phone ? '' : 'disabled'}>Send</button></div>`;
  };
  A['pty-bulk-rem'] = () => {
    const rows = E.pty.rows('').filter(r => r.t === 'c' && r.net > 0.001);
    sheet('Bulk Payment Reminder', `<div class="pty-body"><div class="pty-note">Tap Send on each party. WhatsApp opens with the reminder already written; come back here and tap the next one.</div>${rows.length ? rows.map(r => bulkRow(r, 'rem')).join('') : '<div class="doc-empty" style="padding:20px">Nobody owes you anything right now.</div>'}</div>`, 'pty-tall');
  };
  A['pty-bulk-msg'] = () => {
    const rows = E.pty.rows('').filter(r => r.t === 'c');
    sheet('Bulk Message', `<div class="pty-body"><textarea class="form-input" id="ptyMsg" rows="3" maxlength="500" placeholder="Type your message. {name} becomes the party name."></textarea>
      <div class="pty-note">Tap Send on each party to open WhatsApp with this message.</div>${rows.length ? rows.map(r => bulkRow(r, 'msg')).join('') : '<div class="doc-empty" style="padding:20px">No parties yet.</div>'}</div>`, 'pty-tall');
  };
  A['pty-bulk-send'] = t => {
    const cu = C().customers.find(x => x.id === t.dataset.id); if (!cu || !cu.phone) return;
    let text;
    if (t.dataset.kind === 'msg') { const v = (document.getElementById('ptyMsg') || {}).value || ''; if (!v.trim()) { C().toast('Type a message first'); return; } text = v.replace(/\{name\}/gi, cu.name); }
    else text = C().reminderText(cu);
    C().sendWhatsApp(cu.phone, text);
    t.textContent = 'Sent'; t.classList.add('done');
  };

  // ---------- Party Details: Send Reminder / Send Statement ----------
  const sms = (phone, text) => { const n = (phone || '').replace(/[^\d+]/g, ''); window.location.href = 'sms:' + n + '?body=' + encodeURIComponent(text); };
  const share = (title, text) => {
    if (navigator.share) { navigator.share({ title, text }).catch(() => {}); return; }
    try { navigator.clipboard.writeText(text); C().toast('Copied. Paste it in any app'); } catch (e) { C().toast('Sharing is not available here'); }
  };
  const shareSheet = (title, id, kind) => {
    const WA = '<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="#25A55F" stroke-width="1.8"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.6-2-1-1 .8c-1-.4-2-1.4-2.4-2.4l.8-1-1-2z" fill="#25A55F" stroke="none"/></svg>';
    const SM = '<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="#E5566B" stroke-width="1.8"><path d="M4 5h16v11H9l-5 4z"/><line x1="8" y1="9" x2="16" y2="9"/><line x1="8" y1="12.5" x2="13" y2="12.5"/></svg>';
    const SH = '<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="#8A93A6" stroke-width="1.8"><path d="M14 4l7 6-7 6v-4c-6 0-9 2-11 6 1-7 4-11 11-12z"/></svg>';
    sheet(title, `<div class="pty-3"><button data-action="pty-go" data-id="${h(id)}" data-kind="${kind}" data-ch="wa">${WA}<span>Whatsapp</span></button><i></i><button data-action="pty-go" data-id="${h(id)}" data-kind="${kind}" data-ch="sms">${SM}<span>SMS</span></button><i></i><button data-action="pty-go" data-id="${h(id)}" data-kind="${kind}" data-ch="share">${SH}<span>Share</span></button></div>`);
  };
  A['pty-remind'] = t => { const cu = C().customers.find(x => x.id === t.dataset.id); if (cu) shareSheet('Send Payment Reminder', cu.id, 'rem'); };
  A['pty-stmt'] = t => { const cu = C().customers.find(x => x.id === t.dataset.id); if (cu) shareSheet('Share Party Statement', cu.id, 'stmt'); };
  A['pty-go'] = t => {
    const cu = C().customers.find(x => x.id === t.dataset.id); if (!cu) return;
    const text = t.dataset.kind === 'rem' ? C().reminderText(cu) : C().statementText(cu);
    const ch = t.dataset.ch;
    if (ch === 'wa') { if (!cu.phone) { C().toast('Add the phone number first'); return; } C().sendWhatsApp(cu.phone, text); }
    else if (ch === 'sms') { if (!cu.phone) { C().toast('Add the phone number first'); return; } sms(cu.phone, text); }
    else share(cu.name, text);
    if (t.dataset.kind === 'rem') { (C().settings.remindedOn = C().settings.remindedOn || {})[cu.id] = today(); if (cu.remindOn && cu.remindOn <= today()) { cu.remindOn = undefined; } C().persist(); }
    C().closeModal();
  };

  // ---------- More Actions (3 dots) ----------
  A['pty-actions'] = t => {
    const cu = C().customers.find(x => x.id === t.dataset.id); if (!cu) return;
    const row = (ic, label, act) => `<div class="pty-ma" data-action="${act}" data-id="${h(cu.id)}"><span class="pty-ic">${ic}</span><span>${label}</span></div>`;
    const clock = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#1B6FD8" stroke-width="2"><circle cx="12" cy="13" r="7.5"/><polyline points="12 9 12 13 15 15"/><path d="M4 6l3-3M20 6l-3-3"/></svg>';
    const wa = '<svg viewBox="0 0 24 24" width="28" height="28"><circle cx="12" cy="12" r="11" fill="#25A55F"/><path d="M12 6a6 6 0 0 0-5.2 9L6 18l3.100-.8A6 6 0 1 0 12 6z" fill="none" stroke="#fff" stroke-width="1.6"/></svg>';
    const pdf = '<svg viewBox="0 0 24 24" width="28" height="28"><rect x="2" y="2" width="20" height="20" rx="4" fill="#E5483B"/><text x="12" y="15" font-size="7" font-weight="700" fill="#fff" text-anchor="middle" font-family="Arial">Pdf</text></svg>';
    const st = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#3A3F52" stroke-width="1.8"><rect x="5" y="4" width="14" height="17" rx="2"/><rect x="9" y="2" width="6" height="4" rx="1"/><line x1="9" y1="17" x2="9" y2="13"/><line x1="12" y1="17" x2="12" y2="10"/><line x1="15" y1="17" x2="15" y2="14"/></svg>';
    sheet('More Actions', `<div class="pty-body pty-mabody">${row(clock, 'Schedule Reminder', 'pty-sched')}${row(wa, 'Chat on WhatsApp', 'pty-chat')}${row(pdf, 'Send PDF', 'pty-pdf')}${row(st, 'Party Statement', 'pty-ledger')}</div>`);
  };
  A['pty-chat'] = t => { const cu = C().customers.find(x => x.id === t.dataset.id); if (!cu) return; if (!cu.phone) { C().toast('Add the phone number first'); return; } C().sendWhatsApp(cu.phone, ''); C().closeModal(); };
  A['pty-pdf'] = t => { const cu = C().customers.find(x => x.id === t.dataset.id); if (cu) { C().closeModal(); C().statementPDF(cu); } };
  A['pty-ledger'] = t => { const cu = C().customers.find(x => x.id === t.dataset.id); if (cu) C().openStatement(cu); };
  A['pty-sched'] = t => {
    const cu = C().customers.find(x => x.id === t.dataset.id); if (!cu) return;
    const d = localDay(new Date(Date.now() + 3 * 864e5));
    sheet('Schedule Reminder', `<div class="pty-body"><div class="pty-note">Billaura shows this reminder on the home screen when you open the app on or after the date you pick.</div>
      <div class="form-group"><label class="form-label">Remind me on</label><input class="form-input" type="date" id="ptyRemDate" min="${today()}" value="${h(cu.remindOn || d)}"></div>
      <button class="btn btn-primary btn-block" data-action="pty-sched-save" data-id="${h(cu.id)}">Save reminder</button>
      ${cu.remindOn ? `<button class="btn btn-ghost btn-block mt-12" data-action="pty-sched-clear" data-id="${h(cu.id)}">Remove reminder</button>` : ''}</div>`);
  };
  A['pty-sched-save'] = t => { const cu = C().customers.find(x => x.id === t.dataset.id), v = (document.getElementById('ptyRemDate') || {}).value; if (!cu || !v) return; cu.remindOn = v; cu.updatedAt = new Date().toISOString(); C().persist(); C().closeModal(); C().toast('Reminder set for ' + C().formatDate(v)); reopen(); };
  A['pty-sched-clear'] = t => { const cu = C().customers.find(x => x.id === t.dataset.id); if (!cu) return; cu.remindOn = undefined; cu.updatedAt = new Date().toISOString(); C().persist(); C().closeModal(); C().toast('Reminder removed'); reopen(); };
  // due reminders appear once per day at the top of Home
  E.pty.dueReminders = () => C().customers.filter(x => x.remindOn && x.remindOn <= today());
  A['pty-rem-open'] = t => { const cu = C().customers.find(x => x.id === t.dataset.id); if (cu) shareSheet('Send Payment Reminder', cu.id, 'rem'); };
  A['pty-rem-skip'] = t => { const cu = C().customers.find(x => x.id === t.dataset.id); if (cu) { cu.remindOn = undefined; C().persist(); reopen(); } };

  // ---------- Filter Transactions (Party Details) ----------
  const KINDS = [['sale', 'Sale'], ['estimate', 'Estimate / Sale Order'], ['return', 'Credit Note (Sale Return)'], ['purchase', 'Purchase']];
  A['pty-tf'] = () => {
    sheet('Filter Transactions', `<div class="pty-body">${KINDS.map(k => chk('k:' + k[0], k[1], TF.has(k[0]))).join('')}</div>
      <div class="pty-foot"><button class="pty-btn pty-btn-l" data-action="pty-tf-clear">Clear</button><button class="pty-btn pty-btn-r" data-action="pty-tf-apply">Apply</button></div>`);
  };
  A['pty-tf-clear'] = () => { TF.clear(); C().closeModal(); reopen(); };
  A['pty-tf-apply'] = () => { TF.clear(); document.querySelectorAll('#modalRoot [data-pty-k]').forEach(b => { if (b.checked) TF.add(b.dataset.ptyK.slice(2)); }); C().closeModal(); reopen(); };

  // ---------- pay opening balance / pay supplier twin ----------
  A['pty-pay'] = t => {
    const cu = C().customers.find(x => x.id === t.dataset.id); if (!cu) return;
    const tw = twin(cu), due = supDue(tw), open = Math.max(0, -C().openSigned(cu));
    if (!(due > 0.001) && !(open > 0.001)) { C().toast('You owe nothing to this party'); return; }
    if (due > 0.001 && !(open > 0.001)) { C().closeModal(); const b = document.createElement('button'); b.dataset.action = 'pay-supplier'; b.dataset.id = tw.id; b.style.display = 'none'; document.body.appendChild(b); b.click(); b.remove(); return; }
    sheet('Pay ' + cu.name, `<form id="ptyPayForm" autocomplete="off" class="pty-body"><div class="pty-note">You owe ${h(cur())} ${m(open)} from the opening balance${due > 0.001 ? ' and ' + h(cur()) + ' ' + m(due) + ' on purchases (pay purchases from the Purchases page)' : ''}.</div>
      <div class="form-group"><label class="form-label">Amount (${h(cur())})</label><input class="form-input" id="ptyPayAmt" type="number" inputmode="decimal" min="0" step="any" value="${open}"></div>
      <div class="chip-row mb-8" id="ptyPayMode">${['Cash', 'Bank', 'Online', 'Cheque'].map((x, i) => `<button type="button" class="cat-chip${i ? '' : ' active'}" data-mode="${x}">${x}</button>`).join('')}</div>
      <button type="submit" class="btn btn-primary btn-block">Save payment</button></form>`);
    let mode = 'Cash';
    document.querySelectorAll('#ptyPayMode .cat-chip').forEach(b => b.addEventListener('click', () => { mode = b.dataset.mode; document.querySelectorAll('#ptyPayMode .cat-chip').forEach(x => x.classList.toggle('active', x === b)); }));
    document.getElementById('ptyPayForm').addEventListener('submit', e => {
      e.preventDefault();
      const amt = Math.round((parseFloat(document.getElementById('ptyPayAmt').value) || 0) * 100) / 100;
      if (amt <= 0) { C().toast('Enter an amount'); return; }
      if (amt > open + 0.001) { C().toast('Opening balance owed is only ' + m(open)); return; }
      C().settleOpening(cu, amt, mode, '', new Date().toISOString()); C().persist(); C().closeModal(); C().toast('Payment saved'); reopen();
    });
  };
  ['pty-filter', 'pty-filter-clear', 'pty-filter-apply', 'pty-more', 'pty-sort', 'pty-bulk-rem', 'pty-bulk-msg', 'pty-bulk-send', 'pty-remind', 'pty-stmt', 'pty-go', 'pty-actions', 'pty-chat', 'pty-pdf', 'pty-ledger', 'pty-sched', 'pty-sched-save', 'pty-sched-clear', 'pty-rem-open', 'pty-rem-skip', 'pty-tf', 'pty-tf-clear', 'pty-tf-apply', 'pty-pay'].forEach(k => { E.perms[k] = null; });
})();
