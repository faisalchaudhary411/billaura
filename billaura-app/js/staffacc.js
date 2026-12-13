/* Billaura staff accounts: the owner creates a real login for each staff member.
   Permissions live on the server (see supabase/staff.sql) and are checked there, so they cannot be edited from the phone.
   Talks to the "staff" Edge Function through HisablyCloud.staffCall. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, H = () => E.helpers, A = E.actions;
  const h = s => C().escapeHtml(s), toast = (t, ms) => C().toast(t, ms);
  const CL = () => window.HisablyCloud;

  const PERMS = [['sales', 'Create sales & quotations'], ['returns', 'Sale returns'], ['receive_payment', 'Receive payments'],
    ['discount', 'Change price, discount & tax on a bill'], ['delete', 'Delete transactions & items'], ['items_view', 'View items & stock'],
    ['items_edit', 'Add / edit items & stock'], ['parties', 'Customers & suppliers'], ['purchases', 'Purchases'], ['expenses', 'Expenses'],
    ['reports', 'Reports & dashboard'], ['banks', 'Bank, cash & loans'], ['export', 'Backup & export'], ['settings', 'Business settings']];
  const roles = () => C().ROLES;
  let ST = { loaded: false, loading: false, list: [], err: '' }, EDIT = null;

  async function load() {
    ST.loading = true; ST.err = '';
    try { ST.list = (await CL().staffCall('list')).staff || []; ST.loaded = true; }
    catch (e) { ST.err = e.message || 'Could not load staff'; ST.loaded = true; }
    ST.loading = false; H().redraw();
  }
  const roleName = k => (roles()[k] || { name: k === 'custom' ? 'Custom' : (k || 'Staff') }).name;
  const ago = iso => { if (!iso) return 'never signed in'; const d = Math.floor((Date.now() - new Date(iso)) / 864e5); return 'last sign-in ' + (d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'); };

  E.views['staff-accounts'] = {
    title: 'Staff Accounts', perm: 'owner',
    html() {
      const signed = CL() && CL().ready() && CL().getSession();
      if (!signed) return '<div class="fade-in" style="padding:16px"><div class="doc-empty" style="padding:24px">Sign in to your cloud account first (Menu → Cloud account). Staff logins live in your shop account.</div></div>';
      if (!ST.loaded && !ST.loading) setTimeout(load, 0);
      const rows = ST.list.map(s => `<div class="list-row" data-action="sa-open" data-id="${h(s.id)}"><div class="list-row-left"><div><div class="list-row-label">${h(s.name || s.email)}${s.disabled ? ' <span class="text-sm" style="color:var(--danger)">· disabled</span>' : ''}</div><div class="text-sm text-secondary">${h(roleName(s.role))} · ${h(s.email)}</div><div class="text-sm text-secondary">${h(ago(s.last_sign_in_at))}</div></div></div><span class="text-secondary">›</span></div>`).join('');
      return `<div class="fade-in" style="padding:12px 16px 40px">
        <div class="text-sm text-secondary" style="margin-bottom:10px">Each staff member signs in with their own email and password. What they may do is stored on the server, so it cannot be changed from their phone. You can disable or remove a login at any time.</div>
        <button class="btn btn-primary btn-block" data-action="sa-new">+ Add staff</button>
        <div style="margin-top:12px">${ST.err ? `<div class="doc-empty" style="padding:16px;color:var(--danger)">${h(ST.err)}</div>` : ST.loading && !ST.list.length ? '<div class="doc-empty" style="padding:16px">Loading…</div>' : rows || '<div class="doc-empty" style="padding:16px">No staff accounts yet.</div>'}</div>
        <button class="btn btn-outline btn-block" style="margin-top:12px" data-action="sa-reload">Refresh</button></div>`;
    }
  };
  A['sa-reload'] = () => { ST.loaded = false; ST.list = []; H().redraw(); };

  // ----- add / edit form -----
  const permBoxes = set => `<div id="saPerms" style="display:grid;gap:6px;margin-top:6px">${PERMS.map(p => `<label style="display:flex;gap:8px;align-items:center;font-size:0.9rem"><input type="checkbox" data-p="${p[0]}"${set.has(p[0]) ? ' checked' : ''}> ${h(p[1])}</label>`).join('')}</div>`;
  const roleChips = cur => `<div class="chip-row" style="display:flex;flex-wrap:wrap;gap:6px;margin:6px 0">${Object.keys(roles()).filter(k => k !== 'custom').map(k => `<button type="button" class="cat-chip${cur === k ? ' active' : ''}" data-action="sa-role" data-v="${k}">${h(roles()[k].name)}</button>`).join('')}</div>`;
  const form = (s, isNew) => {
    EDIT = { id: s && s.id, role: (s && s.role) || 'cashier', isNew };
    const set = new Set(s ? s.perms : roles().cashier.perms);
    H().modal(isNew ? 'Add staff' : 'Edit · ' + h(s.name || s.email), `<div class="modal-body">
      <div class="doc-label">Name</div><input class="form-input" id="saName" maxlength="60" value="${h((s && s.name) || '')}" autocomplete="off">
      ${isNew ? `<div class="doc-label" style="margin-top:10px">Email (their login)</div><input class="form-input" id="saEmail" type="email" autocomplete="off" autocapitalize="off">
      <div class="doc-label" style="margin-top:10px">Password (min 8 characters)</div><div style="display:flex;gap:8px"><input class="form-input" id="saPw" type="text" autocomplete="off" autocapitalize="off" style="flex:1"><button type="button" class="btn btn-secondary btn-sm" data-action="sa-gen">Generate</button></div>` : ''}
      <div class="doc-label" style="margin-top:10px">Role</div>${roleChips(EDIT.role)}
      <div class="text-sm text-secondary">Pick a role, then adjust the boxes if you like.</div>${permBoxes(set)}
      <button class="btn btn-primary btn-block" style="margin-top:14px" data-action="sa-save">${isNew ? 'Create login' : 'Save'}</button></div>`);
  };
  A['sa-new'] = () => form(null, true);
  A['sa-gen'] = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint32Array(8)); const el = document.getElementById('saPw'); if (el) el.value = Array.from(r, x => a[x % a.length]).join(''); };
  A['sa-role'] = t => {
    EDIT.role = t.dataset.v; const set = new Set((roles()[EDIT.role] || { perms: [] }).perms);
    document.querySelectorAll('#saPerms [data-p]').forEach(c => { c.checked = set.has(c.dataset.p); });
    document.querySelectorAll('[data-action="sa-role"]').forEach(b => b.classList.toggle('active', b === t));
  };
  const pickedPerms = () => Array.from(document.querySelectorAll('#saPerms [data-p]')).filter(c => c.checked).map(c => c.dataset.p);
  const roleFor = perms => { const k = Object.keys(roles()).find(r => r !== 'custom' && roles()[r].perms.length === perms.length && roles()[r].perms.every(p => perms.includes(p))); return k || 'custom'; };

  A['sa-save'] = async () => {
    if (!EDIT) return;
    const name = (document.getElementById('saName').value || '').trim(), perms = pickedPerms(), role = roleFor(perms);
    if (!name) { toast('Enter a name'); return; }
    if (!perms.length) { toast('Pick at least one permission'); return; }
    try {
      if (EDIT.isNew) {
        const email = (document.getElementById('saEmail').value || '').trim().toLowerCase(), password = (document.getElementById('saPw').value || '').trim();
        if (!email) { toast('Enter their email'); return; }
        if (password.length < 8) { toast('Password needs at least 8 characters'); return; }
        toast('Creating…'); await CL().staffCall('create', { name, email, password, role, perms });
        C().closeModal(); ST.loaded = false; ST.list = [];
        H().modal('Login created', `<div class="modal-body"><div style="line-height:1.6"><b>${h(name)}</b> can now sign in.<br>Email: <b>${h(email)}</b><br>Password: <b>${h(password)}</b></div><div class="text-sm text-secondary" style="margin:8px 0">Save or share this now. The password is not shown again, but you can set a new one any time.</div>
          <button class="btn btn-primary btn-block" data-action="sa-share" data-e="${h(email)}" data-p="${h(password)}" data-n="${h(name)}">Share login</button>
          <button class="btn btn-outline btn-block" style="margin-top:8px" data-action="sa-done">Done</button></div>`);
      } else {
        await CL().staffCall('update', { id: EDIT.id, name, role, perms });
        toast('Saved'); C().closeModal(); ST.loaded = false; ST.list = []; H().redraw();
      }
    } catch (e) { toast(e.message || 'Failed', 5000); }
  };
  A['sa-share'] = t => H().shareAny(`Billaura login for ${t.dataset.n}\nApp: ${location.href.split('#')[0].split('?')[0]}\nEmail: ${t.dataset.e}\nPassword: ${t.dataset.p}\nPlease change nothing; ask the owner for a new password if needed.`);
  A['sa-done'] = () => { C().closeModal(); H().redraw(); };

  // ----- one staff member -----
  const find = id => ST.list.find(x => x.id === id);
  A['sa-open'] = t => {
    const s = find(t.dataset.id); if (!s) return;
    H().modal(h(s.name || s.email), `<div class="modal-body"><div class="text-sm text-secondary" style="margin-bottom:10px">${h(s.email)} · ${h(roleName(s.role))}${s.disabled ? ' · <b style="color:var(--danger)">disabled</b>' : ''}</div>
      <button class="btn btn-secondary btn-block" data-action="sa-edit" data-id="${h(s.id)}">Edit name & permissions</button>
      <button class="btn btn-secondary btn-block" style="margin-top:8px" data-action="sa-pw" data-id="${h(s.id)}">Set a new password</button>
      <button class="btn btn-secondary btn-block" style="margin-top:8px" data-action="sa-toggle" data-id="${h(s.id)}">${s.disabled ? 'Enable this login' : 'Disable this login'}</button>
      <button class="btn btn-ghost btn-block" style="margin-top:8px;color:var(--danger)" data-action="sa-rm" data-id="${h(s.id)}">Remove staff</button></div>`);
  };
  A['sa-edit'] = t => { const s = find(t.dataset.id); if (s) { C().closeModal(); setTimeout(() => form(s, false), 150); } };
  A['sa-pw'] = t => {
    const s = find(t.dataset.id); if (!s) return; EDIT = { id: s.id };
    C().closeModal();
    setTimeout(() => H().modal('New password · ' + h(s.name || s.email), `<div class="modal-body"><div style="display:flex;gap:8px"><input class="form-input" id="saPw" type="text" autocomplete="off" autocapitalize="off" placeholder="Min 8 characters" style="flex:1"><button type="button" class="btn btn-secondary btn-sm" data-action="sa-gen">Generate</button></div>
      <button class="btn btn-primary btn-block" style="margin-top:12px" data-action="sa-pw-ok" data-id="${h(s.id)}">Save password</button></div>`), 150);
  };
  A['sa-pw-ok'] = async t => {
    const pw = (document.getElementById('saPw').value || '').trim(); if (pw.length < 8) { toast('Password needs at least 8 characters'); return; }
    try { await CL().staffCall('reset_password', { id: t.dataset.id, password: pw }); const s = find(t.dataset.id);
      C().closeModal(); H().modal('Password changed', `<div class="modal-body"><div style="line-height:1.6">New password: <b>${h(pw)}</b></div><button class="btn btn-primary btn-block" style="margin-top:10px" data-action="sa-share" data-e="${h(s ? s.email : '')}" data-p="${h(pw)}" data-n="${h(s ? s.name : '')}">Share login</button><button class="btn btn-outline btn-block" style="margin-top:8px" data-action="sa-done">Done</button></div>`);
    } catch (e) { toast(e.message || 'Failed', 5000); }
  };
  A['sa-toggle'] = async t => {
    const s = find(t.dataset.id); if (!s) return;
    try { await CL().staffCall('set_disabled', { id: s.id, disabled: !s.disabled }); toast(s.disabled ? 'Enabled' : 'Disabled. They are blocked now.'); C().closeModal(); ST.loaded = false; ST.list = []; H().redraw(); }
    catch (e) { toast(e.message || 'Failed', 5000); }
  };
  A['sa-rm'] = async t => {
    const s = find(t.dataset.id); if (!s) return;
    if (!(await C().askConfirm('Remove ' + (s.name || s.email) + '? Their login stops working. Bills they made stay.', { title: 'Remove staff' }))) return;
    try { await CL().staffCall('remove', { id: s.id }); toast('Removed'); C().closeModal(); ST.loaded = false; ST.list = []; H().redraw(); }
    catch (e) { toast(e.message || 'Failed', 5000); }
  };
  Object.keys(A).filter(k => /^sa-/.test(k)).forEach(k => { E.perms[k] = 'owner'; });

  // a staff login can sign out (the generic sign-out action is owner-only)
  A['sa-signout'] = async () => {
    toast('Signing out…');
    try { await Promise.race([C().syncNow ? C().syncNow() : Promise.resolve(), new Promise(r => setTimeout(r, 4000))]); await CL().signOut(); if (window.HisablyFreemium) HisablyFreemium.clearSession(); } catch (e) {}
    location.reload();
  };
  E.perms['sa-signout'] = null;
  const prevRows = E.staffRows;
  E.staffRows = function () { const r = prevRows ? prevRows() : []; if (CL() && CL().staffProfile && CL().staffProfile()) r.push(['Sign out', 'data-action="sa-signout"']); return r; };
})();
