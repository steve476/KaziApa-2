// api/rent-submit-payment.js
// Tenant submits proof of a rent payment they already made DIRECTLY to their
// landlord's own Till/Paybill/Bank/Cash. KaziApa never touches this money —
// this endpoint only records the claim so the landlord can confirm it.
//
// Call with: { token, tenancyId, amount, paymentMethod,
//              mpesaCode?, bankName?, reference?, paymentDate?, screenshotUrl?, note? }
// paymentMethod: 'mpesa' | 'bank' | 'cash' | 'other'

import { checkLoginToken } from "./_login-token.js";

// Requires the login token (body.token). The tenant is taken from the token, and the landlord from the
// tenancy record itself, so phone numbers sent by the app are ignored.
const SUPABASE_URL = "https://dalaawxoiecrmfwxwrdn.supabase.co";
const d9 = (p) => String(p || "").replace(/\D/g, "").slice(-9);

async function supabaseFetch(path, options = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      apikey: DB_KEY,
      ...DB_AUTH,
      Prefer: "return=representation",
      ...options.headers,
    },
  });
}

// Server-side files use the secret key (SUPABASE_SERVICE_ROLE_KEY); the public key is only a fallback so nothing breaks if it is missing.
const DB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
const DB_AUTH = String(DB_KEY || "").startsWith("sb_") ? {} : { Authorization: `Bearer ${DB_KEY}` };

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const body = req.body || {};
  const claims = checkLoginToken(body.token);
  if (!claims) return res.status(401).json({ success: false, error: "Please log in again to continue." });

  const {
    tenancyId, amount,
    paymentMethod = "mpesa", mpesaCode, bankName, reference, paymentDate,
    screenshotUrl, note,
  } = body;

  if (!tenancyId || !amount) {
    return res.status(400).json({ error: "tenancyId and amount are required" });
  }
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
    return res.status(400).json({ error: "Enter a valid amount" });
  }
  if (!["mpesa", "bank", "cash", "other"].includes(paymentMethod)) {
    return res.status(400).json({ error: "Invalid payment method" });
  }
  if (paymentMethod === "mpesa" && !mpesaCode) {
    return res.status(400).json({ error: "M-Pesa transaction code is required" });
  }
  if (paymentMethod === "bank" && (!bankName || !reference)) {
    return res.status(400).json({ error: "Bank name and transaction reference are required" });
  }

  let cleanCode = null;
  if (paymentMethod === "mpesa") {
    cleanCode = String(mpesaCode).trim().toUpperCase();
    // Real M-Pesa codes are 10 alphanumeric characters — validate the shape,
    // not just a minimum length, to catch obvious typos/garbage early.
    if (!/^[A-Z0-9]{8,12}$/.test(cleanCode)) {
      return res.status(400).json({ error: "That doesn't look like a valid M-Pesa code" });
    }
  }

  try {
    // The tenancy decides who the tenant and landlord are. Only the tenant named on it may submit.
    const tenancyRes = await supabaseFetch(`rt_tenancies?id=eq.${encodeURIComponent(tenancyId)}&select=id,landlord_phone,tenant_phone,rent_amount`);
    const tenancyRows = await tenancyRes.json();
    const tenancy = Array.isArray(tenancyRows) ? tenancyRows[0] : null;
    if (!tenancy) return res.status(404).json({ error: "Tenancy not found" });
    if (d9(tenancy.tenant_phone).length !== 9 || d9(tenancy.tenant_phone) !== d9(claims.phone)) {
      return res.status(403).json({ error: "This is not your tenancy" });
    }
    const landlordPhone = tenancy.landlord_phone;
    const tenantPhone = tenancy.tenant_phone;

    // A screenshot must be a private file inside this tenancy's own folder
    const shotFolder = `private:${String(landlordPhone || "").replace(/\D/g, "")}/payments/${tenancy.id}/`;
    if (screenshotUrl && (!String(screenshotUrl).startsWith(shotFolder) || String(screenshotUrl).includes(".."))) {
      return res.status(400).json({ error: "Please close and reopen KaziApa, then attach the screenshot again." });
    }

    if (cleanCode) {
      // The unique index on rt_ledger.mpesa_code is the real guard against
      // reuse — but check first here too, so we can return a clear message
      // instead of a raw DB constraint error.
      const existingRes = await supabaseFetch(`rt_ledger?mpesa_code=eq.${encodeURIComponent(cleanCode)}&select=id`);
      const existing = await existingRes.json();
      if (existing?.length) {
        return res.status(409).json({ error: "This M-Pesa code has already been submitted before" });
      }
    }

    // Compare against expected rent so obvious mismatches get flagged for
    // the landlord's attention rather than silently accepted or rejected.
    let flagged = false;
    let flagReason = null;
    const expectedRent = tenancy.rent_amount;
    if (expectedRent != null && Number(amount) !== Number(expectedRent)) {
      flagged = true;
      flagReason = `Amount Ksh ${amount} differs from expected rent Ksh ${expectedRent}`;
    }

    const insertRes = await supabaseFetch(`rt_ledger`, {
      method: "POST",
      body: JSON.stringify({
        tenancy_id: tenancyId,
        landlord_phone: landlordPhone,
        tenant_phone: tenantPhone,
        entry_type: "payment_submission",
        amount,
        payment_method: paymentMethod,
        mpesa_code: cleanCode,
        bank_name: paymentMethod === "bank" ? bankName : null,
        reference: paymentMethod !== "mpesa" ? (reference || null) : null,
        payment_date: paymentDate || null,
        screenshot_url: screenshotUrl || null,
        note: note || null,
        status: "pending",
        flagged,
        flag_reason: flagReason,
        recorded_by: tenantPhone,
      }),
    });

    if (!insertRes.ok) {
      const err = await insertRes.text();
      console.error("RT_LEDGER INSERT FAILED:", insertRes.status, err);
      if (err.includes("rt_ledger_mpesa_code_unique")) {
        return res.status(409).json({ error: "This M-Pesa code has already been submitted before" });
      }
      return res.status(500).json({ error: "Failed to record payment submission", details: err });
    }

    const [entry] = await insertRes.json();

    // Best-effort audit trail entry — never blocks the actual submission.
    try {
      await supabaseFetch(`rt_audit_log`, {
        method: "POST",
        body: JSON.stringify({
          landlord_phone: landlordPhone,
          actor_phone: tenantPhone,
          action_type: "payment_submission",
          description: `Tenant submitted a payment of Ksh ${amount} (${paymentMethod})`,
          tenancy_id: tenancyId,
        }),
      });
    } catch (auditErr) {
      console.error("Audit log failed (non-fatal):", auditErr.message);
    }

    // Notify the landlord a payment is awaiting confirmation — reuses the
    // same WhatsApp template used for chat messages, just repurposed text.
    try {
      const flagNote = flagged ? " ⚠️ needs review" : "";
      await fetch(`${process.env.APP_URL || "https://kaziapa.co.ke"}/api/notify-message`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-internal-key": process.env.INTERNAL_API_KEY || "" },
        body: JSON.stringify({ phone: landlordPhone, body: `Rent payment submitted (Ksh ${amount})${flagNote}. Open KaziApa to confirm` }),
      });
    } catch (notifyErr) {
      console.error("Notify landlord failed (non-fatal):", notifyErr.message);
    }

    return res.status(200).json({ success: true, entry });
  } catch (err) {
    console.error("RENT-SUBMIT-PAYMENT CRASHED:", err.message, err.stack);
    return res.status(500).json({ success: false, error: err.message });
  }
}
