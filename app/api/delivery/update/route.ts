import { NextResponse } from "next/server";
import { audit, dbReady, readDB, writeDBAsync } from "@/lib/db";
import { getSessionPartner } from "@/lib/delivery";
import { sendEmail } from "@/lib/email";
import { etaMinutes, haversineKm } from "@/lib/geo";
import { DROP_POINTS } from "@/lib/data";
import type { OrderStage, StoredOrder } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ALLOWED: OrderStage[] = ["PICKED_UP", "EN_ROUTE", "AT_DROP"];

const LABEL: Record<string, string> = {
  PICKED_UP: "collected and sealed",
  EN_ROUTE: "on the way to campus",
  AT_DROP: "at the drop point",
};

function dropOf(order: StoredOrder) {
  return DROP_POINTS.find((d) => d.id === order.dropPointId) ?? DROP_POINTS[0];
}

export async function POST(req: Request) {
  await dbReady();
  const partner = await getSessionPartner();
  if (!partner) return NextResponse.json({ error: "Sign in as a delivery partner." }, { status: 401 });

  const body = (await req.json().catch(() => null)) as
    | { action?: string; orderId?: string; stage?: OrderStage; otp?: string; lat?: number; lng?: number }
    | null;
  if (!body?.action) return NextResponse.json({ error: "No action." }, { status: 400 });

  const db = readDB();

  if (body.action === "location") {
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return NextResponse.json({ error: "Bad coordinates." }, { status: 400 });
    }
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return NextResponse.json({ error: "Coordinates out of range." }, { status: 400 });
    }
    await writeDBAsync((d) => {
      const p = d.partners.find((x) => x.id === partner.id);
      if (p) {
        p.lat = lat;
        p.lng = lng;
        p.status = "on_run";
      }
      for (const o of d.orders) {
        if (o.partnerId === partner.id && !o.deliveredAt) {
          o.riderLatOverride = lat;
          o.riderLngOverride = lng;
          o.locationAt = new Date().toISOString();
        }
      }
    });
    const mine = db.orders.filter((o) => o.partnerId === partner.id && !o.deliveredAt);
    const distanceKm = mine.length
      ? Math.round(Math.min(...mine.map((o) => haversineKm({ lat, lng }, dropOf(o)))) * 10) / 10
      : 0;
    return NextResponse.json({ ok: true, at: new Date().toISOString(), distanceKm, etaMins: etaMinutes(distanceKm) });
  }

  if (body.action === "stage") {
    const stage = body.stage;
    if (!stage || !ALLOWED.includes(stage)) {
      return NextResponse.json({ error: "That stage cannot be set by a rider." }, { status: 400 });
    }
    const order = db.orders.find((o) => o.id === body.orderId);
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    if (order.partnerId !== partner.id) {
      return NextResponse.json({ error: "This order is not on your run." }, { status: 403 });
    }
    await writeDBAsync((d) => {
      const o = d.orders.find((x) => x.id === body.orderId);
      if (o) o.manualStage = stage;
    });
    audit(partner.name, "stage", `${order.id} → ${stage}`, order.id);

    // The student hears about every meaningful move, by email, once.
    if (stage === "EN_ROUTE" || stage === "AT_DROP") {
      const drop = dropOf(order);
      const riderPos = {
        lat: order.riderLatOverride ?? partner.lat,
        lng: order.riderLngOverride ?? partner.lng,
      };
      const km = Math.round(haversineKm(riderPos, drop) * 10) / 10;
      const sent = await sendEmail("onway", order.email, {
        orderId: order.id,
        riderName: partner.name,
        status: LABEL[stage] ?? "moving",
        distanceKm: km,
        etaMins: etaMinutes(km),
        otp: order.handoverOtp,
        dropPoint: order.dropPointName,
      });
      await writeDBAsync((d) => {
        const o = d.orders.find((x) => x.id === order.id);
        if (o) o.emailStatus = { ok: sent.ok, simulated: false, to: order.email, error: sent.error };
      });
    }
    return NextResponse.json({ ok: true, stage });
  }

  if (body.action === "notify") {
    const order = db.orders.find((o) => o.id === body.orderId);
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    if (order.partnerId !== partner.id) {
      return NextResponse.json({ error: "This order is not on your run." }, { status: 403 });
    }
    const drop = dropOf(order);
    const km = Math.round(haversineKm({ lat: partner.lat, lng: partner.lng }, drop) * 10) / 10;
    const sent = await sendEmail("onway", order.email, {
      orderId: order.id,
      riderName: partner.name,
      status: "on the way to campus",
      distanceKm: km,
      etaMins: etaMinutes(km),
      otp: order.handoverOtp,
      dropPoint: order.dropPointName,
    });
    audit(partner.name, "notify", `${order.id} · ${sent.ok ? "email sent" : sent.error ?? "failed"}`, order.id);
    return NextResponse.json({ ok: sent.ok, error: sent.error });
  }

  if (body.action === "otp") {
    const order = db.orders.find((o) => o.id === body.orderId);
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    if (order.partnerId !== partner.id) {
      return NextResponse.json({ error: "This order is not on your run." }, { status: 403 });
    }
    const entered = String(body.otp ?? "").trim();
    if (entered !== order.handoverOtp) {
      audit(partner.name, "otp-failed", order.id, order.id);
      return NextResponse.json({ error: "Wrong OTP. Ask the student to read the 4 digits in their tracker." }, { status: 400 });
    }
    if (order.deliveredAt) {
      return NextResponse.json({ ok: true, already: true });
    }

    const sent = await sendEmail("pickup", order.email, {
      code: order.handoverOtp,
      dropPoint: order.dropPointName,
      temp: 66,
      walkMins: 3,
      orderId: order.id,
    });

    let cashCollected = false;
    await writeDBAsync((d) => {
      const o = d.orders.find((x) => x.id === order.id);
      if (o) {
        o.deliveredAt = new Date().toISOString();
        o.manualStage = "DELIVERED";
        // Cash is only "paid" once the rider has it in hand. A UPI order stays
        // pending until ops verify the UTR against the bank statement.
        if (o.payment.status === "cod") {
          o.payment = {
            ...o.payment,
            status: "paid",
            verified: true,
            collectedAt: new Date().toISOString(),
            verifiedBy: partner.name,
          };
          cashCollected = true;
        }
        o.deliveryMailSent = sent.ok;
      }
      const p = d.partners.find((x) => x.id === partner.id);
      if (p) {
        p.deliveries += 1;
        p.earnings += 18;
        const active = d.orders.some((x) => x.partnerId === p.id && !x.deliveredAt && !x.cancelledAt);
        p.status = active ? "on_run" : "available";
      }
    });
    if (cashCollected) {
      await sendEmail("paid", order.email, {
        name: order.userName,
        orderId: order.id,
        amount: order.total,
        otp: order.handoverOtp,
        window: order.slotWindow,
        dropPoint: order.dropPointName,
      });
    }
    audit(partner.name, "otp-verified", `${order.id} · ₹${order.total}`, order.id);
    return NextResponse.json({ ok: true, deliveredAt: new Date().toISOString(), cashCollected });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
