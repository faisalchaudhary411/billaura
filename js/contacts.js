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
  // ---- fast list: wait screen right away, 5-minute cache, one-pass de-dupe, only ~40 rows in the DOM (more load as you scroll) ----
  const PAGE = 40; let CACHE = null, SHOWN = [], DUP = null, NONUM = false, SHOWN_N = 0, _qt = 0;
  const CMP = (typeof Intl !== 'undefined' && Intl.Collator) ? new Intl.Collator(undefined, { sensitivity: 'base', numeric: true }).compare : (x, y) => x < y ? -1 : x > y ? 1 : 0;
  E.ctClear = () => { CACHE = null; };
  const prep = c => { c._s = ((c.name || '') + ' ' + (c.phone || '')).toLowerCase(); return c; };
  function build(list) {
    const seen = new Set(), out = [];
    for (let k = 0; k < list.length; k++) { const c = list[k], key = (c.name || '').toLowerCase() + '|' + dg(c.phone); if (seen.has(key)) continue; seen.add(key); out.push(prep(c)); }
    out.sort((a, b) => CMP(a.name || a.phone, b.name || b.phone));
    return out;
  }
  function compute() {
    const q = Q.trim().toLowerCase(); DUP = have();
    SHOWN = []; for (let i = 0; i < LIST.length; i++) { const c = LIST[i]; if ((NONUM || dg(c.phone)) && (!q || c._s.includes(q))) SHOWN.push(i); }
  }
  const rowHTML = i => {
    const c = LIST[i], d = DUP(c), on = SEL.has(i);
    return `<div class="ct-row ${d ? 'ct-dup' : ''}" data-action="ct-tog" data-i="${i}"><span class="ct-ck ${on ? 'on' : ''}">${on ? '✓' : ''}</span><div class="ct-nm"><b>${h(c.name || c.phone)}</b><span>${h(c.name ? c.phone : '')}</span></div>${d ? '<em class="ct-tag">Already added</em>' : ''}</div>`;
  };
  function drawMore() {
    const l = document.getElementById('ctList'); if (!l) return;
    const old = l.querySelector('.ct-more'); if (old) old.remove();
    const end = Math.min(SHOWN.length, SHOWN_N + PAGE); let html = '';
    for (let k = SHOWN_N; k < end; k++) html += rowHTML(SHOWN[k]);
    SHOWN_N = end; l.insertAdjacentHTML('beforeend', html);
    if (SHOWN_N < SHOWN.length) l.insertAdjacentHTML('beforeend', '<div class="ct-more" style="height:1px"></div>');
    watch();
  }
  let _io = null;
  function watch() {
    const l = document.getElementById('ctList'), m = l && l.querySelector('.ct-more'); if (_io) { _io.disconnect(); _io = null; }
    if (m && 'IntersectionObserver' in window) { _io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) drawMore(); }, { root: l, rootMargin: '500px' }); _io.observe(m); }
  }
  function foot() { const n = SEL.size; return `<button class="btn btn-primary btn-block" data-action="ct-import" ${n ? '' : 'disabled'}>Add ${n || ''} part${n === 1 ? 'y' : 'ies'}</button>`; }
  const count = () => { const e = document.getElementById('ctCount'); if (e) e.textContent = SHOWN.length + ' of ' + LIST.length + ' contacts' + (NONUM ? '' : ' with a number'); };
  function refresh(keepScroll) {
    compute(); const l = document.getElementById('ctList'); if (!l) return;
    SHOWN_N = 0; l.innerHTML = ''; if (!keepScroll) l.scrollTop = 0;
    if (!SHOWN.length) l.innerHTML = '<div class="pty-note">No contacts match.</div>'; else drawMore();
    count(); const f = document.getElementById('ctFoot'); if (f) f.innerHTML = foot();
  }
  function show() {
    document.getElementById('modalRoot').innerHTML = `<div class="modal-overlay"><div class="modal-sheet pty-sheet"><div class="modal-handle"></div>
      <div class="modal-header"><h3 class="modal-title">Import from contacts</h3><button class="modal-close" data-action="close-modal" aria-label="Close">✕</button></div>
      <div class="pty-body" style="display:flex;flex-direction:column;min-height:0"><input class="search-input" data-in="ct-q" type="search" placeholder="Search ${LIST.length} contacts…" autocomplete="off" style="margin:0 0 8px">
      <div class="ct-bar"><button type="button" class="btn btn-outline btn-sm" data-action="ct-all">Select all shown</button><button type="button" class="btn btn-outline btn-sm" data-action="ct-none">Clear</button><button type="button" class="btn btn-outline btn-sm" data-action="ct-nonum">${NONUM ? 'Hide' : 'Show'} no-number</button><button type="button" class="btn btn-outline btn-sm" data-action="ct-reload" aria-label="Reload contacts">↻</button></div>
      <div id="ctCount" class="ct-count"></div>
      <div id="ctList" style="overflow:auto;flex:1;-webkit-overflow-scrolling:touch;min-height:200px"></div></div>
      <div class="modal-actions" id="ctFoot" style="padding:10px 0 0">${foot()}</div></div></div>`;
    refresh();
  }
  const waitBox = msg => { document.getElementById('modalRoot').innerHTML = `<div class="modal-overlay"><div class="modal-sheet pty-sheet ct-wait"><div class="modal-handle"></div><div class="ct-spin"></div><b>${msg}</b><small>Large address books can take a few seconds the first time.</small></div></div>`; };
  async function open(force) {
    try {
      if (!force && CACHE && Date.now() - CACHE.t < 300000) { LIST = CACHE.list; SEL = new Set(); Q = ''; show(); return; }
      waitBox('Reading your contacts…');
      await new Promise(r => setTimeout(r, 30));           // let the wait screen paint before the heavy part
      const list = await load();
      if (!list || !list.length) { C().closeModal(); C().toast('No contacts found'); return; }
      LIST = build(list); CACHE = { t: Date.now(), list: LIST };
      SEL = new Set(); Q = ''; show();
    } catch (e) {
      C().closeModal();
      const m = String(e && e.message || e);
      if (/cancel|abort/i.test(m) || (e && e.name === 'AbortError')) return;
      C().toast(/denied/i.test(m) ? 'Allow Contacts permission in phone settings to import' : /no-plugin/.test(m) ? 'Update the Billaura app to import contacts' : 'Could not read contacts');
    }
  }
  A['pty-contacts'] = () => open(false);
  A['ct-reload'] = () => open(true);
  A['ct-nonum'] = () => { NONUM = !NONUM; show(); };
  A['ct-tog'] = t => {
    const i = +t.dataset.i; if (SEL.has(i)) SEL.delete(i); else SEL.add(i);
    const on = SEL.has(i), ck = t.querySelector('.ct-ck'); if (ck) { ck.classList.toggle('on', on); ck.textContent = on ? '✓' : ''; }
    const f = document.getElementById('ctFoot'); if (f) f.innerHTML = foot();
  };
  A['ct-all'] = () => { SHOWN.forEach(i => { if (!DUP(LIST[i])) SEL.add(i); }); refresh(true); };
  A['ct-none'] = () => { SEL.clear(); refresh(true); };
  E.inputs['ct-q'] = el => { Q = el.value; clearTimeout(_qt); _qt = setTimeout(() => refresh(), 140); };
  A['ct-import'] = () => {
    const c = C(); let added = 0, skipped = 0, limit = false;
    const names = new Set(c.customers.map(z => z.name.trim().toLowerCase())), phones = new Set(c.customers.map(z => dg(z.phone)).filter(Boolean));
    const dup = x => (x.name && names.has(x.name.trim().toLowerCase())) || (dg(x.phone) && phones.has(dg(x.phone)));
    [...SEL].sort((a, b) => a - b).forEach(i => {
      const x = LIST[i]; if (!x || dup(x)) { skipped++; return; }
      if (window.HisablyFreemium && !HisablyFreemium.canAdd('customers', c.customers.length).ok) { limit = true; return; }
      c.customers.push({ id: c.uid(), name: (x.name || x.phone).trim(), phone: x.phone || '', address: '', notes: '' }); added++;
      if (x.name) names.add(x.name.trim().toLowerCase()); if (dg(x.phone)) phones.add(dg(x.phone));
    });
    c.persist(); c.closeModal(); c.render();
    c.toast(added + ' part' + (added === 1 ? 'y' : 'ies') + ' added' + (skipped ? ', ' + skipped + ' already there' : '') + (limit ? '. Free plan limit reached' : ''));
  };
  ['pty-contacts', 'ct-tog', 'ct-all', 'ct-none', 'ct-import', 'ct-reload', 'ct-nonum'].forEach(k => { E.perms[k] = 'parties'; });
  const st = document.createElement('style');
  st.textContent = '.ct-bar{display:flex;gap:8px;margin-bottom:8px}.ct-row{display:flex;align-items:center;gap:12px;padding:11px 4px;border-bottom:1px solid #EEF1F6}.ct-row:active{background:#F4F6FA}.ct-dup{opacity:.5}.ct-ck{width:22px;height:22px;border:2px solid #B9C1D3;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;color:#fff;font-size:14px;flex:none}.ct-ck.on{background:#2A5BD7;border-color:#2A5BD7}.ct-nm{display:flex;flex-direction:column;min-width:0}.ct-nm b{font-size:15px;color:#2F3347}.ct-nm span{font-size:12.5px;color:#7A8299}';
  st.textContent += '.ct-count{font-size:12px;color:#8A93A3;margin:0 2px 6px}.ct-wait{display:flex;flex-direction:column;align-items:center;gap:10px;padding:26px 20px 34px;text-align:center}.ct-wait small{color:#8A93A3}.ct-spin{width:30px;height:30px;border:3px solid #D6E9FC;border-top-color:#0A6FE0;border-radius:50%;animation:ctSpin .7s linear infinite}@keyframes ctSpin{to{transform:rotate(360deg)}}';
  document.head.appendChild(st);
})();
