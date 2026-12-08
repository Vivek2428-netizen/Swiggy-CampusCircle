import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { audit, dbReady, readDB, writeDBAsync } from "./db";
import type { StoredUser } from "./types";

const COOKIE = "sc_session";
const WEEK = 30 * 24 * 60 * 60 * 1000;
const RESET_TTL = 30 * 60 * 1000;

/**
 * A `Secure` cookie is silently dropped by the browser over plain HTTP, which
 * is exactly how a "signed in, then logged out" bug looks. Decide from the
 * actual request scheme instead of NODE_ENV.
 */
export async function cookieSecure() {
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

/** The public origin used in emailed reset links. Never guessed from a header. */
export function appOrigin() {
  return (process.env.APP_URL ?? "http://localhost:3000").trim().replace(/\/+$/, "");
}

export function hashPassword(password: string, salt: string) {
  return crypto.scryptSync(password, salt, 32).toString("hex");
}

export function verifyPassword(user: Pick<StoredUser, "salt" | "hash">, password: string) {
  if (!user?.salt || !user?.hash) return false;
  const candidate = hashPassword(password, user.salt);
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(user.hash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Stored separately so a reset can never be replayed; only the hash is kept. */
function resetTokenHash(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function publicUser(u: StoredUser) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    room: u.room,
    streakDays: u.streakDays,
    totalSaved: u.totalSaved,
    ordersCount: u.ordersCount,
    createdAt: u.createdAt,
  };
}

export type SessionUser = ReturnType<typeof publicUser>;

export async function ensureDemoUser() {
  const db = readDB();
  if (db.users.some((u) => u.email === "arjun@campus.edu")) return;
  const salt = crypto.randomBytes(8).toString("hex");
  await writeDBAsync((d) => {
    if (d.users.some((u) => u.email === "arjun@campus.edu")) return;
    d.users.push({
      id: "u_demo_arjun",
      name: "Arjun R.",
      email: "arjun@campus.edu",
      phone: "98765 43210",
      room: "C-312",
      salt,
      hash: hashPassword("circles123", salt),
      createdAt: new Date().toISOString(),
      streakDays: 6,
      totalSaved: 0,
      ordersCount: 0,
    });
  });
}

export async function signup(input: {
  name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<{ user: SessionUser } | { error: string }> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim();
  const password = input.password;
  if (name.length < 2) return { error: "Please enter your name." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "That email does not look right." };
  if (password.length < 6) return { error: "Password needs at least 6 characters." };
  if (password.length > 200) return { error: "That password is too long." };

  const db = readDB();
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    return { error: "That email is already registered. Sign in instead, or reset the password." };
  }

  const salt = crypto.randomBytes(8).toString("hex");
  const user: StoredUser = {
    id: `u_${crypto.randomBytes(4).toString("hex")}`,
    name,
    email,
    phone: phone || "—",
    room: `C-${310 + Math.floor(Math.random() * 30)}`,
    salt,
    hash: hashPassword(password, salt),
    createdAt: new Date().toISOString(),
    streakDays: 0,
    totalSaved: 0,
    ordersCount: 0,
  };
  await writeDBAsync((d) => {
    if (d.users.some((u) => u.email.toLowerCase() === email)) return;
    d.users.push(user);
  });

  // Prove the committed row can actually authenticate before we hand out a
  // session — this is the check that catches a "password always wrong" store.
  const check = authenticate(email, password);
  if ("error" in check) {
    return {
      error:
        "The account was created but the password could not be verified. Check the database connection (DATABASE_URL) and try signing in.",
    };
  }
  return { user: check.user };
}

export function authenticate(emailRaw: string, password: string): { user: SessionUser } | { error: string } {
  const email = emailRaw.trim().toLowerCase();
  const db = readDB();
  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user) return { error: "No account with that email. Create one in a second." };
  if (!verifyPassword(user, password)) return { error: "Wrong password. Use “Forgot password?” to set a new one by email." };
  return { user: publicUser(user) };
}

/**
 * Creates the session row and waits until it is durable. If this resolves, the
 * cookie the caller is about to set will actually authenticate on the next
 * request — including from another browser or after a redeploy.
 */
export async function createSession(userId: string) {
  const token = crypto.randomBytes(24).toString("hex");
  const exp = Date.now() + WEEK;
  await writeDBAsync((d) => {
    d.sessions = d.sessions.filter((s) => s.exp > Date.now());
    d.sessions.push({ token, userId, exp });
    if (d.sessions.length > 500) d.sessions = d.sessions.slice(-500);
  });
  return { token, exp };
}

export async function setSessionCookie(token: string, exp: number) {
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: await cookieSecure(),
    expires: new Date(exp),
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  await dbReady();
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const db = readDB();
  const session = db.sessions.find((s) => s.token === token && s.exp > Date.now());
  if (!session) return null;
  const user = db.users.find((u) => u.id === session.userId);
  return user ? publicUser(user) : null;
}

export async function logoutToken(token: string | undefined) {
  if (!token) return;
  await writeDBAsync((d) => {
    d.sessions = d.sessions.filter((s) => s.token !== token);
  });
}

export async function currentToken() {
  const jar = await cookies();
  return jar.get(COOKIE)?.value;
}

// ─── Password reset by email link ───────────────────────────────────────────
/**
 * Issues a one-time, 30-minute reset link token. The raw token only ever leaves
 * this function inside the email link; the database stores its SHA-256 hash.
 * Returns `no-account` for an unknown address so the caller can keep the public
 * response neutral and never leak which emails exist.
 */
export async function issuePasswordReset(emailRaw: string) {
  const email = emailRaw.trim().toLowerCase();
  const db = readDB();
  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user) return { ok: false as const, reason: "no-account" as const };

  const raw = crypto.randomBytes(32).toString("hex");
  const token = resetTokenHash(raw);
  const exp = Date.now() + RESET_TTL;
  await writeDBAsync((d) => {
    d.resets = d.resets.filter((r) => r.exp > Date.now() && r.userId !== user.id);
    d.resets.push({ token, userId: user.id, exp });
    if (d.resets.length > 200) d.resets = d.resets.slice(-200);
  });
  return {
    ok: true as const,
    token: raw,
    link: `${appOrigin()}/reset-password?token=${raw}`,
    expiresAt: new Date(exp).toISOString(),
    user: publicUser(user),
  };
}

