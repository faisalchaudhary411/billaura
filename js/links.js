/* Billaura: open web links in a small viewer inside the app (back returns to Billaura).
   Android app  -> in-app browser sheet (Capacitor Browser plugin)
   Windows app  -> a small separate Billaura window
   Website/PWA  -> a normal new tab
   WhatsApp, phone, email and map links are NOT routed here: they keep opening their own apps. */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const SYSTEM = /^(?:tel:|mailto:|sms:|whatsapp:|geo:|intent:)|^https?:\/\/(?:wa\.me|api\.whatsapp\.com|web\.whatsapp\.com|maps\.app\.goo\.gl|(?:www\.)?google\.com\/maps)/i;
  const nativeBrowser = () => (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() && Capacitor.Plugins && Capacitor.Plugins.Browser) || null;
  E.openLink = function (url) {
    url = String(url || '').trim(); if (!url) return false;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) url = 'https://' + url;
    if (SYSTEM.test(url) || !/^https?:\/\//i.test(url)) { window.open(url, '_blank'); return true; }
    const B = nativeBrowser();
    if (B) { B.open({ url, toolbarColor: '#E8173C' }).catch(() => window.open(url, '_blank')); return true; }
    if (location.protocol === 'billaura:') { window.open(url, '_blank', 'billaura-viewer=1'); return true; }
    window.open(url, '_blank', 'noopener'); return true;
  };
  // any link written as <a data-inapp href="https://..."> or a button with data-action="open-link" data-url="..."
  document.addEventListener('click', ev => {
    const a = ev.target.closest && ev.target.closest('a[data-inapp], [data-action="open-link"]'); if (!a) return;
    const url = a.getAttribute('href') || a.dataset.url; if (!url) return;
    ev.preventDefault(); ev.stopPropagation(); E.openLink(url);
  }, true);
})();
