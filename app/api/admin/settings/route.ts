import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { dbReady, DEFAULT_SETTINGS, flushDB, readDB, writeDBAsync, type AdminSettings } from "@/lib/db";
import { dbBackend } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "admin auth required" }, { status: 401 });
  await dbReady();
  return NextResponse.json({ settings: readDB().settings, backend: dbBackend(), databaseUrlSet: Boolean(process.env.DATABASE_URL) });
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "admin auth required" }, { status: 401 });
  await dbReady();
  const body = await req.json().catch(() => ({}));

  const next: Partial<AdminSettings> = {
    openRuns: Boolean(body?.openRuns),
    lateFee: Math.max(0, Math.min(200, Number(body?.lateFee) || 0)),
    maxPerItem: Math.max(1, Math.min(20, Number(body?.maxPerItem) || DEFAULT_SETTINGS.maxPerItem)),
    supportEmail: String(body?.supportEmail ?? DEFAULT_SETTINGS.supportEmail).slice(0, 120),
    announcement: String(body?.announcement ?? "").slice(0, 240),
    opsPhone: String(body?.opsPhone ?? DEFAULT_SETTINGS.opsPhone).slice(0, 40),
    adminEmail: String(body?.adminEmail ?? "").slice(0, 160),
    upiId: String(body?.upiId ?? DEFAULT_SETTINGS.upiId).trim().slice(0, 120),
    upiName: String(body?.upiName ?? DEFAULT_SETTINGS.upiName).trim().slice(0, 80),
  };

  await writeDBAsync((d) => {
    d.settings = { ...d.settings, ...next };
  });
  await flushDB();
  return NextResponse.json({ settings: readDB().settings });
}

/** Force a snapshot write — useful after a bulk change on a Postgres deploy. */
export async function POST() {
  if (!(await isAdmin())) return NextResponse.json({ error: "admin auth required" }, { status: 401 });
  await dbReady();
  await flushDB();
  return NextResponse.json({ ok: true, backend: dbBackend() });
}
