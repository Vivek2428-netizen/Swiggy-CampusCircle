import { NextResponse } from "next/server";
import { audit, dbReady, readDB, writeDBAsync } from "@/lib/db";
import { getSessionPartner } from "@/lib/delivery";
import { sendEmail } from "@/lib/email";
import type { StoredOrder } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Claim a whole run. The check and the assignment happen in one synchronous
 * mutation of the shared store, so two partners tapping at once cannot both
 * win — and a claimed run disappears from every other partner's pool.
 *
 * On success every student in the run gets the rider's name, vehicle and phone
 * by email, and the rider's phone is attached to the order for the tracker.
 */
export async function POST(req: Request) {
  await dbReady();
  const partner = await getSessionPartner();
  if (!partner) return NextResponse.json({ error: "Sign in as a delivery partner." }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { slotId?: string } | null;
  const slotId = String(body?.slotId ?? "");
  if (!slotId) return NextResponse.json({ error: "Pick a run." }, { status: 400 });

  let claimed = 0;
  let failure = "";
  let claimedOrders: StoredOrder[] = [];

  await writeDBAsync((db) => {
    // Any order still open belongs in the pool. The old four-minute cut-off
    // left slow/demo runs permanently unclaimed while the customer tracker kept
    // saying "waiting for a partner"; claiming is now based on delivery state,
    // not on the demo clock.
    const rows = db.orders.filter(
      (o) => (o.slotId ?? "now") === slotId && !o.cancelledAt && !o.deliveredAt && !o.partnerId
    );
    if (rows.length === 0) {
      failure = "That run has already been delivered or left the kitchen.";
      return;
    }
    const taken = rows.find((o) => o.partnerId && o.partnerId !== partner.id);
    if (taken) {
      failure = "Another partner claimed this run first. Pick another.";
      return;
    }
    for (const o of rows) {
      o.partnerId = partner.id;
      o.partnerName = partner.name;
      o.acceptedAt = new Date().toISOString();
      o.manualStage = o.manualStage === "DELIVERED" ? o.manualStage : "RIDER_ASSIGNED";
      o.rider = {
        id: partner.id,
        name: partner.name,
        rating: partner.rating,
        vehicle: partner.vehicle,
        phone: partner.phone,
      };
      claimed += 1;
    }
    const p = db.partners.find((x) => x.id === partner.id);
    if (p) p.status = "on_run";
    claimedOrders = rows.map((o) => ({ ...o }));
  });

  if (failure) return NextResponse.json({ error: failure }, { status: 409 });

  audit(partner.name, "claim-run", `${slotId} · ${claimed} orders`);

  // One email per student, with the rider they can now call and track.
  for (const order of claimedOrders) {
    const sent = await sendEmail("assigned", order.email, {
      orderId: order.id,
      riderName: partner.name,
      riderPhone: partner.phone,
      vehicle: partner.vehicle,
      window: order.slotWindow ?? "Fastest run",
      dropPoint: order.dropPointName,
      otp: order.handoverOtp,
      runSize: claimed,
    });
    const fresh = readDB().orders.find((o) => o.id === order.id);
    if (fresh) {
      fresh.emailStatus = { ok: sent.ok, simulated: sent.simulated, to: order.email, error: sent.error };
    }
  }

  return NextResponse.json({ ok: true, claimed, slotId, partner });
}
