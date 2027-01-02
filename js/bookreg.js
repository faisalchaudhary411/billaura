/* Billaura Booking Register — a goods-booking slip made from an invoice for the people who book / send the goods.
   It carries ONLY: party name, the party's booking name and booking adda (stop), item names, item pictures and quantities.
   No prices, no totals, no phone, no address, no balances — so booking staff never see the money side.
   It has no effect on stock, sales, accounts or reports.
   Records live in settings.bookings (+ settings.bkCounter) and sync like gate passes / challans do, so a booking-only staff login
   receives the finished registers without ever receiving the invoices they came from. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, H = () => E.helpers, A = E.actions;
  const h = s => C().escapeHtml(s), S = () => C().settings;
  const r2 = n => Math.round((Number(n) || 0) * 1000) / 1000;
  const toast = (t, ms) => C().toast(t, ms);
  const T = () => window.BillauraTemplates;
  const arr = () => (S().bookings = Array.isArray(S().bookings) ? S().bookings : []);
  const nextNo = () => { let mx = 1000; arr().forEach(b => { const m = String(b.number).match(/(\d+)\s*$/); if (m) mx = Math.max(mx, +m[1]); }); return Math.max(mx + 1, Number(S().bkCounter) || 1001); };
  const find = id => arr().find(x => x.id === id);
  const val = id => { const e = document.getElementById(id); return e ? e.value : ''; };
  const qtyTxt = n => String(r2(Number(n) || 0));
  const fmtDate = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); };
  const fmtTime = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }); };
  const KEEP = 300;          // most recent registers kept
  let Q = '', PQ = '';

  ['bk-open', 'bk-preview', 'bk-print', 'bk-pdf', 'bk-img', 'bk-wa', 'bk-edit', 'bk-save-edit', 'bk-del', 'bk-refresh',
    'bk-pick', 'bk-from-inv', 'bk-view-inv', 'bk-paper'].forEach(k => { E.perms[k] = 'booking'; });
  if (!('doc-paper' in E.perms)) E.perms['doc-paper'] = null;   // paper-size chips on the open sheet

  // ---------- who is the party (and their booking details) ----------
  const partyOf = inv => {
    const c = C(); if (!inv) return null;
    return c.customers.find(x => x.id === inv.customerId) || c.customers.find(x => (x.name || '').trim().toLowerCase() === String(inv.customerName || '').trim().toLowerCase()) || null;
  };
  const lineOf = it => {
    const p = C().products.find(x => x.id === it.productId);
    const o = { productId: it.productId || null, name: it.name || (p && p.name) || 'Item', qty: r2(it.qty), unit: it.unit || (p && p.unit) || '' };
    if (it.desc) o.desc = String(it.desc).slice(0, 160);
    return o;
  };
  // the safe copy of an invoice: names, booking details, items and quantities — never money
  const snapshot = inv => {
    const cu = partyOf(inv);
    return {
      invoiceNo: inv.number, invoiceId: inv.id,
      partyName: (cu && cu.name) || inv.customerName || '',
      bookName: (cu && cu.bookName) || '', bookAdda: (cu && cu.bookAdda) || '',
      lines: (inv.items || []).filter(it => (Number(it.qty) || 0) > 0).map(lineOf)
    };
  };

  // ---------- the printable slip ----------
  const PAPERS = { A4: { w: 794, h: 1123, page: 'A4', mm: 210 }, A5: { w: 559, h: 794, page: 'A5', mm: 148 }, Letter: { w: 816, h: 1056, page: 'Letter', mm: 216 } };
  const paperNow = () => { const p = E.paper ? E.paper() : null; return p && !p.th && p.w ? p : PAPERS.A5; };
  const imgOf = l => { try { const u = l.productId && C().photoSrc ? C().photoSrc(l.productId) : ''; return u || ''; } catch (e) { return ''; } };
  E.bkImg = imgOf;
  function docHTML(b) {
    const s = S(), col = s.invoiceColor || '#2A5BD7', PP = paperNow(), W = PP.w, Hh = PP.h, K = PP.w / 559;
    const showImg = s.printItemImg !== false;
    const logo = s.logo ? `<img src="${h(s.logo)}" style="height:60px;max-width:120px;object-fit:contain" alt="">` : '';
    const rows = b.lines.map((l, i) => {
      const u = showImg ? imgOf(l) : '';
      const pic = showImg ? (u ? `<img class="pi" src="${h(u)}" crossorigin="anonymous" alt="">` : `<div class="pi ph">${h(String(l.name || '?').trim().charAt(0).toUpperCase())}</div>`) : '';
      return `<tr><td class="c">${i + 1}</td>${showImg ? `<td class="p">${pic}</td>` : ''}<td class="n"><b>${h(l.name)}</b>${l.desc ? `<small>${h(l.desc)}</small>` : ''}</td><td class="q">${h(qtyTxt(l.qty))}${l.unit ? ' <small>' + h(l.unit) + '</small>' : ''}</td></tr>`;
    }).join('');
    const totQty = r2(b.lines.reduce((a, l) => a + (Number(l.qty) || 0), 0));
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Booking Register ${h(b.number)}</title><style>
*{box-sizing:border-box}html,body{margin:0;background:#fff}body{width:${W}px;min-height:${Hh}px;padding:0;font-family:'Segoe UI',Roboto,Arial,'Noto Naskh Arabic','Noto Nastaliq Urdu',sans-serif;color:#111;font-size:13.5px}
@page{size:${PP.page};margin:0}.pg{zoom:${K};width:559px;padding:18px}.box{border:2px solid ${col};border-radius:10px;padding:16px 16px 12px;min-height:${Hh / K - 36}px;display:flex;flex-direction:column}
.hd{display:flex;align-items:center;gap:12px;border-bottom:3px solid ${col};padding-bottom:10px}.hd .n{font-size:21px;font-weight:800;line-height:1.15}
.ttl{display:flex;justify-content:space-between;align-items:center;margin:12px 0 4px}.ttl .t{font-size:25px;font-weight:800;color:${col};letter-spacing:.04em}.ttl .u{font-size:25px;font-weight:700;color:${col};direction:rtl}
.meta{display:flex;justify-content:space-between;border:1px solid #d6dbe6;border-radius:8px;padding:8px 12px;margin:8px 0;background:${col}0d}.meta div{font-size:12px;color:#555}.meta b{display:block;font-size:14.5px;color:#111}
.who{margin:6px 0 10px;border:1.5px solid ${col};border-radius:10px;padding:9px 12px;background:#fff}.who .l{font-size:10.5px;color:#666;text-transform:uppercase;letter-spacing:.05em}.who .pn{font-size:19px;font-weight:800;line-height:1.2}
.who .bl{display:flex;gap:8px;margin-top:6px;font-size:14.5px;align-items:baseline}.who .bl i{font-style:normal;flex:none;min-width:92px;font-size:11px;color:#666;text-transform:uppercase;letter-spacing:.04em}.who .bl b{font-size:16.5px}
table{width:100%;border-collapse:collapse}th{background:${col};color:#fff;text-align:left;padding:7px 8px;font-size:12.5px}th.c,td.c{width:30px;text-align:center}th.p,td.p{width:104px;text-align:center}th.q,td.q{width:96px;text-align:right}
td{padding:8px;border-bottom:1px solid #cfd5e0;font-size:15px;vertical-align:middle}td.n small{display:block;font-weight:400;color:#555;font-size:12px;margin-top:2px}td.q{font-weight:800;font-size:20px}td.q small{font-weight:400;color:#555;font-size:12px}
.pi{display:block;width:92px;height:92px;object-fit:contain;border:1px solid #e0e4ee;border-radius:8px;background:#f6f7fb;margin:0 auto}.pi.ph{display:flex;align-items:center;justify-content:center;font-size:34px;font-weight:800;color:${col};background:${col}12}
tr{page-break-inside:avoid}.tot{display:flex;justify-content:space-between;padding:10px 8px 0;font-weight:800;font-size:15px}.note{margin-top:10px;border:1px dashed #9aa3b5;border-radius:8px;padding:7px 10px;font-size:13px}.note i{font-style:normal;color:#666;font-size:11px;display:block}
.fill{flex:1}.sig{display:flex;gap:14px;margin-top:28px}.sig div{flex:1;border-top:1.5px solid #222;text-align:center;font-size:11.5px;padding-top:4px;color:#444}.sig b{display:block;color:#111;font-size:13px;min-height:16px}
</style></head><body><div class="pg"><div class="box">
<div class="hd">${logo}<div><div class="n">${h(s.businessName || 'My Business')}</div></div></div>
<div class="ttl"><span class="t">BOOKING REGISTER</span><span class="u">بکنگ رجسٹر</span></div>
<div class="meta"><div>No.<b>${h(b.number)}</b></div><div>Date<b>${h(fmtDate(b.date))}</b></div><div>Time<b>${h(fmtTime(b.date))}</b></div></div>
<div class="who"><span class="l">Party</span><div class="pn">${h(b.partyName || '—')}</div>${b.bookName ? `<div class="bl"><i>Booking name</i><b>${h(b.bookName)}</b></div>` : ''}${b.bookAdda ? `<div class="bl"><i>Adda / Stop</i><b>${h(b.bookAdda)}</b></div>` : ''}</div>
<table><thead><tr><th class="c">#</th>${showImg ? '<th class="p">Picture</th>' : ''}<th>Item</th><th class="q">Qty</th></tr></thead><tbody>${rows}</tbody></table>
<div class="tot"><span>${b.lines.length} item${b.lines.length === 1 ? '' : 's'}</span><span>Total qty: ${h(qtyTxt(totQty))}</span></div>
${b.note ? `<div class="note"><i>Note</i>${h(b.note)}</div>` : ''}
<div class="fill"></div>
<div class="sig"><div><b>${h(b.maker || '')}</b>Prepared by</div><div><b>&nbsp;</b>Booked by</div><div><b>&nbsp;</b>Received by</div></div>
</div></div></body></html>`;
    return { html, W, H: Hh, mm: PP.mm };
  }

  const need = () => { if (!T()) { toast('Please refresh the page'); return false; } return true; };
  const fileBase = b => 'Booking-' + b.number;
  function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 4000); }
  // pictures are drawn at a high scale so they stay sharp when the PDF / image is zoomed
  const SCALE = 3;
  async function toCanvas(b) { const r = await T().renderRaw(docHTML(b), SCALE); return r.canvas; }
  async function toPdfBlob(b) {
    const d = docHTML(b), r = await T().renderRaw(d, SCALE), cv = r.canvas, { jsPDF } = window.jspdf, mmW = d.mm || 148, mmH = mmW * cv.height / cv.width;
    const doc = new jsPDF({ unit: 'mm', format: [mmW, mmH] });
    doc.addImage(cv.toDataURL('image/jpeg', 0.94), 'JPEG', 0, 0, mmW, mmH);
    return doc.output('blob');
  }
  // plain-text share: names and quantities only
  function waText(b) {
    return `*BOOKING ${b.number}*\n${S().businessName || ''}\n${fmtDate(b.date)}\nParty: ${b.partyName || '-'}` + (b.bookName ? `\nBooking name: ${b.bookName}` : '') + (b.bookAdda ? `\nAdda: ${b.bookAdda}` : '') + '\n\n' +
      b.lines.map((l, i) => `${i + 1}. ${l.name} × ${qtyTxt(l.qty)}${l.unit ? ' ' + l.unit : ''}`).join('\n') + (b.note ? `\nNote: ${b.note}` : '');
  }

  // ---------- list ----------
  const canPick = () => C().can('sales') || C().can('reports');
  E.views['bk-list'] = {
    title: 'Booking Register', perm: 'booking',
    right: () => canPick() ? `<button class="icon-btn" data-action="bk-pick" aria-label="New booking register">${C().ico('plus') || '+'}</button>` : '',
    html() {
      const q = Q.trim().toLowerCase();
      const list = arr().filter(b => !q || [b.number, b.partyName, b.bookName, b.bookAdda, b.invoiceNo].some(x => String(x || '').toLowerCase().includes(q)) || b.lines.some(l => String(l.name || '').toLowerCase().includes(q)));
      return `<div class="fade-in xl-page" style="padding:12px 16px 40px"><input class="search-input" id="bkQ" data-in="bk-q" type="search" placeholder="Search party, adda, number or item…" value="${h(Q)}" autocomplete="off">
        ${canPick() ? `<button class="btn btn-primary btn-block" style="margin:10px 0" data-action="bk-pick">+ New from an invoice</button>` : ''}
        ${list.length ? list.map(b => `<div class="list-row" data-action="bk-open" data-id="${h(b.id)}"><div class="list-row-left"><div><div class="list-row-label">${h(b.number)} · ${h(b.partyName || 'No party')}</div><div class="text-sm text-secondary">${h(fmtDate(b.date))}${b.bookAdda ? ' · ' + h(b.bookAdda) : ''} · ${b.lines.length} item${b.lines.length === 1 ? '' : 's'}</div></div></div><div class="list-row-right"><span class="text-secondary" style="font-size:1.3rem">›</span></div></div>`).join('')
          : `<div class="doc-empty" style="padding:26px 6px;text-align:center">${q ? 'Nothing matches.' : canPick() ? 'No booking registers yet.<br>Tap <b>+ New from an invoice</b>, or open an invoice and choose <b>Booking Register</b>.' : 'No booking registers yet. They appear here when the owner makes them.'}</div>`}</div>`;
    }
  };
  E.inputs['bk-q'] = el => { Q = el.value; const keep = el.selectionStart; H().redraw(); const n = document.getElementById('bkQ'); if (n) { n.focus(); try { n.setSelectionRange(keep, keep); } catch (e) {} } };

  // ---------- make one from an invoice ----------
  const pickList = () => {
    const q = PQ.trim().toLowerCase();
    return C().invoices.filter(i => (!i.docType || i.docType === 'sale' || i.docType === 'estimate') && !(i.meta && i.meta.cancelled))
      .filter(i => !q || String(i.number || '').toLowerCase().includes(q) || String(i.customerName || '').toLowerCase().includes(q))
      .sort((a, z) => new Date(z.date) - new Date(a.date)).slice(0, 40)
      .map(i => {
        const ex = arr().find(x => x.invoiceNo === i.number), n = (i.items || []).filter(it => (Number(it.qty) || 0) > 0).length;
        return `<div class="list-row" data-action="bk-from-inv" data-id="${h(i.id)}"><div class="list-row-left"><div><div class="list-row-label">${h(i.number)} · ${h(i.customerName || 'Walk-in')}</div><div class="text-sm text-secondary">${h(fmtDate(i.date))} · ${n} item${n === 1 ? '' : 's'}${ex ? ' · <b style="color:#059669">' + h(ex.number) + ' made</b>' : ''}</div></div></div><div class="list-row-right"><span class="text-secondary" style="font-size:1.3rem">›</span></div></div>`;
      }).join('') || '<div class="doc-empty" style="padding:18px;text-align:center">No invoices found.</div>';
  };
  A['bk-pick'] = () => {
    if (!canPick()) return toast('Only someone who can open invoices can make a booking register');
    PQ = '';
    H().modal('Booking register from invoice', `<div class="modal-body"><div class="text-sm text-secondary" style="margin-bottom:8px">Pick an invoice. Only the party, its booking name and adda, and the items with quantities are copied — no prices.</div>
      <input class="search-input" id="bkPQ" data-in="bk-pq" type="search" placeholder="Invoice number or party…" autocomplete="off"><div id="bkPL" style="margin-top:8px;max-height:56vh;overflow:auto">${pickList()}</div></div>`);
  };
  E.inputs['bk-pq'] = el => { PQ = el.value; const l = document.getElementById('bkPL'); if (l) l.innerHTML = pickList(); };
  function tipIfMissing(b) {
    if (!b.bookName && !b.bookAdda) return 'Tip: add the party\'s Booking name and Adda in Party Details so they print here.';
    if (!b.bookName) return 'This party has no Booking name yet (Party Details).';
    if (!b.bookAdda) return 'This party has no Booking adda yet (Party Details).';
    return '';
  }
  A['bk-from-inv'] = t => {
    const inv = C().invoices.find(x => x.id === t.dataset.id); if (!inv) return toast('Invoice not found');
    const ex = arr().find(x => x.invoiceNo === inv.number);
    if (ex) { C().closeModal(); toast('Booking register ' + ex.number + ' already made for this invoice'); setTimeout(() => A['bk-open']({ dataset: { id: ex.id } }), 250); return; }
    const sn = snapshot(inv); if (!sn.lines.length) return toast('This invoice has no items');
    const n = nextNo(), b = Object.assign({ id: C().uid(), number: 'BK-' + n, date: new Date().toISOString(), note: '', maker: C().isStaff() ? C().staffName() : (S().gpMaker || S().ownerName || '') }, sn);
    S().bkCounter = n + 1; arr().unshift(b); if (arr().length > KEEP) S().bookings = arr().slice(0, KEEP);
    try { E.audit && E.audit('booking', 'Booking register ' + b.number + ' from ' + inv.number); } catch (e) {}
    C().persist(); C().closeModal(); toast('Made ' + b.number, 2600);
    const tip = tipIfMissing(b); if (tip) setTimeout(() => toast(tip, 5000), 2700);
    if (C().view === 'bk-list') H().redraw(); setTimeout(() => A['bk-open']({ dataset: { id: b.id } }), 260);
  };
  // the same invoice, picked up again (after the invoice or the party's booking details changed)
  A['bk-refresh'] = async t => {
    const b = find(t.dataset.id); if (!b) return;
    const inv = C().invoices.find(x => x.id === b.invoiceId || x.number === b.invoiceNo);
    if (!inv || !canPick()) return toast(canPick() ? 'The invoice was deleted, so it cannot be refreshed' : 'Only someone who can open invoices can refresh');
    if (!(await C().askConfirm('Refresh ' + b.number + ' from invoice ' + inv.number + '? Items, quantities and booking details are re-copied.'))) return;
    Object.assign(b, snapshot(inv)); C().persist(); C().closeModal(); H().redraw(); toast(b.number + ' refreshed'); setTimeout(() => A['bk-open']({ dataset: { id: b.id } }), 250);
  };

  // ---------- open / print / share ----------
  A['bk-open'] = t => {
    const b = find(t.dataset.id); if (!b) return;
    const inv = canPick() && b.invoiceNo ? C().invoices.find(x => x.id === b.invoiceId || x.number === b.invoiceNo) : null;
    H().modal(h(b.number), `<div class="modal-body"><div class="text-sm text-secondary">${h(b.partyName)} · ${h(fmtDate(b.date))} ${h(fmtTime(b.date))}${b.maker ? ' · by ' + h(b.maker) : ''}</div>
      <div class="doc-card" style="margin:10px 0"><div class="tot-row"><span>Booking name</span><b>${h(b.bookName || '—')}</b></div><div class="tot-row"><span>Adda / Stop</span><b>${h(b.bookAdda || '—')}</b></div></div>
      <div class="doc-card" style="margin:10px 0">${b.lines.map(l => { const u = imgOf(l); return `<div class="tot-row" style="align-items:center;gap:10px">${u ? `<img src="${h(u)}" alt="" data-action="img-view" data-src="${h(u)}" data-title="${h(l.name)}" style="width:44px;height:44px;object-fit:cover;border-radius:6px;flex:none">` : ''}<span style="flex:1;min-width:0">${h(l.name)}</span><b>${h(qtyTxt(l.qty))}${l.unit ? ' ' + h(l.unit) : ''}</b></div>`; }).join('')}</div>
      ${b.note ? `<div class="doc-card" style="margin:0 0 8px"><small class="text-secondary">Note</small><div>${h(b.note)}</div></div>` : ''}
      ${inv ? `<div class="doc-card" style="margin:0 0 8px">Invoice <b>${h(b.invoiceNo)}</b> <a data-action="bk-view-inv" data-id="${h(b.id)}" style="float:right;font-size:12px">Open</a></div>` : ''}
      ${E.paperChips ? E.paperChips() : ''}
      <button class="btn btn-secondary btn-block" style="margin-bottom:8px" data-action="bk-preview" data-id="${h(b.id)}">Preview</button>
      <div class="form-row"><button class="btn btn-outline" data-action="bk-print" data-id="${h(b.id)}">Print</button><button class="btn btn-outline" data-action="bk-pdf" data-id="${h(b.id)}">PDF</button></div>
      <div class="form-row" style="margin-top:8px"><button class="btn btn-outline" data-action="bk-img" data-id="${h(b.id)}">Image</button><button class="btn btn-outline" data-action="bk-wa" data-id="${h(b.id)}">WhatsApp</button></div>
      <div class="form-row" style="margin-top:8px"><button class="btn btn-secondary" data-action="bk-edit" data-id="${h(b.id)}">Edit</button>${inv ? `<button class="btn btn-secondary" data-action="bk-refresh" data-id="${h(b.id)}">Refresh</button>` : ''}<button class="btn btn-secondary" data-action="bk-del" data-id="${h(b.id)}"><span style="color:#EF1A3C">Delete</span></button></div></div>`);
  };
  A['bk-view-inv'] = t => { const b = find(t.dataset.id); const inv = b && C().invoices.find(x => x.id === b.invoiceId || x.number === b.invoiceNo); if (inv) { C().closeModal(); C().openInvoiceDetail(inv); } else toast('Invoice not found'); };
  A['bk-preview'] = t => { const b = find(t.dataset.id); if (!b || !need() || !E.previewDoc) return; E.previewDoc({ title: 'Booking ' + b.number, build: () => docHTML(b), print: () => A['bk-print']({ dataset: { id: b.id } }), share: () => A['bk-pdf']({ dataset: { id: b.id } }) }); };
  A['bk-print'] = t => { const b = find(t.dataset.id); if (b && need()) T().printHTML(docHTML(b).html).catch(() => toast('Print failed')); };
  A['bk-pdf'] = async t => {
    const b = find(t.dataset.id); if (!b || !need()) return; toast('Making PDF…');
    try {
      const bl = await toPdfBlob(b);
      if (E.openPdfBlob) await E.openPdfBlob(bl, fileBase(b) + '.pdf'); else { save(bl, fileBase(b) + '.pdf'); toast('PDF downloaded'); }
    } catch (e) { console.error(e); toast('PDF failed – try Print'); }
  };
  A['bk-img'] = async t => {
    const b = find(t.dataset.id); if (!b || !need()) return; toast('Making image…');
    try {
      const cv = await toCanvas(b), blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.94)), f = new File([blob], fileBase(b) + '.jpg', { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: b.number }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      save(blob, f.name); toast('Image saved');
    } catch (e) { console.error(e); toast('Image failed – try PDF'); }
  };
  A['bk-wa'] = t => { const b = find(t.dataset.id); if (b) H().shareAny(waText(b)); };

  // ---------- edit the wording (never the money: there is none here) ----------
  A['bk-edit'] = t => {
    const b = find(t.dataset.id); if (!b) return;
    C().closeModal();
    setTimeout(() => H().modal('Edit ' + h(b.number), `<div class="modal-body">
      <div class="form-group"><label class="form-label">Party</label><input class="form-input" id="bkEP" value="${h(b.partyName)}" maxlength="80"></div>
      <div class="form-group"><label class="form-label">Booking name</label><input class="form-input" id="bkEB" value="${h(b.bookName)}" maxlength="80"></div>
      <div class="form-group"><label class="form-label">Booking adda (stop)</label><input class="form-input" id="bkEA" value="${h(b.bookAdda)}" maxlength="80"></div>
      <div class="form-group"><label class="form-label">Prepared by</label><input class="form-input" id="bkEM" value="${h(b.maker || '')}" maxlength="40"></div>
      <div class="form-group"><label class="form-label">Note</label><input class="form-input" id="bkEN" value="${h(b.note || '')}" maxlength="140"></div>
      <button class="btn btn-primary btn-block" data-action="bk-save-edit" data-id="${h(b.id)}">Save</button></div>`), 220);
  };
  A['bk-save-edit'] = t => {
    const b = find(t.dataset.id); if (!b) return;
    b.partyName = val('bkEP').trim(); b.bookName = val('bkEB').trim(); b.bookAdda = val('bkEA').trim(); b.maker = val('bkEM').trim(); b.note = val('bkEN').trim();
    C().persist(); C().closeModal(); H().redraw(); toast('Saved'); setTimeout(() => A['bk-open']({ dataset: { id: b.id } }), 250);
  };
  A['bk-del'] = async t => {
    const b = find(t.dataset.id); if (!b) return; if (!(await C().askConfirm('Delete ' + b.number + '? Stock and invoices are not affected.'))) return;
    S().bookings = arr().filter(x => x.id !== b.id); C().persist(); C().closeModal(); H().redraw();
  };
  E.bookingFor = inv => arr().find(x => x.invoiceNo === inv.number);
  // a line inside an invoice's detail screen
  const prevExtra = E.invExtra;
  E.invExtra = inv => { let s = ''; try { s = prevExtra ? prevExtra(inv) || '' : ''; } catch (e) {} const b = E.bookingFor(inv); return s + (b && C().can('booking') ? `<div class="summary-row"><span>Booking register</span><span class="font-semibold">${h(b.number)}</span></div>` : ''); };
})();
