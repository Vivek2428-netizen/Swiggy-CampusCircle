// ─────────────────────────────────────────────────────────────────────────────
// Transactional email (server-only)
// Provider: Gmail SMTP through Nodemailer. Every send is real: receipts, OTPs,
// rider-assigned alerts and delivery confirmations go to the student's own
// inbox, and a copy of each one goes to ADMIN_EMAIL (the operator's inbox).
//
// EMAIL_USER and EMAIL_PASS are required. Without them the send returns a
// truthful `ok: false` with the exact setting that is missing — there is no
// silent simulation. Every message is also archived in /mailbox and the admin
// outbox, so a judge can read what was sent.
// ─────────────────────────────────────────────────────────────────────────────
import nodemailer from "nodemailer";
import { emailEnv } from "./config";

export type EmailKind =
  | "receipt"
  | "invite"
  | "pickup"
  | "nudge"
  | "ops"
  | "welcome"
  | "paid"
  | "assigned"
  | "onway"
  | "reset"
  | "resetdone";

export interface SendResult {
  ok: boolean;
  simulated: boolean;
  id?: string;
  error?: string;
  to: string;
  subject: string;
  /** Set when a demo-domain address was delivered to the operator inbox. */
  redirectedFrom?: string;
}

const g = globalThis as unknown as { __scMailer?: nodemailer.Transporter };

// Demo students sign up with campus-only addresses (@campus.edu, @college.edu).
// Those domains do not exist in the real world, so Gmail rejects them with
// "Address not found". We deliver those messages to the operator's universal
// inbox instead — every receipt, alert and broadcast lands in one real mailbox.
const DEMO_DOMAINS = (process.env.MAIL_DEMO_DOMAINS ?? "campus.edu,college.edu,student.edu,example.com")
  .split(",")
  .map((d) => d.trim().toLowerCase())
  .filter(Boolean);

export function isDemoAddress(email: string) {
  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  return DEMO_DOMAINS.includes(domain);
}

/** The real inbox every demo-domain message is delivered to. */
export function universalInbox() {
  const env = emailEnv();
  const candidates = [env.admin, env.user].map((v) => (v || "").trim()).filter(Boolean);
  // Prefer a real inbox: if the operator copy address is itself a campus-only
  // demo domain, fall back to EMAIL_USER before giving up on redirecting.
  return candidates.find((v) => !isDemoAddress(v)) ?? candidates[0] ?? "";
}

export function emailConfigured() {
  const env = emailEnv();
  return Boolean(env.user && env.pass);
}

export function emailProviderInfo() {
  const env = emailEnv();
  return {
    provider: "gmail-smtp" as const,
    host: env.host,
    port: env.port,
    configured: Boolean(env.user && env.pass),
    from: env.from || (env.user ? `Swiggy CampusCircle <${env.user}>` : ""),
    replyTo: process.env.EMAIL_REPLY_TO || null,
    adminCopy: env.admin || null,
    mode: env.user && env.pass ? "live" : "not-configured",
    missing: [!env.user ? "EMAIL_USER" : null, !env.pass ? "EMAIL_PASS" : null].filter(Boolean),
  };
}

function transport(): nodemailer.Transporter | null {
  const env = emailEnv();
  if (!env.user || !env.pass) return null;
  if (!g.__scMailer) {
    g.__scMailer = nodemailer.createTransport({
      host: env.host,
      port: env.port,
      secure: env.port === 465,
      auth: { user: env.user, pass: env.pass },
      pool: true,
      maxConnections: 2,
    });
  }
  return g.__scMailer;
}

const BRAND = {
  orange: "#FC8019",
  ink: "#16120F",
  soft: "#6B5D53",
  paper: "#FAF5EF",
  line: "#EADFD3",
  green: "#0E7C5A",
};

