/* Billaura: About & Legal screen (version, contact, terms, privacy, refunds). Web pages open in the in-app viewer. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, h = s => C().escapeHtml(String(s == null ? '' : s));
  const SITE = (window.BILLAURA_SITE || {}), BASE = 'https://' + String(SITE.repo || 'faisalchaudhary411/billaura').split('/')[0] + '.github.io/' + String(SITE.repo || 'faisalchaudhary411/billaura').split('/')[1] + '/';
  const REAL_WA = SITE.whatsapp && SITE.whatsapp !== '923000000000';
  const open = u => E.openLink ? E.openLink(u) : window.open(u, '_blank');
  const row = (icon, label, sub, attr) => `<div class="list-row" ${attr}><div class="list-row-left"><div class="list-row-icon">${C().ico(icon)}</div><div><div class="list-row-label">${label}</div>${sub ? `<div class="list-row-sub">${sub}</div>` : ''}</div></div><span class="chev">›</span></div>`;
  const ver = () => { const v = window.BILLAURA_VERSION; return v && v !== 'web' ? String(v).replace(/^v/, '') : 'web version'; };

  E.views['about'] = {
    title: 'About & Legal',
    html: () => `
      <div class="menu-card" style="text-align:center;padding:18px 14px"><div class="menu-h" style="font-size:1.25rem;padding:0">Billaura</div>
        <div style="color:#6b7087;font-size:.85rem;margin-top:4px">Smart billing &amp; shop management · ${h(ver())}</div>
        <div style="color:#6b7087;font-size:.8rem;margin-top:6px">Made in Pakistan by Faisal Chaudhary</div></div>
      <div class="menu-card"><div class="menu-h">App version</div>
        ${row('sync', 'Check for updates', 'Installed: ' + h(ver()), 'data-action="lg-update" id="lgUpd"')}</div>
      <div class="menu-card"><div class="menu-h">Contact us</div>
        ${REAL_WA ? row('whatsapp', 'WhatsApp', 'Fastest way to get help', 'data-action="lg-wa"') : ''}
        ${SITE.email ? row('share', 'Email', h(SITE.email), 'data-action="lg-mail"') : ''}
        ${row('inbox', 'Contact page', 'Payments, refunds, data requests', 'data-action="lg-open" data-p="contact"')}</div>
      <div class="menu-card"><div class="menu-h">Legal</div>
        ${row('docs', 'Terms &amp; Licence', '', 'data-action="lg-open" data-p="terms"')}
        ${row('verify', 'Privacy Policy', '', 'data-action="lg-open" data-p="privacy"')}
        ${row('return', 'Refund policy', '', 'data-action="lg-open" data-p="terms#refunds"')}
        ${row('company', 'About Billaura', '', 'data-action="lg-open" data-p="about"')}</div>
      <div class="menu-card"><div class="menu-h">Privacy in short</div>
        <ul style="margin:0 0 10px;padding-left:18px;color:#3B3F58;font-size:.85rem;line-height:1.6">
          <li>Your shop data belongs to you. We do not sell it, show ads with it or track you.</li>
          <li>Billaura saves on your device first. Cloud sync is optional and private to your account.</li>
          <li>You can export your data any time, and ask us to delete your account.</li>
          <li>The Free plan has no time limit. Pro is paid by manual transfer; nothing renews automatically.</li></ul></div>`
  };
  E.actions['lg-open'] = t => open(BASE + t.dataset.p);   // clean links: .../privacy, .../terms#refunds
  // asks GitHub for the newest published release and says plainly what it found (this also shows when a release was never published)
  let apkReady = false;
  E.actions['lg-update'] = async () => {
    if (apkReady) return E.openLink('https://github.com/' + (SITE.repo || 'faisalchaudhary411/billaura') + '/releases/latest/download/Billaura.apk');
    const sub = document.querySelector('#lgUpd .list-row-sub'); const say = t => { if (sub) sub.textContent = t; };
    say('Checking...');
    try {
      const r = await fetch('https://api.github.com/repos/' + (SITE.repo || 'faisalchaudhary411/billaura') + '/releases/latest', { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
      if (r.status === 404) return say('Installed: ' + ver() + ' - no release is published yet');
      if (!r.ok) return say('Installed: ' + ver() + ' - could not check (error ' + r.status + ')');
      const rel = await r.json(), tag = String(rel.tag_name || '').replace(/^v/, ''), mine = String(window.BILLAURA_VERSION || '');
      const num = v => String(v).split('.').map(x => parseInt(x, 10) || 0), a = num(tag), b = num(mine);
      const newer = a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2])));
      const hasApk = (rel.assets || []).some(x => /\.apk$/i.test(x.name));
      if (!/^\d/.test(mine)) return say('Latest release: ' + tag + (hasApk ? '' : ' (no APK attached yet)'));
      if (newer && hasApk) { apkReady = true; return say('Update ' + tag + ' is available - tap to download'); }
      if (newer) return say('Version ' + tag + ' was published but its APK is not ready yet');
      say('You have the latest version (' + ver() + ')');
    } catch (e) { say('Installed: ' + ver() + ' - could not reach GitHub (check your internet)'); }
  };
  E.actions['lg-wa'] = () => window.open('https://wa.me/' + SITE.whatsapp + '?text=' + encodeURIComponent('Hi, I have a question about Billaura'), '_blank');
  E.actions['lg-mail'] = () => window.open('mailto:' + SITE.email, '_blank');

  const mc = E.menuCard;
  E.menuCard = () => (mc ? mc() : '') + `<div class="menu-card"><div class="menu-h">Billaura</div>${row('company', 'About &amp; Legal', '', 'data-view="about"')}</div>`;
})();
