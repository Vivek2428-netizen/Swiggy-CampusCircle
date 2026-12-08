"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { NextRun } from "@/components/NextRun";
import { RunClock } from "@/components/RunClock";
import { Countdown } from "@/components/Countdown";
import { RunRules } from "@/components/RunRules";
import { RestaurantCard } from "@/components/RestaurantCard";
import { useCircle } from "@/lib/store";
import { useLive } from "@/lib/useLive";
import { RESTAURANTS, DROP_POINTS } from "@/lib/data";
import { inr } from "@/lib/format";
import { LIMITS } from "@/lib/limits";
import type { PublicOrder } from "@/lib/types";

interface Me {
  id: string;
  name: string;
  email: string;
  room: string;
  streakDays: number;
  totalSaved: number;
  ordersCount: number;
}

interface LiveRun {
  slotId: string;
  label: string;
  window: string;
  status: "open" | "late";
  lateFee: number;
  orders: number;
  meals: number;
  cutoffISO: string;
  dispatchISO: string;
}

export default function HomePage() {
  const { lines, quote, dropPoint } = useCircle();
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [liveRuns, setLiveRuns] = useState<LiveRun[]>([]);

  useEffect(() => {
    fetch("/api/auth")
      .then((r) => r.json())
      .then((j) => setMe(j.user ?? null))
      .catch(() => setMe(null));
  }, []);

  // The run board is the time limit in public: every window, how many orders
  // are already in it, and the exact minute the kitchen seals it.
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/runs", { cache: "no-store" })
        .then((r) => r.json())
        .then((j) => alive && setLiveRuns((j.runs ?? []).slice(0, 4)))
        .catch(() => {});
    load();
    const t = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const { orders, pulse } = useLive("mine", { enabled: Boolean(me) });
  const active = orders.filter((o) => o.stage !== "DELIVERED");
  const current: PublicOrder | null = active[0] ?? orders[0] ?? null;

  const kitchens = useMemo(() => RESTAURANTS.slice(0, 8), []);
  const drop = DROP_POINTS.find((d) => d.id === dropPoint) ?? DROP_POINTS[0];

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pb-16 sm:px-6">
      {/* ── today ─────────────────────────────────────────────────────────── */}
      <section className="grid gap-5 pt-6 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="panel-hot relative overflow-hidden p-6 sm:p-8">
          <div className="grid-bg pointer-events-none absolute inset-0 opacity-30" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/food/hero-spread.jpg"
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.12]"
          />
          <div className="relative">
            <div className="flex flex-wrap items-center gap-2">
              <span className="pill pill-brand">Campus runs</span>
              <span className="pill">
                <span className="live-dot" /> {pulse ? `${pulse.batches} runs moving` : "campus online"}
              </span>
              {me && <span className="pill pill-mint">{me.streakDays}-day streak</span>}
            </div>

            <p className="mono mt-6 text-[9.5px] uppercase tracking-[0.2em] text-[var(--color-faint)]">
              Swiggy CampusCircle · Smart Campus Group Food Delivery Platform
            </p>

            <h1 className="display mt-3 text-[clamp(2.2rem,4.4vw,3.5rem)]">
              {me ? (
                <>
                  Hi {me.name.split(" ")[0]}.<br />
                  <span className="gradient-text">Order once. Pay once.</span>
                </>
              ) : (
                <>
                  One kitchen run
                  <br />
                  <span className="gradient-text">for the whole campus.</span>
                </>
              )}
            </h1>

            <p className="mt-3 text-[13px] font-semibold text-[var(--color-brand)]">
              One Kitchen Run Instead of Thirty Rider Trips.
            </p>

            <p className="mt-4 max-w-xl text-[13.5px] leading-relaxed text-[var(--color-soft)]">
              Pick a time-limited campus run, fill your own cart and pay for exactly what you ordered. The batch shares
              one rider, so the delivery fee drops — and a 4-digit OTP closes the handover at{" "}
              <span className="text-white">{drop.name.split("—")[0].trim()}</span>.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Link href="/store" className="btn btn-primary">
                {lines.length > 0 ? `Continue the cart · ${inr(quote.total)}` : "Start an order"}
              </Link>
              {current ? (
                <Link href={`/track?id=${current.id}`} className="btn btn-ghost">
                  Track {current.code} →
                </Link>
              ) : (
                <Link href="/docs" className="btn btn-ghost">
                  How a run works
                </Link>
              )}
              {!me && (
                <Link href="/login" className="btn btn-quiet">
                  Sign in
                </Link>
              )}
            </div>

            <div className="mt-6 space-y-3">
              <RunClock />
              <NextRun />
            </div>
          </div>
        </div>

        {/* side: cart or sign-in */}
        <div className="space-y-4">
          <div className="panel p-5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] uppercase tracking-[0.16em] text-[var(--color-faint)]">Your order</p>
              <span className="pill !text-[9.5px]">{quote.itemCount} items</span>
            </div>
            <p className="mt-2 text-[17px] font-bold tracking-[-0.03em]">
              {lines.length > 0 ? `${quote.uniqueItems} dishes, one payment` : "Nothing in the cart yet"}
            </p>
            <p className="text-[11px] text-[var(--color-soft)]">
              Delivering to {drop.name.split("—")[0]} · {drop.walkMins} min walk
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/8 pt-3 text-[10.5px]">
              <div>
                <p className="text-[var(--color-faint)]">Batch delivery</p>
                <p className="mt-0.5 font-semibold text-[var(--color-mint)]">
                  {quote.uniqueItems > 0 ? inr(quote.deliveryFee) : "—"}
                </p>
              </div>
              <div>
                <p className="text-[var(--color-faint)]">You save</p>
                <p className="mt-0.5 font-semibold">{quote.uniqueItems > 0 ? inr(quote.saved) : "—"}</p>
              </div>
            </div>
            <Link href={lines.length > 0 ? "/checkout" : "/store"} className="btn btn-ghost mt-4 w-full !py-2 text-[11.5px]">
              {lines.length > 0 ? `Review & pay · ${inr(quote.total)}` : "Browse the menu"}
            </Link>
          </div>

          {current ? (
            <Link href={`/track?id=${current.id}`} className="panel block p-4 transition hover:border-white/25">
              <div className="flex items-center justify-between">
                <p className="text-[11.5px] font-semibold">{current.code} · {current.itemCount} items</p>
                <span className="pill pill-mint !text-[9px]">{current.stage === "DELIVERED" ? "delivered" : "moving"}</span>
              </div>
              <p className="mt-1 text-[10.5px] text-[var(--color-soft)]">
                {current.slotWindow ?? "Fastest run"} · paid {inr(current.total)}
              </p>
              <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-white/8">
                <div className="h-full gradient-brand" style={{ width: `${Math.round(current.progress * 100)}%` }} />
              </div>
              <p className="mt-1.5 text-[10px] text-[var(--color-faint)]">
                {current.stage === "DELIVERED" ? "Handover verified" : `${current.minutesLeft} min to the drop point`}
              </p>
            </Link>
          ) : (
            <div className="panel p-4">
              <p className="text-[11.5px] font-semibold">No run open yet</p>
              <p className="mt-1 text-[10.5px] leading-relaxed text-[var(--color-soft)]">
                Add a dish, pick the run that suits you and pay for your own food. Nothing is shared with other students.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* ── campus pulse: counts only, never people ───────────────────────── */}
      <section className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { k: "Runs moving", v: pulse?.batches ?? 0, n: "kitchen → counter" },
          { k: "Servings in flight", v: pulse?.meals ?? 0, n: "across open runs" },
          { k: "Partners on a run", v: pulse?.riders ?? 0, n: "one bag per run" },
          { k: "Saved on fees", v: `₹${pulse?.saved ?? 0}`, n: "vs ordering alone" },
        ].map((s) => (
          <div key={s.k} className="panel p-3.5">
            <p className="text-[9.5px] uppercase tracking-[0.14em] text-[var(--color-faint)]">{s.k}</p>
            <p className="tabular mt-1.5 text-[22px] font-bold leading-none tracking-[-0.04em]">{s.v}</p>
            <p className="mt-1 text-[9.5px] text-[var(--color-faint)]">{s.n}</p>
          </div>
        ))}
      </section>

      {/* ── the time limit and the batch, visible on the main app ──────────── */}
      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Live run board</p>
            <h2 className="mt-1.5 text-[22px] font-bold tracking-[-0.035em]">The kitchen seals each run. The price shows why.</h2>
            <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-[var(--color-soft)]">
              Pick a window, add your own dishes, and one rider carries the whole batch. Your floor can order together
              without a shared bill: every cart is still paid by its own student.
            </p>
          </div>
          <Link href="/checkout" className="btn btn-primary btn-sm">
            Pick a run →
          </Link>
        </div>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {liveRuns.map((r) => (
            <Link
              key={r.slotId}
              href="/checkout"
              className={`panel p-4 transition hover:border-white/25 ${r.status === "late" ? "border-[var(--color-rose)]/25" : ""}`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[12.5px] font-semibold">{r.label}</p>
                <span className={`pill !py-0.5 !text-[8.5px] ${r.status === "late" ? "pill-rose" : "pill-mint"}`}>
                  {r.status === "late" ? "late" : "open"}
                </span>
              </div>
              <p className="tabular mt-0.5 text-[15px] font-bold">{r.window}</p>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <p className="text-[10px] text-[var(--color-soft)]">
                  {r.orders} order{r.orders === 1 ? "" : "s"} · {r.meals} serving{r.meals === 1 ? "" : "s"}
                </p>
                <p className="text-[10px] font-semibold text-[var(--color-brand2)]">
                  {r.slotId === "now" ? "leaves now" : r.status === "late" ? `+${inr(r.lateFee)} fresh batch` : "scheduled"}
                </p>
              </div>
              <div className="mt-1.5 border-t border-white/6 pt-1.5">
                {r.slotId === "now" ? (
                  <p className="text-[9.5px] text-[var(--color-faint)]">fastest run · joins the batch already forming</p>
                ) : (
                  <Countdown targetISO={r.cutoffISO} label={r.status === "late" ? "sealed" : "locks in"} size="sm" />
                )}
              </div>
            </Link>
          ))}
          {liveRuns.length === 0 && (
            <div className="panel p-4 text-[11px] text-[var(--color-soft)] sm:col-span-2 lg:col-span-4">
              Connecting to the campus run board…
            </div>
          )}
        </div>

        <div className="mt-4">
          <RunRules applied={quote.surcharges} />
        </div>
      </section>

      {/* ── how it works, in product terms ────────────────────────────────── */}
      <section className="mt-10">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow">How a run works</p>
            <h2 className="mt-1.5 text-[22px] font-bold tracking-[-0.035em]">Four taps from hungry to handed over.</h2>
          </div>
          <Link href="/docs" className="hidden text-[11.5px] font-semibold text-[var(--color-brand2)] sm:block">
            Full walkthrough →
          </Link>
        </div>
        <div className="mt-4 grid gap-2.5 md:grid-cols-4">
          {[
            { n: "1", t: "Pick a run", d: "A real cut-off, a dispatch time and an arrival clock. Miss it and the kitchen starts a fresh batch.", href: "/checkout" },
            { n: "2", t: "Order with your floor", d: "Everyone joins the same run with their own cart. Separate payments, one rider, one handoff.", href: "/store" },
            { n: "3", t: "See every fee", d: `Small basket, long-distance kitchen or a fresh-cook dish: the reason and the rupee are itemised. No hidden charge.`, href: "/checkout" },
            { n: "4", t: "Track and OTP", d: "Live rider GPS, chat, and a 4-digit OTP that closes the drop for customer, rider and admin.", href: "/track" },
          ].map((s) => (
            <Link key={s.n} href={s.href} className="panel group p-4 transition hover:border-white/25">
              <span className="mono text-[10px] text-[var(--color-brand2)]">0{s.n}</span>
              <p className="mt-2 text-[13.5px] font-semibold">{s.t}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-soft)]">{s.d}</p>
              <span className="mt-3 inline-block text-[11px] text-white/50 transition group-hover:text-[var(--color-brand2)]">
                Open →
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* ── three apps ────────────────────────────────────────────────────── */}
      <section className="mt-10">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow">One platform, three apps</p>
            <h2 className="mt-1.5 text-[22px] font-bold tracking-[-0.035em]">Customer, partner and control room.</h2>
          </div>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {[
            { t: "Customer app", d: "Menu, timed runs, direct payment, live tracking and OTP.", href: "/store", tag: "you are here" },
            { t: "Partner app", d: "Claim a whole run, share GPS, verify the OTP at every drop.", href: "/delivery", tag: "riders" },
            { t: "Admin console", d: "Every order, partner, email, price rule and settlement in one secure room.", href: "/admin", tag: "password" },
          ].map((a) => (
            <Link key={a.t} href={a.href} className="panel group p-4 transition hover:border-white/25">
              <div className="flex items-center justify-between">
                <p className="text-[13.5px] font-semibold">{a.t}</p>
                <span className="pill !py-0.5 !text-[9px]">{a.tag}</span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--color-soft)]">{a.d}</p>
              <span className="mt-3 inline-block text-[11px] text-white/50 transition group-hover:text-[var(--color-brand2)]">Open →</span>
            </Link>
          ))}
        </div>
      </section>

      {/* ── kitchens ──────────────────────────────────────────────────────── */}
      <section className="mt-10">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Campus favourites</p>
            <h2 className="mt-1.5 text-[22px] font-bold tracking-[-0.035em]">Eight kitchens, one prep list.</h2>
          </div>
          <Link href="/store" className="text-[11.5px] font-semibold text-[var(--color-brand2)]">
            All 12 kitchens →
          </Link>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {kitchens.map((r) => (
            <RestaurantCard key={r.id} restaurant={r} />
          ))}
        </div>
      </section>

      {/* ── privacy / limits ──────────────────────────────────────────────── */}
      <section className="mt-10 grid gap-3 md:grid-cols-3">
        <div className="panel p-4">
          <p className="text-[12.5px] font-semibold">Only you see your order</p>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-soft)]">
            The tracker is private to your account and your claimed rider. The campus feed shows counts — never who ordered what.
          </p>
        </div>
        <div className="panel p-4">
          <p className="text-[12.5px] font-semibold">One payer, no split</p>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-soft)]">
            You pay for your own cart once. There is no group bill, no member list and no money owed to another student.
          </p>
        </div>
        <div className="panel p-4">
          <p className="text-[12.5px] font-semibold">Every run has a limit</p>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-soft)]">
            {LIMITS.perItemQty} of a dish per order, {LIMITS.inFlightOrders} open runs, a 15-minute kitchen cut-off and a
            hard close when the rider leaves.
          </p>
        </div>
      </section>
    </div>
  );
}
