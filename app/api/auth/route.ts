import { NextResponse } from "next/server";
import {
  authenticate,
  checkResetToken,
  clearSessionCookie,
  createSession,
  currentToken,
  ensureDemoUser,
  issuePasswordReset,
  logoutToken,
  resetWithToken,
  setSessionCookie,
  signup,
} from "@/lib/auth";
import { audit, dbReady } from "@/lib/db";
import { emailConfigured, sendEmail } from "@/lib/email";
import { LIMITS, clientIp, rateLimit } from "@/lib/limits";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// One place for every account action: sign up, sign in, demo, sign out,
// forgot-password and reset-password. Sessions are written durably before the
// cookie is set, so a reload — or another browser — never bounces a student.
export async function POST(req: Request) {
  await dbReady();
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "invalid json" }, { status: 400 });

  await ensureDemoUser();

  const action = String(body.action ?? "login");

  if (action === "logout") {
    await logoutToken(await currentToken());
    await clearSessionCookie();
    return NextResponse.json({ ok: true });
  }

  // Password recovery has its own bucket: a student who mistyped a password a
  // few times, then asked for a reset, must never be locked out of the reset.
  const resetFlow = action === "forgot" || action === "reset";
  const gate = resetFlow
    ? rateLimit(`recover:${clientIp(req)}`, LIMITS.resetAttempts, 15 * 60_000)
    : rateLimit(`auth:${clientIp(req)}`, LIMITS.authAttempts, 5 * 60_000);
  if (!gate.ok) {
    return NextResponse.json(
      { error: `Too many attempts. Try again in ${gate.retryAfterSec}s.` },
      { status: 429, headers: { "retry-after": String(gate.retryAfterSec) } }
    );
  }

  if (action === "demo") {
    const result = authenticate("arjun@campus.edu", "circles123");
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: 500 });
    const { token, exp } = await createSession(result.user.id);
    await setSessionCookie(token, exp);
    audit(result.user.email, "sign-in", "demo account");
    return NextResponse.json({ user: result.user });
  }

  if (action === "signup") {
    const result = await signup({
      name: String(body.name ?? ""),
      email: String(body.email ?? ""),
      phone: String(body.phone ?? ""),
      password: String(body.password ?? ""),
    });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
    const { token, exp } = await createSession(result.user.id);
    await setSessionCookie(token, exp);
    audit(result.user.email, "sign-up", `new account · ${result.user.id}`);

    const cutoff = new Date(Date.now() + 60 * 60_000).toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    });
    const welcome = await sendEmail("welcome", result.user.email, {
      name: result.user.name,
      joinCode: result.user.id.slice(-4).toUpperCase(),
      cutoff,
      campus: result.user.room ? `Block ${result.user.room.split("-")[0]}` : "campus",
      soloFee: 59,
    });

    return NextResponse.json({ user: result.user, welcomeEmail: welcome });
  }

  // ── Forgot password: email a one-time link ────────────────────────────────
  if (action === "forgot") {
    if (!emailConfigured()) {
      return NextResponse.json(
        {
          error:
            "Email is not configured, so a reset link cannot be sent. Set EMAIL_USER and EMAIL_PASS (Gmail app password) and restart. /setup lists the exact steps.",
          code: "email",
        },
        { status: 503 }
      );
    }
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return NextResponse.json({ error: "Enter the email you signed up with." }, { status: 400 });
    }
    const issued = await issuePasswordReset(email);
    // Neutral response either way: never reveal whether an address has an account.
    const neutral = {
      ok: true,
      message: "If that email has a CampusCircle account, a reset link is on its way. It works once and expires in 30 minutes.",
    };
    if (!issued.ok) {
      audit(email, "password-reset", "requested for an unknown email");
      return NextResponse.json(neutral);
    }
    const sent = await sendEmail("reset", issued.user.email, {
      name: issued.user.name,
      email: issued.user.email,
      link: issued.link,
      expiresMins: 30,
    });
    audit(issued.user.email, "password-reset", sent.ok ? "link emailed" : `link failed: ${sent.error ?? "unknown"}`);
    if (!sent.ok) {
      return NextResponse.json(
        {
          error: `The reset email could not be sent: ${sent.error ?? "SMTP error"}. Check EMAIL_USER / EMAIL_PASS on /setup.`,
          code: "email",
        },
        { status: 502 }
      );
    }
    return NextResponse.json(neutral);
  }

  // ── Reset password: consume the emailed token ─────────────────────────────
  if (action === "reset") {
    const token = String(body.token ?? "");
    const password = String(body.password ?? "");
    const result = await resetWithToken(token, password);
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });

    const session = await createSession(result.user.id);
    await setSessionCookie(session.token, session.exp);
    await sendEmail("resetdone", result.user.email, {
      email: result.user.email,
      name: result.user.name,
    });
    return NextResponse.json({ user: result.user, signedIn: true });
  }

  const result = authenticate(String(body.email ?? ""), String(body.password ?? ""));
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 401 });
  const { token, exp } = await createSession(result.user.id);
  await setSessionCookie(token, exp);
  audit(result.user.email, "sign-in", "password");
  return NextResponse.json({ user: result.user });
}

export async function GET(req: Request) {
  await dbReady();
  await ensureDemoUser();
  const { getSessionUser } = await import("@/lib/auth");
  const token = new URL(req.url).searchParams.get("reset");
  if (token) {
    const state = await checkResetToken(token);
    return NextResponse.json({ reset: state }, { headers: { "cache-control": "no-store" } });
  }
  const user = await getSessionUser();
  return NextResponse.json(
    { user, backend: process.env.DATABASE_URL ? "postgres" : "local" },
    { headers: { "cache-control": "no-store" } }
  );
}
