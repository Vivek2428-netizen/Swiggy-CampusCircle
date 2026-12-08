"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useLive } from "@/lib/useLive";
import { useCircle } from "@/lib/store";
import { RESTAURANTS, DROP_POINTS } from "@/lib/data";
import { Progress, StatusPill } from "@/components/ui";
import { DishCard } from "@/components/DishCard";
import { DishSheet } from "@/components/DishSheet";
import { inr, clock } from "@/lib/format";
import type { MenuItem } from "@/lib/types";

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

const TABS = ["Orders", "Saved dishes", "Addresses", "Payments", "Settings"] as const;

const ADDRESSES = [
  { id: "a1", label: "Hostel Block C · Room 312", detail: "A.V.V. Chennai, Chromepet · default drop", tag: "Campus", def: true },
  { id: "a2", label: "Gate 2 · Nandhini Stores counter", detail: "Partner counter · 3 min walk from Block C", tag: "Drop point", def: false },
  { id: "a3", label: "Home · 14, Bharathi Street", detail: "Tambaram, Chennai 600045 · weekend orders", tag: "Home", def: false },
];

const PAYMENTS = [
  { id: "p1", label: "Google Pay", detail: "arjun@okhdfc", tag: "UPI", def: true },
  { id: "p2", label: "PhonePe", detail: "arjun@ybl", tag: "UPI", def: false },
  { id: "p3", label: "Campus card", detail: "•••• 4412", tag: "Card", def: false },
];

