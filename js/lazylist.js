/* Billaura: long lists (items, parties, transactions) draw the first screenful at once and add the rest while you scroll,
   so a 2000-item catalogue opens instantly and searching never freezes the phone. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const PAGE = 40; let pend = null, io = null;
  function stop() { if (io) { io.disconnect(); io = null; } }
  // rows: array of items; build(item) -> html (or rows already html strings when build is omitted). Returns the html of the first page.
  function first(rows, sel, build) {
    stop(); const b = build || (x => x), n = rows.length;
    if (n <= PAGE + 10) { pend = null; return rows.map(b).join(''); }
    pend = { rows: rows, i: PAGE, sel: sel, b: b };
    return rows.slice(0, PAGE).map(b).join('') + '<div class="lz-s" style="height:1px"></div>';
  }
  function more() {
    const p = pend; if (!p) return; const host = document.querySelector(p.sel); if (!host) return;
    const s = host.querySelector('.lz-s'); if (s) s.remove();
    const end = Math.min(p.rows.length, p.i + PAGE), html = p.rows.slice(p.i, end).map(p.b).join(''); p.i = end;
    host.insertAdjacentHTML('beforeend', html);
    if (p.i < p.rows.length) { host.insertAdjacentHTML('beforeend', '<div class="lz-s" style="height:1px"></div>'); watch(); } else { pend = null; stop(); }
  }
  function watch() {
    stop(); const p = pend; if (!p) return; const host = document.querySelector(p.sel), s = host && host.querySelector('.lz-s'); if (!s) return;
    if (!('IntersectionObserver' in window)) { while (pend) more(); return; }
    io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) more(); }, { rootMargin: '1400px 0px' });
    io.observe(s);
  }
  E.lazy = { first: first, flush: watch, stop: stop, reset: function () { stop(); pend = null; } };
})();
