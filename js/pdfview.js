/* Billaura in-app PDF viewer (PDF.js). Opens a PDF blob full-screen with Share / Save / Close.
   No third-party app required. Lazy-loads pdf.js from CDN the first time. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore;
  const A = E.actions;

  const PDFJS_VER = '3.11.174';
  const PDFJS_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' + PDFJS_VER + '/';
  let loading = null;
  let state = null; // { blob, name, url, doc, zoom }

  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (loading) return loading;
    // Classic UMD build works in Capacitor WebView; first load needs network, then browser cache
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

  function close() {
    const el = document.getElementById('baPdfView');
    if (el) el.remove();
    if (state && state.url) try { URL.revokeObjectURL(state.url); } catch (e) {}
    state = null;
  }

  async function renderPages(host, pdf, zoom) {
    host.innerHTML = '';
    const n = pdf.numPages;
    for (let i = 1; i <= n; i++) {
      const page = await pdf.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const w = host.clientWidth || window.innerWidth || 360;
      const scale = Math.min(2.5, Math.max(0.8, (w - 24) / base.width)) * (zoom || 1);
      const vp = page.getViewport({ scale: scale });
      const canvas = document.createElement('canvas');
      canvas.width = vp.width;
      canvas.height = vp.height;
      canvas.style.cssText = 'display:block;width:100%;max-width:100%;margin:0 auto 12px;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.12);border-radius:2px';
      host.appendChild(canvas);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    }
  }

  async function show(blob, name) {
    close();
    const pdfjs = await loadPdfJs();
    const buf = await blob.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: buf }).promise;
    const url = URL.createObjectURL(blob);
    state = { blob: blob, name: name || 'document.pdf', url: url, doc: pdf, zoom: 1 };

    const el = document.createElement('div');
    el.id = 'baPdfView';
    el.innerHTML =
      '<div class="bpv-ah">' +
        '<button type="button" class="bpv-btn" data-bpv="close" aria-label="Close">✕</button>' +
        '<b class="bpv-title"></b>' +
        '<button type="button" class="bpv-btn" data-bpv="share" aria-label="Share">Share</button>' +
      '</div>' +
      '<div class="bpv-body" id="bpvBody"><div class="bpv-loading">Opening PDF…</div></div>' +
      '<div class="bpv-af">' +
        '<button type="button" class="bpv-act" data-bpv="zoomout">−</button>' +
        '<button type="button" class="bpv-act" data-bpv="zoomin">+</button>' +
        '<button type="button" class="bpv-act" data-bpv="save">Save</button>' +
        '<button type="button" class="bpv-act bpv-share" data-bpv="share">Share</button>' +
      '</div>';
    document.body.appendChild(el);
    el.querySelector('.bpv-title').textContent = state.name;
    const body = el.querySelector('#bpvBody');

    const paint = async function () {
      body.innerHTML = '<div class="bpv-loading">Rendering…</div>';
      try {
        await renderPages(body, state.doc, state.zoom);
      } catch (e) {
        body.innerHTML = '<div class="bpv-loading">Could not show this PDF</div>';
      }
    };
    await paint();

    el.addEventListener('click', function (e) {
      const t = e.target.closest('[data-bpv]');
      if (!t || !state) return;
      const a = t.getAttribute('data-bpv');
      if (a === 'close') { close(); return; }
      if (a === 'zoomin') { state.zoom = Math.min(2.5, state.zoom + 0.25); paint(); return; }
      if (a === 'zoomout') { state.zoom = Math.max(0.6, state.zoom - 0.25); paint(); return; }
      if (a === 'save') {
        const ael = document.createElement('a');
        ael.href = state.url; ael.download = state.name;
        document.body.appendChild(ael); ael.click(); ael.remove();
        if (C().toast) C().toast('Saved');
        return;
      }
      if (a === 'share') {
        sharePdf(state.blob, state.name);
      }
    });

    // hardware back closes the viewer
    try {
      history.pushState({ bpv: 1 }, '', location.href);
      const onPop = function () {
        if (document.getElementById('baPdfView')) {
          close();
          window.removeEventListener('popstate', onPop);
        }
      };
      window.addEventListener('popstate', onPop);
    } catch (e) {}
  }

  async function sharePdf(blob, name) {
    const type = 'application/pdf';
    try {
      if (window.BillauraNative && BillauraNative.openBlob) {
        // On APK: write + system share sheet (same path as other shares)
        const safe = String(name || 'document.pdf').replace(/[^\w.\- ]+/g, '_');
        if (window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.Filesystem && Capacitor.Plugins.Share) {
          const P = Capacitor.Plugins;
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
      }
      const file = new File([blob], name || 'document.pdf', { type: type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: name || 'PDF' });
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    // fallback: download
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name || 'document.pdf';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }

  // Public API used by report kit and anywhere else
  E.openPdfBlob = function (blob, name) {
    return show(blob, name).catch(function (e) {
      if (C().toast) C().toast((e && e.message) || 'Could not open PDF', 4000);
      throw e;
    });
  };

  A['bpv-close'] = function () { close(); };
  E.perms['bpv-close'] = null;

  // styles once
  if (!document.getElementById('baPdfViewCss')) {
    const st = document.createElement('style');
    st.id = 'baPdfViewCss';
    st.textContent =
      '#baPdfView{position:fixed;inset:0;z-index:400;background:#525659;display:flex;flex-direction:column;font-family:inherit}' +
      '.bpv-ah{height:52px;display:flex;align-items:center;gap:10px;padding:0 10px;background:#1F2937;color:#fff;flex:none}' +
      '.bpv-title{flex:1;font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.bpv-btn{border:0;background:transparent;color:#fff;font-size:14px;font-weight:600;padding:8px 10px}' +
      '.bpv-body{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:12px;background:#525659}' +
      '.bpv-loading{color:#fff;text-align:center;padding:40px 12px;font-size:15px}' +
      '.bpv-af{display:flex;flex:none;background:#1F2937;border-top:1px solid #374151}' +
      '.bpv-act{flex:1;height:52px;border:0;background:transparent;color:#E5E7EB;font-size:15px;font-weight:600}' +
      '.bpv-share{background:#E8203C;color:#fff}';
    document.head.appendChild(st);
  }
})();
