// api/notify-message.js
// Replaces notify-whatsapp.js as the "someone messaged you on KaziApa"
// notifier. Tries Web Push first (free, works for anyone who installed the
// app and granted notification permission). If that user has no saved
// subscription, or every saved subscription fails to deliver, falls back
// to a plain SMS via Africa's Talking pointing them back to the app.
//
// Deliberately does NOT include a wa.me link or expose any phone number —
// the app already blocks sharing numbers inside chat, and a WhatsApp deep
// link would just hand out exactly what that rule exists to prevent.

import webpush from "web-push";
import { checkLoginToken } from "./_login-token.js";

// Who may call this:
//  - the app, with the login token in body.token (limited: registered recipients only, rate limits,
//    and the SMS fallback never carries free text typed by a user)
//  - our own server files, with the x-internal-key header (INTERNAL_API_KEY), for system messages
const HOUR = 60 * 60 * 1000;
const MAX_PER_SENDER_HOUR = 60;
const MAX_PER_RECIPIENT_HOUR = 20;

const SUPABASE_URL = "https://dalaawxoiecrmfwxwrdn.supabase.co";
const ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRhbGFhd3hvaWVjcm1md3h3cmRuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE1MTg1NjksImV4cCI6MjA5NzA5NDU2OX0.vl3NdmbF4suNoSeDXLwksYIhx8V-TddrKT0ZShHZwws";
// Uses the secret key from Vercel (SUPABASE_SERVICE_ROLE_KEY); falls back to the public key only if it is missing.
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ANON_KEY;

// VAPID needs the subject as "mailto:..." or an https URL. If it was saved in Vercel
// without the "mailto:" prefix, add it instead of failing.
let vapidSubject = process.env.VAPID_SUBJECT || "mailto:hello@kaziapa.co.ke";
if (!/^(mailto:|https?:\/\/)/i.test(vapidSubject)) vapidSubject = "mailto:" + vapidSubject;

let vapidError = null;
try {
  webpush.setVapidDetails(
    vapidSubject,
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
} catch (err) {
  vapidError = err.message;
  console.error("notify-message: VAPID setup failed:", err.message);
}

async function supabaseFetch(path, opts = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      "apikey": SUPABASE_KEY,
      ...(SUPABASE_KEY.startsWith("sb_") ? {} : { "Authorization": `Bearer ${SUPABASE_KEY}` }),
      "Prefer": "return=representation",
      ...(opts.headers || {}),
    },
  });
}

async function sendSms(fp, text) {
  const params = new URLSearchParams();
  params.append("username", "Kaziapa");
  params.append("to", fp);
  params.append("message", text);
  params.append("from", "KaziApa");

  const smsRes = await fetch("https://api.africastalking.com/version1/messaging", {
    method: "POST",
    headers: {
      "Accept": "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
      "apiKey": process.env.AT_API_KEY,
    },
    body: params,
  });
  const smsData = await smsRes.json();
  const recipient = smsData?.SMSMessageData?.Recipients?.[0];
  const status = recipient?.status || smsData?.SMSMessageData?.Message || "no recipient";
  if (status !== "Success") console.error("notify-message: SMS failed:", status);
  return { ok: recipient?.status === "Success", status };
}

// Same rules as save-push-subscription.js so saved and looked-up numbers always match.
// Handles 0712345678, 712345678, 254712345678, +254712345678 and numbers typed with spaces/dashes.
function normalizePhone(raw) {
  let d = String(raw || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return d;
  if (d.startsWith("254")) return "+" + d;
  if (d.startsWith("0")) return "+254" + d.slice(1);
  return "+254" + d;
}

const d9 = (p) => String(p || "").replace(/\D/g, "").slice(-9);

// Sends one notification: Web Push first, then (only if no push got through) a plain SMS.
async function deliver(fp, body, smsBody) {
  // Also match rows saved earlier in other formats (e.g. 07xxxxxxxx or 2547xxxxxxxx)
  const variants = [fp, "0" + fp.slice(4), fp.slice(1)];
  const subsRes = await supabaseFetch(`push_subscriptions?phone=in.(${variants.map((v) => encodeURIComponent(v)).join(",")})`);
  const subs = subsRes.ok ? await subsRes.json() : [];
  console.log("notify-message:", fp, "subscriptions found:", subs.length);

  let pushDelivered = false;
  const deadEndpoints = [];
  const pushDebug = [];

  if (subs.length > 0) {
    const payload = JSON.stringify({
      title: "KaziApa",
      body,
      url: "/",
    });

    const results = await Promise.allSettled(
      subs.map((s) =>
        webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          // "high" urgency wakes a sleeping phone (Doze) instead of waiting until it is next used;
          // TTL keeps the message for 24h if the phone is offline.
          { urgency: "high", TTL: 60 * 60 * 24 }
        )
      )
    );

    results.forEach((r, i) => {
      if (r.status === "fulfilled") {
        pushDelivered = true;
        pushDebug.push({ ok: true });
      } else {
        pushDebug.push({ ok: false, status: r.reason?.statusCode || null, error: String(r.reason?.body || r.reason?.message || "").slice(0, 160) });
        console.error("notify-message: push failed:", r.reason?.statusCode, r.reason?.body || r.reason?.message);
      }
      if (r.status === "fulfilled") {
        // delivered
      } else if (r.reason?.statusCode === 404 || r.reason?.statusCode === 410) {
        // Subscription is gone (uninstalled, cleared data, expired) — clean it up.
        deadEndpoints.push(subs[i].endpoint);
      }
    });

    if (deadEndpoints.length > 0) {
      await supabaseFetch(`push_subscriptions?endpoint=in.(${deadEndpoints.map((e) => `"${e}"`).join(",")})`, {
        method: "DELETE",
      }).catch(() => {});
    }
  }

  if (pushDelivered) return { success: true, channel: "push", subs: subs.length, pushDebug };

  // No subscription, or every push attempt failed — fall back to SMS.
  const sms = await sendSms(fp, smsBody);
  return { success: sms.ok, channel: "sms", subs: subs.length, pushDebug, smsStatus: sms.status };
}



