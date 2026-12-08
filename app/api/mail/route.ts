import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { getSessionUser } from "@/lib/auth";
import { dbReady, readDB } from "@/lib/db";
import { emailConfigured } from "@/lib/email";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * A student's own receipts. An email is personal data: only the signed-in
 * recipient (by exact address) can read it, and only an admin session sees the
 * whole outbox. Signed-out visitors get an empty, honest answer.
 */
export async function GET() {
  await dbReady();
  const user = await getSessionUser();
  const admin = await isAdmin();
  const db = readDB();

  if (!user && !admin) {
    return NextResponse.json(
      { configured: emailConfigured(), mail: [], signedIn: false, at: new Date().toISOString() },
      { headers: { "cache-control": "no-store" } }
    );
  }

  const mine = admin
    ? db.mail
    : db.mail.filter((m) => m.to.toLowerCase() === user!.email.toLowerCase());

  return NextResponse.json(
    {
      configured: emailConfigured(),
      mail: mine.slice(0, 40),
      signedIn: Boolean(user),
      at: new Date().toISOString(),
    },
    { headers: { "cache-control": "no-store" } }
  );
}
