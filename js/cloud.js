/**
 * Billaura Cloud client (seller app)
 * Requires: supabase-js CDN + supabase-config.js
 * Exposes window.HisablyCloud
 *
 * Sync model (v2): record-level, never "delete everything then re-insert".
 *   fetchRemote()  -> everything the cloud has (paginated, throws on ANY error)
 *   push(changes)  -> upsert changed rows + soft-delete tombstones
 * The merge itself (last-write-wins by updatedAt) lives in app.js so it can run
 * synchronously against the live in-memory data.
 */
(function () {
  'use strict';

  const cfg = window.HISABLY_SUPABASE || {};
  let client = null;
  let session = null;
  let profile = null;

  const TABLES = ['products', 'customers', 'suppliers', 'invoices', 'expenses', 'stock_movements', 'purchases'];
  // Tables added later: if the SQL part has not been run yet, skip them instead of breaking sync
  const OPTIONAL = { purchases: true };
  function missingTable(err) {
    return !!err && (err.code === '42P01' || err.code === 'PGRST205' || /does not exist|schema cache|Could not find the table/i.test(err.message || ''));
  }
  const PAGE = 1000;
  const CHUNK = 200;

  function ready() {
    return !!(cfg.enabled && cfg.url && cfg.anonKey && window.supabase);
  }

  function getClient() {
    if (!ready()) return null;
    if (!client) {
      client = window.supabase.createClient(cfg.url, cfg.anonKey, {
        auth: { persistSession: true, autoRefreshToken: true }
      });
    }
    return client;
  }

  // Companies: one cloud account can hold several businesses. Each cloud row carries a company_id
  // (supabase/companies.sql adds the column). Until that SQL is run only the original company syncs,
  // so records of different businesses can never be mixed together.
  let coCol = null;
  async function companyColumn(force) {
    if (coCol !== null && !force) return coCol;
    const sb = getClient(); if (!sb) return false;
    try {
      const { error } = await sb.from('products').select('company_id').limit(1);
      coCol = error ? null : true;     // only a success is remembered; a miss is checked again next sync
    } catch (e) { coCol = null; }
    return coCol === true;
  }

  function need() {
    const sb = getClient();
    if (!sb) throw new Error('Online features are not available right now. Please try again later.');
    return sb;
  }

  async function init() {
    const sb = getClient();
    if (!sb) return { cloud: false };
    const { data } = await sb.auth.getSession();
    session = data.session;
    if (session) await loadProfile();
    if (!init._bound) { init._bound = true; sb.auth.onAuthStateChange((_event, s) => {
      session = s;
      // Never await supabase calls directly inside this callback (can deadlock)
      setTimeout(() => {
        if (s) loadProfile().catch(() => {});
        else { profile = null; cacheProfile(); }
      }, 0);
    }); }
    return { cloud: true, signedIn: !!session, profile };
  }

  async function loadProfile() {
    const sb = getClient();
    if (!sb || !session) return null;
    const { data, error } = await sb
      .from('profiles')
      .select('*, shops(id,name,plan_id,status,trial_ends_at,paid_until)')
      .eq('id', session.user.id)
      .single();
    if (!error) { profile = data; cacheProfile(); }
    else if (!profile) {
      // offline / server hiccup: fall back to the last profile this phone saw for THIS login (keeps a staff login restricted)
      try { const c = JSON.parse(localStorage.getItem(PROF_KEY) || 'null'); if (c && c.id === session.user.id) profile = c; } catch (e) {}
    }
    return profile;
  }
  const PROF_KEY = 'billaura_prof_v1';
  function cacheProfile() { try { if (profile) localStorage.setItem(PROF_KEY, JSON.stringify(profile)); else localStorage.removeItem(PROF_KEY); } catch (e) {} }
  /** Re-read the profile (picks up changed permissions / a disabled staff account). Returns the profile, or null if it could not be read. */
  async function refreshProfile() {
    const sb = getClient();
    if (!sb || !session) return null;
    const { data, error } = await sb.from('profiles').select('*, shops(id,name,plan_id,status,trial_ends_at,paid_until)').eq('id', session.user.id).single();
    if (error) return null;
    profile = data; cacheProfile();
    return profile;
  }

  /**
   * The database trigger creates the shop (14-day trial) + profile from this
   * metadata, so signup also works when "Confirm email" is turned on.
   */
  async function signUp({ email, password, fullName, shopName, phone }) {
    const sb = need();
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName || '',
          shop_name: shopName || ((fullName || 'My') + "'s Shop"),
          phone: phone || ''
        }
      }
    });
    if (error) throw error;
    // Supabase returns a user with no identities (and no error) for an existing email
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('This email is already registered. Please sign in.');
    }
    if (!data.session) {
      return { needsConfirm: true, user: data.user };
    }
    session = data.session;
    await loadProfile();
    if (!profile || !profile.shop_id) {
      throw new Error('Your account was created but your shop could not be set up yet. Please contact support.');
    }
    return { needsConfirm: false, user: data.user };
  }

  async function signIn(email, password) {
    const sb = need();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    session = data.session;
    await loadProfile();
    if (!profile) throw new Error('Account profile not found. Contact support.');
    if (profile.staff_role && profile.disabled) {
      await signOut();
      throw new Error('This staff account has been disabled. Please contact the shop owner.');
    }
    if (profile.role === 'platform_admin' && !profile.shop_id) {
      await signOut();
      throw new Error('This is an admin account. Please use the Admin panel.');
    }
    if (!profile.shop_id) {
      await signOut();
      throw new Error('No shop is linked to this account. Contact support.');
    }
    return data;
  }

  // ---- Password reset ----
  // The e-mail link opens the website with  #access_token=...&type=recovery  (or #error=...&error_code=otp_expired).
  // Read it NOW, before supabase-js consumes and strips the hash.
  const urlBits = (function () { try { return (location.hash || '') + '&' + (location.search || ''); } catch (e) { return ''; } })();
  let recovery = /[#&?]type=recovery/.test(urlBits);
  const linkExpired = /error_code=otp_expired|error=access_denied/.test(urlBits) && !recovery;

  async function sendPasswordReset(email, redirectTo) {
    const sb = need();
    const { error } = await sb.auth.resetPasswordForEmail(email, redirectTo ? { redirectTo } : undefined);
    if (error) throw error;
  }
  // Lets supabase-js read the recovery token from the URL; resolves to true when a recovery session exists
  async function prepareRecovery() {
    const sb = getClient();
    if (!sb) return false;
    sb.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') recovery = true; });
    const { data } = await sb.auth.getSession();
    return !!data.session;
  }
  async function updatePassword(newPassword) {
    const sb = need();
    const { data } = await sb.auth.getSession();
    if (!data.session) throw new Error('RESET_LINK_EXPIRED');
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) throw error;
    recovery = false;
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    await signOut();
  }

  // Signed-in password change: re-check the current password first, then set the new one
  async function changePassword(email, currentPassword, newPassword) {
    const sb = need();
    const chk = await sb.auth.signInWithPassword({ email, password: currentPassword });
    if (chk.error) throw new Error('WRONG_CURRENT');
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) throw error;
  }

  async function signOut() {
    const sb = getClient();
    if (sb) { try { await sb.auth.signOut(); } catch (e) {} }
    session = null;
    profile = null;
    cacheProfile();
  }

  function shopId() {
    return profile && profile.shop_id;
  }

  // ---------- Shop / platform info ----------
  async function fetchShop() {
    const sb = getClient();
    const sid = shopId();
    if (!sb || !sid) return null;
    const { data, error } = await sb
      .from('shops')
      .select('id,name,plan_id,status,trial_ends_at,paid_until,settings')
      .eq('id', sid)
      .single();
    if (error) throw error;
    return data;
  }

  async function fetchAnnouncements() {
    const sb = getClient();
    if (!sb || !session) return [];
    const { data, error } = await sb.from('announcements').select('*').order('created_at', { ascending: false }).limit(30);
    if (error) throw error;
    return data || [];
  }

  async function fetchPlatformSettings() {
    const sb = getClient();
    if (!sb) return null;
    const { data, error } = await sb.from('platform_settings').select('*').eq('id', 1).maybeSingle();
    if (error) throw error;
    return data;
  }

  /** Milliseconds to ADD to Date.now() to get server time (defeats clock tampering). */
  async function serverOffsetMs() {
    const sb = getClient();
    if (!sb) return 0;
    const t0 = Date.now();
    const { data, error } = await sb.rpc('server_now');
    if (error || !data) return 0;
    const t1 = Date.now();
    return new Date(data).getTime() - (t0 + t1) / 2;
  }

  // ---------- Pull ----------
  async function fetchAll(table, sid) {
    const sb = need();
    const out = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await sb
        .from(table)
        .select('*')
        .eq('shop_id', sid)
        .order('id')
        .range(from, from + PAGE - 1);
      if (error && OPTIONAL[table] && missingTable(error)) return [];
      if (error) throw error;           // IMPORTANT: a failed read must never look like "no data"
      out.push(...(data || []));
      if (!data || data.length < PAGE) break;
    }
    return out;
  }

  /**
   * Returns { products:{live:[],tombs:{id:iso}}, ..., shop }
   * Throws if any single request fails.
   */
  async function fetchRemote() {
    const sid = shopId();
    if (!sid) throw new Error('No shop linked');
    const [rows, shop] = await Promise.all([
      Promise.all(TABLES.map(t => fetchAll(t, sid))),
      fetchShop()
    ]);
    const out = { shop };
    TABLES.forEach((t, i) => {
      const live = [], tombs = {};
      rows[i].forEach(r => {
        if (r.deleted_at) tombs[r.id] = r.deleted_at;
        else { const m = FROM_DB[t](r); m.companyId = r.company_id || 'main'; live.push(m); }
      });
      out[t] = { live, tombs };
    });
    return out;
  }

  // ---------- Push ----------
  async function upsertChunks(table, rows) {
    const sb = need();
    for (let i = 0; i < rows.length; i += CHUNK) {
      let chunk = rows.slice(i, i + CHUNK);
      let { error } = await sb.from(table).upsert(chunk, { onConflict: 'id' });
      if (error && table === 'customers' && /'?meta'?/i.test(error.message || '') && /column|schema cache/i.test(error.message || '')) {
        // staff.sql not run yet: sync the customer without the extra fields instead of blocking everything
        chunk = chunk.map(r => { const c = Object.assign({}, r); delete c.meta; return c; });
        ({ error } = await sb.from(table).upsert(chunk, { onConflict: 'id' }));
      }
      if (error && OPTIONAL[table] && missingTable(error)) return;
      if (error) throw error;
    }
  }

  async function tombstone(table, tombs) {
    const sb = need();
    const sid = shopId();
    const ids = Object.keys(tombs || {});
    for (let i = 0; i < ids.length; i += CHUNK) {
      const slice = ids.slice(i, i + CHUNK);
      const now = new Date().toISOString();
      const { error } = await sb
        .from(table)
        .update({ deleted_at: now, updated_at: now })
        .in('id', slice)
        .eq('shop_id', sid);
      if (error && OPTIONAL[table] && missingTable(error)) return;
      if (error) throw error;
    }
  }

  /**
   * changes = { products:[...], customers:[...], ..., tombs:{products:{id:iso}}, settings:{...}|null }
   * Parents (customers/products) go first.
   */
  async function push(changes) {
    const sid = shopId();
    if (!need() || !sid) throw new Error('No shop linked');
    // Settings (business profile) go FIRST: a plan-limit error on invoices/items must never block them
    if (changes.settings) await saveShopSettings(changes.settings);
    const order = ['customers', 'products', 'suppliers', 'invoices', 'expenses', 'stock_movements', 'purchases'];
    for (const t of order) {
      const key = t === 'stock_movements' ? 'stockMovements' : t;
      const list = changes[key] || [];
      if (list.length) await upsertChunks(t, list.map(r => { const o = TO_DB[t](r, sid); if (coCol) o.company_id = r.companyId || 'main'; return o; }));
      const tb = (changes.tombs || {})[key];
      if (tb && Object.keys(tb).length) await tombstone(t, tb);
    }
  }

  // A staff login may only send its own gate passes / challans / counters (the server enforces this too)
  const STAFF_SETTING_KEYS = ['gatePasses', 'challans', 'gpCounter', 'dcCounter', 'bookings', 'bkCounter', 'updatedAt'];
  async function saveShopSettings(settingsObj) {
    const sb = need();
    if (profile && profile.staff_role && !(profile.staff_perms || []).includes('settings')) {
      const o = {}; STAFF_SETTING_KEYS.forEach(k => { if (settingsObj && settingsObj[k] !== undefined) o[k] = settingsObj[k]; });
      settingsObj = o;
    }
    const { error } = await sb.rpc('save_shop_settings', { s: settingsObj });
    if (error) throw error;
  }

  /** One-time: legacy v1 pushes used random cloud ids; start clean before the first v2 push. */
  async function wipeRemoteData() {
    const sb = need();
    const sid = shopId();
    for (const t of TABLES) {
      const { error } = await sb.from(t).delete().eq('shop_id', sid);
      if (error && !(OPTIONAL[t] && missingTable(error))) throw error;
    }
  }

  /** Delete every cloud row of ONE company (rows are tagged company_id by supabase/companies.sql). */
  async function wipeCompany(coId) {
    if (!coId || coId === 'main') throw new Error('The original company cannot be wiped here');
    const sb = need(), sid = shopId();
    if (!(await companyColumn())) return;            // nothing in the cloud can belong to a company yet
    for (const t of TABLES) {
      const { error } = await sb.from(t).delete().eq('shop_id', sid).eq('company_id', coId);
      if (error && !(OPTIONAL[t] && missingTable(error))) throw error;
    }
  }

  // ---------- Payments ----------
  async function checkPromo(code, planId) {
    const sb = need();
    const { data, error } = await sb.rpc('check_promo', { p_code: code, p_plan: planId });
    if (error) throw error;
    return data || { ok: false, message: 'Could not check the code' };
  }

  async function submitPaymentRequest({ planId, note, shopName, promoCode }) {
    const sb = need();
    const sid = shopId();
    const email = session && session.user && session.user.email;
    if (!sid || !email) throw new Error('Sign in first');
    const { error } = await sb.from('payment_requests').insert({
      shop_id: sid,
      email,
      shop_name: shopName || null,
      plan_id: planId,
      note: note || null,
      promo_code: promoCode || null,
      status: 'pending'
    });
    if (error) {
      if (error.code === '23505') throw new Error('You already have a pending request. Admin will review it soon.');
      throw error;
    }
  }

  async function latestPaymentRequest() {
    const sb = getClient();
    const sid = shopId();
    if (!sb || !sid) return null;
    const { data, error } = await sb
      .from('payment_requests')
      .select('id,plan_id,status,created_at')
      .eq('shop_id', sid)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error) return null;
    return (data && data[0]) || null;
  }

  // ---------- Mappers ----------
  const num = v => Number(v) || 0;
  const iso = v => (v ? new Date(v).toISOString() : new Date().toISOString());

  const FROM_DB = {
    products: r => ({
      id: r.id, name: r.name, price: num(r.price), cost: num(r.cost), stock: num(r.stock),
      barcode: r.barcode || '', unit: r.unit || 'pcs', lowStock: r.low_stock ?? 5, category: r.category || '',
      notes: r.notes || '', createdAt: r.created_at, updatedAt: r.updated_at
    }),
    customers: r => ({
      id: r.id, name: r.name, phone: r.phone || '', address: r.address || '',
      notes: r.notes || '', updatedAt: r.updated_at,
      ...(r.meta && r.meta.prices && Object.keys(r.meta.prices).length ? { prices: r.meta.prices } : {}),
      ...(r.meta && Number(r.meta.creditLimit) > 0 ? { creditLimit: Number(r.meta.creditLimit) } : {}),
      ...(r.meta && r.meta.email ? { email: r.meta.email } : {}),
      ...(r.meta && r.meta.bookName ? { bookName: r.meta.bookName } : {}),
      ...(r.meta && r.meta.bookAdda ? { bookAdda: r.meta.bookAdda } : {}),
      ...(r.meta && r.meta.open && Number(r.meta.open.bal) > 0 ? { openBal: Number(r.meta.open.bal), openType: r.meta.open.type === 'pay' ? 'pay' : 'recv', openDate: r.meta.open.date || '', openSettled: Number(r.meta.open.settled) || 0, openPays: r.meta.open.pays || [] } : {})
    }),
    suppliers: r => ({
      id: r.id, name: r.name, phone: r.phone || '', notes: r.notes || '', updatedAt: r.updated_at
    }),
    invoices: r => ({
      id: r.id, number: r.number, customerId: r.customer_id || null,
      customerName: r.customer_name || '', customerPhone: r.customer_phone || '',
      items: Array.isArray(r.items) ? r.items : [],
      total: num(r.total), paidAmount: num(r.paid_amount),
      paymentStatus: r.payment_status || 'unpaid', date: r.invoice_date, updatedAt: r.updated_at,
      docType: r.doc_type || 'sale', meta: (r.meta && typeof r.meta === 'object') ? r.meta : {}
    }),
    purchases: r => ({
      id: r.id, number: r.number, supplierId: r.supplier_id || null,
      supplierName: r.supplier_name || '', supplierPhone: r.supplier_phone || '',
      items: Array.isArray(r.items) ? r.items : [], total: num(r.total), paidAmount: num(r.paid_amount),
      paymentStatus: r.payment_status || 'unpaid', date: r.purchase_date, updatedAt: r.updated_at,
      meta: (r.meta && typeof r.meta === 'object') ? r.meta : {}
    }),
    expenses: r => ({
      id: r.id, title: r.title, amount: num(r.amount), category: r.category || 'Other',
      date: r.expense_date, notes: r.notes || '', updatedAt: r.updated_at
    }),
    stock_movements: r => ({
      id: r.id, productId: r.product_id, productName: r.product_name, type: r.type,
      qty: num(r.qty), note: r.note || '', date: r.created_at, updatedAt: r.updated_at
    })
  };

  const TO_DB = {
    products: (p, sid) => ({
      id: p.id, shop_id: sid, name: p.name, price: num(p.price), cost: num(p.cost),
      stock: Math.round(num(p.stock)), barcode: p.barcode || null, unit: p.unit || 'pcs',
      low_stock: p.lowStock ?? 5, notes: p.notes || null, category: p.category || null,
      created_at: iso(p.createdAt), updated_at: iso(p.updatedAt), deleted_at: null
    }),
    customers: (c, sid) => ({
      id: c.id, shop_id: sid, name: c.name, phone: c.phone || null, address: c.address || null,
      notes: c.notes || null, updated_at: iso(c.updatedAt), deleted_at: null,
      meta: { prices: c.prices || {}, creditLimit: Number(c.creditLimit) > 0 ? Number(c.creditLimit) : null, email: c.email || null, bookName: c.bookName || null, bookAdda: c.bookAdda || null, open: Number(c.openBal) > 0 ? { bal: Number(c.openBal), type: c.openType === 'pay' ? 'pay' : 'recv', date: c.openDate || null, settled: Number(c.openSettled) || 0, pays: c.openPays || [] } : null }
    }),
    suppliers: (s, sid) => ({
      id: s.id, shop_id: sid, name: s.name, phone: s.phone || null, notes: s.notes || null,
      updated_at: iso(s.updatedAt), deleted_at: null
    }),
    invoices: (inv, sid) => ({
      id: inv.id, shop_id: sid, number: String(inv.number), customer_id: inv.customerId || null,
      customer_name: inv.customerName || null, customer_phone: inv.customerPhone || null,
      items: inv.items || [], total: num(inv.total), paid_amount: num(inv.paidAmount),
      payment_status: inv.paymentStatus || 'unpaid', invoice_date: iso(inv.date),
      doc_type: inv.docType || 'sale', meta: inv.meta || {},
      updated_at: iso(inv.updatedAt), deleted_at: null
    }),
    purchases: (p, sid) => ({
      id: p.id, shop_id: sid, number: String(p.number), supplier_id: p.supplierId || null,
      supplier_name: p.supplierName || null, supplier_phone: p.supplierPhone || null,
      items: p.items || [], total: num(p.total), paid_amount: num(p.paidAmount),
      payment_status: p.paymentStatus || 'unpaid', purchase_date: iso(p.date),
      meta: p.meta || {}, updated_at: iso(p.updatedAt), deleted_at: null
    }),
    expenses: (e, sid) => ({
      id: e.id, shop_id: sid, title: e.title || 'Expense', amount: num(e.amount),
      category: e.category || null, notes: e.notes || null,
      expense_date: e.date ? String(e.date).slice(0, 10) : null,
      updated_at: iso(e.updatedAt), deleted_at: null
    }),
    stock_movements: (m, sid) => ({
      id: m.id, shop_id: sid, product_id: m.productId || null, product_name: m.productName || null,
      type: m.type === 'in' ? 'in' : 'out', qty: Math.round(num(m.qty)), note: m.note || null,
      created_at: iso(m.date), updated_at: iso(m.updatedAt), deleted_at: null
    })
  };

  // Talks to the 'shopify' Supabase Edge Function (see SHOPIFY-SETUP.md)
  async function shopifyCall(action, payload) {
    const sb = need();
    const { data } = await sb.auth.getSession();
    const tok = data.session && data.session.access_token;
    if (!tok) throw new Error('Sign in first');
    let res;
    try {
      res = await fetch(`${cfg.url}/functions/v1/shopify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: 'Bearer ' + tok },
        body: JSON.stringify(Object.assign({ action }, payload || {}))
      });
    } catch (e) {
      throw new Error('Could not reach the server. Check your internet.');
    }
    let j = {};
    try { j = await res.json(); } catch (e) {}
    if (!res.ok) {
      const err = new Error(res.status === 404
        ? 'The Shopify connection is not available yet. Please contact support.'
        : (j.error || ('Shopify request failed (' + res.status + ')')));
      err.status = res.status;
      throw err;
    }
    return j;
  }

  // Talks to the 'staff' Edge Function (owner only; see supabase/STAFF-SETUP.md)
  async function staffCall(action, payload) {
    const sb = need();
    const { data } = await sb.auth.getSession();
    const tok = data.session && data.session.access_token;
    if (!tok) throw new Error('Sign in first');
    let res;
    try {
      res = await fetch(`${cfg.url}/functions/v1/staff`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: 'Bearer ' + tok },
        body: JSON.stringify(Object.assign({ action }, payload || {}))
      });
    } catch (e) { throw new Error('Could not reach the server. Check your internet.'); }
    let j = {};
    try { j = await res.json(); } catch (e) {}
    if (!res.ok) {
      const err = new Error(res.status === 404 ? 'Staff accounts are not set up yet. Run staff.sql and deploy the "staff" function (see supabase/STAFF-SETUP.md).' : (j.error || j.message || ('Request failed (' + res.status + ')')));
      err.status = res.status; throw err;
    }
    return j;
  }
  /** The signed-in staff login's profile (or null for an owner). Works offline from the cached copy. */
  function staffProfile() {
    let p = profile;
    if (!p) { try { p = JSON.parse(localStorage.getItem(PROF_KEY) || 'null'); } catch (e) { p = null; } }
    return p && p.staff_role ? p : null;
  }

  // ---------- Public store (short link) ----------
  async function publishStore(slug, data) {
    const sb = need(); const sid = shopId();
    if (!sid) throw new Error('Sign in to the cloud first');
    const { error } = await sb.from('public_stores').upsert({ slug, shop_id: sid, data, updated_at: new Date().toISOString() }, { onConflict: 'shop_id' });
    if (error) {
      if (error.code === '23505') throw new Error('SLUG_TAKEN');
      if (missingTable(error)) throw new Error('SETUP_NEEDED');
      throw error;
    }
  }
  async function slugTaken(slug) {
    const sb = need();
    const { data, error } = await sb.from('public_stores').select('shop_id').eq('slug', slug).maybeSingle();
    if (error) { if (missingTable(error)) throw new Error('SETUP_NEEDED'); throw error; }
    return !!data && data.shop_id !== shopId();
  }

  window.HisablyCloud = {
    publishStore,
    slugTaken,
    shopifyCall,
    ready,
    init,
    signUp,
    signIn,
    signOut,
    sendPasswordReset,
    prepareRecovery,
    updatePassword,
    changePassword,
    inRecovery: () => recovery,
    resetLinkExpired: () => linkExpired,
    client: getClient,
    getSession: () => session,
    getProfile: () => profile,
    refreshProfile,
    staffCall,
    staffProfile,
    shopId,
    fetchShop,
    companyColumn,
    hasCompanyColumn: () => coCol === true,
    fetchPlatformSettings,
    fetchAnnouncements,
    serverOffsetMs,
    fetchRemote,
    push,
    saveShopSettings,
    wipeRemoteData,
    wipeCompany,
    submitPaymentRequest,
    latestPaymentRequest,
    checkPromo
  };
})();
