// Local test rig: ONE tiny HTTP server that stands in for Supabase REST/Auth, Resend and Gemini.
// Nothing here talks to production. In-memory only. Start: node tests/rig/mock-server.mjs
import http from "node:http";

const PORT = Number(process.env.RIG_PORT || 54399);

export const TOKENS = {
  "tok-owner": { id: "00000000-0000-0000-0000-00000000000f", email: "owner@test.invalid" },
  "tok-admin": { id: "00000000-0000-0000-0000-0000000000d4", email: "admin@test.invalid" },
  "tok-speaker": { id: "00000000-0000-0000-0000-0000000000c3", email: "speaker@test.invalid" },
  "tok-nobody": { id: "00000000-0000-0000-0000-0000000000a1", email: "nobody@test.invalid" },
};

let db, seq, mails, cfg, log, rzp, locks;
function reset() {
  db = {
    leads: [], reviews: [], clients: [], invoices: [], notifications: [], decisions: [], fcm_tokens: [], sent_emails: [],
    user_roles: [
      { user_id: TOKENS["tok-admin"].id, role: "admin", can_manage_users: false, can_send_emails: true, can_view_all_data: true },
      { user_id: TOKENS["tok-speaker"].id, role: "speaker", can_manage_users: false, can_send_emails: false, can_view_all_data: true },
    ],
  };
  seq = {};
  mails = [];
  log = [];
  rzp = { orders: {}, payments: {}, n: 0 };
  cfg = { failCounts: false, delayCountMs: 0, gemini: "auto", rpcMode: "ok", insertFail: false, resendFail: false };
  locks = new Map();
}
reset();

// ---- PostgREST subset -------------------------------------------------------
function matchRow(row, key, expr) {
  const dot = expr.indexOf(".");
  let op = expr.slice(0, dot), val = expr.slice(dot + 1), neg = false;
  if (op === "not") { neg = true; const d2 = val.indexOf("."); op = val.slice(0, d2); val = val.slice(d2 + 1); }
  const v = row[key];
  const cmp = (a, b) => (a instanceof Date || typeof a === "string" ? String(a) : a) > b;
  let r;
  switch (op) {
    case "eq": r = String(v) === val; break;
    case "neq": r = String(v) !== val; break;
    case "gte": r = String(v) >= val; break;
    case "lte": r = String(v) <= val; break;
    case "gt": r = String(v) > val; break;
    case "lt": r = String(v) < val; break;
    case "is": r = val === "null" ? v === null || v === undefined : String(v) === val; break;
    case "in": r = val.replace(/^\(|\)$/g, "").split(",").map((x) => x.replace(/^"|"$/g, "")).includes(String(v)); break;
    default: r = true;
  }
  return neg ? !r : r;
}
function filterRows(table, params) {
  let rows = db[table] || [];
  for (const [k, expr] of params) {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) continue;
    rows = rows.filter((row) => matchRow(row, k, expr));
  }
  return rows;
}
function project(table, rows, select) {
  if (!select || select === "*") return rows.map((r) => ({ ...r }));
  // split top-level commas
  const parts = []; let depth = 0, cur = "";
  for (const ch of select) { if (ch === "(") depth++; if (ch === ")") depth--; if (ch === "," && depth === 0) { parts.push(cur); cur = ""; } else cur += ch; }
  parts.push(cur);
  return rows.map((r) => {
    const out = {};
    for (const p of parts.map((x) => x.trim())) {
      if (p === "*") Object.assign(out, r);
      else if (p.includes("(")) {
        const m = p.match(/^(?:(\w+):)?(\w+)\((.*)\)$/);
        const alias = m[1] || m[2], t = m[2], cols = m[3];
        const fk = (m[1] || t.replace(/s$/, "")) + "_id";
        const target = (db[t] || []).find((x) => String(x.id) === String(r[fk]));
        out[alias] = target ? project(t, [target], cols)[0] : null;
      } else out[p] = r[p];
    }
    return out;
  });
}

