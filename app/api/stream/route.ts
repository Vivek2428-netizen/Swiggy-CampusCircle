import { isAdmin } from "@/lib/admin";
import { getSessionUser } from "@/lib/auth";
import { dbReady, readDB } from "@/lib/db";
import { getSessionPartner } from "@/lib/delivery";
import { opsSnapshot, publicOrder, batchInfo, routeDistanceKm, routeFor } from "@/lib/orders";
import { canSeeOrder, publicPulse, type Viewer } from "@/lib/privacy";
import { ensureSeedOrders } from "@/lib/seed";
import type { PublicOrder } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Server-Sent Events: one connection, a snapshot roughly every second.
 *
 * Scopes are enforced here, on the server:
 *   mine     → only the signed-in student's own orders
 *   order    → one order, only with its private access token
 *   public   → no order rows at all; a campus pulse
 *   delivery → the partner's claimed orders plus the open-run pool, no names
 *   admin    → the password-gated console, all rows
 */
export async function GET(req: Request) {
  await dbReady();
  await ensureSeedOrders();
  const url = new URL(req.url);
  const requested = url.searchParams.get("scope") ?? "mine";
  const orderId = url.searchParams.get("id");
  const token = url.searchParams.get("token");
  const user = await getSessionUser();
  const admin = await isAdmin();
  const partner = await getSessionPartner();
  const scope = admin && requested === "admin" ? "admin" : requested;
  const viewer: Viewer = admin
    ? { kind: "admin" }
    : partner
      ? { kind: "partner", partnerId: partner.id }
      : user
        ? { kind: "owner", userId: user.id }
        : { kind: "public" };
  const encoder = new TextEncoder();

  let timer: ReturnType<typeof setInterval> | null = null;
  let closed = false;
  let ticking = false;

  const stream = new ReadableStream({
    start(controller) {
      const send = async () => {
        if (closed || ticking) return;
        ticking = true;
        try {
          const db = readDB();
          const sorted = db.orders.slice().sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
          const all = sorted.map((o) => publicOrder(o, Date.now(), batchInfo(db.orders, o.slotId ?? "now")));

          let visible: PublicOrder[] = [];
          if (scope === "admin") visible = all;
          else if (scope === "public") visible = [];
          else if (scope === "delivery") {
            visible = all.filter((o) => o.partnerId === partner?.id);
          } else if (scope === "order") {
            visible = all.filter((o) => o.id === orderId && canSeeOrder(o, viewer, token)).slice(0, 1);
          } else {
            visible = all.filter((o) => canSeeOrder(o, viewer));
          }

          // Open pool for the delivery app: runs nobody has claimed yet.
          const available =
            scope === "delivery"
              ? [...new Set(all.filter((o) => !o.partnerId && !o.cancelledAt && o.stage !== "DELIVERED").map((o) => o.slotId ?? "now"))]
                  .map((slotId) => {
                    const rows = all.filter((o) => (o.slotId ?? "now") === slotId && !o.cancelledAt && !o.partnerId);
                    const first = rows[0];
                    return {
                      slotId,
                      label: first?.slotLabel ?? "Campus run",
                      window: first?.slotWindow ?? "Fastest run",
                      dispatchISO: first?.dispatchISO ?? new Date().toISOString(),
                      slotStatus: (first?.batch.size ?? 0) > 0 ? "open" : "open",
                      orders: rows.length,
                      meals: rows.reduce((s, o) => s + o.headcount, 0),
                      itemCount: rows.reduce((s, o) => s + o.itemCount, 0),
                      dropPoints: [...new Set(rows.map((o) => o.dropPointName.split("—")[0].trim()))],
                      payout: 40 + rows.length * 9,
                      distanceKm: routeDistanceKm(routeFor(rows[0]?.restaurantIds[0] ?? "r1")),
                      otpHint: false,
                    };
                  })
                  .sort((a, b) => +new Date(a.dispatchISO) - +new Date(b.dispatchISO))
              : [];

          const payload = {
            orders: visible.slice(0, 60),
            pulse: publicPulse(all),
            ops: scope === "admin" ? opsSnapshot(all) : null,
            runs: available,
            partner: scope === "delivery" ? partner : undefined,
            user,
            scope,
            at: new Date().toISOString(),
          };
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          cleanup();
        } finally {
          ticking = false;
        }
      };
      const cleanup = () => {
        if (timer) clearInterval(timer);
        timer = null;
        closed = true;
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      void send();
      timer = setInterval(() => void send(), 1200);
      req.signal.addEventListener("abort", cleanup);
    },
    cancel() {
      closed = true;
      if (timer) clearInterval(timer);
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
