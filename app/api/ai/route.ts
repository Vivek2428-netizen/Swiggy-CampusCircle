import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { aiConfigured, aiInfo, buildContext, gemini, PORTAL_PROMPTS, type AiPortal } from "@/lib/ai";
import { getSessionUser } from "@/lib/auth";
import { audit, dbReady } from "@/lib/db";
import { getSessionPartner } from "@/lib/delivery";
import { LIMITS, clientIp, rateLimit } from "@/lib/limits";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PORTALS: AiPortal[] = ["customer", "delivery", "admin"];

/**
 * One AI endpoint for the three apps. The portal decides the system prompt and
 * which identity may use it, so the rider assistant can never read admin data.
 */
export async function POST(req: Request) {
  await dbReady();
  const body = (await req.json().catch(() => null)) as
    | { portal?: string; message?: string; context?: unknown }
    | null;
  if (!body) return NextResponse.json({ error: "invalid json" }, { status: 400 });

  const portal = (PORTALS.includes(body.portal as AiPortal) ? body.portal : "customer") as AiPortal;
  const message = String(body.message ?? "").trim().slice(0, 800);
  if (message.length < 2) return NextResponse.json({ error: "Ask a question first." }, { status: 400 });

  const gate = rateLimit(`ai:${portal}:${clientIp(req)}`, LIMITS.aiPer5Min ?? 20, 5 * 60_000);
  if (!gate.ok) {
    return NextResponse.json(
      { error: `Too many AI requests. Try again in ${gate.retryAfterSec}s.` },
      { status: 429, headers: { "retry-after": String(gate.retryAfterSec) } }
    );
  }

  const user = await getSessionUser();
  const partner = await getSessionPartner();
  const admin = await isAdmin();

  if (portal === "admin" && !admin) {
    return NextResponse.json({ error: "Admin sign-in required for the operations analyst." }, { status: 401 });
  }
  if (portal === "delivery" && !partner) {
    return NextResponse.json({ error: "Partner sign-in required for the rider assistant." }, { status: 401 });
  }
  if (portal === "customer" && !user) {
    return NextResponse.json({ error: "Sign in to use your copilot." }, { status: 401 });
  }

  if (!aiConfigured()) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY is not set, so the assistant is off. Add it in the environment and restart — /admin → Setup shows exactly how.",
        configured: false,
        portal,
      },
      { status: 503 }
    );
  }

  const context = {
    ...(typeof body.context === "object" && body.context ? (body.context as Record<string, unknown>) : {}),
    viewer: portal === "admin" ? "admin" : portal === "delivery" ? partner?.name : user?.name,
    campus: "Chennai · campus batch run",
    nowIST: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
  };

  const result = await gemini({
    system: PORTAL_PROMPTS[portal],
    prompt: `${buildContext(portal, context)}\n${message}`,
    maxTokens: 480,
  });

  audit(
    portal === "admin" ? "admin" : portal === "delivery" ? partner?.name ?? "partner" : user?.name ?? "student",
    "ai",
    `${portal}: ${message.slice(0, 120)}${result.ok ? "" : ` · failed: ${result.error ?? ""}`}`
  );

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error ?? "Gemini did not answer.", configured: true, portal, model: result.model },
      { status: 502 }
    );
  }

  return NextResponse.json(
    {
      reply: result.text,
      portal,
      configured: true,
      model: result.model,
      latencyMs: result.latencyMs,
      at: new Date().toISOString(),
    },
    { headers: { "cache-control": "no-store" } }
  );
}

export async function GET() {
  return NextResponse.json({ ...aiInfo(), at: new Date().toISOString() }, { headers: { "cache-control": "no-store" } });
}
