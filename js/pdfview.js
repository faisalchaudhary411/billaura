/* Billaura in-app PDF viewer (PDF.js). Custom Billaura-themed UI — not system PDF chrome.
   Share / Save / zoom / page count. Lazy-loads pdf.js from CDN the first time. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore;
  const A = E.actions;

  const PDFJS_VER = '3.11.174';
  const PDFJS_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' + PDFJS_VER + '/';
  let loading = null;
  let state = null; // { blob, name, url, doc, zoom, page }

  const ICO = {
    back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    share: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a1 1 0 001 1h14a1 1 0 001-1v-7"/><path d="M12 3v12"/><path d="M7 8l5-5 5 5"/></svg>',
    save: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16"/></svg>',
    minus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>',
    plus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>'
  };

  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (loading) return loading;
    loading = new Promise(function (res, rej) {
      const s = document.createElement('script');
      s.src = PDFJS_CDN + 'pdf.min.js';
      s.onload = function () {
        if (!window.pdfjsLib) return rej(new Error('PDF.js failed to load'));
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_CDN + 'pdf.worker.min.js';
        res(window.pdfjsLib);
      };
      s.onerror = function () { rej(new Error('PDF tools need a connection the first time')); };
      document.head.appendChild(s);
    });
    return loading;
  }

  // While the viewer is open the phone's own page-zoom is switched off, so a pinch can only zoom the PDF (the page-zoom
  // enlarged the fixed viewer and made its edges unreachable).
  let vpMeta = null, vpOld = null;
  function lockViewport() {
    try { vpMeta = document.querySelector('meta[name=viewport]'); if (!vpMeta) return; vpOld = vpMeta.getAttribute('content'); vpMeta.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover'); } catch (e) {}
  }
  function unlockViewport() { try { if (vpMeta && vpOld != null) vpMeta.setAttribute('content', vpOld); } catch (e) {} vpMeta = null; vpOld = null; }

  let pushed = false, onPopRef = null;
  function close(fromPop) {
    const el = document.getElementById('baPdfView');
    if (el) el.remove();
    if (onPopRef) { window.removeEventListener('popstate', onPopRef); onPopRef = null; }
    if (pushed) { pushed = false; if (!fromPop) { try { history.back(); } catch (e) {} } }
    if (state && state.live) try { state.live.stop(); } catch (e) {}
    if (state && state.pio) try { state.pio.disconnect(); } catch (e) {}
    if (state && state.url) try { URL.revokeObjectURL(state.url); } catch (e) {}
    unlockViewport();
    state = null;
  }

  function setChrome(el) {
    if (!state || !el) return;
    const title = el.querySelector('.bpv-title');
    const page = el.querySelector('.bpv-page');
    const zlab = el.querySelector('.bpv-zlab');
    if (title) title.textContent = state.name || 'PDF';
    if (page && state.doc) page.textContent = 'Page ' + (state.page || 1) + ' / ' + state.doc.numPages;
    if (zlab) zlab.textContent = Math.round((state.zoom || 1) * 100) + '%';
  }

  // Pages are laid out at their exact size straight away (so scrolling and zoom-scroll restore always work) and each
  // canvas is only drawn while it is near the screen; far pages are released. The canvas resolution is capped so a
  // 4x zoom can never ask the phone for a gigantic bitmap (that is what made zoomed pages blank / cut off).
  const MAXPX = 4.2e6;
  async function renderPages(host, pdf, zoom, body) {
    host.innerHTML = '';
    const n = pdf.numPages;
    const w = Math.max(280, (body.clientWidth || window.innerWidth || 360) - 24);
    const cards = [];
    for (let i = 1; i <= n; i++) {
      const page = await pdf.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const fit = Math.min(2.2, w / base.width);
      const scale = fit * (zoom || 1);
      const vp = page.getViewport({ scale: scale });
      const wrap = document.createElement('div');
      wrap.className = 'bpv-pagecard';
      wrap.dataset.page = String(i);
      wrap.style.width = Math.floor(vp.width) + 'px';
      wrap.style.height = Math.floor(vp.height) + 'px';
      host.appendChild(wrap);
      cards.push({ wrap: wrap, page: page, scale: scale, vp: vp, canvas: null, busy: false });
    }
    const draw = async function (c) {
      if (c.canvas || c.busy) return;
      c.busy = true;
      try {
        let d = Math.min(2, window.devicePixelRatio || 1);
        d = Math.max(1, Math.min(d, Math.sqrt(MAXPX / Math.max(1, c.vp.width * c.vp.height))));
        const vpx = c.page.getViewport({ scale: c.scale * d });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vpx.width); canvas.height = Math.floor(vpx.height);
        canvas.style.width = Math.floor(c.vp.width) + 'px'; canvas.style.height = Math.floor(c.vp.height) + 'px';
        await c.page.render({ canvasContext: canvas.getContext('2d'), viewport: vpx }).promise;
        if (c.dead) return;
        c.wrap.appendChild(canvas); c.canvas = canvas;
      } catch (e) {} finally { c.busy = false; }
    };
    const drop = function (c) { if (c.canvas) { try { c.canvas.width = 0; c.canvas.height = 0; c.canvas.remove(); } catch (e) {} c.canvas = null; } };
    let io = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { const c = cards[(+en.target.dataset.page || 1) - 1]; if (!c) return; if (en.isIntersecting) draw(c); else drop(c); });
      }, { root: body, rootMargin: '900px 0px' });
      cards.forEach(function (c) { io.observe(c.wrap); });
    } else { for (const c of cards) await draw(c); }
    return { cards: cards, stop: function () { cards.forEach(function (c) { c.dead = true; drop(c); }); if (io) io.disconnect(); } };
  }

  async function show(blob, name) {
    close();
    const pdfjs = await loadPdfJs();
    const buf = await blob.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: buf }).promise;
    const url = URL.createObjectURL(blob);
    state = { blob: blob, name: name || 'document.pdf', url: url, doc: pdf, zoom: 1, page: 1 };

    const el = document.createElement('div');
    el.id = 'baPdfView';
    el.innerHTML =
      '<header class="bpv-ah">' +
        '<button type="button" class="bpv-iconbtn" data-bpv="close" aria-label="Close">' + ICO.back + '</button>' +
        '<div class="bpv-headtxt"><b class="bpv-title"></b><span class="bpv-page"></span></div>' +
        '<button type="button" class="bpv-iconbtn" data-bpv="share" aria-label="Share">' + ICO.share + '</button>' +
      '</header>' +
      '<div class="bpv-body" id="bpvBody"><div class="bpv-pages" id="bpvPages">' +
        '<div class="bpv-loading"><div class="bpv-spin"></div><span>Opening PDF…</span></div>' +
      '</div></div>' +
      '<footer class="bpv-af">' +
        '<span class="bpv-zlab">100%</span><span class="bpv-hint">Pinch or double-tap to zoom</span>' +
        '<div class="bpv-gap"></div>' +
        '<button type="button" class="bpv-tool bpv-save" data-bpv="save">' + ICO.save + '<span>Save</span></button>' +
        '<button type="button" class="bpv-cta" data-bpv="share">' + ICO.share + '<span>Share</span></button>' +
      '</footer>';
    document.body.appendChild(el);
    lockViewport();
    setChrome(el);
    const body = el.querySelector('#bpvBody'), pages = el.querySelector('#bpvPages');

    let live = null;
    const paint = async function () {
      if (live) { live.stop(); live = null; }
      pages.innerHTML = '<div class="bpv-loading"><div class="bpv-spin"></div><span>Rendering…</span></div>';
      try {
        live = await renderPages(pages, state.doc, state.zoom, body);
        state.live = live;
        setChrome(el);
        if ('IntersectionObserver' in window) {
          if (state.pio) state.pio.disconnect();
          const io = new IntersectionObserver(function (entries) {
            let best = null, br = 0;
            entries.forEach(function (en) {
              if (en.isIntersecting && en.intersectionRatio >= br) { br = en.intersectionRatio; best = en.target; }
            });
            if (best && state) { state.page = +best.dataset.page || 1; setChrome(el); }
          }, { root: body, threshold: [0.35, 0.55, 0.75] });
          live.cards.forEach(function (c) { io.observe(c.wrap); });
          state.pio = io;
        }
      } catch (e) {
        pages.innerHTML = '<div class="bpv-loading"><span>Could not show this PDF</span></div>';
      }
    };
    await paint();

    // Two-finger pinch + double-tap. While the fingers are down only a GPU transform changes (smooth);
    // the pages are re-drawn sharp at the new size when they lift.
    const MINZ = 1, MAXZ = 4, clampZ = z => Math.max(MINZ, Math.min(MAXZ, z));
    let g = null, raf = 0, ratio = 1, lastTap = 0, lx = 0, ly = 0;
    const td = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    async function commit(r, cx, cy) {
      const oldZ = state.zoom, newZ = clampZ(Math.round(oldZ * r * 100) / 100);
      pages.style.transform = ''; pages.style.transformOrigin = ''; pages.style.willChange = '';
      if (Math.abs(newZ - oldZ) < 0.01) return;
      const sl = body.scrollLeft, st = body.scrollTop, k = newZ / oldZ;
      state.zoom = newZ; setChrome(el);
      await paint();
      body.scrollLeft = (cx + sl) * k - cx; body.scrollTop = (cy + st) * k - cy;
    }
    body.addEventListener('touchstart', function (e) {
      if (e.touches.length === 2 && state) {
        const rc = body.getBoundingClientRect(), t = e.touches;
        g = { d0: td(t), z0: state.zoom, cx: (t[0].clientX + t[1].clientX) / 2 - rc.left, cy: (t[0].clientY + t[1].clientY) / 2 - rc.top };
        ratio = 1;
        pages.style.willChange = 'transform';
        pages.style.transformOrigin = (g.cx + body.scrollLeft) + 'px ' + (g.cy + body.scrollTop) + 'px';
      }
    }, { passive: true });
    body.addEventListener('touchmove', function (e) {
      if (!g || e.touches.length !== 2) return;
      e.preventDefault();
      ratio = clampZ(g.z0 * td(e.touches) / g.d0) / g.z0;
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; pages.style.transform = 'scale(' + ratio + ')'; });
    }, { passive: false });
    body.addEventListener('touchend', function (e) {
      if (g && e.touches.length < 2) { const gg = g, r = ratio; g = null; commit(r, gg.cx, gg.cy); return; }
      if (!g && e.touches.length === 0 && e.changedTouches.length === 1 && state) {
        const c = e.changedTouches[0], now = Date.now();
        if (now - lastTap < 320 && Math.abs(c.clientX - lx) < 30 && Math.abs(c.clientY - ly) < 30) {
          lastTap = 0; const rc = body.getBoundingClientRect();
          commit(state.zoom > 1.2 ? 1 / state.zoom : 2.5 / state.zoom, c.clientX - rc.left, c.clientY - rc.top);
        } else { lastTap = now; lx = c.clientX; ly = c.clientY; }
      }
    }, { passive: true });

    el.addEventListener('click', function (e) {
      const t = e.target.closest('[data-bpv]');
      if (!t || !state) return;
      const a = t.getAttribute('data-bpv');
      if (a === 'close') { close(); return; }
      if (a === 'save') {
        const ael = document.createElement('a');
        ael.href = state.url; ael.download = state.name;
        document.body.appendChild(ael); ael.click(); ael.remove();
        if (C().toast) C().toast('Saved');
        return;
      }
      if (a === 'share') sharePdf(state.blob, state.name);
    });

    try {
      history.pushState({ bpv: 1 }, '', location.href); pushed = true;
      onPopRef = function () { if (document.getElementById('baPdfView')) close(true); };
      window.addEventListener('popstate', onPopRef);
    } catch (e) {}
  }

  async function sharePdf(blob, name) {
    const type = 'application/pdf';
    try {
      if (window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.Filesystem && Capacitor.Plugins.Share) {
        const P = Capacitor.Plugins;
        const safe = String(name || 'document.pdf').replace(/[^\w.\- ]+/g, '_');
        const b64 = await new Promise(function (res, rej) {
          const f = new FileReader();
          f.onload = function () { res(String(f.result).split(',')[1]); };
          f.onerror = rej;
          f.readAsDataURL(blob);
        });
        const w = await P.Filesystem.writeFile({ path: safe, data: b64, directory: 'CACHE' });
        await P.Share.share({ title: safe, url: w.uri, dialogTitle: 'Share PDF' });
        return;
      }
      const file = new File([blob], name || 'document.pdf', { type: type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: name || 'PDF' });
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name || 'document.pdf';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }

  E.openPdfBlob = function (blob, name) {
    return show(blob, name).catch(function (e) {
      // PDF.js could not load (first use offline): hand the file to the phone's own PDF app instead
      if (window.BillauraNative && BillauraNative.openBlob) return BillauraNative.openBlob(blob, name, 'application/pdf');
      if (C().toast) C().toast((e && e.message) || 'Could not open PDF', 4000);
    });
  };

  A['bpv-close'] = function () { close(); };
  E.perms['bpv-close'] = null;

  if (!document.getElementById('baPdfViewCss')) {
    const st = document.createElement('style');
    st.id = 'baPdfViewCss';
    st.textContent = [
      '#baPdfView{position:fixed;inset:0;z-index:400;display:flex;flex-direction:column;',
      'background:#F4F6FA;font-family:inherit;color:#1F2937;-webkit-font-smoothing:antialiased}',

      '.bpv-ah{height:56px;display:flex;align-items:center;gap:4px;padding:0 6px 0 4px;',
      'background:#fff;border-bottom:1px solid #E8ECF1;flex:none;box-shadow:0 1px 0 rgba(15,23,42,.04)}',
      '.bpv-iconbtn{width:44px;height:44px;border:0;background:transparent;color:#1F3A4D;',
      'display:flex;align-items:center;justify-content:center;border-radius:12px;flex:none}',
      '.bpv-iconbtn:active{background:#F0F3F8}',
      '.bpv-headtxt{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;padding:0 4px}',
      '.bpv-title{font-size:15px;font-weight:700;color:#111827;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.25}',
      '.bpv-page{font-size:12px;font-weight:500;color:#8A93A3;line-height:1.2}',

      '.bpv-body{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:14px 12px 20px;touch-action:pan-x pan-y;',
      'background:linear-gradient(180deg,#EEF1F6 0%,#F4F6FA 40%)}',
      '#baPdfView{touch-action:pan-x pan-y}',
      '.bpv-pages{display:flex;flex-direction:column;align-items:center;width:max-content;min-width:100%}',
      '.bpv-hint{font-size:11px;color:#8A93A3;margin-left:4px}',
      '.bpv-pagecard{background:#fff;border-radius:10px;overflow:hidden;margin:0 0 14px;flex:none;position:relative;',
      'box-shadow:0 2px 8px rgba(15,23,42,.08),0 0 0 1px rgba(15,23,42,.04);',
      '}',
      '.bpv-pagecard canvas{display:block;vertical-align:top}',

      '.bpv-loading{display:flex;flex-direction:column;align-items:center;justify-content:center;',
      'gap:12px;padding:48px 16px;color:#6B7287;font-size:14px;font-weight:500}',
      '.bpv-spin{width:28px;height:28px;border:3px solid #D6E9FC;border-top-color:#0A6FE0;',
      'border-radius:50%;animation:bpvSpin .7s linear infinite}',
      '@keyframes bpvSpin{to{transform:rotate(360deg)}}',

      '.bpv-af{display:flex;align-items:center;gap:6px;padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));',
      'background:#fff;border-top:1px solid #E8ECF1;flex:none;box-shadow:0 -4px 16px rgba(15,23,42,.05)}',
      '.bpv-tool{height:44px;min-width:44px;padding:0 12px;border:1.5px solid #E2E6EE;border-radius:12px;',
      'background:#fff;color:#1F2937;display:inline-flex;align-items:center;justify-content:center;gap:6px;',
      'font-size:13px;font-weight:600}',
      '.bpv-tool:active{background:#F4F6FA}',
      '.bpv-tool svg{flex:none}',
      '.bpv-zlab{min-width:44px;text-align:center;font-size:13px;font-weight:700;color:#4B5563}',
      '.bpv-gap{flex:1}',
      '.bpv-save{color:#0A6FE0;border-color:#BFD9F8;background:#F0F7FF}',
      '.bpv-cta{height:44px;padding:0 16px;border:0;border-radius:12px;background:#E8173C;color:#fff;',
      'display:inline-flex;align-items:center;justify-content:center;gap:8px;',
      'font-size:14px;font-weight:700;box-shadow:0 3px 10px rgba(232,23,60,.28)}',
      '.bpv-cta:active{background:#C41232}',
      '.bpv-cta svg{stroke:#fff}'
    ].join('');
    document.head.appendChild(st);
  }
})();
