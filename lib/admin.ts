// ─────────────────────────────────────────────────────────────────────────────
// Admin gate.
//
// Access is a password held in ADMIN_PASSWORD (never in the bundle). The session
// is a signed, expiring cookie — no database row needed, so it works with or
// without Postgres. The password is compared in constant time.
//
// ADMIN_PASSWORD is required: there is no fallback password in the source. If
// it is missing the console stays locked and says which key to set, because a
// shared default is how a "secure" admin panel becomes public.
// ─────────────────────────────────────────────────────────────────────────────
import crypto from "node:crypto";
import { cookies, headers } from "next/headers";

const COOKIE = "sc_admin";
const HOURS = 12;

function password() {
  return (process.env.ADMIN_PASSWORD ?? "").trim();
}

function secret() {
  return (
    process.env.SESSION_SECRET ||
    process.env.ADMIN_SESSION_SECRET ||
    process.env.ADMIN_PASSWORD ||
    "circles-dev-secret-set-SESSION_SECRET"
  );
}

async function secure() {
  try {
    const h = await headers();
    const proto = (h.get("x-forwarded-proto") ?? "").split(",")[0].trim();
    if (proto) return proto === "https";
    const origin = h.get("origin") ?? "";
    if (origin) return origin.startsWith("https://");
  } catch {
    /* outside a request */
  }
  return (process.env.APP_URL ?? "").startsWith("https://");
}

function sign(payload: string) {
  return crypto.createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function adminPasswordIsDefault() {
  return !password();
}

export function adminConfigured() {
  return Boolean(password());
}

export function checkPassword(input: string) {
  const b = Buffer.from(password());
  if (b.length === 0) return false;
  const a = Buffer.from(String(input ?? ""));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function makeAdminToken(now = Date.now()) {
  const exp = now + HOURS * 60 * 60 * 1000;
  const payload = `admin.${exp}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyAdminToken(token: string | undefined, now = Date.now()) {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [role, exp, sig] = parts;
  if (role !== "admin") return false;
  if (!Number(exp) || Number(exp) < now) return false;
  const expected = sign(`${role}.${exp}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function isAdmin() {
  const jar = await cookies();
  return verifyAdminToken(jar.get(COOKIE)?.value);
}

export async function setAdminCookie() {
  const jar = await cookies();
  jar.set(COOKIE, makeAdminToken(), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: await secure(),
    maxAge: HOURS * 60 * 60,
  });
}

export async function clearAdminCookie() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export const ADMIN_COOKIE = COOKIE;
