/* Billaura Gate Pass: a goods-out slip (buyer, seller, items and quantities, NO prices) that is handed to the gate / driver.
   Logo, seller name, address and phone come from the business profile; number, date and time are automatic.
   Passes live in settings.gatePasses (syncs with the rest of the shop data). */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, H = () => E.helpers, A = E.actions;
  const h = s => C().escapeHtml(s), r2 = n => C().round2(n), S = () => C().settings;
  const toast = t => C().toast(t);
  // next number never repeats: it is above both the saved counter and every number already used
  const nextNo = () => { let mx = 1000; (arr() || []).forEach(g => { const m = String(g.number).match(/(\d+)\s*$/); if (m) mx = Math.max(mx, +m[1]); }); return Math.max(mx + 1, (S().gpCounter || 1001)); };
  const arr = () => (S().gatePasses = Array.isArray(S().gatePasses) ? S().gatePasses : []);
  const val = id => { const e = document.getElementById(id); return e ? e.value : ''; };
  const T = () => window.BillauraTemplates;
  let GP = null, Q = '';

  const fmtDate = iso => { const d = new Date(iso); return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); };
  const fmtTime = iso => new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const qtyTxt = n => String(r2(Number(n) || 0));
  const defMaker = () => { const c = C(); return c.isStaff() ? c.staffName() : (S().gpMaker || S().ownerName || ''); };
  const blank = () => ({ buyerName: '', buyerPhone: '', maker: defMaker(), vehicle: '', note: '', lines: [] });

  // ---------- the printable slip ----------
  // ---------- paper sizes ----------
  const PAPERS = { A4: { w: 794, h: 1123, page: 'A4', mm: 210 }, A5: { w: 559, h: 794, page: 'A5', mm: 148 }, Letter: { w: 816, h: 1056, page: 'Letter', mm: 216 }, '80mm': { th: 1, w: 302, mm: 80 }, '58mm': { th: 1, w: 219, mm: 58 } };
  const paper = () => PAPERS[S().docPaper] || PAPERS.A5;
  E.paper = paper;
  E.paperChips = () => `<div class="text-sm text-secondary" style="margin:2px 0 4px">Paper size</div><div class="chip-row" id="paperChips" style="margin-bottom:10px">${Object.keys(PAPERS).map(k => `<button type="button" class="cat-chip${(S().docPaper || 'A5') === k ? ' active' : ''}" data-action="doc-paper" data-v="${k}">${k === '80mm' ? '80 mm' : k === '58mm' ? '58 mm' : k}</button>`).join('')}</div>`;
  A['doc-paper'] = t => { S().docPaper = t.dataset.v; C().persist(); document.querySelectorAll('#paperChips .cat-chip').forEach(b => b.classList.toggle('active', b.dataset.v === t.dataset.v)); };
  // compact receipt-roll layout (58 / 80 mm thermal printers), shared by Gate Pass and Challan
  E.thermalHTML = o => {
    const s = S(), PP = paper(), W = PP.w, small = PP.mm < 70, f = small ? 11 : 12.5;
    const logo = s.logo ? `<img src="${h(s.logo)}" style="max-height:${small ? 34 : 46}px;max-width:90%;object-fit:contain;display:block;margin:0 auto 4px" alt="">` : '';
    const addr = [s.address, s.city].filter(Boolean).join(', ');
    const rows = o.lines.map((l, i) => `<div class="it"><div>${i + 1}. ${E.itemImg(l, 22)}${h(l.name)}</div><div class="r">${h(qtyTxt(l.qty))}${l.unit ? ' ' + h(l.unit) : ''}${o.price ? ` × ${h(C().money(l.price || 0))} = <b>${h(C().money((Number(l.qty) || 0) * (Number(l.price) || 0)))}</b>` : ''}</div></div>`).join('');
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${h(o.title)} ${h(o.number)}</title><style>
*{box-sizing:border-box}html,body{margin:0;background:#fff}body{width:${W}px;padding:6px ${small ? 4 : 8}px 14px;font-family:'Segoe UI',Roboto,Arial,'Noto Naskh Arabic',sans-serif;color:#000;font-size:${f}px;line-height:1.35}
@page{size:${PP.mm}mm auto;margin:0}.c{text-align:center}.b{font-weight:800}.big{font-size:${f + 5}px;font-weight:800;letter-spacing:.04em}hr{border:0;border-top:1px dashed #000;margin:6px 0}
.row{display:flex;justify-content:space-between;gap:6px}.it{margin:4px 0}.it .r{text-align:right;font-weight:700}.nt{margin:4px 0;font-size:${f - 1}px}.sg{margin-top:16px;border-top:1px solid #000;padding-top:2px;font-size:${f - 1.5}px}.out{border:2px solid #000;display:inline-block;padding:1px 8px;font-weight:800;margin-top:4px}
</style></head><body>
<div class="c">${logo}<div class="b" style="font-size:${f + 2}px">${h(s.businessName || 'My Business')}</div>${s.phone ? `<div>${h(s.phone)}</div>` : ''}${addr ? `<div style="font-size:${f - 1.5}px">${h(addr)}</div>` : ''}</div><hr>
<div class="c big">${h(o.title)}</div>${o.urdu ? `<div class="c b" style="font-size:${f + 3}px;direction:rtl">${h(o.urdu)}</div>` : ''}
<div class="row" style="margin-top:4px"><span>No: <b>${h(o.number)}</b></span><span>${h(fmtDate(o.date))} ${h(fmtTime(o.date))}</span></div>
${o.who.map(w => `<div class="row"><span>${h(w[0])}:</span><b style="text-align:right">${h(w[1] || '—')}</b></div>`).join('')}<hr>
${rows}<hr>
<div class="row"><b>${o.lines.length} item${o.lines.length === 1 ? '' : 's'}</b><b>Qty ${h(qtyTxt(o.lines.reduce((a, l) => a + (Number(l.qty) || 0), 0)))}</b></div>${o.price ? `<div class="row big" style="font-size:${f + 2}px"><span>Total</span><span>${h(C().money(o.total || 0))}</span></div>` : ''}
${(o.notes || []).filter(n => n[1]).map(n => `<div class="nt"><b>${h(n[0])}:</b> ${h(n[1])}</div>`).join('')}
${o.out ? `<div class="c"><span class="out">OUT ${h(fmtTime(o.out))}</span></div>` : ''}
${o.qr ? `<div class="c" style="margin-top:6px">${qrSvg(o.qr, small ? 90 : 110).replace('<svg', '<svg style="width:' + (small ? 90 : 110) + 'px;height:' + (small ? 90 : 110) + 'px"')}</div>` : ''}
${(o.sigs || []).map(x => `<div class="sg">${h(x)}</div>`).join('')}
<div class="c" style="margin-top:8px;font-size:${f - 2}px">- - -</div></body></html>`;
    return { html, W, H: 420, mm: PP.mm };
  };
  function slipHTML(g) {
    if (paper().th) return thermalGP(g);
    return pagedGP(g);
  }
  function thermalGP(g) {
    const s = S(), tq = r2(g.lines.reduce((a, l) => a + (Number(l.qty) || 0), 0));
    return E.thermalHTML({ title: 'GATE PASS', urdu: 'گیٹ پاس', number: g.number, date: g.date, who: [['Buyer', g.buyerName], ...(g.buyerPhone ? [['Phone', g.buyerPhone]] : []), ['Seller', s.businessName || ''], ...(g.invoiceNo || g.sourceNo ? [['Ref', g.invoiceNo || g.sourceNo]] : [])],
      lines: g.lines, price: false, notes: [['Vehicle', g.vehicle], ['Note', g.note]], out: g.out, sigs: ['Prepared by: ' + (g.maker || ''), 'Gate / Checked by: ' + (g.outBy || ''), 'Received by:'],
      qr: s.gpQr === false ? '' : `${g.number}|${fmtDate(g.date)} ${fmtTime(g.date)}|${g.lines.length} items|qty ${qtyTxt(tq)}` });
  }
  function pagedGP(g) {
    const s = S(), col = s.invoiceColor || '#2A5BD7';
    const PP = paper(), W = PP.w, Hh = PP.h, K = PP.w / 559;
    const logo = s.logo ? `<img src="${h(s.logo)}" style="height:64px;max-width:120px;object-fit:contain" alt="">` : '';
    const addr = [s.address, s.city].filter(Boolean).join(', ');
    const rows = g.lines.map((l, i) => `<tr><td class="c">${i + 1}</td><td>${E.itemImg(l)}${h(l.name)}</td><td class="q">${h(qtyTxt(l.qty))}${l.unit ? ' <small>' + h(l.unit) + '</small>' : ''}</td></tr>`).join('');
    const pad = Math.max(0, Math.floor(8 - (794 - Hh / K) / 31) - g.lines.length);
    const empty = Array.from({ length: pad }, () => '<tr class="e"><td class="c">&nbsp;</td><td></td><td></td></tr>').join('');
    const totQty = r2(g.lines.reduce((a, l) => a + (Number(l.qty) || 0), 0));
    const qr = s.gpQr === false ? '' : qrSvg(`${g.number}|${fmtDate(g.date)} ${fmtTime(g.date)}|${g.lines.length} items|qty ${qtyTxt(totQty)}|${(s.businessName || '').slice(0, 30)}`, 84);
    const outStamp = g.out ? `<div class="out">OUT · ${h(fmtTime(g.out))}</div>` : '';
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Gate Pass ${h(g.number)}</title><style>
*{box-sizing:border-box}html,body{margin:0;background:#fff}body{width:${W}px;min-height:${Hh}px;padding:0;font-family:'Segoe UI',Roboto,Arial,'Noto Naskh Arabic','Noto Nastaliq Urdu',sans-serif;color:#111;font-size:13.5px}
@page{size:${PP.page};margin:0}.pg{zoom:${K};width:559px;padding:18px}.box{border:2px solid ${col};border-radius:10px;padding:16px 16px 12px;min-height:${Hh / K - 36}px;display:flex;flex-direction:column}
.hd{display:flex;align-items:center;gap:12px;border-bottom:3px solid ${col};padding-bottom:10px}.hd .n{font-size:22px;font-weight:800;line-height:1.15}.hd .sm{font-size:11.5px;color:#555;margin-top:2px}
.ttl{display:flex;justify-content:space-between;align-items:center;margin:12px 0 4px}.ttl .t{font-size:27px;font-weight:800;color:${col};letter-spacing:.04em}.ttl .u{font-size:26px;font-weight:700;color:${col};direction:rtl}
.meta{display:flex;justify-content:space-between;border:1px solid #d6dbe6;border-radius:8px;padding:8px 12px;margin:8px 0;background:${col}0d}.meta div{font-size:12px;color:#555}.meta b{display:block;font-size:14.5px;color:#111}
.who{display:flex;gap:10px;margin:6px 0 10px}.who>div{flex:1;border-bottom:1.5px solid #222;padding:2px 0 4px}.who .l{font-size:11px;color:#666;text-transform:uppercase;letter-spacing:.05em}.who b{font-size:15.5px}
table{width:100%;border-collapse:collapse}th{background:${col};color:#fff;text-align:left;padding:7px 8px;font-size:12.5px}th.c,td.c{width:34px;text-align:center}th.q,td.q{width:110px;text-align:right}
td{padding:7px 8px;border-bottom:1px solid #cfd5e0;font-size:14.5px;vertical-align:top}tr.e td{height:31px}td.q{font-weight:700}td small{font-weight:400;color:#555}
.tot{display:flex;justify-content:space-between;padding:8px 8px 0;font-weight:700}.note{margin-top:10px;border:1px dashed #9aa3b5;border-radius:8px;padding:7px 10px;font-size:13px}.note i{font-style:normal;color:#666;font-size:11px;display:block}
.fill{flex:1}.sig{display:flex;gap:14px;margin-top:26px}.sig div{flex:1;border-top:1.5px solid #222;text-align:center;font-size:11.5px;padding-top:4px;color:#444}.sig b{display:block;color:#111;font-size:13px;min-height:16px}
.qrb{width:84px;height:84px;margin-left:auto}.qrb svg{width:84px;height:84px}.out{position:absolute;right:26px;top:30px;border:3px solid #059669;color:#059669;font-weight:800;font-size:15px;padding:3px 10px;border-radius:6px;transform:rotate(-8deg);letter-spacing:.06em;background:#fff}.box{position:relative}.bt{display:flex;align-items:flex-end;gap:10px}.bt .sig{flex:1}
.ft{margin-top:12px;text-align:center;font-size:11px;color:#666;border-top:1px solid #d6dbe6;padding-top:6px}.nt{text-align:center;font-size:11px;color:#b91c1c;margin-top:6px}
</style></head><body><div class="pg"><div class="box">
<div class="hd">${logo}<div><div class="n">${h(s.businessName || 'My Business')}</div>${s.businessDesc ? `<div class="sm">${h(String(s.businessDesc).slice(0, 70))}</div>` : ''}${s.phone ? `<div class="sm">${h(s.phone)}</div>` : ''}</div></div>
<div class="ttl"><span class="t">GATE PASS</span><span class="u">گیٹ پاس</span></div>
${outStamp}<div class="meta"><div>No.<b>${h(g.number)}</b>${g.invoiceNo || g.sourceNo ? `<small style="color:#555">${g.invoiceNo ? 'Invoice ' + h(g.invoiceNo) : h(g.sourceNo)}</small>` : ''}</div><div>Date<b>${h(fmtDate(g.date))}</b></div><div>Time<b>${h(fmtTime(g.date))}</b></div></div>
<div class="who"><div><span class="l">Buyer / Party</span><br><b>${h(g.buyerName || '—')}</b>${g.buyerPhone ? `<br><small>${h(g.buyerPhone)}</small>` : ''}</div><div><span class="l">Seller</span><br><b>${h(s.businessName || '')}</b></div></div>
<table><thead><tr><th class="c">#</th><th>Item</th><th class="q">Qty</th></tr></thead><tbody>${rows}${empty}</tbody></table>
<div class="tot"><span>${g.lines.length} item${g.lines.length === 1 ? '' : 's'}</span><span>Total qty: ${h(qtyTxt(totQty))}</span></div>
${g.vehicle ? `<div class="note"><i>Vehicle / driver</i>${h(g.vehicle)}</div>` : ''}${g.note ? `<div class="note"><i>Note</i>${h(g.note)}</div>` : ''}
<div class="fill"></div>
<div class="bt"><div class="sig"><div><b>${h(g.maker || '')}</b>Prepared by</div><div><b>${h(g.outBy || '')}</b>Gate / Checked by</div><div><b>&nbsp;</b>Received by</div></div>${qr ? `<div class="qrb">${qr}</div>` : ''}</div>
${addr ? `<div class="ft">${h(addr)}</div>` : ''}
</div></div></body></html>`;
    return { html, W, H: Hh, mm: PP.mm };
  }

  function qrSvg(text, px) {
    try { if (!window.qrcode) return ''; const q = window.qrcode(0, 'M'); q.addData(String(text).replace(/[^\x20-\x7E]/g, '?')); q.make(); const n = q.getModuleCount(); return q.createSvgTag(Math.max(1, Math.floor(px / (n + 2))), 1); } catch (e) { return ''; }
  }
  E.qrSvg = qrSvg;
  const need = () => { if (!T()) { toast('Please refresh the page'); return false; } return true; };
  const find = id => arr().find(x => x.id === id);
  const fileBase = g => 'GatePass-' + g.number;
  function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 4000); }
  async function toCanvas(g) { const r = await T().renderRaw(slipHTML(g), 2); return r.canvas; }
  // shared by the Delivery Challan screen
  E.itemImg = (l, px) => { try { const u = l && l.productId && C().photoSrc ? C().photoSrc(l.productId) : ''; if (!u || C().settings.printItemImg === false) return ''; return `<img src="${h(u)}" crossorigin="anonymous" alt="" style="float:left;width:${px || 34}px;height:${px || 34}px;object-fit:cover;border-radius:4px;margin-right:8px">`; } catch (e) { return ''; } };
  E.slipTools = {
    print: html => T().printHTML(html),
    async pdf(b, name) { const r = await T().renderRaw(b, 2), cv = r.canvas, { jsPDF } = window.jspdf, mmW = b.mm || 148, mmH = mmW * cv.height / cv.width; const doc = new jsPDF({ unit: 'mm', format: [mmW, mmH] }); doc.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, mmW, mmH); save(doc.output('blob'), name + '.pdf'); },
    async image(b, name) { const r = await T().renderRaw(b, 2), blob = await new Promise(x => r.canvas.toBlob(x, 'image/png')), f = new File([blob], name + '.png', { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: name }); return; } catch (e) { if (e && e.name === 'AbortError') return; } } save(blob, f.name); },
    fmtDate, fmtTime, qtyTxt
  };
  function waText(g) {
    return `*GATE PASS ${g.number}*\n${S().businessName || ''}\n${fmtDate(g.date)} ${fmtTime(g.date)}\nBuyer: ${g.buyerName || '-'}\n\n` + g.lines.map((l, i) => `${i + 1}. ${l.name} × ${qtyTxt(l.qty)}${l.unit ? ' ' + l.unit : ''}`).join('\n') + (g.vehicle ? `\nVehicle: ${g.vehicle}` : '') + (g.note ? `\nNote: ${g.note}` : '') + `\nPrepared by: ${g.maker || '-'}`;
  }

  // ---------- list ----------
  E.views['gp-list'] = {
    title: 'Gate Pass', perm: 'sales',
    right: () => `<button class="icon-btn" data-action="gp-new" aria-label="New gate pass">${C().ico('plus') || '+'}</button>`,
    html() {
      const q = Q.trim().toLowerCase();
      const list = arr().filter(g => !q || (g.buyerName || '').toLowerCase().includes(q) || (g.number || '').toLowerCase().includes(q) || g.lines.some(l => l.name.toLowerCase().includes(q)));
      return `<div class="fade-in" style="padding:12px 16px 40px"><input class="search-input" id="gpQ" data-in="gp-q" type="search" placeholder="Search buyer, number or item…" value="${h(Q)}" autocomplete="off">
        <button class="btn btn-primary btn-block" style="margin:10px 0" data-action="gp-new">+ New Gate Pass</button>
        ${list.length ? list.map(g => `<div class="list-row" data-action="gp-open" data-id="${g.id}"><div class="list-row-left"><div><div class="list-row-label">${h(g.number)} · ${h(g.buyerName || 'No buyer')}</div><div class="text-sm text-secondary">${h(fmtDate(g.date))} ${h(fmtTime(g.date))} · ${g.lines.length} item${g.lines.length === 1 ? '' : 's'}${g.invoiceNo ? ' · ' + h(g.invoiceNo) : ''}</div>${g.invoiceNo ? '' : `<button class="btn btn-primary btn-sm" style="margin-top:6px" data-action="gp-invoice" data-id="${g.id}">Make invoice</button>`}</div></div><span class="list-item-badge ${g.out ? 'badge-ok' : 'badge-low'}">${g.out ? 'Out ' + h(fmtTime(g.out)) : 'Pending'}</span></div>`).join('') : '<div class="doc-empty" style="padding:24px">No gate passes yet. A gate pass lists the goods leaving your shop — quantities only, no prices.</div>'}</div>`;
    }
  };
  E.inputs['gp-q'] = el => { Q = el.value; const keep = el.selectionStart; H().redraw(); const n = document.getElementById('gpQ'); if (n) { n.focus(); try { n.setSelectionRange(keep, keep); } catch (e) {} } };

  A['gp-new'] = () => { GP = blank(); H().go('gp-edit'); };
  A['gp-from-inv'] = t => {
    const inv = C().invoices.find(x => x.id === t.dataset.id); if (!inv) return;
    const isEst = inv.docType === 'estimate', ex = arr().find(x => x.invoiceNo === inv.number || x.sourceNo === inv.number);
    if (ex) { C().closeModal(); toast('Gate pass ' + ex.number + ' already made for this invoice'); setTimeout(() => A['gp-open']({ dataset: { id: ex.id } }), 250); return; }
    GP = blank(); GP.buyerName = inv.customerName || ''; GP.buyerPhone = inv.customerPhone || ''; if (isEst) GP.sourceNo = inv.number; else GP.invoiceNo = inv.number;
    GP.lines = (inv.items || []).filter(it => (Number(it.qty) || 0) > 0).map(it => { const p = C().products.find(x => x.id === it.productId); return { productId: it.productId, name: it.name, qty: it.qty, unit: (p && p.unit) || it.unit || '' }; });
    C().closeModal(); H().go('gp-edit');
  };

  // ---------- edit ----------
  const keep = () => { if (!GP) return; GP.buyerName = val('gpBuyer'); GP.buyerPhone = val('gpPh'); GP.maker = val('gpMaker'); GP.vehicle = val('gpVeh'); GP.note = val('gpNote'); };
  const PK = E.itemPicker({ p: 'gp', doc: () => GP, keep: () => keep(), priceOn: () => false, change: () => { const c = document.getElementById('gpCnt'); if (c) c.textContent = GP.lines.length; } });
  E.views['gp-edit'] = {
    title: () => GP && GP.id ? 'Edit ' + GP.number : 'New Gate Pass', perm: 'sales',
    html() {
      if (!GP) GP = blank();
      const s = S(), preview = GP.id ? `${GP.number} · ${fmtDate(GP.date)} ${fmtTime(GP.date)}` : `${'GP-' + nextNo()} · ${fmtDate(new Date().toISOString())} (date &amp; time added automatically)`;
      return `<div class="fade-in" style="padding:12px 16px 100px">
        <div class="doc-card"><div class="text-sm text-secondary">Seller: <b>${h(s.businessName || 'My Business')}</b> (from your profile) · ${preview}</div></div>
        <div class="doc-card"><label class="form-label">Buyer name</label><input class="form-input" id="gpBuyer" list="gpBuyerL" value="${h(GP.buyerName)}" placeholder="Name of the party taking the goods" data-in="gp-buyer" autocomplete="off"><datalist id="gpBuyerL">${C().customers.slice(0, 400).map(x => `<option value="${h(x.name)}">`).join('')}</datalist>
          <div class="form-group" style="margin-top:10px"><label class="form-label">Phone (optional)</label><input class="form-input" id="gpPh" type="tel" inputmode="tel" value="${h(GP.buyerPhone)}"></div>
          <div class="form-group" style="margin-top:10px"><label class="form-label">Gate pass made by</label><input class="form-input" id="gpMaker" value="${h(GP.maker)}" placeholder="Your / staff name" maxlength="40"></div></div>
        <div class="doc-card"><div class="doc-label">Items (quantity only – no prices)</div>${PK.html()}</div>
        <div class="doc-card"><input class="form-input" id="gpVeh" placeholder="Vehicle / driver (optional)" value="${h(GP.vehicle)}" maxlength="60"><input class="form-input" id="gpNote" style="margin-top:8px" placeholder="Note (optional)" value="${h(GP.note)}" maxlength="140"></div>
        <button type="button" class="btn btn-outline btn-block" style="margin:0 0 10px" data-action="gp-save" data-then="invoice">Save &amp; make invoice</button>
        <div class="pos-cart"><div class="pos-cart-info"><span>Items</span><strong id="gpCnt">${GP.lines.length}</strong></div><button class="btn btn-primary" data-action="gp-save">Save gate pass</button></div></div>`;
    }
  };
  E.inputs['gp-buyer'] = el => { const c = C().customers.find(x => (x.name || '').toLowerCase() === el.value.trim().toLowerCase()); if (c) { const ph = document.getElementById('gpPh'); if (ph && !ph.value) ph.value = c.phone || ''; } };
  A['gp-save'] = t => {
    const thenInv = !!(t && t.dataset && t.dataset.then === 'invoice');
    keep(); GP.lines = GP.lines.filter(l => (Number(l.qty) || 0) > 0);
    if (!GP.lines.length) return toast('Add at least one item');
    if (!GP.buyerName.trim()) return toast('Enter the buyer name');
    GP.buyerName = GP.buyerName.trim(); GP.maker = (GP.maker || '').trim();
    if (!C().isStaff() && GP.maker) S().gpMaker = GP.maker;
    if (GP.id) { const i = arr().findIndex(x => x.id === GP.id); if (i >= 0) arr()[i] = GP; }
    else { GP.id = C().uid(); { const n = nextNo(); GP.number = 'GP-' + n; S().gpCounter = n + 1; } GP.date = new Date().toISOString(); arr().unshift(GP); }
    const saved = GP; GP = null; try { E.audit && E.audit('gatepass', 'Gate pass ' + saved.number + ' for ' + saved.buyerName); } catch (e) {}
    C().persist(); toast('Saved ' + saved.number); if (thenInv) { A['gp-invoice']({ dataset: { id: saved.id } }); return; } C().setView('gp-list', { replace: true }); setTimeout(() => A['gp-open']({ dataset: { id: saved.id } }), 250);
  };

  // ---------- open / print / share ----------
  A['gp-open'] = t => {
    const g = find(t.dataset.id); if (!g) return;
    H().modal(h(g.number), `<div class="modal-body"><div class="text-sm text-secondary">${h(g.buyerName)} · ${h(fmtDate(g.date))} ${h(fmtTime(g.date))}${g.maker ? ' · by ' + h(g.maker) : ''}</div>
      <div class="doc-card" style="margin:10px 0">${g.lines.map(l => `<div class="tot-row"><span>${h(l.name)}</span><b>${h(qtyTxt(l.qty))}${l.unit ? ' ' + h(l.unit) : ''}</b></div>`).join('')}</div>
      ${g.out ? `<div class="doc-card" style="margin:0 0 8px"><b style="color:#059669">Out ✓</b> ${h(fmtDate(g.out))} ${h(fmtTime(g.out))}${g.outBy ? ' · ' + h(g.outBy) : ''} <a data-action="gp-unout" data-id="${g.id}" style="float:right;font-size:12px">Undo</a></div>` : `<button class="btn btn-primary btn-block" style="margin-bottom:8px" data-action="gp-out" data-id="${g.id}">Mark goods OUT (gate)</button>`}
      ${g.invoiceNo ? `<div class="doc-card" style="margin:0 0 8px">Invoice <b>${h(g.invoiceNo)}</b> <a data-action="gp-view-inv" data-id="${g.id}" style="float:right;font-size:12px">Open</a></div>` : `<button class="btn btn-secondary btn-block" style="margin-bottom:8px" data-action="gp-invoice" data-id="${g.id}">Make invoice from this gate pass</button>`}
      ${E.paperChips()}
      <button class="btn btn-secondary btn-block" style="margin-bottom:8px" data-action="gp-preview" data-id="${g.id}">Preview</button>
      <div class="form-row"><button class="btn btn-outline" data-action="gp-print" data-id="${g.id}">Print</button><button class="btn btn-outline" data-action="gp-pdf" data-id="${g.id}">PDF</button></div>
      <div class="form-row" style="margin-top:8px"><button class="btn btn-outline" data-action="gp-img" data-id="${g.id}">Image</button><button class="btn btn-outline" data-action="gp-wa" data-id="${g.id}">WhatsApp</button></div>
      <div class="form-row" style="margin-top:8px"><button class="btn btn-secondary" data-action="gp-edit-go" data-id="${g.id}">Edit</button><button class="btn btn-secondary" data-action="gp-del" data-id="${g.id}"><span style="color:#EF1A3C">Delete</span></button></div></div>`);
  };
  A['gp-out'] = t => { const g = find(t.dataset.id); if (!g) return; g.out = new Date().toISOString(); g.outBy = C().isStaff() ? C().staffName() : (S().gpMaker || S().ownerName || ''); C().persist(); toast(g.number + ' marked OUT'); C().closeModal(); H().redraw(); setTimeout(() => A['gp-open']({ dataset: { id: g.id } }), 250); };
  A['gp-unout'] = t => { const g = find(t.dataset.id); if (!g) return; delete g.out; delete g.outBy; C().persist(); C().closeModal(); H().redraw(); setTimeout(() => A['gp-open']({ dataset: { id: g.id } }), 250); };
  // shown inside an invoice's detail screen
  E.invExtra = inv => { const g = arr().find(x => x.invoiceNo === inv.number || x.sourceNo === inv.number); return g ? `<div class="summary-row"><span>Gate pass</span><span class="font-semibold">${h(g.number)} · ${g.out ? 'Out ' + h(fmtTime(g.out)) : 'Pending'}</span></div>` : ''; };
  A['gp-view-inv'] = t => { const g = find(t.dataset.id); const inv = g && C().invoices.find(x => x.number === g.invoiceNo); if (inv) { C().closeModal(); C().openInvoiceDetail(inv); } else toast('Invoice not found'); };
  A['gp-invoice'] = t => {
    const g = find(t.dataset.id); if (!g) return;
    if (g.invoiceNo && C().invoices.some(x => x.number === g.invoiceNo)) return A['gp-view-inv'](t);
    const cust = C().customers.find(x => (x.name || '').toLowerCase() === (g.buyerName || '').toLowerCase());
    const from = { id: 'gp:' + g.id, gatepassId: g.id, number: g.number, customerId: cust ? cust.id : null, customerName: g.buyerName, customerPhone: g.buyerPhone || (cust && cust.phone) || '', meta: {},
      items: g.lines.map(l => { const p = C().products.find(x => x.id === l.productId); return { productId: l.productId || null, name: l.name, qty: l.qty, price: p ? Number(p.price) || 0 : 0, cost: p ? p.cost : 0 }; }) };
    C().closeModal(); C().setDocCtx({ type: 'sale', from }); C().setView('create-invoice');
    const nc = g.lines.filter(l => !l.productId).length;
    toast(nc ? 'Items not in your list have no price yet – enter their rates before saving' : 'Prices come from your item list – check them before saving', 4500);
  };
  E.onFromInvoiced = (from, inv) => {
    if (from.challanId && E.onChallanInvoiced) E.onChallanInvoiced(from.challanId, inv);
    if (from.gatepassId) { const g = find(from.gatepassId); if (g) { g.invoiceNo = inv.number; C().persist(); } }
  };
  A['gp-preview'] = t => { const g = find(t.dataset.id); if (!g || !need() || !E.previewDoc) return; E.previewDoc({ title: 'Gate Pass ' + g.number, build: () => slipHTML(g), print: () => A['gp-print']({ dataset: { id: g.id } }), share: () => A['gp-pdf']({ dataset: { id: g.id } }) }); };
  A['gp-print'] = t => { const g = find(t.dataset.id); if (g && need()) T().printHTML(slipHTML(g).html).catch(() => toast('Print failed')); };
  A['gp-pdf'] = async t => {
    const g = find(t.dataset.id); if (!g || !need()) return; toast('Making PDF…');
    try {
      await E.slipTools.pdf(slipHTML(g), fileBase(g)); toast('PDF downloaded');
    } catch (e) { console.error(e); toast('PDF failed – try Print'); }
  };
  A['gp-img'] = async t => {
    const g = find(t.dataset.id); if (!g || !need()) return; toast('Making image…');
    try {
      const cv = await toCanvas(g), blob = await new Promise(r => cv.toBlob(r, 'image/png')), f = new File([blob], fileBase(g) + '.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: g.number }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      save(blob, f.name); toast('Image saved');
    } catch (e) { console.error(e); toast('Image failed – try PDF'); }
  };
  A['gp-wa'] = t => { const g = find(t.dataset.id); if (!g) return; if (g.buyerPhone) C().sendWhatsApp(g.buyerPhone, waText(g)); else H().shareAny(waText(g)); };
  A['gp-edit-go'] = t => { const g = find(t.dataset.id); if (!g) return; GP = JSON.parse(JSON.stringify(g)); C().closeModal(); H().go('gp-edit'); };
  A['gp-del'] = async t => {
    const g = find(t.dataset.id); if (!g) return; if (!(await C().askConfirm('Delete ' + g.number + '?'))) return;
    S().gatePasses = arr().filter(x => x.id !== g.id); C().persist(); C().closeModal(); H().redraw();
  };
})();
