// Billaura staff accounts  (Supabase Edge Function "staff")
// Lets a shop OWNER create / change / disable / remove staff logins. Only the owner's own signed-in session can call it;
// the service-role key stays on the server. Permissions are stored in profiles.staff_perms and enforced by staff.sql triggers.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically. Keep "Verify JWT" ON.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const PERMS = ["sales", "returns", "receive_payment", "discount", "delete", "items_view", "items_edit", "parties",
  "purchases", "expenses", "reports", "banks", "export", "settings"];
const MAX_STAFF = 25;
const cleanPerms = (p: unknown) => Array.isArray(p) ? [...new Set(p.map(String).filter((x) => PERMS.includes(x)))] : [];
const cleanRole = (r: unknown) => String(r || "custom").replace(/[^a-z_]/gi, "").slice(0, 20) || "custom";
const cleanName = (n: unknown) => String(n || "").trim().slice(0, 60);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u, error: ue } = await admin.auth.getUser(jwt);
    if (ue || !u?.user) return json({ error: "Please sign in again." }, 401);

    // the caller must be the OWNER of a shop (not staff, not an admin-only account)
    const { data: me } = await admin.from("profiles").select("id,shop_id,role,staff_role,disabled").eq("id", u.user.id).maybeSingle();
    if (!me?.shop_id) return json({ error: "No shop is linked to this account." }, 403);
    if (me.staff_role) return json({ error: "Only the shop owner can manage staff accounts." }, 403);
    const shop = me.shop_id as string;

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    const staffRows = async () => {
      const { data } = await admin.from("profiles").select("id,full_name,staff_role,staff_perms,disabled,created_at")
        .eq("shop_id", shop).not("staff_role", "is", null);
      return data || [];
    };
    const target = async (id: unknown) => {
      const { data } = await admin.from("profiles").select("id,shop_id,staff_role").eq("id", String(id || "")).maybeSingle();
      if (!data || data.shop_id !== shop || !data.staff_role) return null;
      return data;
    };

    if (action === "list") {
      const rows = await staffRows();
      const out = [];
      for (const r of rows) {
        const { data } = await admin.auth.admin.getUserById(r.id);
        out.push({ id: r.id, name: r.full_name || "", email: data?.user?.email || "", role: r.staff_role, perms: r.staff_perms || [],
          disabled: !!r.disabled, last_sign_in_at: data?.user?.last_sign_in_at || null, created_at: r.created_at || null });
      }
      out.sort((a, b) => a.name.localeCompare(b.name));
      return json({ staff: out });
    }

    if (action === "create") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const name = cleanName(body.name);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Enter a valid email address." }, 400);
      if (password.length < 8) return json({ error: "Password must be at least 8 characters." }, 400);
      if (!name) return json({ error: "Enter the staff member's name." }, 400);
      if ((await staffRows()).length >= MAX_STAFF) return json({ error: `You can have up to ${MAX_STAFF} staff accounts.` }, 400);

      const { data: created, error: ce } = await admin.auth.admin.createUser({
        email, password, email_confirm: true,
        user_metadata: { full_name: name, shop_name: "(staff)", is_staff: true },
      });
      if (ce || !created?.user) {
        const m = String(ce?.message || "");
        return json({ error: /already|registered|exists/i.test(m) ? "This email already has an account. Use a different email for the staff member." : (m || "Could not create the login.") }, 400);
      }
      const id = created.user.id;
      // The signup trigger gives every new user their own trial shop. Move this login into the owner's shop instead.
      const { data: pr } = await admin.from("profiles").select("shop_id").eq("id", id).maybeSingle();
      const orphan = pr?.shop_id && pr.shop_id !== shop ? pr.shop_id : null;
      const fields = { shop_id: shop, full_name: name, staff_role: cleanRole(body.role), staff_perms: cleanPerms(body.perms), disabled: false };
      const { error: pe } = pr
        ? await admin.from("profiles").update(fields).eq("id", id)
        : await admin.from("profiles").insert({ id, ...fields });
      if (pe) { await admin.auth.admin.deleteUser(id); return json({ error: "Could not set up the staff profile: " + pe.message }, 500); }
      if (orphan) { try { await admin.from("shops").delete().eq("id", orphan); } catch (_) { /* leave it, harmless */ } }
      return json({ ok: true, id });
    }

    if (action === "update") {
      if (!(await target(body.id))) return json({ error: "Staff member not found." }, 404);
      const f: Record<string, unknown> = {};
      if (body.name !== undefined) { const n = cleanName(body.name); if (!n) return json({ error: "Enter a name." }, 400); f.full_name = n; }
      if (body.role !== undefined) f.staff_role = cleanRole(body.role);
      if (body.perms !== undefined) f.staff_perms = cleanPerms(body.perms);
      const { error } = await admin.from("profiles").update(f).eq("id", body.id);
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true });
    }

    if (action === "set_disabled") {
      if (!(await target(body.id))) return json({ error: "Staff member not found." }, 404);
      const off = !!body.disabled;
      const { error } = await admin.from("profiles").update({ disabled: off }).eq("id", body.id);
      if (error) return json({ error: error.message }, 500);
      await admin.auth.admin.updateUserById(String(body.id), { ban_duration: off ? "876000h" : "none" });
      return json({ ok: true });
    }

    if (action === "reset_password") {
      if (!(await target(body.id))) return json({ error: "Staff member not found." }, 404);
      const password = String(body.password || "");
      if (password.length < 8) return json({ error: "Password must be at least 8 characters." }, 400);
      const { error } = await admin.auth.admin.updateUserById(String(body.id), { password });
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true });
    }

    if (action === "remove") {
      if (!(await target(body.id))) return json({ error: "Staff member not found." }, 404);
      await admin.from("profiles").delete().eq("id", body.id);
      const { error } = await admin.auth.admin.deleteUser(String(body.id));
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true });
    }

    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
