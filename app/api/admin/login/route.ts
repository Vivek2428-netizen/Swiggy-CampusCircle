import { NextResponse } from "next/server";
import {
  adminConfigured,
  adminPasswordIsDefault,
  checkPassword,
  clearAdminCookie,
  isAdmin,
  setAdminCookie,
} from "@/lib/admin";
import { dbBackend, dbStatus } from "@/lib/db";
import { emailProviderInfo } from "@/lib/email";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// In-memory throttle: five attempts per IP per minute. Enough to stop a script,
// and it resets on redeploy (the password itself never leaves the server).
const attempts = new Map<string, { count: number; reset: number }>();

function throttled(ip: string) {
  const now = Date.now();
  const row = attempts.get(ip);
  if (!row || row.reset < now) {
    attempts.set(ip, { count: 1, reset: now + 60_000 });
    return false;
  }
  row.count += 1;
  return row.count > 5;
}

export async function GET() {
  return NextResponse.json({
    authenticated: await isAdmin(),
    configured: adminConfigured(),
    defaultPassword: adminPasswordIsDefault(),
    backend: dbBackend(),
    database: dbStatus(),
    email: emailProviderInfo(),
  });
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (throttled(ip)) {
    return NextResponse.json({ error: "Too many attempts. Wait a minute." }, { status: 429 });
  }
  if (!adminConfigured()) {
    return NextResponse.json(
      {
        error:
          "ADMIN_PASSWORD is not set, so the console is locked. Add ADMIN_PASSWORD and SESSION_SECRET to the environment and restart.",
        configured: false,
      },
      { status: 503 }
    );
  }
  const body = await req.json().catch(() => ({}));
  if (!checkPassword(String(body?.password ?? ""))) {
    return NextResponse.json({ error: "Wrong admin password." }, { status: 401 });
  }
  await setAdminCookie();
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  await clearAdminCookie();
  return NextResponse.json({ ok: true });
}
