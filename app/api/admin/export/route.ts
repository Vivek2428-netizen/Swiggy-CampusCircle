import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { dbReady, readDB } from "@/lib/db";
import { publicOrder } from "@/lib/orders";
import { ensureSeedOrders } from "@/lib/seed";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function csvCell(value: unknown) {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Staff-only CSV exports. They include customer email because an ops desk needs
 * it to resolve a delivery; nothing here is reachable without the admin session.
 */
export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "admin auth required" }, { status: 401 });
  await dbReady();
  await ensureSeedOrders();

  const format = new URL(req.url).searchParams.get("format") ?? "orders";
  const db = readDB();

  if (format === "users") {
    const head = ["id", "name", "email", "phone", "room", "createdAt", "streakDays", "orders", "saved"];
    const rows = db.users.map((u) => [
      u.id,
      u.name,
      u.email,
      u.phone,
      u.room,
      u.createdAt,
      u.streakDays,
      db.orders.filter((o) => o.userId === u.id).length,
      u.totalSaved,
    ]);
    const body = [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
    return new NextResponse(body, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="circles-users.csv"`,
        "cache-control": "no-store",
      },
    });
  }

  if (format === "partners") {
    const head = ["id", "name", "phone", "vehicle", "zone", "status", "rating", "deliveries", "earnings"];
    const rows = db.partners.map((p) => [p.id, p.name, p.phone, p.vehicle, p.zone, p.status, p.rating, p.deliveries, p.earnings]);
    const body = [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
    return new NextResponse(body, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="circles-partners.csv"`,
        "cache-control": "no-store",
      },
    });
  }

  const head = [
    "order_id",
    "code",
    "created_at",
    "customer",
    "email",
    "stage",
    "window",
    "drop_point",
    "partner",
    "handover_otp",
    "servings",
    "dishes",
    "food_total",
    "delivery_fee",
    "late_fee",
    "total",
    "payment",
    "email_ok",
    "cancelled_at",
    "delivered_at",
  ];
  const rows = db.orders.map((raw) => {
    const o = publicOrder(raw);
    return [
      o.id,
      o.code,
      o.createdAt,
      o.userName,
      o.email,
      o.cancelledAt ? "CANCELLED" : o.stage,
      o.slotWindow ?? "",
      o.dropPointName,
      o.partnerName ?? "",
      o.handoverOtp,
      o.headcount,
      o.itemCount,
      o.itemTotal,
      o.deliveryFee,
      o.lateFee,
      o.total,
      o.payment.status,
      o.emailStatus?.ok ? "yes" : o.emailStatus?.simulated ? "simulated" : "no",
      o.cancelledAt ?? "",
      o.deliveredAt ?? "",
    ];
  });
  const body = [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");

  return new NextResponse(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="circles-orders.csv"`,
      "cache-control": "no-store",
    },
  });
}
