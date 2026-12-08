import type { PublicOrder, StoredOrder } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// Privacy by default.
//
// A campus feed must never become a directory of who ordered what. Four views:
//   • owner    — the account that placed it (or the private order token)
//   • partner  — the rider who claimed that run, and only that run
//   • admin    — the password-gated operations console
//   • public   — aggregate counts only; no names, order ids, emails or codes
// ─────────────────────────────────────────────────────────────────────────────

export type Viewer = {
  kind: "owner" | "admin" | "public" | "partner";
  userId?: string;
  partnerId?: string;
};

export function canSeeOrder(order: StoredOrder, viewer: Viewer, token?: string | null) {
  if (viewer.kind === "admin") return true;
  if (token && order.accessToken && safeEqual(token, order.accessToken)) return true;
  if (viewer.kind === "partner" && viewer.partnerId && order.partnerId === viewer.partnerId) return true;
  if (viewer.kind === "owner" && viewer.userId && order.userId === viewer.userId) return true;
  return false;
}

/** Constant-time-ish compare for short opaque tokens. */
export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** What another student is allowed to know about a run: nothing identifying. */
export function redactOrder(order: PublicOrder): PublicOrder {
  return {
    ...order,
    userName: "A student",
    email: "hidden",
    userId: "hidden",
    accessToken: undefined,
    handoverOtp: "0000",
    emailStatus: { ok: order.emailStatus.ok, simulated: order.emailStatus.simulated, to: "hidden" },
    lines: order.lines.map((l) => ({ ...l })),
    note: undefined,
  };
}

/**
 * Aggregate-only campus pulse. Deliberately excludes GMV and per-student
 * savings: those are business metrics and live behind /admin.
 */
export function publicPulse(orders: PublicOrder[]) {
  const active = orders.filter((o) => o.stage !== "DELIVERED");
  const done = orders.filter((o) => o.stage === "DELIVERED");
  const riders = new Set(active.map((o) => o.partnerId).filter(Boolean));
  return {
    active: active.length,
    ready: done.length,
    batches: new Set(active.map((o) => o.slotId)).size,
    riders: riders.size,
    meals: active.reduce((s, o) => s + o.headcount, 0),
    // Rounded to 5 so it describes the campus, not a person.
    saved: Math.round(orders.reduce((s, o) => s + o.saved, 0) / 5) * 5,
  };
}
