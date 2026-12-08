import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { dbReady, readDB, writeDBAsync } from "@/lib/db";
import { getSessionPartner } from "@/lib/delivery";
import { isAdmin } from "@/lib/admin";
import type { ChatMessage } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function resolveThread(orderId: string, token: string | null) {
  const db = readDB();
  const order = db.orders.find((o) => o.id === orderId);
  if (!order) return { error: "Order not found.", status: 404 as const };
  const user = await getSessionUser();
  const partner = await getSessionPartner();
  const admin = await isAdmin();
  const isOwner = Boolean(user && order.userId === user.id) || Boolean(token && token === order.accessToken);
  const isPartner = Boolean(partner && order.partnerId === partner.id);
  if (!admin && !isOwner && !isPartner) {
    return { error: "This conversation belongs to the student and their rider.", status: 403 as const };
  }
  return { order, user, partner, admin, isOwner, isPartner };
}

export async function GET(req: Request) {
  await dbReady();
  const url = new URL(req.url);
  const orderId = url.searchParams.get("orderId") ?? "";
  const token = url.searchParams.get("token");
  if (!orderId) return NextResponse.json({ error: "orderId is required." }, { status: 400 });
  const thread = await resolveThread(orderId, token);
  if ("error" in thread) return NextResponse.json({ error: thread.error }, { status: thread.status });
  const messages = readDB().messages.filter((m) => m.orderId === orderId);
  return NextResponse.json({ messages, at: new Date().toISOString() });
}

export async function POST(req: Request) {
  await dbReady();
  const body = (await req.json().catch(() => null)) as { orderId?: string; token?: string; text?: string } | null;
  const orderId = String(body?.orderId ?? "");
  const text = String(body?.text ?? "").trim().slice(0, 240);
  if (!orderId || !text) return NextResponse.json({ error: "Order and message are required." }, { status: 400 });

  const thread = await resolveThread(orderId, body?.token ?? null);
  if ("error" in thread) return NextResponse.json({ error: thread.error }, { status: thread.status });

  const from: ChatMessage["from"] = thread.isPartner && !thread.isOwner ? "rider" : "customer";
  const message: ChatMessage = {
    id: `msg_${crypto.randomBytes(6).toString("hex")}`,
    orderId,
    from,
    name: from === "rider" ? thread.order.partnerName ?? "Rider" : thread.order.userName,
    text,
    at: new Date().toISOString(),
  };
  await writeDBAsync((d) => {
    d.messages.push(message);
    d.messages = d.messages.slice(-2000);
  });
  return NextResponse.json({ message });
}
