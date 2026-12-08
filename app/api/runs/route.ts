import { NextResponse } from "next/server";
import { dbReady, readDB } from "@/lib/db";
import { listSlots } from "@/lib/slots";
import { ensureSeedOrders } from "@/lib/seed";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Public shape of a run: how many orders are already in it. No names, no
 * order ids, no money — just enough for "4 students are in this run".
 */
export async function GET() {
  await dbReady();
  await ensureSeedOrders();
  const db = readDB();
  const slots = listSlots(new Date(), db.settings.lateFee);
  const runs = slots.map((s) => {
    const rows = db.orders.filter((o) => o.slotId === s.id && !o.cancelledAt && !o.deliveredAt);
    return {
      slotId: s.id,
      label: s.label,
      window: s.window,
      status: s.status,
      lateFee: s.lateFee,
      cutoffISO: s.cutoffISO,
      dispatchISO: s.dispatchISO,
      arriveISO: s.arriveISO,
      etaMins: s.etaMins,
      orders: rows.length,
      meals: rows.reduce((sum, o) => sum + o.headcount, 0),
    };
  });
  return NextResponse.json({ runs, at: new Date().toISOString() });
}
