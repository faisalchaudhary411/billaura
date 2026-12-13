/* Billaura app looks: Standard / Trending / Modern (Settings -> App Theme). See css/looks.css */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, H = () => E.helpers;
  const LOOKS = {
    standard: { name: 'Standard', desc: 'The classic Billaura look: light blue canvas, white bars and red buttons.', bar: '#E8173C',
      mini: { h: 'background:#fff;color:#3B3F58;box-shadow:0 1px 4px rgba(0,0,0,.12)', bg: '#E3F2FD', card: 'border-radius:6px', btn: 'background:#EF1A3C;border-radius:99px' } },
    trending: { name: 'Trending', desc: 'Hamburger menu with a side drawer, Parties / Transactions / Items tabs, a grouped + sheet and a full Party Details page.', bar: '#FFFFFF',
      mini: { h: 'background:#fff;color:#1F2433;border-bottom:1px solid #E5E7EB', bg: '#FFFFFF', card: 'border-radius:8px;box-shadow:0 1px 4px rgba(0,0,0,.18)', btn: 'background:#E0153A;border-radius:99px' } },
    modern: { name: 'Modern', desc: 'Same side drawer, tabs, + sheet, full-screen forms and document pages as Trending, in a quiet flat teal and dark palette.', bar: '#FFFFFF',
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
    title: 'Change Billaura Theme', perm: 'settings',
    html() {
      const cur = (C().settings.appLook && LOOKS[C().settings.appLook]) ? C().settings.appLook : (document.documentElement.dataset.look || 'standard');
      return `<div class="fade-in"><div class="text-sm text-secondary" style="padding:12px 16px 0">Choose how the whole app looks. It applies at once on this device and follows your shop account to your other devices.</div><div class="look-grid">${Object.keys(LOOKS).map(k => { const L = LOOKS[k], m = L.mini; return `<button type="button" class="look-card${cur === k ? ' active' : ''}" data-action="set-look" data-v="${k}">
        <div class="look-mini" style="background:${m.bg}"><div class="lm-h" style="${m.h}">Billaura</div><div class="lm-b"><div class="lm-c" style="${m.card}"></div><div class="lm-c" style="${m.card}"></div><div class="lm-btn" style="${m.btn}"></div></div><div class="lm-n"></div></div>
        <div class="look-name"><span>${L.name}</span>${cur === k ? '<span style="color:var(--primary)">✓ In use</span>' : ''}</div><div class="look-desc">${L.desc}</div></button>`; }).join('')}</div></div>`;
    }
  };
  E.actions['set-look'] = t => { const k = t.dataset.v; if (!LOOKS[k]) return; C().settings.appLook = k; apply(k); C().persist(); const p = document.getElementById('lookMenu'); if (p) p.remove(); C().setView(C().view === 'general-settings' ? 'general-settings' : 'home', { replace: true }); };
  // small drop-down under the "Change Billaura Theme" row (the app's own styling, not the browser's)
  E.actions['look-menu'] = t => {
    const old = document.getElementById('lookMenu'); if (old) { old.remove(); return; }
    const r = t.getBoundingClientRect(), cur = (C().settings.appLook && LOOKS[C().settings.appLook]) ? C().settings.appLook : (document.documentElement.dataset.look || 'standard');
    const d = document.createElement('div'); d.id = 'lookMenu'; d.className = 'look-menu-bg'; d.dataset.action = 'look-menu-close';
    d.innerHTML = `<div class="look-pop" style="top:${Math.min(r.bottom - 8, window.innerHeight - 200)}px">${Object.keys(LOOKS).map(k => `<button type="button" data-action="set-look" data-v="${k}"${k === cur ? ' class="on"' : ''}>${LOOKS[k].name}</button>`).join('')}</div>`;
    document.getElementById('app').appendChild(d);
  };
  E.actions['look-menu-close'] = t => { const p = document.getElementById('lookMenu'); if (p) p.remove(); };
  E.perms['look-menu-close'] = null;
  E.perms['look-menu'] = 'settings';
  E.perms['set-look'] = 'settings';
  E.lookName = () => (LOOKS[C().settings.appLook] || LOOKS[document.documentElement.dataset.look] || LOOKS.standard).name;
})();
