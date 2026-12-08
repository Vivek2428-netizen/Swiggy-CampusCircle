import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { aiInfo } from "@/lib/ai";
import { configStatus } from "@/lib/config";
import { dbBackend, dbCounts, dbReady, dbStatus, listAudit, readDB } from "@/lib/db";
import { emailProviderInfo } from "@/lib/email";
import { batchInfo, publicOrder, opsSnapshot } from "@/lib/orders";
import { ensureSeedOrders } from "@/lib/seed";
import { ensurePartners, publicPartner } from "@/lib/delivery";
import { DROP_POINTS } from "@/lib/data";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "admin auth required" }, { status: 401 });
  }
  await dbReady();
  await ensureSeedOrders();
  await ensurePartners();

  const db = readDB();
  const orders = db.orders
    .slice()
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
    .map((o) => publicOrder(o, Date.now(), batchInfo(db.orders, o.slotId ?? "now")));

  const gmv = orders.reduce((s, o) => s + o.total, 0);
  const paid = orders.filter((o) => o.payment.status === "paid").reduce((s, o) => s + o.total, 0);
  const pendingPay = orders.filter((o) => o.payment.status === "pending").reduce((s, o) => s + o.total, 0);
  const codPay = orders.filter((o) => o.payment.status === "cod").reduce((s, o) => s + o.total, 0);
  const refunded = orders.filter((o) => o.payment.status === "refunded").reduce((s, o) => s + o.total, 0);
  const lateFees = orders.reduce((s, o) => s + o.lateFee, 0);
  const realMail = db.mail.filter((m) => !m.simulated && m.ok).length;
  const failedMail = db.mail.filter((m) => !m.ok).length;
  const now = Date.now();

  const users = db.users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    room: u.room,
    createdAt: u.createdAt,
    streakDays: u.streakDays,
    totalSaved: u.totalSaved,
    orders: db.orders.filter((o) => o.userId === u.id).length,
  }));

  const partners = db.partners.map((p) => ({
    ...publicPartner(p),
    activeOrders: orders.filter((o) => o.partnerId === p.id && o.stage !== "DELIVERED" && !o.cancelledAt).length,
  }));

  const stageCounts = orders.reduce<Record<string, number>>((acc, o) => {
    const key = o.stage;
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});

  const [dbState, counts, auditRows] = await Promise.all([dbStatus(), dbCounts(), listAudit(80)]);

  return NextResponse.json({
    at: new Date().toISOString(),
    database: { ...dbState, backend: dbBackend(), health: { ok: !dbState.error, latencyMs: dbState.writeMs }, counts },
    email: emailProviderInfo(),
    ai: aiInfo(),
    config: configStatus(),
    audit: auditRows,
    settings: db.settings,
    totals: {
      orders: orders.length,
      active: orders.filter((o) => o.stage !== "DELIVERED" && !o.cancelledAt).length,
      ready: orders.filter((o) => o.stage === "DELIVERED").length,
      cancelled: orders.filter((o) => o.cancelledAt).length,
      gmv: Math.round(gmv),
      paid: Math.round(paid),
      pendingPayments: Math.round(pendingPay),
      cashDue: Math.round(codPay),
      refunded: Math.round(refunded),
      pendingCount: orders.filter((o) => o.payment.status === "pending").length,
      cashCount: orders.filter((o) => o.payment.status === "cod").length,
      lateFees: Math.round(lateFees),
      batches: new Set(orders.filter((o) => o.stage !== "DELIVERED" && !o.cancelledAt).map((o) => o.slotId)).size,
      users: users.length,
      partners: partners.length,
      partnersOnRun: partners.filter((p) => p.status === "on_run").length,
      mail: db.mail.length,
      realMail,
      failedMail,
      messages: db.messages.length,
      sessions: db.sessions.filter((s) => s.exp > now).length,
    },
    stageCounts,
    ops: opsSnapshot(orders),
    orders: orders.slice(0, 80).map((o) => ({
      id: o.id,
      code: o.code,
      user: o.userName,
      email: o.email,
      stage: o.stage,
      stageIndex: o.stageIndex,
      slot: o.slotWindow ?? "Fastest run",
      slotLabel: o.slotLabel ?? "Fastest run",
      slotId: o.slotId ?? "now",
      batchSize: o.batch.size,
      dispatchISO: o.dispatchISO ?? o.createdAt,
      etaISO: o.etaISO,
      total: o.total,
      saved: o.saved,
      lateFee: o.lateFee,
      surcharges: o.surcharges ?? [],
      headcount: o.headcount,
      itemCount: o.itemCount,
      dropPoint: o.dropPointName,
      mode: o.mode,
      emailOk: o.emailStatus?.ok ?? false,
      emailSimulated: o.emailStatus?.simulated ?? false,
      emailError: o.emailStatus?.error,
      cancelledAt: o.cancelledAt,
      deliveredAt: o.deliveredAt,
      createdAt: o.createdAt,
      partnerId: o.partnerId,
      partnerName: o.partnerName,
      handoverOtp: o.handoverOtp,
      rider: o.rider,
      lines: o.lines,
      payment: o.payment,
    })),
    partners,
    mail: db.mail.slice(0, 60),
    messages: db.messages
      .slice()
      .sort((a, b) => +new Date(b.at) - +new Date(a.at))
      .slice(0, 80),
    users,
    counters: DROP_POINTS,
  });
}
