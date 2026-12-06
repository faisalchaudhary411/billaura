/* Billaura: smart notifications (like Vyapar's weekly sale report).
   1) In-app: the bell shows a weekly sale report, payment-due and low-stock notes made from YOUR data on this phone.
   2) Phone notifications: in the Android app they are scheduled with the system (they appear even when Billaura is closed);
      in the browser they appear while Billaura is open and permission is granted.
   Tapping a notification opens the matching page (Sale Report for last week, Payment reminders, Low stock). */
(function () {
  'use strict';
  const E = window.BillauraExt; if (!E) return;
  const C = () => window.BillauraCore, S = () => C().settings;
  const KEY = 'billaura_local_notes_v1';
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const jget = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? fb : v; } catch (e) { return fb; } };
  let notes = jget(KEY, []);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(notes.slice(0, 40))); } catch (e) {} };
  const NATIVE = () => (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() && Capacitor.Plugins && Capacitor.Plugins.LocalNotifications) || null;
  const on = k => S()[k] !== false;                       // all three are on unless the owner switched them off

  function owedNow() {
    const c = C(); let n = 0, sum = 0;
    c.customers.forEach(x => { try { const d = (c.customerBalance(x.id, x.name, x.phone) || {}).due || 0; if (d > 0.5) { n++; sum += d; } } catch (e) {} });
    return { n, sum };
  }
  const lowCount = () => { try { return (C().lowStockItems() || []).length; } catch (e) { return 0; } };

  function weekSale(a, b) {
    const c = C(); let n = 0, sum = 0;
    c.invoices.forEach(i => { const sg = c.docSign(i); if (!sg) return; const d = String(i.date || '').slice(0, 10); if (d < a || d > b) return; n++; sum += sg * (Number(i.total) || 0); });
    return { n, sum };
  }

  function add(note) {
    if (notes.some(x => x.id === note.id)) return false;
    notes.unshift(Object.assign({ created_at: new Date().toISOString(), kind: 'info' }, note)); save();
    try { if (!NATIVE() && window.Notification && Notification.permission === 'granted' && document.visibilityState === 'visible') new Notification(note.title, { body: note.body, icon: 'assets/icon-192.png' }); } catch (e) {}
    return true;
  }

  function generate() {
    try {
      const c = C(); if (!c || !document.getElementById('app') || document.getElementById('app').hidden) return;
      const now = new Date(), cur = S().currency || 'Rs', m = n => c.money(n);
      let changed = false;
      // weekly sale report: from Monday 10:30 the report for the week that just ended is ready
      if (on('notifWeekly')) {
        const dow = (now.getDay() + 6) % 7, mon = new Date(now); mon.setDate(now.getDate() - dow); mon.setHours(10, 30, 0, 0);
        if (now >= mon) {
          const a = new Date(mon); a.setDate(a.getDate() - 7); const b = new Date(mon); b.setDate(b.getDate() - 1);
          const w = weekSale(iso(a), iso(b));
          if (w.n) changed = add({ id: 'wk-' + iso(mon), kind: 'report', title: 'Weekly Sale Report', body: `Last week (${c.formatDate(iso(a))} – ${c.formatDate(iso(b))}): ${cur} ${m(w.sum)} from ${w.n} sale${w.n === 1 ? '' : 's'}.`, cta_label: 'View report', cta_action: 'nf-week' }) || changed;
        }
      }
      if (now.getHours() >= 10 && on('notifDue')) {
        const o = owedNow();
        if (o.n) changed = add({ id: 'due-' + iso(now), kind: 'due', title: 'Payments to collect', body: `${o.n} customer${o.n === 1 ? '' : 's'} still owe${o.n === 1 ? 's' : ''} you ${cur} ${m(o.sum)} in total.`, cta_label: 'Send reminders', cta_action: 'nf-due' }) || changed;
      }
      if (now.getHours() >= 9 && on('notifLow')) {
        const l = lowCount();
        if (l) changed = add({ id: 'low-' + iso(now), kind: 'stock', title: 'Low stock', body: `${l} item${l === 1 ? ' is' : 's are'} running low on stock.`, cta_label: 'See items', cta_action: 'nf-low' }) || changed;
      }
      if (changed) { const b = document.querySelector('[data-view="notifications"]'); if (b) b.classList.add('header-dot'); }
    } catch (e) { console.error('notify', e); }
  }

  // ---- phone (system) notifications in the Android app ----
  async function schedule() {
    const N = NATIVE(); if (!N) return;
    try {
      const p = await N.checkPermissions(); if (!p || p.display !== 'granted') return;
      await N.cancel({ notifications: [{ id: 1001 }, { id: 1002 }, { id: 1003 }] });
      const list = [];
      if (on('notifWeekly')) list.push({ id: 1001, title: 'Weekly Sale Report', body: "Your last week's Sale Report is here. Tap to check the details.", schedule: { on: { weekday: 2, hour: 10, minute: 30 }, allowWhileIdle: true }, extra: { act: 'week' } });
      if (on('notifDue') && owedNow().n) list.push({ id: 1002, title: 'Payments to collect', body: 'Some customers still owe you money. Tap to see who and send a reminder.', schedule: { on: { hour: 10, minute: 0 }, allowWhileIdle: true }, extra: { act: 'due' } });
      if (on('notifLow') && lowCount()) list.push({ id: 1003, title: 'Low stock', body: 'Some items are running low. Tap to review them.', schedule: { on: { hour: 9, minute: 30 }, allowWhileIdle: true }, extra: { act: 'low' } });
      if (list.length) await N.schedule({ notifications: list });
    } catch (e) { console.warn('schedule', e); }
  }
  function go(act) {
    const c = C();
    if (act === 'week') E.openSaleReport('lastweek');
    else if (act === 'due') c.setView('reminders');
    else if (act === 'low') c.setView('low-stock');
  }
  function hookTap() {
    const N = NATIVE(); if (!N || hookTap.done) return; hookTap.done = true;
    try { N.addListener('localNotificationActionPerformed', ev => { const x = ev && ev.notification && ev.notification.extra; if (x && x.act) setTimeout(() => go(x.act), 300); }); } catch (e) {}
  }

  async function perm() {
    const N = NATIVE();
    if (N) { const r = await N.requestPermissions(); return r && r.display === 'granted'; }
    if (window.Notification) { const r = await Notification.requestPermission(); return r === 'granted'; }
    return false;
  }
  async function permState() {
    const N = NATIVE();
    try { if (N) { const r = await N.checkPermissions(); return r.display; } } catch (e) {}
    return window.Notification ? Notification.permission : 'unsupported';
  }

  // ---- settings panel (top of the Notifications page) ----
  const sw = (k, t, sub) => `<div class="nf-row"><span><b>${t}</b><small>${sub}</small></span><button type="button" class="nf-tg ${on(k) ? 'on' : ''}" data-action="nf-toggle" data-k="${k}" role="switch" aria-checked="${on(k)}" aria-label="${t}"></button></div>`;
  let PS = 'default';
  function panel() {
    permState().then(s => { if (s !== PS) { PS = s; const b = document.getElementById('nfAllow'); if (b) b.hidden = s === 'granted' || s === 'unsupported'; } });
    return `<div class="nf-card"><div class="nf-h">Notification settings</div>
      ${sw('notifWeekly', 'Weekly sale report', 'Every Monday, 10:30 am')}
      ${sw('notifDue', 'Payment reminders', 'Daily, when customers owe you money')}
      ${sw('notifLow', 'Low stock alerts', 'Daily, when items run low')}
      <button class="btn btn-outline btn-sm" id="nfAllow" data-action="nf-allow" ${PS === 'granted' || PS === 'unsupported' ? 'hidden' : ''} style="margin-top:10px">Allow phone notifications</button></div>`;
  }
  E.actions['nf-toggle'] = t => {
    const k = t.dataset.k, v = !on(k); S()[k] = v; C().persist();
    t.classList.toggle('on', v); t.setAttribute('aria-checked', String(v));
    schedule(); if (v) perm().then(ok => { if (ok) schedule(); });
  };
  E.actions['nf-allow'] = async () => { const ok = await perm(); C().toast(ok ? 'Notifications allowed' : 'Notifications are blocked - allow them in the phone settings', 4000); PS = ok ? 'granted' : 'denied'; if (ok) { schedule(); const b = document.getElementById('nfAllow'); if (b) b.hidden = true; } };

  function cta(n) {
    const a = n && n.cta_action; if (!a) return false;
    C().closeModal();
    if (a === 'nf-week') go('week'); else if (a === 'nf-due') go('due'); else if (a === 'nf-low') go('low'); else return false;
    return true;
  }

  window.BillauraNotify = { local: () => notes, panel, cta, generate, schedule };

  function boot() {
    hookTap();
    setTimeout(() => { generate(); schedule(); }, 5000);
    setInterval(generate, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { generate(); schedule(); } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
