/* Billaura app looks: Standard / Trending / Modern (Settings -> App Theme). See css/looks.css */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, H = () => E.helpers;
  const LOOKS = {
    standard: { name: 'Standard', desc: 'The classic Billaura look: light blue canvas, white bars and red buttons.', bar: '#E8173C',
      mini: { h: 'background:#fff;color:#3B3F58;box-shadow:0 1px 4px rgba(0,0,0,.12)', bg: '#E3F2FD', card: 'border-radius:6px', btn: 'background:#EF1A3C;border-radius:99px' } },
    trending: { name: 'Trending', desc: 'Bold violet gradient header, big rounded cards and soft shadows.', bar: '#5B3DF5',
      mini: { h: 'background:linear-gradient(135deg,#5B3DF5,#9B5CF6);color:#fff', bg: '#F3F0FF', card: 'border-radius:12px;box-shadow:0 4px 10px rgba(109,74,255,.16)', btn: 'background:linear-gradient(135deg,#FF5A5F,#FF8A5B);border-radius:99px' } },
    modern: { name: 'Modern', desc: 'Quiet and flat: white header, thin outlines, teal accents and dark buttons.', bar: '#FFFFFF',
      mini: { h: 'background:#fff;color:#111827;border-bottom:1px solid #E5E7EB', bg: '#F5F6F8', card: 'border-radius:10px;border:1px solid #E5E7EB', btn: 'background:#111827;border-radius:8px' } }
  };
  const KEY = 'billaura_look';
  function apply(k) {
    if (!LOOKS[k]) k = 'standard';
    document.documentElement.dataset.look = k;
    try { localStorage.setItem(KEY, k); } catch (e) {}
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', LOOKS[k].bar);
  }
  E.applyLook = apply;
  try { apply(localStorage.getItem(KEY) || 'standard'); } catch (e) { apply('standard'); }
  // another device may have changed the look (settings sync): follow it
  setInterval(() => { try { const s = C() && C().settings; const k = s && s.appLook; if (k && LOOKS[k] && document.documentElement.dataset.look !== k) apply(k); } catch (e) {} }, 3000);

  E.views['app-look'] = {
    title: 'App Theme', perm: 'settings',
    html() {
      const cur = (C().settings.appLook && LOOKS[C().settings.appLook]) ? C().settings.appLook : (document.documentElement.dataset.look || 'standard');
      return `<div class="fade-in"><div class="text-sm text-secondary" style="padding:12px 16px 0">Choose how the whole app looks. It applies at once on this device and follows your shop account to your other devices.</div><div class="look-grid">${Object.keys(LOOKS).map(k => { const L = LOOKS[k], m = L.mini; return `<button type="button" class="look-card${cur === k ? ' active' : ''}" data-action="set-look" data-v="${k}">
        <div class="look-mini" style="background:${m.bg}"><div class="lm-h" style="${m.h}">Billaura</div><div class="lm-b"><div class="lm-c" style="${m.card}"></div><div class="lm-c" style="${m.card}"></div><div class="lm-btn" style="${m.btn}"></div></div><div class="lm-n"></div></div>
        <div class="look-name"><span>${L.name}</span>${cur === k ? '<span style="color:var(--primary)">✓ In use</span>' : ''}</div><div class="look-desc">${L.desc}</div></button>`; }).join('')}</div></div>`;
    }
  };
  E.actions['set-look'] = t => { const k = t.dataset.v; if (!LOOKS[k]) return; C().settings.appLook = k; apply(k); C().persist(); H().redraw(); };
  E.perms['set-look'] = 'settings';
  E.lookName = () => (LOOKS[C().settings.appLook] || LOOKS[document.documentElement.dataset.look] || LOOKS.standard).name;
})();
