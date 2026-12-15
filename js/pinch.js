/* Billaura: two-finger pinch zoom (and double-tap) for document previews.
   Papers are `.tv-paper[data-w][data-h][data-fit]` holding an iframe; zooming only rescales them (no rebuild). */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const MIN = 1, MAX = 4;
  function apply(box, z) {
    const p = box.querySelector('.tv-paper'); if (!p) return;
    const w = +p.dataset.w, h = +p.dataset.h, fit = +p.dataset.fit || 1, k = fit * z, f = p.querySelector('iframe');
    p.style.width = (w * k) + 'px'; p.style.height = (h * k) + 'px';
    if (f) f.style.transform = 'scale(' + k + ')';
    box.style.overflowX = z > 1 ? 'auto' : 'visible';
    box.dataset.z = z;
  }
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  E.pinchZoom = function (box, getZ, setZ, onLabel) {
    if (!box || box._pz) return; box._pz = 1;
    box.style.touchAction = 'pan-x pan-y';
    let d0 = 0, z0 = 1, fx = 0, fy = 0, lastTap = 0;
    const set = (z, focus) => {
      z = Math.max(MIN, Math.min(MAX, Math.round(z * 100) / 100));
      const old = getZ(), r = box.getBoundingClientRect();
      // keep the point under the fingers steady while scaling
      const px = (focus ? focus.x : r.left + r.width / 2) - r.left, py = focus ? focus.y : 0;
      const sx = box.scrollLeft + px, ratio = z / (old || 1);
      setZ(z); apply(box, z);
      box.scrollLeft = sx * ratio - px;
      if (focus && ratio) { const dy = (py + 0) * (ratio - 1); if (z > 1 || old > 1) window.scrollBy(0, dy * 0.0); }
      if (onLabel) onLabel(z);
    };
    box.addEventListener('touchstart', ev => {
      if (ev.touches.length === 2) { d0 = dist(ev.touches); z0 = getZ(); fx = (ev.touches[0].clientX + ev.touches[1].clientX) / 2; fy = (ev.touches[0].clientY + ev.touches[1].clientY) / 2; }
      else if (ev.touches.length === 1) {
        const n = Date.now(); if (n - lastTap < 300) { set(getZ() > 1.05 ? 1 : 2.5, { x: ev.touches[0].clientX, y: ev.touches[0].clientY }); ev.preventDefault(); lastTap = 0; } else lastTap = n;
      }
    }, { passive: false });
    box.addEventListener('touchmove', ev => {
      if (ev.touches.length === 2 && d0) { ev.preventDefault(); set(z0 * dist(ev.touches) / d0, { x: fx, y: fy }); }
    }, { passive: false });
    box.addEventListener('touchend', ev => { if (ev.touches.length < 2) d0 = 0; });
    // trackpad / ctrl+wheel pinch on desktop
    box.addEventListener('wheel', ev => { if (!ev.ctrlKey) return; ev.preventDefault(); set(getZ() * (ev.deltaY < 0 ? 1.1 : 1 / 1.1), { x: ev.clientX, y: ev.clientY }); }, { passive: false });
  };
  E.pinchApply = apply;
})();
