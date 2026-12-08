import crypto from "node:crypto";
import { NextResponse, after } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { findItem, RIDERS, DROP_POINTS, RESTAURANTS } from "@/lib/data";
import { audit, dbReady, newOrderId, pickupCode, readDB, writeDBAsync } from "@/lib/db";
import { LIMITS, clientIp, rateLimit } from "@/lib/limits";
import { canSeeOrder, type Viewer } from "@/lib/privacy";
import { sendEmail } from "@/lib/email";
import { batchInfo, publicOrder, routeDistanceKm, routeFor } from "@/lib/orders";
import { buildQuote } from "@/lib/pricing";
import { resolveSlot } from "@/lib/slots";
import { ensureSeedOrders } from "@/lib/seed";
import { ensurePartners } from "@/lib/delivery";
import type { StoredOrder } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  await dbReady();
  await ensureSeedOrders();
  await ensurePartners();
  const url = new URL(req.url);
  const scope = url.searchParams.get("scope") ?? "mine";
  const token = url.searchParams.get("token");
  const orderId = url.searchParams.get("id");
  const user = await getSessionUser();

  const db = readDB();
  const viewer: Viewer = user ? { kind: "owner", userId: user.id } : { kind: "public" };
  const sorted = db.orders.slice().sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));

  // Scope is enforced here, not in the browser. A student can only ever read
  // their own orders, or one order they hold the private token for.
  let visible = sorted.filter((o) => canSeeOrder(o, viewer, token));
  if (scope === "order") visible = visible.filter((o) => o.id === orderId).slice(0, 1);
  const orders = visible.slice(0, 40).map((o) => publicOrder(o, Date.now(), batchInfo(db.orders, o.slotId ?? "now")));

  return NextResponse.json({
    orders,
    ops: null,
    user,
    source: "live",
    at: new Date().toISOString(),
  });
}

interface Body {
  email?: string;
  note?: string;
  mode?: "hub" | "door";
  dropPointId?: string;
  slotId?: string;
  coupon?: string | null;
  tip?: number;
  /** "upi" (universal QR + UTR) or "cod" (cash to the rider at handover). */
  paymentMethod?: "upi" | "cod";
  /** UTR / reference the student copied from their UPI app. */
  paymentRef?: string;
  lines?: { restaurantId: string; itemId: string; qty: number }[];
}