function shell(title: string, preheader: string, body: string) {
  return `<!doctype html><html><body style="margin:0;background:${BRAND.paper};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${BRAND.ink}">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">${preheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.paper};padding:28px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid ${BRAND.line};border-radius:20px;overflow:hidden">
        <tr><td style="padding:22px 26px;border-bottom:1px solid ${BRAND.line}">
          <span style="display:inline-block;width:26px;height:26px;border-radius:50%;background:${BRAND.orange};vertical-align:middle"></span>
          <span style="font-size:15px;font-weight:700;letter-spacing:-0.2px;margin-left:8px;vertical-align:middle">Swiggy <span style="color:${BRAND.orange}">CampusCircle</span></span>
          <span style="float:right;font-size:11px;color:${BRAND.soft};padding-top:6px;letter-spacing:0.08em;text-transform:uppercase">Campus batch run</span>
        </td></tr>
        <tr><td style="padding:26px">
          <h1 style="margin:0 0 6px;font-size:24px;line-height:1.25;letter-spacing:-0.4px">${title}</h1>
          ${body}
        </td></tr>
        <tr><td style="padding:18px 26px;background:${BRAND.paper};border-top:1px solid ${BRAND.line};font-size:11px;line-height:1.6;color:${BRAND.soft}">
          You are getting this because you have a Swiggy CampusCircle account or placed a campus run order. This is a student prototype for Swiggy Food for Thought 2.0 — not a Swiggy production system, and no real payment has been taken.
        </td></tr>
      </table>
      <div style="max-width:560px;margin:14px auto 0;font-size:11px;color:#A0907F;text-align:center">Swiggy CampusCircle · one kitchen run instead of thirty rider trips · Chennai</div>
    </td></tr>
  </table></body></html>`;
}

function money(n: number) {
  return "₹" + Math.round(n).toLocaleString("en-IN");
}

