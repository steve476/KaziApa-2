// api/save-push-subscription.js
// Called once per device after the browser grants notification permission.
// Stores the push subscription (endpoint + encryption keys) against the
// user's phone number so notify-message.js can target it later.

// Needs the login token. The phone number comes from the token, never from the request,
// so nobody can attach their own device to another person's number.

import { checkLoginToken } from "./_login-token.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { token, subscription } = req.body || {};
  const claims = checkLoginToken(token);
  if (!claims) return res.status(401).json({ success: false, error: "Please log in again." });
  const phone = claims.phone;
  if (!subscription?.endpoint || !/^https:\/\//.test(String(subscription.endpoint)) || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    return res.status(400).json({ error: "A full subscription object is required" });
  }

  // Same rules as notify-message.js
  let fp = String(phone).replace(/[^\d+]/g, "");
  if (!fp.startsWith("+")) {
    if (fp.startsWith("254")) fp = "+" + fp;
    else if (fp.startsWith("0")) fp = "+254" + fp.slice(1);
    else fp = "+254" + fp;
  }

  const SUPABASE_URL = "https://dalaawxoiecrmfwxwrdn.supabase.co";
  const ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRhbGFhd3hvaWVjcm1md3h3cmRuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE1MTg1NjksImV4cCI6MjA5NzA5NDU2OX0.vl3NdmbF4suNoSeDXLwksYIhx8V-TddrKT0ZShHZwws";
  // Uses the secret key from Vercel (SUPABASE_SERVICE_ROLE_KEY); falls back to the public key only if it is missing.
  const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ANON_KEY;

  try {
    // Upsert on endpoint — same device re-subscribing (e.g. after clearing
    // site data) just updates its row instead of creating a duplicate.
    const upsertRes = await fetch(
      `${SUPABASE_URL}/rest/v1/push_subscriptions?on_conflict=endpoint`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": SUPABASE_KEY,
          ...(SUPABASE_KEY.startsWith("sb_") ? {} : { "Authorization": `Bearer ${SUPABASE_KEY}` }),
          "Prefer": "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify({
          phone: fp,
          endpoint: subscription.endpoint,
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
        }),
      }
    );

    if (!upsertRes.ok) {
      const err = await upsertRes.text();
      console.error("save-push-subscription:", err);
      return res.status(500).json({ success: false, error: "Failed to save subscription" });
    }

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error("save-push-subscription:", err.message);
    return res.status(500).json({ success: false, error: "Failed to save subscription" });
  }
}
