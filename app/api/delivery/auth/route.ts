import { NextResponse } from "next/server";
import {
  clearPartnerCookie,
  createPartnerSession,
  demoPin,
  getSessionPartner,
  logoutPartner,
  publicPartner,
  registerPartner,
  setPartnerCookie,
  verifyPartner,
} from "@/lib/delivery";
import { clientIp, LIMITS, rateLimit } from "@/lib/limits";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const partner = await getSessionPartner();
  // Only expose the demo PIN when no fleet PIN is configured.
  return NextResponse.json({ partner, demoPin: demoPin() });
}

export async function POST(req: Request) {
  const gate = rateLimit(`partner-auth:${clientIp(req)}`, LIMITS.authAttempts, 5 * 60_000);
  if (!gate.ok) {
    return NextResponse.json(
      { error: `Too many attempts. Try again in ${gate.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  const body = (await req.json().catch(() => null)) as
    | { phone?: string; pin?: string; action?: string; name?: string; zone?: string; vehicle?: string }
    | null;

  if (body?.action === "logout") {
    await logoutPartner();
    await clearPartnerCookie();
    return NextResponse.json({ ok: true });
  }

  const phone = String(body?.phone ?? "");
  const pin = String(body?.pin ?? "");
  if (!phone.trim() || !pin.trim()) {
    return NextResponse.json({ error: "Phone and PIN are required." }, { status: 400 });
  }

  if (body?.action === "signup") {
    const created = await registerPartner({
      name: String(body?.name ?? ""),
      phone,
      pin,
      zone: body?.zone,
      vehicle: body?.vehicle,
    });
    if ("error" in created) return NextResponse.json({ error: created.error }, { status: 400 });
    const { token, exp } = await createPartnerSession(created.partner.id);
    await setPartnerCookie(token, exp);
    return NextResponse.json({ partner: publicPartner(created.partner), created: true });
  }

  const result = await verifyPartner(phone, pin);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 401 });

  const { token, exp } = await createPartnerSession(result.partner.id);
  await setPartnerCookie(token, exp);
  return NextResponse.json({ partner: publicPartner(result.partner) });
}

export async function DELETE() {
  await logoutPartner();
  await clearPartnerCookie();
  return NextResponse.json({ ok: true });
}
