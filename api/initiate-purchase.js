import { checkLoginToken } from "./_login-token.js";
// api/initiate-purchase.js
// Single endpoint for every paid feature. Call with:
// { phone, userId, type, tier, listingId? }
// type: 'boost' | 'verified_badge' | 'subscription' | 'chat_pass'
//
// The price is looked up server-side from PRICING below — the client can
// never set its own amount. This is what makes the paywall real instead
// of just a suggestion in the UI.

const PRICING = {
  boost: {
    "24h": { amount: 30, days: 1 },
    "3d": { amount: 80, days: 3 },
    "7d": { amount: 150, days: 7 },
    "30d": { amount: 400, days: 30 },
  },
  verified_badge: {
    individual: { amount: 500, days: 365 },
    business: { amount: 1500, days: 365 },
  },
  subscription: {
    starter: { amount: 499, days: 30 },
    business: { amount: 999, days: 30 },
    premium: { amount: 1999, days: 30 },
  },
  chat_pass: {
    daily: { amount: 20, days: 1 },     // unlimited messages for 1 day (matches "Daily Pass" in app)
    week: { amount: 50, days: 7 },      // unlimited for 7 days
    month: { amount: 250, days: 30 },   // unlimited for 30 days
  },
  contact_unlock: {
    standard: { amount: 50, days: 36500 }, // effectively permanent per-listing unlock for this tenant
  },
  nitume_unlock: {
    standard: { amount: 20, days: 36500 }, // one-time unlock to accept a Nitume job
  },
  rent_pro: {
    monthly: { amount: 350, days: 30 },
    yearly: { amount: 3500, days: 365 },
  },
};

const BASE_URL = "https://api.safaricom.co.ke";

async function getAccessToken() {
  const auth = Buffer.from(
    `${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`
  ).toString("base64");

  const res = await fetch(`${BASE_URL}/oauth/v1/generate?grant_type=client_credentials`, {
    method: "GET",
    headers: { Authorization: `Basic ${auth}` },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Token request failed: ${text}`);
  return JSON.parse(text).access_token;
}

function getTimestamp() {
  const now = new Date();
  const pad = (n) => n.toString().padStart(2, "0");
  return (
    now.getFullYear().toString() +
    pad(now.getMonth() + 1) +
    pad(now.getDate()) +
    pad(now.getHours()) +
    pad(now.getMinutes()) +
    pad(now.getSeconds())
  );
}

// Server-side files use the secret key (SUPABASE_SERVICE_ROLE_KEY); the public key is only a fallback so nothing breaks if it is missing.
const DB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
const DB_AUTH = String(DB_KEY || "").startsWith("sb_") ? {} : { Authorization: `Bearer ${DB_KEY}` };

const d9 = (p) => String(p || "").replace(/\D/g, "").slice(-9);
const DOUBLE_TAP_SECONDS = 30;

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  // The login token decides who is paying: the M-Pesa prompt only ever goes to the caller's own number.
  const { token, userId, type, tier, listingId } = req.body || {};
  const claims = checkLoginToken(token);
  if (!claims) return res.status(401).json({ success: false, error: "Please log in again, then try again." });
  const phone = String(claims.phone);

  if (!userId || !type || !tier) {
    return res.status(400).json({ error: "userId, type, and tier are required" });
  }

  if (d9(userId) !== d9(phone)) {
    return res.status(403).json({ success: false, error: "You can only buy for your own account." });
  }
  const priceEntry = PRICING[type]?.[tier];
  if (!priceEntry) {
    return res.status(400).json({ error: "Unknown type or tier" });
  }
  if ((type === "boost" || type === "contact_unlock" || type === "nitume_unlock") && !listingId) {
    return res.status(400).json({ error: "listingId is required for this purchase type" });
  }

  let fp = phone.trim().replace(/\D/g, "");
  if (fp.startsWith("0")) fp = "254" + fp.slice(1);
  else if (!fp.startsWith("254")) fp = "254" + fp;

  const shortcode = process.env.MPESA_SHORTCODE;
  const passkey = process.env.MPESA_PASSKEY;
  const callbackUrl = process.env.MPESA_CALLBACK_URL;
  const timestamp = getTimestamp();
  const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString("base64");

  try {
    // A second tap must not send a second prompt. Cancelled or failed prompts are marked "failed", so retrying those is not blocked.
    const since = new Date(Date.now() - DOUBLE_TAP_SECONDS * 1000).toISOString();
    const recent = await fetch(
      `${process.env.SUPABASE_URL || "https://dalaawxoiecrmfwxwrdn.supabase.co"}/rest/v1/purchases?user_id=eq.${encodeURIComponent(userId)}&status=eq.pending&created_at=gte.${encodeURIComponent(since)}&select=checkout_request_id&limit=1`,
      { headers: { apikey: DB_KEY, ...DB_AUTH } }
    );
    if (recent.ok && (await recent.json()).length) {
      return res.status(429).json({ success: false, error: "A payment prompt was just sent. Check your phone, or wait 30 seconds." });
    }

    const accessToken = await getAccessToken();

    const stkRes = await fetch(`${BASE_URL}/mpesa/stkpush/v1/processrequest`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: priceEntry.amount,
        PartyA: fp,
        PartyB: shortcode,
        PhoneNumber: fp,
        CallBackURL: callbackUrl,
        AccountReference: `${type.toUpperCase()}-${tier}`,
        TransactionDesc: `KaziApa ${type} (${tier})`,
      }),
    });

    const stkData = await stkRes.json();

    if (stkData.ResponseCode !== "0") {
      console.error("initiate-purchase: STK refused:", JSON.stringify(stkData));
      return res.status(400).json({ success: false, error: "M-Pesa could not send the prompt. Please try again." });
    }

    // Record the pending purchase so the callback knows what to activate later.
    const expiresAt = new Date(Date.now() + priceEntry.days * 24 * 60 * 60 * 1000).toISOString();

    const saveRes = await fetch(`${process.env.SUPABASE_URL || "https://dalaawxoiecrmfwxwrdn.supabase.co"}/rest/v1/purchases`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: DB_KEY,
        ...DB_AUTH,
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        user_id: userId,
        listing_id: listingId || null,
        type,
        tier,
        amount: priceEntry.amount,
        phone: fp,
        checkout_request_id: stkData.CheckoutRequestID,
        status: "pending",
        expires_at: expiresAt,
      }),
    });

    if (!saveRes.ok) {
      const err = await saveRes.text();
      console.error("PURCHASES INSERT FAILED:", saveRes.status, err);
      return res.status(500).json({ success: false, error: "Failed to save purchase record" });
    }

    return res.status(200).json({
      success: true,
      checkoutRequestId: stkData.CheckoutRequestID,
      amount: priceEntry.amount,
    });
  } catch (err) {
    console.error("INITIATE-PURCHASE CRASHED:", err.message, err.stack);
    return res.status(500).json({ success: false, error: "Could not start the payment. Please try again." });
  }
}