async function body(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const s = Buffer.concat(chunks).toString("utf8");
  return s;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const send = (status, obj, headers = {}) => {
    res.writeHead(status, { "content-type": "application/json", ...headers });
    res.end(obj === undefined ? "" : JSON.stringify(obj));
  };
  try {
    // control plane
    if (url.pathname === "/__reset") { reset(); return send(200, { ok: true }); }
    if (url.pathname === "/__state") return send(200, { db, mails, log, rzp });
    // simulate a customer paying a Razorpay order: POST {order_id, amount?, currency?, status?}
    if (url.pathname === "/__rzp/pay") { const b = JSON.parse(await body(req)); const o = rzp.orders[b.order_id]; const id = "pay_rig" + (++rzp.n); rzp.payments[id] = { id, order_id: b.order_id, amount: b.amount ?? o.amount, currency: b.currency ?? o.currency, status: b.status || "captured" }; return send(200, rzp.payments[id]); }

    // razorpay (simulated API; the rig redirects api.razorpay.com here)
    if (url.pathname.startsWith("/razorpay/v1/")) {
      const rest = url.pathname.slice("/razorpay/v1/".length).split("/");
      if (rest[0] === "orders" && req.method === "POST") { const b = JSON.parse(await body(req)); const id = "order_rig" + (++rzp.n); rzp.orders[id] = { id, entity: "order", amount: b.amount, currency: b.currency, receipt: b.receipt ?? null, notes: b.notes ?? [], status: "created" }; return send(200, rzp.orders[id]); }
      if (rest[0] === "orders" && req.method === "GET") return rzp.orders[rest[1]] ? send(200, rzp.orders[rest[1]]) : send(400, { error: { description: "not found" } });
      if (rest[0] === "payments" && req.method === "GET") return rzp.payments[rest[1]] ? send(200, rzp.payments[rest[1]]) : send(400, { error: { description: "not found" } });
    }
    if (url.pathname === "/__config") { Object.assign(cfg, JSON.parse((await body(req)) || "{}")); return send(200, cfg); }
    if (url.pathname === "/__seed") { const b = JSON.parse(await body(req)); for (const [t, rows] of Object.entries(b)) { db[t] ||= []; for (const r of rows) db[t].push({ id: (seq[t] = (seq[t] || 0) + 1), created_at: new Date().toISOString(), ...r }); } return send(200, { ok: true }); }

    // auth
    if (url.pathname === "/auth/v1/user") {
      const tok = (req.headers.authorization || "").replace(/^Bearer /, "");
      const u = TOKENS[tok];
      return u ? send(200, { id: u.id, email: u.email, aud: "authenticated", role: "authenticated", user_metadata: {}, app_metadata: {} }) : send(401, { msg: "invalid" });
    }
    if (url.pathname === "/auth/v1/admin/users") return send(200, { users: Object.values(TOKENS).map((u) => ({ id: u.id, email: u.email })) });

    // resend
    if (url.pathname === "/resend/emails") {
      const b = JSON.parse(await body(req));
      if (cfg.resendFail) return send(500, { message: "injected resend failure", name: "application_error" });
      mails.push({ to: b.to, subject: b.subject, from: b.from, hasHtml: !!(b.html || b.react) });
      return send(200, { id: "mock-" + mails.length });
    }

    // gemini
    if (url.pathname.startsWith("/gemini/")) {
      const b = JSON.parse(await body(req));
      const text = JSON.stringify(b);
      let out = { score: 50, category: "warm", summary: "ok", is_spam: false, reason: "ok" };
      if (/SPAMMER/.test(text)) out = { score: 3, category: "spam", summary: "spam", is_spam: true, reason: "spam" };
      else if (/HOTLEAD/.test(text)) out = { score: 92, category: "hot", summary: "hot", is_spam: false, reason: "hot" };
      log.push({ gemini: out.category });
      return send(200, { candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify(out) }] }, finishReason: "STOP" }] });
    }

    // cloudflare turnstile siteverify (the rig redirects challenges.cloudflare.com here)
    if (url.pathname === "/turnstile/turnstile/v0/siteverify") {
      const p = new URLSearchParams(await body(req));
      const t = p.get("response") || "";
      log.push({ turnstile: t.slice(0, 12) });
      if (t === "down") return send(500, { message: "cloudflare down" });
      return send(200, { success: t === "good" || t.includes("DUMMY.TOKEN"), "error-codes": [] });
    }

    // atomic submit functions (JS emulation of supabase/migrations/20261121000002; the SQL itself is tested on real Postgres)
    const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/(submit_lead|submit_review)$/);
    if (rpc && req.method === "POST") {
      if (cfg.rpcMode === "missing") return send(404, { code: "PGRST202", message: "Could not find the function public." + rpc[1] });
      if (cfg.rpcMode === "error") return send(500, { code: "XX000", message: "injected rpc failure" });
      const b = JSON.parse(await body(req));
      const isLead = rpc[1] === "submit_lead";
      const p = isLead ? b.p_lead : b.p_review;
      const email = String(p.email || "").trim().toLowerCase() || null;
      const phone = String(p.phone || "").replace(/[^0-9+]/g, "") || null;
      const key = isLead ? (email ? "e:" + email : phone ? "p:" + phone : null) : email;
      const max = isLead ? 3 : 1, winMs = (isLead ? 3600 : 86400) * 1000;
      if (!key || !String(p.name || "").trim() || (!isLead && !String(p.content || "").trim())) return send(200, { status: "invalid" });
      const table = isLead ? "leads" : "reviews";
      const prev = locks.get(key) || Promise.resolve();
      let release; const mine = new Promise((r) => (release = r));
      locks.set(key, prev.then(() => mine));
      await prev;
      try {
        const mineRows = db[table].filter((r) => Date.now() - new Date(r.created_at).getTime() < winMs && (isLead && !email ? String(r.phone || "").replace(/[^0-9+]/g, "") === phone : String(r.email || "").toLowerCase() === email));
        if (mineRows.length >= max) {
          const oldest = Math.min(...mineRows.map((r) => new Date(r.created_at).getTime()));
          return send(200, { status: "limited", retry_after_seconds: Math.max(1, Math.ceil((oldest + winMs - Date.now()) / 1000)) });
        }
        const row = isLead
          ? { name: p.name, email, phone: p.phone || null, company: p.company || null, services: p.services || null, details: p.details || null, budget: p.budget || null, timeline: p.timeline || null, source: "website", status: "inquiry" }
          : { name: p.name, email, role: p.role || null, company: p.company || null, project: p.project || null, rating: Number(p.rating) || 5, content: p.content, status: "pending", is_verified: false };
        await new Promise((r) => setTimeout(r, 15)); // widen the race window like a real DB round trip
        const id = (seq[table] = (seq[table] || 0) + 1);
        db[table].push({ id, created_at: new Date().toISOString(), ...row });
        return send(200, { status: "ok", id });
      } finally { release(); }
    }

    // postgrest
    const m = url.pathname.match(/^\/rest\/v1\/(\w+)$/);
    if (m) {
      const table = m[1];
      db[table] ||= [];
      const prefer = req.headers.prefer || "";
      const single = /pgrst\.object/.test(req.headers.accept || "");
      const params = [...url.searchParams.entries()];
      const select = url.searchParams.get("select");

      if (req.method === "GET" || req.method === "HEAD") {
        if (cfg.failCounts && /count=exact/.test(prefer)) return send(500, { message: "injected failure" });
        if (cfg.delayCountMs && /count=exact/.test(prefer)) await new Promise((r) => setTimeout(r, cfg.delayCountMs));
        let rows = filterRows(table, params);
        const order = url.searchParams.get("order");
        if (order) { const [c, d] = order.split("."); rows = [...rows].sort((a, b) => (String(a[c]) < String(b[c]) ? -1 : 1) * (d === "desc" ? -1 : 1)); }
        const total = rows.length;
        const lim = Number(url.searchParams.get("limit") || 0);
        if (lim) rows = rows.slice(0, lim);
        const out = project(table, rows, select);
        const headers = { "content-range": `${total ? `0-${Math.max(total - 1, 0)}` : "*"}/${total}` };
        if (req.method === "HEAD") { res.writeHead(200, headers); return res.end(); }
        if (single) return out.length === 1 ? send(200, out[0], headers) : send(406, { message: "not single" });
        return send(200, out, headers);
      }
      if (req.method === "POST") {
        if (cfg.insertFail && (table === "leads" || table === "reviews")) return send(500, { code: "XX000", message: "injected insert failure" });
        const b = JSON.parse(await body(req));
        const rows = (Array.isArray(b) ? b : [b]).map((r) => ({ id: (seq[table] = (seq[table] || 0) + 1), created_at: new Date().toISOString(), ...r }));
        db[table].push(...rows);
        if (!/return=representation/.test(prefer)) return send(201, undefined);
        const out = project(table, rows, select);
        return single ? send(201, out[0]) : send(201, out);
      }
      if (req.method === "PATCH") {
        const b = JSON.parse(await body(req));
        const rows = filterRows(table, params);
        rows.forEach((r) => Object.assign(r, b));
        if (!/return=representation/.test(prefer)) return send(204, undefined);
        const out = project(table, rows, select);
        return single ? (out.length === 1 ? send(200, out[0]) : send(406, { message: "not single" })) : send(200, out);
      }
      if (req.method === "DELETE") {
        const rows = filterRows(table, params);
        db[table] = db[table].filter((r) => !rows.includes(r));
        return send(204, undefined);
      }
    }
    send(404, { message: "no route " + url.pathname });
  } catch (e) {
    send(500, { message: String(e) });
  }
});

server.listen(PORT, "127.0.0.1", () => console.log("rig mock listening on", PORT));
