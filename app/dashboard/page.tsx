"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLive } from "@/lib/useLive";
import { StatusPill } from "@/components/ui";
import { inr, clock } from "@/lib/format";

interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  room: string;
  streakDays: number;
  totalSaved: number;
  ordersCount: number;
  createdAt: string;
}

export default function DashboardPage() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const { orders, pulse, connected } = useLive("mine", Boolean(user));

  useEffect(() => {
    fetch("/api/auth")
      .then((r) => r.json())
      .then((j) => setUser(j.user ?? null))
      .catch(() => setUser(null));
  }, []);

  async function logout() {
    await fetch("/api/auth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    window.location.href = "/";
  }

  if (user === undefined) {
    return <div className="mx-auto max-w-[1240px] px-6 py-24 text-[13px] text-[var(--color-soft)]">Opening your account…</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-lg px-4 py-24 text-center sm:px-6">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full gradient-brand text-[22px]">◎</span>
        <h1 className="mt-6 text-[28px] font-bold tracking-[-0.04em]">Your circle lives here.</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-[var(--color-soft)]">
          Sign in to keep your orders, your streak and your savings in one place. Or take the demo student for a spin —
          no signup.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/login" className="btn btn-primary">Sign in</Link>
          <Link href="/store" className="btn btn-ghost">Browse first</Link>
        </div>
      </div>
    );
  }

  const live = orders.filter((o) => o.stage !== "DELIVERED");
  const past = orders.filter((o) => o.stage === "DELIVERED");
  // The account total already includes its orders; take the larger of the two so
  // a refresh never double-counts savings.
  const totalSaved = Math.max(user.totalSaved, orders.reduce((s, o) => s + o.saved, 0));

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Account · {user.email}</p>
          <h1 className="mt-2 text-[32px] font-bold tracking-[-0.045em]">Hi, {user.name.split(" ")[0]}.</h1>
          <p className="mt-1.5 text-[13px] text-[var(--color-soft)]">
            Room {user.room} · joined {new Date(user.createdAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" })} ·{" "}
            {connected ? "live feed connected" : "feed paused"}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/store" className="btn btn-primary btn-sm">Order now</Link>
          <button onClick={logout} className="btn btn-ghost btn-sm">Sign out</button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { k: "Saved with Circles", v: inr(totalSaved), n: "vs ordering alone", tone: "text-[var(--color-mint)]" },
          { k: "Orders", v: Math.max(user.ordersCount, orders.length), n: "all time", tone: "" },
          { k: "Streak", v: `${user.streakDays} days`, n: "5 unlocks ₹4 off", tone: "text-[var(--color-brand2)]" },
          { k: "Live now", v: live.length, n: `${pulse?.batches ?? 0} batches moving`, tone: "text-[var(--color-violet)]" },
        ].map((s) => (
          <div key={s.k} className="panel p-4">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[var(--color-faint)]">{s.k}</p>
            <p className={`tabular mt-2 text-[24px] font-bold leading-none tracking-[-0.04em] ${s.tone}`}>{s.v}</p>
            <p className="mt-1.5 text-[10px] text-[var(--color-faint)]">{s.n}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="space-y-5">
          <div className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
              <p className="text-[12.5px] font-semibold">Your live orders</p>
              <span className="pill pill-mint !text-[9px]">{live.length} moving</span>
            </div>
            <div className="divide-y divide-white/6">
              {live.map((o) => (
                <Link key={o.id} href={`/track?id=${o.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-white/4">
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-semibold">{o.dropPointName.split("—")[0].trim()} · {o.headcount} students</p>
                    <p className="text-[10px] text-[var(--color-faint)]">{o.itemCount} dishes · placed {clock(o.createdAt)} · {inr(o.total)}</p>
                  </div>
                  <StatusPill stage={o.stage} />
                  <span className="tabular w-14 text-right text-[11px] font-semibold">{o.minutesLeft}m</span>
                </Link>
              ))}
              {live.length === 0 && (
                <div className="px-4 py-10 text-center">
                  <p className="text-[12px] text-[var(--color-soft)]">Nothing moving right now.</p>
                  <Link href="/store" className="btn btn-primary btn-sm mt-3">Start a circle order</Link>
                </div>
              )}
            </div>
          </div>

          <div className="panel overflow-hidden">
            <div className="border-b border-white/8 px-4 py-3">
              <p className="text-[12.5px] font-semibold">Order history</p>
            </div>
            <div className="divide-y divide-white/6">
              {past.slice(0, 8).map((o) => (
                <Link key={o.id} href={`/track?id=${o.id}`} className="flex items-center gap-3 px-4 py-2.5 text-[11px] transition hover:bg-white/4">
                  <span className="mono text-[9.5px] text-[var(--color-faint)]">{o.id.slice(0, 14)}</span>
                  <span className="min-w-0 flex-1 truncate text-[var(--color-soft)]">
                    {o.lines.slice(0, 2).map((l) => l.name).join(", ")}
                    {o.lines.length > 2 ? ` +${o.lines.length - 2}` : ""}
                  </span>
                  <span className="tabular">{inr(o.total)}</span>
                  <span className="hidden text-[9.5px] text-[var(--color-faint)] sm:inline">{clock(o.createdAt)}</span>
                </Link>
              ))}
              {past.length === 0 && <p className="px-4 py-8 text-center text-[11px] text-[var(--color-faint)]">Completed orders appear here.</p>}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="panel-hot p-5">
            <p className="text-[10.5px] uppercase tracking-[0.18em] text-[var(--color-brand2)]">This month</p>
            <p className="tabular mt-3 text-[38px] font-bold leading-none tracking-[-0.05em]">{inr(totalSaved)}</p>
            <p className="mt-1 text-[11.5px] text-[var(--color-soft)]">kept in your pocket by joining a batch</p>
            <div className="mt-4 space-y-1.5 text-[10.5px]">
              <div className="flex justify-between"><span className="text-[var(--color-soft)]">Solo fees avoided</span><span className="tabular">{inr(totalSaved)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--color-soft)]">Avg per order</span><span className="tabular">{inr(orders.length ? totalSaved / Math.max(1, orders.length) : 0)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--color-soft)]">Rider trips saved</span><span className="tabular">{orders.reduce((s, o) => s + Math.max(0, o.headcount - 1), 0)}</span></div>
            </div>
          </div>

          <div className="panel p-4">
            <p className="text-[11.5px] font-semibold">Quick actions</p>
            <div className="mt-3 grid gap-1.5">
              {[
                { href: "/track", t: "Track a run", d: "live rider, OTP, chat" },
                { href: "/mailbox", t: "See your receipts", d: "everything we emailed you" },
                { href: "/docs", t: "Help & limits", d: "windows, payments, pickup" },
              ].map((a) => (
                <Link key={a.href} href={a.href} className="flex items-center justify-between rounded-lg bg-white/4 px-3 py-2 transition hover:bg-white/8">
                  <div>
                    <p className="text-[11px] font-medium">{a.t}</p>
                    <p className="text-[9.5px] text-[var(--color-faint)]">{a.d}</p>
                  </div>
                  <span className="text-[var(--color-faint)]">→</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
