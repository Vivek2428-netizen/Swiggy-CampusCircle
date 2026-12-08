// ─────────────────────────────────────────────────────────────────────────────
// Hard limits.
//
// A campus circle is 3–8 people, not a 200-person chat. Every cap below is
// enforced on the server as well as in the UI, so a hand-crafted request cannot
// grow a cart, a circle or a queue without bound.
// ─────────────────────────────────────────────────────────────────────────────

export const LIMITS = {
  /** Distinct dishes one order may hold, so a kitchen run stays a run. */
  linesPerOrder: 12,
  /** Distinct dishes in one batch. */
  batchDishes: 40,
  /** Units of a single dish per order, unless the dish overrides it. */
  perItemQty: 6,
  /** Unfinished orders one account may have open at once. */
  inFlightOrders: 2,
  openOrdersPerUser: 2,
  /** Minimum seconds between two orders from the same account. */
  orderCooldownSec: 20,
  /** Sign-in / sign-up attempts per IP per 5 minutes. */
  authAttempts: 30,
  /** Forgot/reset attempts per IP per 15 minutes. */
  resetAttempts: 12,
  /** AI calls per IP per 5 minutes, so the Gemini key cannot be drained. */
  aiPer5Min: 30,
  /** Orders the single demo partner account may hold in one go. */
  partnerRuns: 3,
  /** Browser demo partner PIN length. */
  partnerPinLength: 6,
} as const;

export class LimitError extends Error {
  code: string;
  status: number;
  constructor(message: string, code = "limit", status = 429) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/**
 * Tiny fixed-window limiter. In-process only — it is here to stop double-taps
 * and scripted abuse in a prototype, not to replace an edge WAF.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1, retryAfterSec: 0 };
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return { ok: false, remaining: 0, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { ok: true, remaining: limit - bucket.count, retryAfterSec: 0 };
}

export function clientIp(req: Request) {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "local";
}

/** How many unchanged fields a client is allowed to echo back — never trust the rest. */
export function clampQty(qty: number, cap = LIMITS.perItemQty) {
  const n = Math.floor(Number(qty) || 1);
  return Math.max(1, Math.min(cap, n));
}