export async function POST(req: Request) {
  await dbReady();
  await ensureSeedOrders();
  await ensurePartners();

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to place an order. Your cart stays exactly as it is.", code: "auth" },
      { status: 401 }
    );
  }

  const gate = rateLimit(`order:${user.id}:${clientIp(req)}`, 1, LIMITS.orderCooldownSec * 1000);
  if (!gate.ok) {
    return NextResponse.json(
      { error: `One order at a time — try again in ${gate.retryAfterSec}s.` },
      { status: 429, headers: { "retry-after": String(gate.retryAfterSec) } }
    );
  }

  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body || !Array.isArray(body.lines) || body.lines.length === 0) {
    return NextResponse.json({ error: "Cart is empty." }, { status: 400 });
  }

  const settings = readDB().settings;
  if (!settings.openRuns) {
    return NextResponse.json(
      { error: "Campus runs are paused by the ops desk. Try again shortly." },
      { status: 503 }
    );
  }

  const slot = resolveSlot(body.slotId, new Date(), settings.lateFee);
  if (!slot) {
    return NextResponse.json(
      { error: "That run has already left the kitchen. Pick the next campus run.", code: "slot-closed" },
      { status: 409 }
    );
  }

  // An account may only have a small number of runs open at once.
  const open = readDB().orders.filter((o) => {
    if (o.userId !== user.id || o.cancelledAt || o.deliveredAt) return false;
    const started = new Date(o.dispatchISO || o.createdAt).getTime();
    return Date.now() - started < 240_000;
  });
  if (open.length >= LIMITS.openOrdersPerUser) {
    return NextResponse.json(
      { error: `You already have ${open.length} runs moving. Track them, or wait for the handover.`, code: "open-orders" },
      { status: 409 }
    );
  }

  const email = String(body.email || user.email || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ error: "A valid email is needed for the receipt." }, { status: 400 });
  }

  // Payment is verified on the server. A browser can never declare itself paid:
  // UPI needs a real 12-digit UTR that no other order has used, and cash is
  // collected by the rider at handover. This closes the "keep yes ticked" hole.
  const paymentMethod: "upi" | "cod" = body.paymentMethod === "cod" ? "cod" : "upi";
  const rawUtr = String(body.paymentRef ?? "").replace(/\s+/g, "").trim();
  let utr = "";
  if (paymentMethod === "upi") {
    if (!/^\d{12}$/.test(rawUtr)) {
      return NextResponse.json(
        { error: "Enter the 12-digit UTR from your UPI app after paying. It is printed under the payment in GPay, PhonePe, Paytm or your bank app.", code: "utr" },
        { status: 400 }
      );
    }
    const reused = readDB().orders.some((o) => o.payment?.utr === rawUtr && o.payment?.status !== "refunded");
    if (reused) {
      return NextResponse.json(
        { error: "That UTR has already been used on another order. Check the payment and enter this order's own reference.", code: "utr-used" },
        { status: 409 }
      );
    }
    utr = rawUtr;
  }

  const maxPerItem = Math.max(1, Math.min(20, settings.maxPerItem || LIMITS.perItemQty));
  const lines = body.lines
    .map((l) => {
      const item = findItem(l.restaurantId, l.itemId);
      if (!item || item.soldOut) return null;
      return {
        restaurantId: l.restaurantId,
        itemId: l.itemId,
        qty: Math.max(1, Math.min(item.maxQty ?? maxPerItem, Number(l.qty) || 1)),
      };
    })
    .filter(Boolean) as { restaurantId: string; itemId: string; qty: number }[];

  if (lines.length === 0) return NextResponse.json({ error: "No valid items." }, { status: 400 });
  if (lines.length > LIMITS.linesPerOrder) {
    return NextResponse.json(
      { error: `One order can hold up to ${LIMITS.linesPerOrder} dishes.` },
      { status: 400 }
    );
  }
  if (new Set(lines.map((l) => l.itemId)).size > LIMITS.batchDishes) {
    return NextResponse.json({ error: "This basket is too wide for one kitchen pass. Split it into two orders." }, { status: 400 });
  }

  const mode = body.mode === "door" ? "door" : "hub";
  const quote = buildQuote({
    lines: lines.map((l) => ({ key: `${l.restaurantId}::${l.itemId}`, ...l })),
    mode,
    tip: Math.max(0, Number(body.tip) || 0),
    coupon: body.coupon,
    lateFee: slot.lateFee,
    batchSize: 1,
  });

  const storedLines = lines.map((l) => {
    const item = findItem(l.restaurantId, l.itemId)!;
    return {
      restaurantId: l.restaurantId,
      restaurantName: RESTAURANTS.find((r) => r.id === l.restaurantId)?.name ?? "",
      itemId: l.itemId,
      name: item.name,
      price: item.price,
      qty: l.qty,
    };
  });

  const headcount = lines.reduce((s, l) => s + (findItem(l.restaurantId, l.itemId)?.serves ?? 1) * l.qty, 0);
  const itemCount = lines.reduce((s, l) => s + l.qty, 0);

  const now = new Date();
  const rider = RIDERS[Math.floor(Math.random() * RIDERS.length)];
  const dropPoint = DROP_POINTS.find((d) => d.id === body.dropPointId) ?? DROP_POINTS[0];
  const id = newOrderId();
  const code = pickupCode();
  const otp = String(1000 + Math.floor(Math.random() * 9000));
  const route = routeFor(lines[0].restaurantId);
  const routeKm = routeDistanceKm(route);

  const order: StoredOrder = {
    id,
    code,
    accessToken: crypto.randomBytes(18).toString("hex"),
    userId: user.id,
    userName: user.name,
    email,
    mode,
    dropPointId: dropPoint.id,
    dropPointName: dropPoint.name,
    restaurantIds: [...new Set(lines.map((l) => l.restaurantId))],
    lines: storedLines,
    itemTotal: quote.itemTotal,
    deliveryFee: quote.deliveryFee,
    platformFee: quote.platformFee,
    gst: quote.gst,
    discount: quote.discount,
    tip: quote.tip,
    lateFee: quote.lateFee,
    surcharges: quote.surcharges,
    total: quote.total,
    saved: quote.saved,
    headcount,
    itemCount,
    payment:
      paymentMethod === "cod"
        ? {
            method: "Cash on delivery · pay the rider",
            status: "cod",
            amount: quote.total,
            at: now.toISOString(),
            ref: `cod_${crypto.randomBytes(5).toString("hex")}`,
            verified: false,
          }
        : {
            method: "UPI · universal QR",
            status: "pending",
            amount: quote.total,
            at: now.toISOString(),
            ref: utr,
            utr,
            verified: false,
          },
    createdAt: now.toISOString(),
    etaISO: slot.arriveISO,
    rider,
    handoverOtp: otp,
    emailStatus: { ok: false, simulated: true, to: email, error: "sending" },
    mcp: {
      mode: process.env.SWIGGY_MCP_ACCESS_TOKEN ? "live" : "simulate",
      orderId: id,
      tools: ["get_food_cart", "search_restaurants", "update_food_cart", "place_food_order", "track_food_order"],
    },
    note: body.note?.slice(0, 240),
    slotId: slot.id,
    slotLabel: slot.label,
    slotWindow: slot.window,
    dispatchISO: slot.dispatchISO,
  };

  const arriveAt = new Date(slot.arriveISO).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });

  // IMPORTANT: commit the order before doing any email work. SMTP can take
  // seconds (or time out); the customer, rider and admin must see the order in
  // the same instant the student gets a confirmation. The receipt is sent after
  // the response with `after()`, then its delivery status is patched in.
  const written = await writeDBAsync((db) => {
    db.orders.unshift(order);
    db.orders = db.orders.slice(0, 240);
    const u = db.users.find((x) => x.id === user.id);
    if (u) {
      u.ordersCount += 1;
      u.totalSaved += order.saved;
      u.streakDays += 1;
    }
  });

  audit(user.email, "order", `${id} · ₹${order.total} · ${itemCount} items · ${slot.label}`, id);

  after(async () => {
    try {
      const sent = await sendEmail("receipt", email, {
        orderId: id,
        code,
        otp,
        mode,
        dropPoint: dropPoint.name,
        arriveAt,
        window: slot.window,
        slot: slot.label,
        lateFee: slot.lateFee,
        route: `${routeKm} km · one kitchen pass · ${dropPoint.walkMins} min walk from campus`,
        itemCount,
        total: quote.total,
        thisOrder: quote.total,
        saved: quote.saved,
        surcharges: quote.surcharges,
        paymentLabel: paymentMethod === "cod" ? "Cash due at handover" : "UPI reference (pending ops check)",
        paymentRef: paymentMethod === "cod" ? "Cash on delivery" : utr,
        items: storedLines.map((l) => ({ name: l.name, qty: l.qty, price: l.price })),
      });
      await writeDBAsync((db) => {
        const fresh = db.orders.find((o) => o.id === id);
        if (fresh) fresh.emailStatus = { ok: sent.ok, simulated: sent.simulated, to: sent.to || email, error: sent.error };
      });
    } catch (err) {
      await writeDBAsync((db) => {
        const fresh = db.orders.find((o) => o.id === id);
        if (fresh) fresh.emailStatus = { ok: false, simulated: false, to: email, error: err instanceof Error ? err.message : "email failed" };
      }).catch(() => {});
    }
  });

  return NextResponse.json({
    order: publicOrder(order, Date.now(), batchInfo(written.orders, slot.id)),
    accessToken: order.accessToken,
    email: order.emailStatus,
    slot,
  });
}