export async function checkResetToken(raw: string) {
  const token = resetTokenHash(String(raw ?? "").trim());
  const db = readDB();
  const row = db.resets.find((r) => r.token === token && r.exp > Date.now() && !r.usedAt);
  if (!row) return { valid: false as const };
  const user = db.users.find((u) => u.id === row.userId);
  if (!user) return { valid: false as const };
  return {
    valid: true as const,
    email: user.email.replace(/^(.).*(@.*)$/, "$1•••$2"),
    name: user.name,
    expiresAt: new Date(row.exp).toISOString(),
  };
}

/**
 * Consumes a reset token: sets the new password, invalidates every other
 * session for that account (so a stolen session cannot outlive a reset) and
 * clears the grant. The caller then signs the user in.
 */
export async function resetWithToken(raw: string, password: string) {
  const token = resetTokenHash(String(raw ?? "").trim());
  if (password.length < 6) return { error: "Password needs at least 6 characters." as const };
  const db = readDB();
  const row = db.resets.find((r) => r.token === token && r.exp > Date.now() && !r.usedAt);
  if (!row) return { error: "This reset link is invalid or has expired. Request a new one." as const };
  const existing = db.users.find((u) => u.id === row.userId);
  if (!existing) return { error: "This account no longer exists." as const };

  const salt = crypto.randomBytes(8).toString("hex");
  const hash = hashPassword(password, salt);
  let ok = false;
  await writeDBAsync((d) => {
    const user = d.users.find((u) => u.id === row.userId);
    if (!user) return;
    user.salt = salt;
    user.hash = hash;
    d.resets = d.resets.filter((r) => r.userId !== user.id);
    d.sessions = d.sessions.filter((s) => s.userId !== user.id);
    ok = true;
  });
  if (!ok) return { error: "This account no longer exists." as const };

  const check = authenticate(existing.email, password);
  if ("error" in check) return { error: "The new password could not be verified. Try again." as const };
  audit(existing.email, "password-reset", "completed from an emailed link");
  return { user: check.user };
}

export { publicUser };