// ─── Mtumba Pool: tell traders who asked for this bale that a pool is now open ───
// Only the organizer of an OPEN pool can trigger it, and only once per pool (pools.wanters_notified).
// The SMS text is fixed; the push text carries the pool title and price.
const POOL_NOTIFY_MAX = 50;
async function handlePoolOpened(req, res, claims) {
  const poolId = String((req.body || {}).pool_id || "");
  if (!/^[0-9a-f-]{36}$/i.test(poolId)) return res.status(400).json({ success: false, error: "pool_id required" });
  const pr = await supabaseFetch(`pools?id=eq.${encodeURIComponent(poolId)}&select=id,organizer_phone,category_id,title,price_per_bale,status,wanters_notified&limit=1`);
  const pool = (pr.ok ? await pr.json() : [])[0];
  if (!pool) return res.status(404).json({ success: false, error: "Pool not found" });
  if (d9(pool.organizer_phone) !== d9(claims.phone)) return res.status(403).json({ success: false, error: "Not allowed" });
  if (pool.status !== "open") return res.status(200).json({ success: false, skipped: "pool not open" });
  if (pool.wanters_notified) return res.status(200).json({ success: false, skipped: "already notified" });

  // claim first, so two quick calls can never both send
  const claim = await supabaseFetch(`pools?id=eq.${encodeURIComponent(poolId)}&wanters_notified=eq.false`, { method: "PATCH", body: JSON.stringify({ wanters_notified: true }) });
  const claimed = claim.ok ? await claim.json() : [];
  if (!claimed.length) return res.status(200).json({ success: false, skipped: "already notified" });

  const catRes = await supabaseFetch(`bale_categories?id=eq.${encodeURIComponent(pool.category_id)}&select=name&limit=1`);
  const cat = (catRes.ok ? await catRes.json() : [])[0] || {};
  let wants = [];
  if (!/^Other \(/.test(String(cat.name || ""))) {
    const r = await supabaseFetch(`pool_wants?category_id=eq.${encodeURIComponent(pool.category_id)}&select=member_phone&limit=200`);
    wants = r.ok ? await r.json() : [];
  } else {
    // custom bale name: match typed requests that contain, or are contained in, the pool title
    const r = await supabaseFetch("pool_wants?category_id=is.null&select=member_phone,item_text&limit=500");
    const all = r.ok ? await r.json() : [];
    const t = String(pool.title || "").toLowerCase();
    wants = all.filter((w) => { const i = String(w.item_text || "").toLowerCase().trim(); return i.length >= 3 && (t.includes(i) || i.includes(t)); });
  }
  const seen = new Set([d9(claims.phone)]);
  const phones = [];
  for (const w of wants) {
    const k = d9(w.member_phone);
    if (k.length === 9 && !seen.has(k)) { seen.add(k); phones.push(normalizePhone(w.member_phone)); }
    if (phones.length >= POOL_NOTIFY_MAX) break;
  }
  const label = String(pool.title || "").replace(/\s+/g, " ").trim().slice(0, 60);
  const body = `🧺 A pool you asked for is open: ${label}, KSh ${Number(pool.price_per_bale || 0).toLocaleString("en-KE")} per bale. Open Mtumba Pool to join.`;
  const smsBody = "A bale pool you asked for is now open on KaziApa. Open the app to join.";
  let push = 0, sms = 0, failed = 0;
  for (let i = 0; i < phones.length; i += 10) {
    const out = await Promise.allSettled(phones.slice(i, i + 10).map((p) => deliver(p, body, smsBody)));
    out.forEach((o) => { if (o.status === "fulfilled" && o.value.success) { if (o.value.channel === "push") push++; else sms++; } else failed++; });
  }
  return res.status(200).json({ success: true, notified: phones.length, push, sms, failed });
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const internalKey = process.env.INTERNAL_API_KEY;
  const isInternal = !!internalKey && req.headers["x-internal-key"] === internalKey;
  const claims = isInternal ? null : checkLoginToken((req.body || {}).token);
  if (!isInternal && !claims) return res.status(401).json({ success: false, error: "Not allowed" });

  if ((req.body || {}).action === "pool_opened") {
    if (isInternal) return res.status(400).json({ success: false, error: "App callers only" });
    try { return await handlePoolOpened(req, res, claims); }
    catch (err) { return res.status(500).json({ success: false, error: err.message }); }
  }

  // Either pass { senderName, message? } for a normal chat-style notification
  // ("Name on KaziApa: '...'"), or pass a pre-composed { body } directly for
  // system-style notifications (rent updates, maintenance reports) that
  // don't have a person "sender" in the usual sense.
  const { phone, senderName: clientName, message: clientMessage, body: clientBody } = req.body;
  const debug = isInternal ? req.body.debug : undefined;
  if (!phone || (!clientName && !clientBody)) {
    return res.status(400).json({ error: "phone and either senderName or body are required" });
  }

  const fp = normalizePhone(phone);
  const clip = (t, n) => String(t || "").replace(/\s+/g, " ").trim().slice(0, n);
  let senderName = clip(clientName, 40);
  const message = clientMessage ? clip(clientMessage, 200) : "";
  const rawBody = clientBody ? clip(clientBody, 240) : "";

  try {
    // App callers: the sender's name comes from their own profile, the recipient must be a KaziApa user,
    // and each sender / recipient has an hourly limit. If the log table is missing the limits are skipped.
    if (!isInternal) {
      const me = claims.phone;
      if (d9(fp) === d9(me)) return res.status(200).json({ success: false, skipped: "self" });
      const meVariants = [me, "0" + String(me).slice(-9), String(me).replace("+", "")];
      const nameRes = await supabaseFetch(`users?phone=in.(${meVariants.map(encodeURIComponent).join(",")})&select=name&limit=1`);
      const nameRows = nameRes.ok ? await nameRes.json() : [];
      senderName = clip(nameRows?.[0]?.name, 40) || "Someone";

      const rv = [fp, "0" + fp.slice(4), fp.slice(1)];
      const userRes = await supabaseFetch(`users?phone=in.(${rv.map(encodeURIComponent).join(",")})&select=phone&limit=1`);
      const userRows = userRes.ok ? await userRes.json() : [];
      if (!userRows.length) return res.status(200).json({ success: false, skipped: "not a KaziApa user" });

      const since = new Date(Date.now() - HOUR).toISOString();
      const logOk = async () => {
        const a = await supabaseFetch(`notify_log?sender_phone=eq.${encodeURIComponent(me)}&created_at=gte.${encodeURIComponent(since)}&select=id&limit=${MAX_PER_SENDER_HOUR + 1}`);
        const b = await supabaseFetch(`notify_log?recipient_phone=eq.${encodeURIComponent(fp)}&created_at=gte.${encodeURIComponent(since)}&select=id&limit=${MAX_PER_RECIPIENT_HOUR + 1}`);
        if (!a.ok || !b.ok) { console.error("notify-message: notify_log not available, limits skipped"); return true; }
        const [ra, rb] = [await a.json(), await b.json()];
        if (ra.length >= MAX_PER_SENDER_HOUR || rb.length >= MAX_PER_RECIPIENT_HOUR) return false;
        await supabaseFetch("notify_log", { method: "POST", body: JSON.stringify({ sender_phone: me, recipient_phone: fp }) }).catch(() => {});
        if (Math.random() < 0.02) supabaseFetch(`notify_log?created_at=lt.${encodeURIComponent(new Date(Date.now() - 48 * HOUR).toISOString())}`, { method: "DELETE" }).catch(() => {});
        return true;
      };
      if (!(await logOk())) return res.status(429).json({ success: false, error: "Too many notifications" });
    }

    const body = rawBody
      ? rawBody
      : message
      ? `${senderName} on KaziApa: "${message}"`
      : `${senderName} sent you a new message on KaziApa.`;
    // SMS text: system messages from our own server go out in full; for app callers it is always a fixed text,
    // so nobody can use KaziApa to send their own wording by SMS.
    const smsBody = isInternal ? body
      : rawBody ? "You have a new update on KaziApa. Open the app to see it."
      : `${senderName} sent you a message on KaziApa. Open the app to read it.`;

    const r = await deliver(fp, body, smsBody);
    if (r.channel === "push") {
      return res.status(200).json({ success: true, channel: "push", ...(debug ? { debug: { subs: r.subs, push: r.pushDebug } } : {}) });
    }
    return res.status(200).json({
      success: r.success,
      channel: "sms",
      ...(debug ? { debug: { subs: r.subs, vapidError, push: r.pushDebug, sms: r.smsStatus } } : {}),
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}
