import { NextResponse } from "next/server";
import { runCopilot, copilotModes } from "@/lib/copilot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(copilotModes());
}

export async function POST(req: Request) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  const message = String(body?.message ?? "").slice(0, 500);
  if (!message.trim()) {
    return NextResponse.json({ error: "message required" }, { status: 400 });
  }
  const ctx = {
    members: Number(body?.context?.members ?? 1),
    itemTotal: Number(body?.context?.itemTotal ?? 0),
    uniqueItems: Number(body?.context?.uniqueItems ?? 0),
    mode: body?.context?.mode === "door" ? ("door" as const) : ("hub" as const),
    deliveryFee: Number(body?.context?.deliveryFee ?? 24),
    streak: Number(body?.context?.streak ?? 0),
    cartNames: Array.isArray(body?.context?.cartNames)
      ? body.context.cartNames.map(String).slice(0, 60)
      : [],
  };

  try {
    const out = await runCopilot(message, ctx);
    return NextResponse.json(out);
  } catch (err) {
    return NextResponse.json(
      {
        error: "copilot_failed",
        detail: err instanceof Error ? err.message : "unknown",
      },
      { status: 500 }
    );
  }
}
