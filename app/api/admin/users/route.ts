import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { isAdmin } from "@/lib/admin";
import { hashPassword, signup } from "@/lib/auth";
import { dbReady, readDB, writeDBAsync } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "admin auth required" }, { status: 401 });
  await dbReady();
  const db = readDB();
  return NextResponse.json({
    users: db.users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      room: u.room,
      createdAt: u.createdAt,
      streakDays: u.streakDays,
      totalSaved: u.totalSaved,
      orders: db.orders.filter((o) => o.userId === u.id).length,
    })),
  });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "admin auth required" }, { status: 401 });
  await dbReady();
  const body = await req.json().catch(() => ({}));
  const result = await signup({
    name: String(body?.name ?? ""),
    email: String(body?.email ?? ""),
    phone: String(body?.phone ?? ""),
    password: String(body?.password ?? ""),
  });
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ user: result.user });
}

export async function PATCH(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "admin auth required" }, { status: 401 });
  await dbReady();
  const body = await req.json().catch(() => ({}));
  const id = String(body?.id ?? "");
  const password = String(body?.password ?? "");
  if (!id || password.length < 6) {
    return NextResponse.json({ error: "id and a 6+ character password are required." }, { status: 400 });
  }
  let ok = false;
  await writeDBAsync((d) => {
    const u = d.users.find((x) => x.id === id);
    if (!u) return;
    u.salt = crypto.randomBytes(8).toString("hex");
    u.hash = hashPassword(password, u.salt);
    ok = true;
  });
  if (!ok) return NextResponse.json({ error: "User not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "admin auth required" }, { status: 401 });
  await dbReady();
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await writeDBAsync((d) => {
    d.users = d.users.filter((u) => u.id !== id);
    d.sessions = d.sessions.filter((s) => s.userId !== id);
  });
  return NextResponse.json({ ok: true });
}
