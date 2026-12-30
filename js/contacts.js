/* Billaura: add parties from the phone's contacts.
   Android app: reads the contacts through the Contacts plugin (asks permission once).
   Chrome on Android: the browser's own contact picker.   Anywhere else: choose a .vcf (vCard) file exported from Contacts. */
(function () {
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, A = E.actions;
  const h = s => C().escapeHtml(s);
  const dg = s => String(s || '').replace(/\D/g, '').slice(-10);
  let LIST = [], SEL = new Set(), Q = '';

  const have = () => {
    const names = new Set(C().customers.map(c => c.name.trim().toLowerCase())), phones = new Set(C().customers.map(c => dg(c.phone)).filter(Boolean));
    return c => (c.name && names.has(c.name.trim().toLowerCase())) || (dg(c.phone) && phones.has(dg(c.phone)));
  };
  function fromVcf(text) {
    const out = [], cards = String(text || '').split(/BEGIN:VCARD/i).slice(1);
    cards.forEach(c => {
      const un = c.replace(/\r?\n[ \t]/g, '');
      const fn = /^FN[^:]*:(.*)$/im.exec(un), n = /^N[^:]*:(.*)$/im.exec(un), tel = /^TEL[^:]*:(.*)$/im.exec(un);
      let name = fn ? fn[1].trim() : (n ? n[1].split(';').filter(Boolean).reverse().join(' ').trim() : '');
      out.push({ name, phone: tel ? tel[1].trim() : '' });
    });
    return out.filter(c => c.name || c.phone);
  }
  function pickVcf() {
    return new Promise((res, rej) => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = '.vcf,text/vcard,text/x-vcard,text/directory';
      i.onchange = () => { const f = i.files && i.files[0]; if (!f) return rej(new Error('cancel')); const r = new FileReader(); r.onload = () => res(fromVcf(r.result)); r.onerror = rej; r.readAsText(f); };
      i.click();
    });
  }
  async function load() {
    if (window.BillauraNative && BillauraNative.pickContacts) return BillauraNative.pickContacts();
    if (navigator.contacts && navigator.contacts.select) {
      const r = await navigator.contacts.select(['name', 'tel'], { multiple: true });
      return r.map(c => ({ name: (c.name && c.name[0]) || '', phone: (c.tel && c.tel[0]) || '' })).filter(c => c.name || c.phone);
    }
    return pickVcf();
  }
  function rows() {
    const q = Q.trim().toLowerCase(), dup = have();
    const shown = LIST.map((c, i) => ({ c, i })).filter(x => !q || (x.c.name + ' ' + x.c.phone).toLowerCase().includes(q));
    return shown.slice(0, 300).map(({ c, i }) => {
      const d = dup(c), on = SEL.has(i);
      return `<div class="ct-row ${d ? 'ct-dup' : ''}" data-action="ct-tog" data-i="${i}"><span class="ct-ck ${on ? 'on' : ''}">${on ? '✓' : ''}</span><div class="ct-nm"><b>${h(c.name || c.phone)}</b><span>${h(c.name ? c.phone : '')}${d ? ' · already in Parties' : ''}</span></div></div>`;
    }).join('') + (shown.length > 300 ? `<div class="pty-note">Showing 300 of ${shown.length}. Search to narrow down.</div>` : '') + (shown.length ? '' : '<div class="pty-note">No contacts match.</div>');
  }
  function head() { const n = SEL.size; return `<button class="btn btn-primary btn-block" data-action="ct-import" ${n ? '' : 'disabled'}>Add ${n || ''} part${n === 1 ? 'y' : 'ies'}</button>`; }
  function show() {
    document.getElementById('modalRoot').innerHTML = `<div class="modal-overlay"><div class="modal-sheet pty-sheet"><div class="modal-handle"></div>
      <div class="modal-header"><h3 class="modal-title">Import from contacts</h3><button class="modal-close" data-action="close-modal" aria-label="Close">✕</button></div>
      <div class="pty-body" style="display:flex;flex-direction:column;min-height:0"><input class="search-input" data-in="ct-q" type="search" placeholder="Search ${LIST.length} contacts…" autocomplete="off" style="margin:0 0 8px">
      <div class="ct-bar"><button type="button" class="btn btn-outline btn-sm" data-action="ct-all">Select all shown</button><button type="button" class="btn btn-outline btn-sm" data-action="ct-none">Clear</button></div>
      <div id="ctList" style="overflow:auto;flex:1;-webkit-overflow-scrolling:touch">${rows()}</div></div>
      <div class="modal-actions" id="ctFoot" style="padding:10px 0 0">${head()}</div></div></div>`;
  }
  const refresh = () => { const l = document.getElementById('ctList'); if (l) l.innerHTML = rows(); const f = document.getElementById('ctFoot'); if (f) f.innerHTML = head(); };
  A['pty-contacts'] = async () => {
    try {
      C().toast && 0;
      const list = await load();
      if (!list || !list.length) { C().toast('No contacts found'); return; }
      const dup = have(), seen = new Set();
      LIST = list.filter(c => { const k = (c.name || '').toLowerCase() + '|' + dg(c.phone); if (seen.has(k)) return false; seen.add(k); return true; })
        .sort((a, b) => (a.name || a.phone).localeCompare(b.name || b.phone));
      SEL = new Set(); Q = ''; show();
    } catch (e) {
      const m = String(e && e.message || e);
      if (/cancel|abort/i.test(m) || (e && e.name === 'AbortError')) return;
      C().toast(/denied/i.test(m) ? 'Allow Contacts permission in phone settings to import' : /no-plugin/.test(m) ? 'Update the Billaura app to import contacts' : 'Could not read contacts');
    }
  };
  A['ct-tog'] = t => { const i = +t.dataset.i; if (SEL.has(i)) SEL.delete(i); else SEL.add(i); refresh(); };
  A['ct-all'] = () => { const q = Q.trim().toLowerCase(), dup = have(); LIST.forEach((c, i) => { if (!dup(c) && (!q || (c.name + ' ' + c.phone).toLowerCase().includes(q))) SEL.add(i); }); refresh(); };
  A['ct-none'] = () => { SEL.clear(); refresh(); };
  E.inputs['ct-q'] = el => { Q = el.value; refresh(); };
  A['ct-import'] = () => {
    const c = C(), dup = have(); let added = 0, skipped = 0, limit = false;
    [...SEL].sort((a, b) => a - b).forEach(i => {
      const x = LIST[i]; if (!x || dup(x)) { skipped++; return; }
      if (window.HisablyFreemium && !HisablyFreemium.canAdd('customers', c.customers.length).ok) { limit = true; return; }
      c.customers.push({ id: c.uid(), name: (x.name || x.phone).trim(), phone: x.phone || '', address: '', notes: '' }); added++;
      dup(x); // later rows in the same import compare against the new list
    });
    c.persist(); c.closeModal(); c.render();
    c.toast(added + ' part' + (added === 1 ? 'y' : 'ies') + ' added' + (skipped ? ', ' + skipped + ' already there' : '') + (limit ? '. Free plan limit reached' : ''));
  };
  ['pty-contacts', 'ct-tog', 'ct-all', 'ct-none', 'ct-import'].forEach(k => { E.perms[k] = 'parties'; });
  const st = document.createElement('style');
  st.textContent = '.ct-bar{display:flex;gap:8px;margin-bottom:8px}.ct-row{display:flex;align-items:center;gap:12px;padding:11px 4px;border-bottom:1px solid #EEF1F6}.ct-row:active{background:#F4F6FA}.ct-dup{opacity:.5}.ct-ck{width:22px;height:22px;border:2px solid #B9C1D3;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;color:#fff;font-size:14px;flex:none}.ct-ck.on{background:#2A5BD7;border-color:#2A5BD7}.ct-nm{display:flex;flex-direction:column;min-width:0}.ct-nm b{font-size:15px;color:#2F3347}.ct-nm span{font-size:12.5px;color:#7A8299}';
  document.head.appendChild(st);
})();