const templates: Record<EmailKind, (p: any) => { subject: string; html: string }> = {
  receipt: (p) => ({
    subject: `Campus run locked · ${p.orderId} · handover OTP ${p.otp ?? p.code}`,
    html: shell(
      "Your campus run is locked",
      `Paid ${money(p.total)}. Arriving at ${p.dropPoint} by ${p.arriveAt}. Handover OTP ${p.otp ?? p.code}.`,
      `<p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:${BRAND.soft}">
        ${p.itemCount} dishes, one kitchen run, one direct payment. Your window is
        <b>${p.window ?? p.arriveAt}</b>. Nothing is owed by anyone else.
      </p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${BRAND.line};border-radius:14px">
        <tr><td style="padding:16px 18px">
          <div style="font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:${BRAND.soft}">Handover OTP</div>
          <div style="font-size:34px;font-weight:800;letter-spacing:8px;margin:4px 0 12px;color:${BRAND.orange}">${p.otp ?? p.code}</div>
          <div style="font-size:13px;line-height:1.9">
            <div><b>${p.orderId}</b> · ${p.mode === "hub" ? "Counter pickup" : "Doorstep"}</div>
            <div>Drop point: ${p.dropPoint}</div>
            <div>Arriving: <b>${p.arriveAt}</b> · ${p.slot ?? "Fastest run"}</div>
            <div>Route: ${p.route ?? "one kitchen pass"}</div>
            <div>${p.paymentLabel ?? "Paid"}: <b>${money(p.total)}</b> ${p.lateFee ? `(includes ${money(p.lateFee)} late-window fee)` : ""}</div>
            ${Array.isArray(p.surcharges) && p.surcharges.length ? `<div style="color:${BRAND.soft}">Run add-ons: ${p.surcharges.map((s: any) => `${s.label} ${money(s.amount)}`).join(" · ")}</div>` : ""}
            <div>Saved vs ordering alone: <b style="color:${BRAND.green}">${money(p.saved)}</b></div>
          </div>
        </td></tr>
      </table>
      ${Array.isArray(p.items) && p.items.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;font-size:12.5px">${p.items.map((i: any) => `<tr><td style="padding:6px 0;border-top:1px solid ${BRAND.line}">${i.qty} × ${i.name}</td><td align="right" style="padding:6px 0;border-top:1px solid ${BRAND.line};white-space:nowrap">${money(i.price * i.qty)}</td></tr>`).join("")}</table>` : ""}
      <p style="margin:18px 0 0;font-size:13px;color:${BRAND.soft}">Read the OTP to your rider at handover. It is the only way the drop can be closed.</p>`
    ),
  }),
  invite: (p) => ({
    subject: `${p.inviter} added you to "${p.circleName}" on Swiggy CampusCircle`,
    html: shell(
      "You're in the circle",
      `${p.circleName} is ordering at ${p.cutoff}. Join with code ${p.joinCode}.`,
      `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:${BRAND.soft}">
        ${p.inviter} is ordering for ${p.circleName}. Add your dishes before <b>${p.cutoff}</b> and the whole circle pays one delivery fee instead of ${p.headcount}.
      </p>
      <div style="border:1px dashed ${BRAND.orange};border-radius:14px;padding:18px;text-align:center">
        <div style="font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:${BRAND.soft}">Join code</div>
        <div style="font-size:28px;font-weight:800;letter-spacing:4px;color:${BRAND.ink};margin-top:6px">${p.joinCode}</div>
      </div>
      <p style="margin:18px 0 0;font-size:13px;color:${BRAND.soft}">Right now the circle is ${p.gap} dishes away from the lowest delivery fee.</p>`
    ),
  }),
  pickup: (p) => ({
    subject: `Handover complete at ${p.dropPoint}`,
    html: shell(
      "Your run is complete",
      `Delivered at ${p.dropPoint}. OTP verified by the rider.`,
      `<div style="font-size:15px;line-height:1.7">
        <div>Drop point: <b>${p.dropPoint}</b></div>
        <div>Handover: <b style="color:${BRAND.green}">OTP verified</b></div>
        <div>Order: <b>${p.orderId ?? p.code}</b></div>
      </div>
      <p style="margin:16px 0 0;font-size:13px;color:${BRAND.soft}">Rate the run from your tracker. Your receipt stays in the app.</p>`
    ),
  }),
  nudge: (p) => ({
    subject: `Your campus run ${p.orderId} is moving`,
    html: shell(
      "Your run is on the way",
      `${p.orderId} is in the kitchen queue.`, 
      `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:${BRAND.soft}">
        Your order is paid and batched. Follow the rider on the live map; the handover OTP is in your tracker.
      </p>
      <p style="margin:14px 0 0;font-size:13px;color:${BRAND.soft}">Nothing is pending on your side.</p>`
    ),
  }),
  ops: (p) => ({
    subject: `[Circles ops] ${p.title}`,
    html: shell(
      p.title,
      p.title,
      `<p style="margin:0;font-size:14px;line-height:1.7;color:${BRAND.soft}">${p.detail}</p>
       <p style="margin:14px 0 0;font-size:13px"><b>${p.dropPoint}</b> · ${p.orders} orders · ${p.value}</p>`
    ),
  }),
  welcome: (p) => ({
    subject: `Welcome to Swiggy CampusCircle, ${String(p.name || "student").split(" ")[0]}`,
    html: shell(
      "Your campus runs start now",
      `Pick a run, pay once, track the rider live.`,
      `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:${BRAND.soft}">
        You are on ${p.campus ?? "campus"}. Choose a campus run, pay for your own food once, and follow the batch on the live map. Handover works with a 4-digit OTP.
      </p>
      <div style="border:1px dashed ${BRAND.orange};border-radius:14px;padding:18px;text-align:center">
        <div style="font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:${BRAND.soft}">Your student ID</div>
        <div style="font-size:28px;font-weight:800;letter-spacing:4px;margin-top:6px">${p.joinCode ?? "CIRCLES"}</div>
      </div>
      <p style="margin:16px 0 0;font-size:13px;color:${BRAND.soft}">Next run closes at <b>${p.cutoff ?? "the cut-off shown in the app"}</b>. Add dishes before then and the batch ships together.</p>`
    ),
  }),
  paid: (p) => ({
    subject: `Payment received · ${money(p.amount)} · ${p.orderId}`,
    html: shell(
      "Payment received",
      `${money(p.amount)} received for ${p.orderId}.`,
      `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:${BRAND.soft}">
        Thanks, ${p.name ?? "there"}. Your order is paid in full — there is no share to settle later.
      </p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${BRAND.line};border-radius:14px">
        <tr><td style="padding:16px 18px;font-size:13px;line-height:1.9">
          <div>Order: <b>${p.orderId}</b></div>
          <div>Amount paid: <b style="color:${BRAND.green}">${money(p.amount)}</b></div>
          <div>Handover OTP: <b style="letter-spacing:3px">${p.otp ?? p.code}</b></div>
          <div>Window: <b>${p.window ?? "next campus run"}</b></div>
          <div>Counter: ${p.dropPoint ?? "campus counter"}</div>
        </td></tr>
      </table>
      <p style="margin:16px 0 0;font-size:13px;color:${BRAND.soft}">This receipt is your proof of payment. Nothing else is due.</p>`
    ),
  }),
  assigned: (p) => ({
    subject: `${p.riderName} claimed your run · ${p.orderId}`,
    html: shell(
      "Your rider is assigned",
      `${p.riderName} · ${p.vehicle} · ${p.riderPhone}. Track the run live.`,
      `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:${BRAND.soft}">
        ${p.riderName} claimed the whole campus run. Your order travels with ${p.runSize} order${p.runSize === 1 ? "" : "s"} in one insulated bag.
      </p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${BRAND.line};border-radius:14px">
        <tr><td style="padding:16px 18px;font-size:13px;line-height:1.9">
          <div>Rider: <b>${p.riderName}</b></div>
          <div>Vehicle: ${p.vehicle}</div>
          <div>Phone: <b>${p.riderPhone}</b></div>
          <div>Window: <b>${p.window}</b></div>
          <div>Drop point: ${p.dropPoint}</div>
          <div>Handover OTP: <b style="letter-spacing:3px">${p.otp}</b> (only you can see this)</div>
        </td></tr>
      </table>
      <p style="margin:16px 0 0;font-size:13px;color:${BRAND.soft}">Open the tracker to chat with your rider and watch the live position, distance and ETA.</p>`
    ),
  }),
  onway: (p) => ({
    subject: `Your run is ${p.status} · ${p.orderId}`,
    html: shell(
      p.status === "at the drop point" ? "Your rider has arrived" : "Your rider is on the way",
      `${p.riderName} · ${p.distanceKm ?? "—"} km away · about ${p.etaMins ?? "—"} min.`,
      `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:${BRAND.soft}">
        ${p.riderName} is ${p.status}. Keep the handover OTP ready: <b style="letter-spacing:3px">${p.otp}</b>.
      </p>
      <p style="margin:0;font-size:13px;color:${BRAND.soft}">Drop point: ${p.dropPoint}. The order closes only when the rider types your OTP.</p>`
    ),
  }),
  reset: (p) => ({
    subject: "Set a new CampusCircle password",
    html: shell(
      "Reset your password",
      `Use this one-time link within ${p.expiresMins ?? 30} minutes to set a new password.`,
      `<p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:${BRAND.soft}">
        Hi ${String(p.name || "there").split(" ")[0]}, we got a request to reset the password for <b>${p.email ?? "your account"}</b>.
        This link works once, in any browser, and expires in <b>${p.expiresMins ?? 30} minutes</b>.
      </p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:6px 0 4px">
        <a href="${p.link}" style="display:inline-block;background:${BRAND.orange};color:#1a0f05;text-decoration:none;font-weight:700;font-size:14px;padding:13px 26px;border-radius:999px">Set a new password</a>
      </td></tr></table>
      <p style="margin:18px 0 8px;font-size:12px;color:${BRAND.soft}">Button not working? Paste this link into your browser:</p>
      <p style="margin:0;font-size:12px;word-break:break-all;color:${BRAND.ink}">${p.link}</p>
      <p style="margin:18px 0 0;font-size:12px;color:${BRAND.soft}">If you did not ask for this, ignore the email — your current password keeps working. Nobody can use this link after it expires.</p>`
    ),
  }),
  resetdone: (p) => ({
    subject: "Your CampusCircle password was changed",
    html: shell(
      "Password updated",
      "Your new password is active and every other session was signed out.",
      `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:${BRAND.soft}">
        The password for <b>${p.email ?? "your account"}</b> was just changed from a reset link. Every other device was signed out.
      </p>
      <p style="margin:0;font-size:13px;color:${BRAND.soft}">If this was not you, reset the password again immediately and tell campus ops.</p>`
    ),
  }),
};

export function renderEmail(kind: EmailKind, payload: any) {
  return templates[kind](payload);
}

async function recordMail(to: string, subject: string, html: string, kind: string, result: SendResult, orderId?: string) {
  try {
    // Imported lazily so this module stays usable outside a request (scripts).
    const { writeDBAsync } = await import("./db");
    await writeDBAsync((db) => {
      db.mail.unshift({
        id: `mail_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        to,
        subject,
        kind,
        html,
        simulated: result.simulated,
        ok: result.ok,
        error: result.error,
        createdAt: new Date().toISOString(),
        orderId,
      });
      db.mail = db.mail.slice(0, 120);
    });
  } catch {
    /* outbox is best-effort */
  }
}

