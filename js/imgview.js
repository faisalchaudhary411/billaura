/* Billaura image viewer — tap an item picture (Item Details, booking register…) to see it big.
   Pinch to zoom, drag to move, double-tap to zoom in / back to fit, tap the dark area, the X or Back to close.
   Action: data-action="img-view" with data-pid="<product id>" or data-src="<picture url>" (+ data-title). */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, A = E.actions;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let el = null, pushed = false, onPop = null;

  function close(fromPop) {
    if (!el) return;
    if (onPop) { window.removeEventListener('popstate', onPop); onPop = null; }
    const e = el; el = null; e.classList.remove('on'); setTimeout(() => { try { e.remove(); } catch (x) {} }, 160);
    if (pushed) { pushed = false; if (!fromPop) { try { history.back(); } catch (x) {} } }
  }

  E.imgView = function (src, title) {
    if (!src || el) return;
    css();
    el = document.createElement('div'); el.id = 'baImgView'; el.className = 'bai';
    el.innerHTML = '<div class="bai-top"><span class="bai-t">' + esc(title || '') + '</span><button type="button" class="bai-x" aria-label="Close">&times;</button></div>' +
      '<div class="bai-stage"><img class="bai-img" alt="" draggable="false"></div><div class="bai-hint">Pinch or double-tap to zoom</div>';
    document.body.appendChild(el);
    const img = el.querySelector('.bai-img'), stage = el.querySelector('.bai-stage');
    img.src = src;
    let k = 1, tx = 0, ty = 0;
    const pts = new Map();
    let p0 = null;               // {d, k, cx, cy, tx, ty} at the start of a pinch
    let drag = null, lastTap = 0, moved = false, raf = 0;
    const apply = () => { raf = 0; img.style.transform = 'translate3d(' + tx + 'px,' + ty + 'px,0) scale(' + k + ')'; };
    const queue = () => { if (!raf) raf = requestAnimationFrame(apply); };
    const limits = () => {
      const sw = stage.clientWidth, sh = stage.clientHeight, iw = img.offsetWidth * k, ih = img.offsetHeight * k;
      const mx = Math.max(0, (iw - sw) / 2), my = Math.max(0, (ih - sh) / 2);
      tx = Math.min(mx, Math.max(-mx, tx)); ty = Math.min(my, Math.max(-my, ty));
    };
    const zoomAt = (nk, cx, cy) => {
      nk = Math.min(6, Math.max(1, nk));
      const r = stage.getBoundingClientRect(), ox = cx - (r.left + r.width / 2), oy = cy - (r.top + r.height / 2), f = nk / k;
      tx = ox - (ox - tx) * f; ty = oy - (oy - ty) * f; k = nk; if (k === 1) { tx = 0; ty = 0; } limits(); queue();
    };
    const dist = () => { const a = [...pts.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
    const mid = () => { const a = [...pts.values()]; return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }; };
    stage.style.touchAction = 'none';
    stage.addEventListener('pointerdown', e => {
      try { stage.setPointerCapture(e.pointerId); } catch (x) {}
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false;
      if (pts.size === 2) { const m = mid(); p0 = { d: dist(), k, cx: m.x, cy: m.y }; drag = null; }
      else if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, tx, ty };
    });
    stage.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2 && p0) { const m = mid(); moved = true; zoomAt(p0.k * dist() / p0.d, m.x, m.y); }
      else if (drag && pts.size === 1) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
        if (k > 1) { tx = drag.tx + dx; ty = drag.ty + dy; limits(); queue(); }
      }
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size < 2) p0 = null;
      if (pts.size === 1) { const a = [...pts.values()][0]; drag = { x: a.x, y: a.y, tx, ty }; }
      if (pts.size === 0) {
        drag = null;
        if (!moved) {
          const now = Date.now();
          if (now - lastTap < 320) { lastTap = 0; k > 1.05 ? zoomAt(1, e.clientX, e.clientY) : zoomAt(2.5, e.clientX, e.clientY); }
          else { lastTap = now; const t = e.target; setTimeout(() => { if (lastTap && Date.now() - lastTap >= 300 && t === stage && k === 1) close(); }, 330); }
        }
      }
    };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', e => { e.preventDefault(); zoomAt(k * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY); }, { passive: false });
    el.querySelector('.bai-x').addEventListener('click', () => close());
    requestAnimationFrame(() => el && el.classList.add('on'));
    try { history.pushState({ iv: 1 }, '', location.href); pushed = true; onPop = () => close(true); window.addEventListener('popstate', onPop); } catch (x) {}
  };

  A['img-view'] = t => {
    let src = t.dataset.src || '';
    if (!src && t.dataset.pid && C().photoSrc) src = C().photoSrc(t.dataset.pid);
    if (src) E.imgView(src, t.dataset.title || '');
  };
  E.perms['img-view'] = null;

  let done = false;
  function css() {
    if (done) return; done = true;
    const st = document.createElement('style');
    st.textContent = '.bai{position:fixed;inset:0;z-index:100000;background:rgba(8,10,16,.94);display:flex;flex-direction:column;opacity:0;transition:opacity .15s ease;-webkit-user-select:none;user-select:none}' +
      '.bai.on{opacity:1}.bai-top{display:flex;align-items:center;gap:8px;padding:10px 8px 6px 16px;padding-top:calc(10px + env(safe-area-inset-top,0px));color:#fff;flex:none}' +
      '.bai-t{flex:1;min-width:0;font-size:15px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.bai-x{width:44px;height:44px;border:0;border-radius:50%;background:rgba(255,255,255,.14);color:#fff;font-size:28px;line-height:1;cursor:pointer}.bai-x:active{background:rgba(255,255,255,.28)}' +
      '.bai-stage{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative}' +
      '.bai-img{max-width:100%;max-height:100%;object-fit:contain;will-change:transform;transform-origin:center center;-webkit-user-drag:none;pointer-events:none}' +
      '.bai-hint{flex:none;text-align:center;color:rgba(255,255,255,.55);font-size:12px;padding:8px 0 calc(12px + env(safe-area-inset-bottom,0px))}';
    document.head.appendChild(st);
  }
})();
