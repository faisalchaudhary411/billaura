// Billaura Android app (APK): hardware Back button.
//  - closes an open sheet / dialog first
//  - on Edit Invoice: clean leave (no stacked history)
//  - goes back one screen
//  - on Home: "Press back again to exit" (second press within 2 seconds closes the app)
// Does nothing in the browser, the PWA or the Windows app.
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var App = (C.Plugins && C.Plugins.App) || (C.registerPlugin && C.registerPlugin('App'));
  if (!App || !App.addListener) return;
  var last = 0;
  function say(t) { try { if (window.BillauraCore && BillauraCore.toast) return BillauraCore.toast(t, 2000, { icon: true }); } catch (e) {} }
  function exitTwice() {
    var now = Date.now();
    if (now - last < 2000) { try { App.exitApp(); } catch (e) {} return; }
    last = now; say('Press back again to exit');
  }
  App.addListener('backButton', function () {
    try {
      var core = window.BillauraCore, appEl = document.getElementById('app');
      var inApp = core && appEl && !appEl.hidden;
      if (!inApp) return exitTwice();
      var mr = document.getElementById('modalRoot');
      if (mr && mr.innerHTML.trim()) return core.closeModal();
      // Edit invoice / purchase: leave cleanly instead of walking a deep history stack
      if (core.view === 'edit-doc') {
        if (typeof window._edLeave === 'function') return window._edLeave();
        var b0 = document.getElementById('backBtn');
        if (b0) return b0.click();
      }
      if (core.view && core.view !== 'home') {
        var b = document.getElementById('backBtn');
        // Prefer the UI back button (respects view-specific handlers) over raw history.back()
        if (b && !b.hidden) return b.click();
        if (history.state && history.state.n > 0) return history.back();
        return core.setView('home');
      }
      exitTwice();
    } catch (e) { exitTwice(); }
  });
})();
