/* Billaura: extra fields on a sale / purchase / estimate: a Notes box, a reference picture, and a name for the extra charge
   (for example "Booking charges"). The form block is shared by the new-document screen and the Edit screen.
   - Notes are saved in meta.note and print on the bill as "Notes".
   - The reference picture is stored like an item picture (phone copy, cloud copy when signed in) under the key inv_<id>;
     meta.refImg marks documents that have one. It prints on the bill when "Print reference image" is on. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, A = E.actions;
  const h = s => C().escapeHtml(s == null ? '' : String(s));
  const X = { key: '', note: '', pick: null, remove: false, has: false, id: '' };
  const KEYFOR = id => 'inv_' + id;

  E.refImgSrc = doc => { try { return doc && doc.meta && doc.meta.refImg && doc.id ? C().photoSrc(KEYFOR(doc.id)) : ''; } catch (e) { return ''; } };
  const thumbSrc = () => X.pick ? X.pick.dataUrl : (X.has && !X.remove && X.id ? (C().photoSrc(KEYFOR(X.id)) || '') : '');
  const thumbHTML = () => {
    const s = thumbSrc();
    return s ? `<img src="${h(s)}" alt="Reference image" data-action="img-view" data-src="${h(s)}" data-title="Reference image"><button type="button" class="de-x" data-action="de-img-del" aria-label="Remove picture">✕</button>` : '';
  };
  const paint = () => {
    const box = document.getElementById('deThumb'), btn = document.getElementById('deAdd'); if (!box) return;
    box.innerHTML = thumbHTML(); box.hidden = !box.innerHTML;
    if (btn) btn.textContent = thumbSrc() ? 'Change picture' : 'Add reference picture';
  };

  // key = 'new' or 'edit:<id>'; the state is kept while the same form is redrawn
  E.docExtraForm = function (key, init) {
    if (X.key !== key) { Object.assign(X, { key, note: (init && init.note) || '', pick: null, remove: false, has: !!(init && init.has), id: (init && init.id) || '' }); }
    return `<div class="doc-card de-card" id="docExtra">
      <div class="doc-label">Notes</div>
      <textarea class="form-input" id="deNote" data-in="de-note" rows="2" maxlength="400" placeholder="Anything to print on the bill (delivery address, terms, reminders…)">${h(X.note)}</textarea>
      <div class="doc-label" style="margin-top:12px">Reference picture <span class="de-opt">optional</span></div>
      <div class="de-row"><div class="de-thumb" id="deThumb" ${thumbSrc() ? '' : 'hidden'}>${thumbHTML()}</div>
        <button type="button" class="btn btn-outline de-add" id="deAdd" data-action="de-img">${thumbSrc() ? 'Change picture' : 'Add reference picture'}</button></div>
      <input type="file" id="deFile" accept="image/*" hidden>
    </div>`;
  };
  E.inputs['de-note'] = el => { X.note = el.value; };
  E.perms['de-img'] = null; E.perms['de-img-del'] = null;
  A['de-img'] = () => { const f = document.getElementById('deFile'); if (f) { f.value = ''; f.click(); } };
  A['de-img-del'] = () => { X.pick = null; X.remove = true; paint(); };
  document.addEventListener('change', async e => {
    const t = e.target; if (!t || t.id !== 'deFile' || !t.files || !t.files[0]) return;
    try { X.pick = await C().compressImage(t.files[0], 1100); X.remove = false; paint(); } catch (err) { C().toast(err.message || 'Could not use that picture'); }
  });

  // what the save code needs: note text, and whether the document will carry a picture
  E.docExtraRead = function () {
    const n = document.getElementById('deNote'); if (n) X.note = n.value;
    return { note: String(X.note || '').trim(), refImg: !!(X.pick || (X.has && !X.remove)) };
  };
  // after the document exists: write or delete its picture, then forget this form
  E.docExtraSaved = function (doc) {
    try {
      if (doc && doc.id) {
        if (X.pick) C().savePhotoFor(KEYFOR(doc.id), X.pick, false);
        else if (X.remove && X.has) C().savePhotoFor(KEYFOR(doc.id), null, true);
      }
    } catch (e) { console.error(e); }
    X.key = '';
  };
  // copy the result onto a document's meta
  E.docExtraApply = function (meta, r) {
    if (r.note) meta.note = r.note; else delete meta.note;
    if (r.refImg) meta.refImg = true; else delete meta.refImg;
  };
  E.docExtraReset = () => { X.key = ''; };

  // leave the state behind when the person goes somewhere else
  const prevAfter = E.afterRender;
  E.afterRender = function (view, el) {
    if (prevAfter) { try { prevAfter(view, el); } catch (e) { console.error(e); } }
    if (!/^(create-invoice|edit-doc|vy-)/.test(view) && X.key) X.key = '';
    if (view === 'create-invoice' || view === 'edit-doc') paint();
  };

  // quick names for the extra charge
  E.chargeChips = function (targetId) {
    const names = ['Booking charges', 'Delivery', 'Packing', 'Loading', 'Freight'];
    return `<div class="de-chips" data-t="${targetId}">${names.map(n => `<button type="button" class="de-chip" data-action="de-charge" data-n="${h(n)}" data-t="${targetId}">${h(n)}</button>`).join('')}</div>`;
  };
  E.perms['de-charge'] = null;
  A['de-charge'] = t => {
    const el = document.getElementById(t.dataset.t); if (!el) return;
    el.value = t.dataset.n;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelectorAll('.de-chip').forEach(b => b.classList.toggle('on', b === t));
  };

  const st = document.createElement('style');
  st.textContent = '.de-card textarea{width:100%;resize:vertical;min-height:64px;font-family:inherit}.de-opt{font-weight:500;color:#8A94A6;font-size:.72rem;margin-left:6px}' +
    '.de-row{display:flex;align-items:center;gap:12px}.de-thumb{position:relative;width:76px;height:76px;flex:none;border-radius:12px;overflow:hidden;border:1px solid #E3E7F0;background:#F4F6FB}.de-thumb img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.de-x{position:absolute;top:3px;right:3px;width:22px;height:22px;border-radius:50%;border:0;background:rgba(20,24,40,.7);color:#fff;font-size:12px;line-height:1;display:grid;place-items:center}' +
    '.de-add{flex:1;height:44px}.de-chips{display:flex;gap:6px;flex-wrap:wrap;padding:2px 0 8px}.de-chip{border:1px solid #D6DBE6;background:#fff;border-radius:999px;padding:5px 11px;font-size:.76rem;font-weight:600;color:#3B4257;font-family:inherit}.de-chip.on{background:rgba(10,111,224,.1);border-color:#0A6FE0;color:#0A6FE0}';
  document.head.appendChild(st);
})();
