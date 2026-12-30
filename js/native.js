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
  function openWithViewer(uri, safe, mime) {
    var ct = mime || 'application/pdf';
    if (P.FileOpener) {
      // Prefer default app (PDF reader / Sheets). openWithDefault:true avoids the chooser when a default is set.
      return P.FileOpener.open({ filePath: uri, contentType: ct, openWithDefault: true }).catch(function () {
        // Retry without openWithDefault in case the plugin rejects the flag on some devices
        return P.FileOpener.open({ filePath: uri, contentType: ct }).catch(function () {
          return P.Share && P.Share.share({ title: safe, url: uri, dialogTitle: 'Open with' });
        });
      });
    }
    return P.Share ? P.Share.share({ title: safe, url: uri, dialogTitle: 'Open with' }) : Promise.resolve();
  }
  window.BillauraNative = {
    // Opens the file straight in a viewer app (PDF reader, Sheets...). Falls back to the share sheet if no viewer plugin.
    openBlob: function (blob, name, mime) {
      if (!P.Filesystem) return Promise.resolve();
      var safe = String(name || 'billaura-file').replace(/[^\w.\- ]+/g, '_');
      var ct = mime || (blob && blob.type) || 'application/pdf';
      return blobToB64(blob).then(function (b64) {
        return P.Filesystem.writeFile({ path: safe, data: b64, directory: 'CACHE' }).then(function (w) {
          var uri = (w && w.uri) || '';
          // Prefer getUri when available so Android returns a stable content:// URI the FileOpener can open
          if (P.Filesystem.getUri) {
            return P.Filesystem.getUri({ path: safe, directory: 'CACHE' }).then(function (g) {
              return openWithViewer((g && g.uri) || uri, safe, ct);
            }).catch(function () { return openWithViewer(uri, safe, ct); });
          }
          return openWithViewer(uri, safe, ct);
        });
      }).catch(function () {});
    },
    // Returns [{name, phone}] from the phone's contacts (asks permission once)
    pickContacts: function () {
      if (!P.Contacts) return Promise.reject(new Error('no-plugin'));
      var ensurePerm = function () {
        return P.Contacts.checkPermissions().then(function (st) {
          if (st && st.contacts === 'granted') return st;
          return P.Contacts.requestPermissions();
        }).catch(function () { return P.Contacts.requestPermissions(); });
      };
      return ensurePerm().then(function (r) {
        var state = (r && r.contacts) || '';
        if (state !== 'granted' && state !== 'limited') throw new Error('denied');
        return P.Contacts.getContacts({ projection: { name: true, phones: true } });
      }).then(function (r) {
        var out = [];
        ((r && r.contacts) || []).forEach(function (c) {
          var nm = '';
          if (c.name) {
            nm = c.name.display || [c.name.given, c.name.middle, c.name.family].filter(Boolean).join(' ') || '';
          }
          var ph = '';
          if (c.phones && c.phones.length) {
            for (var i = 0; i < c.phones.length; i++) {
              if (c.phones[i] && c.phones[i].number) { ph = c.phones[i].number; break; }
            }
          }
          nm = String(nm || '').trim();
          ph = String(ph || '').trim();
          if (nm || ph) out.push({ name: nm, phone: ph });
        });
        return out;
      });
    }
  };
})();
