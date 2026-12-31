/* Billaura: smooth two-finger pinch zoom + double-tap for document previews.
   Papers are `.tv-paper[data-w][data-h][data-fit]` holding an iframe.
   While fingers are down only a GPU transform is changed (smooth); the real size is committed when you lift. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const MIN = 1, MAX = 4;
  const clamp = z => Math.max(MIN, Math.min(MAX, z));
  function apply(box, z) {
    const p = box.querySelector('.tv-paper'); if (!p) return;
    const w = +p.dataset.w, h = +p.dataset.h, fit = +p.dataset.fit || 1, k = fit * z, f = p.querySelector('iframe');
    p.style.width = (w * k) + 'px'; p.style.height = (h * k) + 'px';
    if (f) f.style.transform = 'scale(' + k + ')';
    box.style.overflowX = z > 1 ? 'auto' : 'visible';
    box.dataset.z = z;
  }
  function scroller(el) {
    for (let n = el.parentElement; n; n = n.parentElement) {
      const o = getComputedStyle(n).overflowY;
      if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n;
    }
    return document.scrollingElement;
  }
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const mid = t => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });

  E.pinchZoom = function (box, getZ, setZ) {
    if (!box || box._pz) return; box._pz = 1;
    box.style.touchAction = 'pan-x pan-y';
    let g = null, d0 = 0, raf = 0, pend = null, tapT = 0, tapX = 0, tapY = 0, sx = 0, sy = 0, st = 0, moved = false, timer = 0;

    function begin(fx, fy) {
      const p = box.querySelector('.tv-paper'); if (!p) return null;
      const r = p.getBoundingClientRect(), z0 = getZ(), fit = +p.dataset.fit || 1, k0 = fit * z0;
      p.style.transition = 'none'; p.style.transformOrigin = (fx - r.left) + 'px ' + (fy - r.top) + 'px'; p.style.willChange = 'transform';
      box.style.overflow = 'visible';
      return { p, fx, fy, z0, fit, cx: (fx - r.left) / k0, cy: (fy - r.top) / k0, s: 1, dx: 0, dy: 0 };
    }
    function live(s, fx, fy) {
      if (!g) return;
      s = clamp(g.z0 * s) / g.z0; g.s = s; g.dx = fx - g.fx; g.dy = fy - g.fy;
      g.p.style.transform = 'translate3d(' + g.dx + 'px,' + g.dy + 'px,0) scale(' + s + ')';
    }
    function commit() {
      if (!g) return; const q = g; g = null; clearTimeout(timer);
      const z = Math.round(clamp(q.z0 * q.s) * 1000) / 1000, p = q.p;
      p.style.transition = 'none'; p.style.transform = ''; p.style.willChange = ''; p.style.transformOrigin = ''; box.style.overflow = '';
      setZ(z); apply(box, z);
      const k1 = q.fit * z, r = p.getBoundingClientRect(), fx = q.fx + q.dx, fy = q.fy + q.dy;
      box.scrollLeft += (r.left + q.cx * k1) - fx;
      const sc = scroller(box); if (sc) sc.scrollTop += (r.top + q.cy * k1) - fy;
      if (z <= 1.001) box.scrollLeft = 0;
    }
    function animate(z, fx, fy) {
      g = begin(fx, fy); if (!g) return;
      void g.p.offsetWidth; g.p.style.transition = 'transform .2s ease-out';
      live(z / g.z0, fx, fy);
      timer = setTimeout(commit, 220);
    }

    box.addEventListener('touchstart', ev => {
      if (ev.touches.length === 2) {
        if (g) commit();
        const m = mid(ev.touches); d0 = dist(ev.touches) || 1; g = begin(m.x, m.y); tapT = 0;
      } else if (ev.touches.length === 1) { sx = ev.touches[0].clientX; sy = ev.touches[0].clientY; st = Date.now(); moved = false; }
    }, { passive: true });
    box.addEventListener('touchmove', ev => {
      if (ev.touches.length === 2 && g) {
        ev.preventDefault(); const m = mid(ev.touches), s = dist(ev.touches) / d0;
        pend = [s, m.x, m.y]; if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (pend) live(pend[0], pend[1], pend[2]); });
      } else if (ev.touches.length === 1 && (Math.abs(ev.touches[0].clientX - sx) > 10 || Math.abs(ev.touches[0].clientY - sy) > 10)) moved = true;
    }, { passive: false });
    const end = ev => {
      if (g && ev.touches.length < 2 && !timer) { if (pend && g) live(pend[0], pend[1], pend[2]); pend = null; commit(); d0 = 0; return; }
      if (ev.type === 'touchend' && ev.touches.length === 0 && ev.changedTouches.length === 1 && !moved && Date.now() - st < 300) {
        const t = ev.changedTouches[0], n = Date.now();
        if (tapT && n - tapT < 320 && Math.hypot(t.clientX - tapX, t.clientY - tapY) < 40) { tapT = 0; animate(getZ() > 1.05 ? 1 : 2.5, t.clientX, t.clientY); }
        else { tapT = n; tapX = t.clientX; tapY = t.clientY; }
      }
    };
    box.addEventListener('touchend', end, { passive: true });
    box.addEventListener('touchcancel', end, { passive: true });
    // trackpad / ctrl+wheel pinch on desktop
    let wt = 0;
    box.addEventListener('wheel', ev => {
      if (!ev.ctrlKey) return; ev.preventDefault();
      if (!g) g = begin(ev.clientX, ev.clientY); if (!g) return;
      live(Math.max(0.1, g.s * (ev.deltaY < 0 ? 1.08 : 1 / 1.08)), ev.clientX, ev.clientY);
      clearTimeout(wt); wt = setTimeout(commit, 160);
    }, { passive: false });
  };
  E.pinchApply = apply;
})();

/* Print-settings template preview (.tpl-preview) gets the same pinch / double-tap zoom as every other preview. */
(function () {
  const E = window.BillauraExt; if (!E) return;
  const prev = E.afterRender;
  E.afterRender = function (view, el) {
    if (prev) { try { prev.apply(this, arguments); } catch (e) { console.error(e); } }
    document.querySelectorAll('.tpl-preview:not([data-pz])').forEach(box => {
      const f = box.querySelector('iframe'); if (!f || !E.pinchZoom) return;
      box.dataset.pz = 1;
      const W = +box.dataset.w || 794, H = +box.dataset.h || 1123, fit = Math.min(1, ((box.clientWidth || 340) - 2) / W);
      const paper = document.createElement('div');
      paper.className = 'tv-paper'; paper.dataset.w = W; paper.dataset.h = H; paper.dataset.fit = fit;
      paper.style.cssText = 'width:' + (W * fit) + 'px;height:' + (H * fit) + 'px';
      box.style.height = 'auto'; box.style.overflow = 'visible';
      box.appendChild(paper); paper.appendChild(f);
      f.style.transform = 'scale(' + fit + ')'; f.style.transformOrigin = '0 0';
      let z = 1; E.pinchZoom(box, () => z, v => { z = v; });
    });
  };
})();