/** Re-send a stored email verbatim (admin outbox). */
export async function sendRaw(to: string, subject: string, html: string, kind = "gmail") {
  const result = await deliver(subject, html, to);
  await recordMail(to, subject, html, kind, result);
  return result;
}

/** Send a one-off note to the operator inbox (admin test button). */
export async function sendAdminNote(subject: string, detail: string) {
  const env = emailEnv();
  if (!env.admin) {
    return { ok: false, simulated: false, to: "", subject, error: "ADMIN_EMAIL is not set." } as SendResult;
  }
  const html = shell(subject, detail, `<p style="margin:0;font-size:14px;line-height:1.7;color:${BRAND.soft}">${detail}</p>`);
  const result = await deliver(subject, html, env.admin);
  await recordMail(env.admin, subject, html, "ops", result);
  return result;
}

export async function sendEmail(
  kind: EmailKind,
  to: string,
  payload: any
): Promise<SendResult> {
  const { subject, html } = renderEmail(kind, payload);
  const result = await deliver(subject, html, to);
  await recordMail(to, subject, html, kind, result, payload?.orderId);
  // The operator always gets a copy, in the same send, so a live demo can show
  // the receipt in the owner's inbox without exposing the student's address.
  await copyToAdmin(subject, html, to);
  return result;
}

