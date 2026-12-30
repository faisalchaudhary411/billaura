// Billaura Android app (APK) helper: the Android WebView ignores "download" links, so PDFs,
// images and backups are written to the cache and handed to the share sheet instead.
// Does nothing in the browser, the PWA or the Windows app.
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var P = C.Plugins || {};
  function saveBlobUrl(href, name) {
    if (!P.Filesystem || !P.Share) return Promise.resolve();
    return fetch(href).then(function (r) { return r.blob(); }).then(function (blob) {
      return new Promise(function (res) { var f = new FileReader(); f.onload = function () { res(String(f.result).split(',')[1]); }; f.readAsDataURL(blob); });
    }).then(function (b64) {
      var safe = String(name || 'billaura-file').replace(/[^\w.\- ]+/g, '_');
      return P.Filesystem.writeFile({ path: safe, data: b64, directory: 'CACHE' }).then(function (w) {
        return P.Share.share({ title: safe, url: w.uri, dialogTitle: 'Save or share' });
      });
    }).catch(function () {});
  }
  function isDl(a) { return a && a.download && /^(blob:|data:)/.test(a.href); }
  var oc = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (isDl(this)) { saveBlobUrl(this.href, this.download); return; } return oc.apply(this, arguments); };
  var od = EventTarget.prototype.dispatchEvent;
  EventTarget.prototype.dispatchEvent = function (e) {
    if (this instanceof HTMLAnchorElement && e && e.type === 'click' && isDl(this)) { saveBlobUrl(this.href, this.download); return true; }
    return od.apply(this, arguments);
  };

  // ---- BillauraNative: open a file in the phone's own viewer, and read phone contacts ----
  function blobToB64(blob) { return new Promise(function (res, rej) { var f = new FileReader(); f.onload = function () { res(String(f.result).split(',')[1]); }; f.onerror = rej; f.readAsDataURL(blob); }); }
  window.BillauraNative = {
    // Opens the file straight in a viewer app (PDF reader, Sheets...). Falls back to the share sheet if no viewer plugin.
    openBlob: function (blob, name, mime) {
      var safe = String(name || 'billaura-file').replace(/[^\w.\- ]+/g, '_');
      return blobToB64(blob).then(function (b64) {
        return P.Filesystem.writeFile({ path: safe, data: b64, directory: 'CACHE' }).then(function (w) {
          if (P.FileOpener) return P.FileOpener.open({ filePath: w.uri, contentType: mime || blob.type || 'application/pdf', openWithDefault: true }).catch(function () { return P.Share.share({ title: safe, url: w.uri, dialogTitle: 'Open with' }); });
          return P.Share.share({ title: safe, url: w.uri, dialogTitle: 'Open with' });
        });
      }).catch(function () {});
    },
    // Returns [{name, phone}] from the phone's contacts (asks permission once)
    pickContacts: function () {
      if (!P.Contacts) return Promise.reject(new Error('no-plugin'));
      return P.Contacts.requestPermissions().then(function (r) {
        if (r && r.contacts && r.contacts !== 'granted') throw new Error('denied');
        return P.Contacts.getContacts({ projection: { name: true, phones: true } });
      }).then(function (r) {
        var out = [];
        ((r && r.contacts) || []).forEach(function (c) {
          var nm = c.name && (c.name.display || [c.name.given, c.name.family].filter(Boolean).join(' ')) || '';
          var ph = (c.phones && c.phones[0] && c.phones[0].number) || '';
          if (nm || ph) out.push({ name: String(nm).trim(), phone: String(ph).trim() });
        });
        return out;
      });
    }
  };
})();
