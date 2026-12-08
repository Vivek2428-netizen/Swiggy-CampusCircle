import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { dbReady, readDB } from "@/lib/db";
import { publicOrder, opsSnapshot } from "@/lib/orders";
import { ensureSeedOrders } from "@/lib/seed";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Admin-only JSON. Never exposes per-student orders to an unauthenticated tab. */
export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "admin auth required" }, { status: 401 });
  }
  await dbReady();
  await ensureSeedOrders();
  const db = readDB();
  const orders = db.orders.map((o) => publicOrder(o));
  return NextResponse.json({
    at: new Date().toISOString(),
    orders: orders.length,
    active: orders.filter((o) => o.stage !== "DELIVERED" && !o.cancelledAt).length,
    delivered: orders.filter((o) => o.stage === "DELIVERED").length,
    gmv: Math.round(orders.reduce((s, o) => s + o.total, 0)),
    lateFees: Math.round(orders.reduce((s, o) => s + o.lateFee, 0)),
    users: db.users.length,
    partners: db.partners.length,
    messages: db.messages.length,
    mail: db.mail.length,
    ops: opsSnapshot(orders),
  });
}
