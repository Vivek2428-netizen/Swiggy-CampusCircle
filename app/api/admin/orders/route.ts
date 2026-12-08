import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { audit, dbReady, readDB, writeDBAsync } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { publicOrder, STAGES } from "@/lib/orders";
import type { OrderStage } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VALID = new Set(STAGES.map((s) => s.key));

export async function PATCH(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "admin auth required" }, { status: 401 });
  await dbReady();

  const body = await req.json().catch(() => ({}));
  const id = String(body?.id ?? "");
  const action = String(body?.action ?? "");
  if (!id || !action) return NextResponse.json({ error: "id and action required" }, { status: 400 });

  const before = readDB().orders.find((o) => o.id === id);
  if (!before) return NextResponse.json({ error: "Order not found" }, { status: 404 });

  if (action === "advance" || action === "setStage") {
    const current = publicOrder(before).stageIndex;
    const next =
      action === "setStage" && VALID.has(body?.stage)
        ? (body.stage as OrderStage)
        : STAGES[Math.min(STAGES.length - 1, current + 1)].key;
    await writeDBAsync((d) => {
      const o = d.orders.find((x) => x.id === id);
      if (o) {
        o.manualStage = next;
        if (next === "DELIVERED") o.deliveredAt = o.deliveredAt ?? new Date().toISOString();
      }
    });
    return NextResponse.json({ ok: true, stage: next });
  }

  if (action === "cancel") {
    await writeDBAsync((d) => {
      const o = d.orders.find((x) => x.id === id);
      if (o) {
        o.cancelledAt = new Date().toISOString();
        o.payment = { ...o.payment, status: "refunded" };
      }
    });
    return NextResponse.json({ ok: true, cancelled: true });
  }

  if (action === "assign") {
    const partnerId = String(body?.partnerId ?? "");
    const db = readDB();
    const partner = db.partners.find((p) => p.id === partnerId);
    if (!partner) return NextResponse.json({ error: "Pick a live partner." }, { status: 400 });
    await writeDBAsync((d) => {
      const o = d.orders.find((x) => x.id === id);
      if (o) {
        o.partnerId = partner.id;
        o.partnerName = partner.name;
        o.acceptedAt = new Date().toISOString();
        o.manualStage = "RIDER_ASSIGNED";
      }
      const p = d.partners.find((x) => x.id === partner.id);
      if (p) p.status = "on_run";
    });
    return NextResponse.json({ ok: true, partner: partner.name });
  }

  if (action === "verifyPayment" || action === "refund" || action === "markCollected") {
    if (action === "verifyPayment" && !before.payment?.utr) {
      return NextResponse.json({ error: "This order has no UTR to verify. Use mark collected only for cash." }, { status: 400 });
    }
    const next =
      action === "refund" ? "refunded" : "paid";
    await writeDBAsync((d) => {
      const o = d.orders.find((x) => x.id === id);
      if (!o) return;
      o.payment = {
        ...o.payment,
        status: next,
        verified: next === "paid",
        collectedAt: next === "paid" ? new Date().toISOString() : o.payment.collectedAt,
        verifiedBy: next === "paid" ? "admin" : undefined,
      };
    });
    if (next === "paid") {
      await sendEmail("paid", before.email, {
        name: before.userName,
        orderId: before.id,
        amount: before.total,
        otp: before.handoverOtp,
        window: before.slotWindow,
        dropPoint: before.dropPointName,
      });
    }
    audit("admin", action, `${id} · ${next}`, id);
    return NextResponse.json({ ok: true, status: next });
  }

  if (action === "resend") {
    const order = before;
    const arriveAt = new Date(order.etaISO).toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    });
    const sent = await sendEmail("receipt", order.email, {
      orderId: order.id,
      code: order.code,
      otp: order.handoverOtp,
      mode: order.mode,
      dropPoint: order.dropPointName,
      arriveAt,
      window: order.slotWindow,
      slot: order.slotLabel,
      lateFee: order.lateFee,
      route: `${order.dropPointName} · one kitchen pass`,
      itemCount: order.itemCount,
      total: order.total,
      saved: order.saved,
      items: order.lines.map((l) => ({ name: l.name, qty: l.qty, price: l.price })),
    });
    await writeDBAsync((d) => {
      const o = d.orders.find((x) => x.id === id);
      if (o) o.emailStatus = { ok: sent.ok, simulated: sent.simulated, to: order.email, error: sent.error };
    });
    return NextResponse.json({ ok: sent.ok, simulated: sent.simulated, error: sent.error });
  }

  if (action === "pickupMail") {
    const order = before;
    const sent = await sendEmail("pickup", order.email, {
      code: order.handoverOtp,
      dropPoint: order.dropPointName,
      temp: 66,
      walkMins: 3,
      orderId: order.id,
    });
    return NextResponse.json({ ok: sent.ok, simulated: sent.simulated, error: sent.error });
  }

  return NextResponse.json({ error: "unknown action" }, { status: 400 });
}