export default function AccountPage() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Orders");
  const [defaultAddress, setDefaultAddress] = useState("a1");
  const [defaultPay, setDefaultPay] = useState("p1");
  const [notify, setNotify] = useState({ orders: true, digest: true, offers: false });
  const [sheet, setSheet] = useState<{ restaurantId: string; item: MenuItem } | null>(null);
  const { favourites } = useCircle();
  const { orders, connected } = useLive("mine", Boolean(user));

  useEffect(() => {
    fetch("/api/auth")
      .then((r) => r.json())
      .then((j) => setUser(j.user ?? null))
      .catch(() => setUser(null));
  }, []);

  const savedDishes = useMemo(
    () =>
      favourites
        .map((k) => {
          const [rid, iid] = k.split(":");
          const r = RESTAURANTS.find((x) => x.id === rid);
          const item = r?.menu.find((m) => m.id === iid);
          return r && item ? { restaurantId: rid, restaurantName: r.name, item } : null;
        })
        .filter(Boolean) as { restaurantId: string; restaurantName: string; item: MenuItem }[],
    [favourites]
  );

  if (user === undefined) {
    return <div className="mx-auto max-w-[1240px] px-6 py-24 text-[13px] text-[var(--color-soft)]">Opening your dashboard…</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-lg px-4 py-24 text-center sm:px-6">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full gradient-brand text-[22px]">◎</span>
        <h1 className="mt-6 text-[28px] font-bold tracking-[-0.04em]">Your food life, in one place.</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-[var(--color-soft)]">
          Orders, saved dishes and the runs you have taken. Sign in, or explore the demo student account.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/login" className="btn btn-primary">
            Sign in
          </Link>
          <Link href="/store" className="btn btn-ghost">
            Browse first
          </Link>
        </div>
      </div>
    );
  }

  const live = orders.filter((o) => o.stage !== "DELIVERED");
  const past = orders.filter((o) => o.stage === "DELIVERED");
  const savedTotal = orders.reduce((s, o) => s + o.saved, 0) + user.totalSaved;
  const spend = orders.reduce((s, o) => s + o.total, 0);

  async function logout() {
    await fetch("/api/auth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    window.location.href = "/";
  }

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pb-24 pt-6 sm:px-6">
      {/* header */}
      <div className="panel relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute inset-0 grid-bg opacity-40" />
        <div className="relative flex flex-wrap items-center gap-4">
          <span className="grid h-14 w-14 place-items-center rounded-2xl gradient-brand text-[18px] font-bold text-black">
            {user.name
              .split(" ")
              .map((n) => n[0])
              .join("")
              .slice(0, 2)}
          </span>
          <div className="min-w-0">
            <p className="eyebrow">Student dashboard</p>
            <h1 className="mt-0.5 text-[24px] font-bold tracking-[-0.04em]">{user.name}</h1>
            <p className="text-[11px] text-[var(--color-soft)]">
              {user.email} · {user.room || "Block C"} · joined {new Date(user.createdAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className={`pill ${connected ? "pill-mint" : ""}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-[var(--color-mint)]" : "bg-white/30"}`} />
              {connected ? "live" : "offline"}
            </span>
            <Link href="/store" className="btn btn-primary btn-sm">
              Order food
            </Link>
            <button onClick={logout} className="btn btn-ghost btn-sm">
              Sign out
            </button>
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { k: "Orders placed", v: orders.length + user.ordersCount, note: "all time" },
            { k: "Saved vs solo", v: inr(savedTotal), note: "fees + batching" },
            { k: "Ordering streak", v: `${user.streakDays} days`, note: "consecutive campus runs" },
            { k: "Average spend", v: inr(orders.length ? spend / orders.length : 0), note: "per kitchen run" },
          ].map((s) => (
            <div key={s.k} className="rounded-xl border border-white/8 bg-black/20 p-3">
              <p className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--color-faint)]">{s.k}</p>
              <p className="tabular mt-1 text-[17px] font-bold tracking-[-0.03em]">{s.v}</p>
              <p className="text-[9.5px] text-[var(--color-faint)]">{s.note}</p>
            </div>
          ))}
        </div>
      </div>

      {/* tabs */}
      <div className="no-scrollbar mt-5 flex gap-1 overflow-x-auto border-b border-white/8 pb-px">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`shrink-0 border-b-2 px-3.5 py-2 text-[12px] font-medium transition ${
              tab === t ? "border-[var(--color-brand)] text-white" : "border-transparent text-[var(--color-soft)] hover:text-white"
            }`}
          >
            {t}
            {t === "Saved dishes" && savedDishes.length > 0 && <span className="ml-1 text-[9.5px] text-[var(--color-brand2)]">{savedDishes.length}</span>}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {tab === "Orders" && (
          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <div className="space-y-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--color-faint)]">Live now</p>
              {live.length === 0 && (
                <div className="panel p-6 text-center">
                  <p className="text-[12.5px] text-[var(--color-soft)]">No order in flight.</p>
                  <Link href="/store" className="btn btn-primary btn-sm mt-3">
                    Start a kitchen run
                  </Link>
                </div>
              )}
              {live.map((o) => (
                <Link key={o.id} href={`/track?id=${o.id}`} className="panel block p-4 transition hover:border-white/20">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill stage={o.stage} />
                    <span className="mono text-[10px] text-[var(--color-faint)]">{o.code}</span>
                    <span className="ml-auto text-[10.5px] text-[var(--color-soft)]">arrives {clock(o.etaISO)}</span>
                  </div>
                  <p className="mt-2 text-[12.5px] font-semibold">
                    {o.lines.map((l) => l.name).slice(0, 2).join(", ")}
                    {o.lines.length > 2 ? ` +${o.lines.length - 2} more` : ""}
                  </p>
                  <div className="mt-2">
                    <Progress value={o.progress} max={1} tone="brand" height={5} />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[10.5px] text-[var(--color-faint)]">
                    <span>
                      {o.headcount} people · {o.itemCount} dishes · {o.dropPointName.split("—")[0]}
                    </span>
                    <span className="tabular font-semibold text-white">{inr(o.total)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-[9.5px]">
                    <span className={o.partnerName ? "text-[var(--color-mint)]" : "text-[var(--color-amber)]"}>
                      {o.partnerName ? `🛵 Rider ${o.partnerName}${o.rider?.phone ? ` · ${o.rider.phone}` : ""}` : "Waiting for a rider to claim this run"}
                    </span>
                    <span className={o.payment.status === "paid" ? "text-[var(--color-mint)]" : "text-[var(--color-amber)]"}>
                      {o.payment.status === "paid" ? "payment verified" : o.payment.status === "cod" ? "cash on delivery" : "UTR pending"}
                    </span>
                  </div>
                </Link>
              ))}

              <p className="pt-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--color-faint)]">Past orders</p>
              {past.length === 0 && <p className="text-[11.5px] text-[var(--color-faint)]">Your completed runs will appear here.</p>}
              {past.map((o) => (
                <Link key={o.id} href={`/track?id=${o.id}`} className="flex items-center gap-3 rounded-xl border border-white/8 bg-white/2 p-3 hover:border-white/18">
                  <div className="grid h-9 w-9 place-items-center rounded-lg bg-white/6 text-[14px]">✓</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-medium">{o.restaurantIds.length} kitchens · {o.itemCount} dishes · {o.headcount} people</p>
                    <p className="text-[9.5px] text-[var(--color-faint)]">
                      {new Date(o.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · {o.code}
                    </p>
                  </div>
                  <span className="tabular text-[11.5px] font-semibold">{inr(o.total)}</span>
                </Link>
              ))}
            </div>

            <div className="space-y-3">
              <div className="panel p-4">
                <p className="text-[11px] font-semibold">Your ordering</p>
                <p className="mt-0.5 text-[10px] text-[var(--color-faint)]">A.V.V. Chennai · Block C</p>
                <p className="mt-3 text-[10.5px] leading-relaxed text-[var(--color-soft)]">
                  {orders.length} runs in this browser · {user.streakDays}-day streak · every order paid once, directly.
                </p>
                <Link href="/track" className="btn btn-ghost btn-sm mt-3 w-full">
                  Open live tracking
                </Link>
              </div>

              <div className="panel p-4">
                <p className="text-[11px] font-semibold">Spend this month</p>
                <div className="mt-3 flex items-end gap-1.5">
                  {[3, 5, 2, 6, 4, 7, 5].map((h, i) => (
                    <div key={i} className="flex-1 rounded-t bg-gradient-to-t from-[var(--color-brand)]/35 to-[var(--color-brand)]" style={{ height: `${h * 12}px` }} />
                  ))}
                </div>
                <div className="mt-1 flex justify-between text-[8.5px] text-[var(--color-faint)]">
                  {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                    <span key={i}>{d}</span>
                  ))}
                </div>
                <p className="mt-2 text-[10.5px] text-[var(--color-soft)]">
                  <b className="text-white">{inr(spend)}</b> across {Math.max(1, orders.length)} runs
                </p>
              </div>

              <div className="panel p-4">
                <p className="text-[11px] font-semibold">Quick actions</p>
                <div className="mt-2 grid gap-1.5">
                  <Link href="/store" className="rounded-lg border border-white/8 px-3 py-2 text-[11px] hover:border-white/20">
                    Reorder the usual →
                  </Link>
                  <Link href="/circle" className="rounded-lg border border-white/8 px-3 py-2 text-[11px] hover:border-white/20">
                    Invite the floor →
                  </Link>
                  <Link href="/mailbox" className="rounded-lg border border-white/8 px-3 py-2 text-[11px] hover:border-white/20">
                    Email receipts →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "Saved dishes" && (
          <div>
            {savedDishes.length === 0 ? (
              <div className="panel p-10 text-center">
                <p className="text-[13px] font-semibold">Nothing saved yet.</p>
                <p className="mt-1 text-[11.5px] text-[var(--color-soft)]">Tap the ♡ on any dish to keep it here for the next run.</p>
                <Link href="/store" className="btn btn-primary btn-sm mt-4">
                  Find something good
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {savedDishes.map((d) => (
                  <DishCard
                    key={`${d.restaurantId}-${d.item.id}`}
                    item={d.item}
                    restaurantId={d.restaurantId}
                    restaurantName={d.restaurantName}
                    layout="grid"
                    onOpen={() => setSheet({ restaurantId: d.restaurantId, item: d.item })}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "Addresses" && (
          <div className="grid gap-3 sm:grid-cols-2">
            {ADDRESSES.map((a) => (
              <button
                key={a.id}
                onClick={() => setDefaultAddress(a.id)}
                className={`panel p-4 text-left transition ${defaultAddress === a.id ? "border-[var(--color-brand)]/50" : ""}`}
              >
                <div className="flex items-center gap-2">
                  <span className="pill !py-0 !text-[9px]">{a.tag}</span>
                  {defaultAddress === a.id && <span className="pill pill-brand !py-0 !text-[9px]">default</span>}
                </div>
                <p className="mt-2 text-[12.5px] font-semibold">{a.label}</p>
                <p className="mt-0.5 text-[10.5px] text-[var(--color-soft)]">{a.detail}</p>
              </button>
            ))}
            <div className="panel flex flex-col items-center justify-center border-dashed p-6 text-center">
              <p className="text-[11.5px] text-[var(--color-soft)]">Add another drop point</p>
              <p className="mt-1 text-[10px] text-[var(--color-faint)]">{DROP_POINTS.length} partner counters on campus</p>
            </div>
          </div>
        )}

        {tab === "Payments" && (
          <div className="grid gap-3 sm:grid-cols-2">
            {PAYMENTS.map((p) => (
              <button
                key={p.id}
                onClick={() => setDefaultPay(p.id)}
                className={`panel flex items-center gap-3 p-4 text-left transition ${defaultPay === p.id ? "border-[var(--color-brand)]/50" : ""}`}
              >
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/8 text-[13px] font-bold">{p.label[0]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-semibold">{p.label}</span>
                  <span className="block text-[10px] text-[var(--color-faint)]">{p.detail}</span>
                </span>
                {defaultPay === p.id ? <span className="pill pill-brand !py-0 !text-[9px]">default</span> : <span className="pill !py-0 !text-[9px]">{p.tag}</span>}
              </button>
            ))}
            <div className="panel p-4 sm:col-span-2">
              <p className="text-[11px] font-semibold">How payment works</p>
              <p className="mt-1 text-[10.5px] leading-relaxed text-[var(--color-soft)]">
                One direct authorisation per order. You pay for your own cart at checkout; there is no group bill and no
                money owed to another student.
              </p>
            </div>
          </div>
        )}

        {tab === "Settings" && (
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="panel p-5">
              <p className="text-[12px] font-semibold">Profile</p>
              <div className="mt-3 grid gap-2">
                <label className="text-[10px] uppercase tracking-[0.12em] text-[var(--color-faint)]">
                  Name
                  <input className="field mt-1" defaultValue={user.name} />
                </label>
                <label className="text-[10px] uppercase tracking-[0.12em] text-[var(--color-faint)]">
                  Email
                  <input className="field mt-1" defaultValue={user.email} readOnly />
                </label>
                <label className="text-[10px] uppercase tracking-[0.12em] text-[var(--color-faint)]">
                  Phone
                  <input className="field mt-1" defaultValue={user.phone || "+91 90000 00000"} />
                </label>
              </div>
              <button className="btn btn-primary btn-sm mt-3">Save changes</button>
              <p className="mt-1.5 text-[9.5px] text-[var(--color-faint)]">Prototype: profile edits are shown for the flow and not persisted.</p>
            </div>
            <div className="panel p-5">
              <p className="text-[12px] font-semibold">Notifications</p>
              <div className="mt-3 space-y-2">
                {[
                  { k: "orders" as const, label: "Order + pickup code emails", hint: "Receipt on every batch" },
                  { k: "digest" as const, label: "Weekly savings digest", hint: "What the circle saved" },
                  { k: "offers" as const, label: "Campus offers", hint: "Late-night and combo drops" },
                ].map((n) => (
                  <button
                    key={n.k}
                    onClick={() => setNotify((s) => ({ ...s, [n.k]: !s[n.k] }))}
                    className="flex w-full items-center justify-between rounded-xl border border-white/8 px-3 py-2.5 text-left"
                  >
                    <span>
                      <span className="block text-[11.5px] font-medium">{n.label}</span>
                      <span className="block text-[9.5px] text-[var(--color-faint)]">{n.hint}</span>
                    </span>
                    <span className={`relative h-4 w-7 rounded-full transition ${notify[n.k] ? "bg-[var(--color-brand)]" : "bg-white/15"}`}>
                      <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition ${notify[n.k] ? "left-3.5" : "left-0.5"}`} />
                    </span>
                  </button>
                ))}
              </div>
              <Link href="/mailbox" className="btn btn-ghost btn-sm mt-3 w-full">
                Open the email outbox
              </Link>
            </div>
          </div>
        )}
      </div>

      <DishSheet open={!!sheet} onClose={() => setSheet(null)} restaurantId={sheet?.restaurantId ?? "r1"} item={sheet?.item ?? null} />
    </div>
  );
}
