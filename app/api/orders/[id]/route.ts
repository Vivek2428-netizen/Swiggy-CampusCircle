import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { dbReady, readDB } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { getSessionPartner } from "@/lib/delivery";
import { batchInfo, publicOrder } from "@/lib/orders";
import { canSeeOrder, redactOrder, type Viewer } from "@/lib/privacy";
import { ensureSeedOrders } from "@/lib/seed";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  await dbReady();
  await ensureSeedOrders();
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const token = url.searchParams.get("token");
  const user = await getSessionUser();
  const admin = await isAdmin();
  const partner = await getSessionPartner();

  const db = readDB();
  const order = db.orders.find((o) => o.id === id);
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const viewer: Viewer = admin
    ? { kind: "admin" }
    : partner
      ? { kind: "partner", partnerId: partner.id }
      : user
        ? { kind: "owner", userId: user.id }
        : { kind: "public" };

  if (!canSeeOrder(order, viewer, token)) {
    // Never confirm whether someone else's order exists.
    return NextResponse.json({ error: "This run is private to the student who placed it." }, { status: 403 });
  }

  const view = publicOrder(order, Date.now(), batchInfo(db.orders, order.slotId ?? "now"));
  return NextResponse.json({ order: admin || canSeeOrder(order, viewer, token) ? view : redactOrder(view) });
}
