import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { getSessionUser } from "@/lib/auth";
import { sendEmail, emailConfigured, emailProviderInfo, type EmailKind } from "@/lib/email";
import { dbReady } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/limits";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const KINDS: EmailKind[] = ["receipt", "invite", "pickup", "nudge", "ops", "welcome", "paid", "assigned", "onway"];

function code() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export async function GET() {
  const info = emailProviderInfo();
  return NextResponse.json({
    provider: info.provider,
    configured: emailConfigured(),
    from: info.from,
    adminCopy: info.adminCopy,
    missing: info.missing,
    kinds: KINDS,
    note: emailConfigured()
      ? "Emails are sent for real through Gmail SMTP, with a copy to the operator inbox."
      : "EMAIL_USER / EMAIL_PASS are missing, so nothing can be sent. /setup lists the steps.",
  });
}

export async function POST(req: Request) {
  await dbReady();

  // This route used to be an open relay: any visitor could send any template to
  // any address. It is now scoped to the signed-in student's own address, with
  // the staff console as the only override.
  const user = await getSessionUser();
  const admin = await isAdmin();
  if (!user && !admin) {
    return NextResponse.json({ error: "Sign in to send an email to yourself." }, { status: 401 });
  }
  const gate = rateLimit(`mail:${user?.id ?? "admin"}:${clientIp(req)}`, 8, 5 * 60_000);
  if (!gate.ok) {
    return NextResponse.json({ error: `Too many emails. Try again in ${gate.retryAfterSec}s.` }, { status: 429 });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  const kind = String(body?.kind ?? "receipt") as EmailKind;
  if (!KINDS.includes(kind)) {
    return NextResponse.json({ error: "unknown kind", kinds: KINDS }, { status: 400 });
  }
  const to = String(body?.to ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return NextResponse.json({ error: "a valid email is required" }, { status: 400 });
  }
  if (!admin && user && to.toLowerCase() !== user.email.toLowerCase()) {
    return NextResponse.json(
      { error: "For privacy, receipts can only be sent to your own address." },
      { status: 403 }
    );
  }

  const payload = body?.payload ?? {};
  const result = await sendEmail(kind, to, payload);
  return NextResponse.json(
    { ...result, kind, previewSubject: result.subject },
    { status: result.ok ? 200 : 502 }
  );
}