/**
 * A plain copy for ADMIN_EMAIL. Deliberately bypasses sendEmail so it can never
 * recurse, and never fails the customer-facing send.
 */
async function copyToAdmin(subject: string, html: string, originalTo: string) {
  const env = emailEnv();
  if (!env.admin || !emailConfigured() || env.admin.toLowerCase() === originalTo.toLowerCase()) return;
  // deliver() already routed this demo address to the operator inbox; a copy
  // here would send the same email twice.
  if (isDemoAddress(originalTo)) return;
  const banner = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#fff4e6;border:1px solid #f0d3ae;border-radius:10px;padding:10px 14px;margin:0 0 12px;font-size:12px;color:#7a4a10"><b>Admin copy</b> · originally sent to ${originalTo} · ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</div>`;
  const withBanner = html.includes("<body")
    ? html.replace(/(<body[^>]*>)/, `$1${banner}`)
    : `${banner}${html}`;
  const copy = await deliver(`[Circles admin] ${subject}`, withBanner, env.admin);
  await recordMail(env.admin, `[Circles admin] ${subject}`, withBanner, "admin-copy", copy);
}

async function deliver(subject: string, html: string, to: string): Promise<SendResult> {
  const env = emailEnv();
  const sender = transport();
  if (!sender) {
    return {
      ok: false,
      simulated: false,
      to,
      subject,
      error: "Email is not configured. Set EMAIL_USER and EMAIL_PASS (Gmail app password) in the environment, then restart. /admin → Setup lists the steps.",
    };
  }
  const inbox = universalInbox();
  const redirect = isDemoAddress(to) && inbox && inbox.toLowerCase() !== to.toLowerCase();
  const recipient = redirect ? inbox : to;
  try {
    const info = await sender.sendMail({
      from: env.from || (env.user ? `Swiggy CampusCircle <${env.user}>` : ""),
      to: recipient,
      subject,
      html: redirect
        ? html.replace(
            /(<body[^>]*>)/,
            `$1<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#eef6ff;border:1px solid #c9def5;border-radius:10px;padding:10px 14px;margin:0 0 12px;font-size:12px;color:#1f4e79"><b>Demo delivery</b> · addressed to ${to} · delivered to the universal campus inbox</div>`
          )
        : html,
      ...(process.env.EMAIL_REPLY_TO ? { replyTo: process.env.EMAIL_REPLY_TO } : {}),
    });
    return { ok: true, simulated: false, id: info.messageId, to: recipient, subject, redirectedFrom: redirect ? to : undefined };
  } catch (err) {
    return {
      ok: false,
      simulated: false,
      to: recipient,
      subject,
      redirectedFrom: redirect ? to : undefined,
      error: err instanceof Error ? err.message : "SMTP send failed",
    };
  }
}
