/* Billaura: deep links. Any stock row that names a document (Invoice INV-1003, Purchase PUR-1002, Return CN-1001,
   DC-1001, GP-1001) can open that document from the item page, the stock register and the Daily Stock Ledger. */
(function () {
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, A = E.actions;
  const h = s => C().escapeHtml(s);
  // the document number inside a stock-movement note
  E.docRef = function (note) {
    const t = String(note || '');
    let m = t.match(/^(Invoice|Return|Edit|Cancelled|Restored)\s+(\S+)/i);
    if (m) return { kind: 'inv', no: m[2], word: m[1] };
    m = t.match(/^Purchase\s+(\S+)/i);
    if (m) return { kind: 'pur', no: m[1], word: 'Purchase' };
    m = t.match(/\b(DC-\d+)\b/); if (m) return { kind: 'dc', no: m[1], word: 'Challan' };
    m = t.match(/\b(GP-\d+)\b/); if (m) return { kind: 'gp', no: m[1], word: 'Gate pass' };
    return null;
  };
  E.docChip = function (note) {
    const r = E.docRef(note); if (!r) return '';
    return `<button type="button" class="dl-doc" data-action="dl-doc" data-k="${r.kind}" data-no="${h(r.no)}">${h(r.no)} ›</button>`;
  };
  // open the document that has this number; say so when it no longer exists
  E.openDocByNo = function (kind, no) {
    const c = C(), S = c.settings;
    if (kind === 'pur') { const p = c.purchases.find(x => x.number === no); if (p) { c.openPurchaseDetail(p); return true; } }
    else if (kind === 'dc') { const d = (S.challans || []).find(x => x.number === no); if (d && A['dc-open']) { A['dc-open']({ dataset: { id: d.id } }); return true; } }
    else if (kind === 'gp') { const g = (S.gatePasses || []).find(x => x.number === no); if (g && A['gp-open']) { A['gp-open']({ dataset: { id: g.id } }); return true; } }
    else { const i = c.invoices.find(x => x.number === no); if (i) { c.openInvoiceDetail(i); return true; } }
    (c.toast || (window.BillauraUI && BillauraUI.toast) || (() => {}))(no + ' was deleted or not found');
    return false;
  };
  A['dl-doc'] = t => E.openDocByNo(t.dataset.k, t.dataset.no);
  E.perms['dl-doc'] = null;
  const st = document.createElement('style');
  st.textContent = '.dl-doc{display:inline-block;border:1px solid #2A5BD7;color:#2A5BD7;background:#fff;border-radius:12px;padding:1px 9px;font-size:11.5px;font-weight:600;margin:2px 4px 0 0}.dl-doc:active{background:#E7EEFF}';
  document.head.appendChild(st);
})();
