"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { MapLive } from "@/components/MapLive";
import { useLive } from "@/lib/useLive";
import { STAGES } from "@/lib/orders";
import { metresLabel } from "@/lib/geo";
import { Progress, StatusPill } from "@/components/ui";
import { clock, inr } from "@/lib/format";
import type { ChatMessage, PublicOrder } from "@/lib/types";

interface Me {
  id: string;
  name: string;
}

const TOKENS_KEY = "sc_order_tokens";

function readTokens(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(TOKENS_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export default function TrackPage() {
  const [orderId, setOrderId] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [picked, setPicked] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [mine, setMine] = useState<PublicOrder[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const chatEnd = useRef<HTMLDivElement | null>(null);

  const { orders, connected } = useLive("order", {
    enabled: Boolean(orderId) && (Boolean(token) || Boolean(me)),
    orderId,
    token,
  });
  const order = useMemo(() => orders.find((o) => o.id === orderId) ?? null, [orders, orderId]);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const id = q.get("id");
    const t = q.get("token");
    setOrderId(id);
    setToken(t);
    setPicked(true);
    fetch("/api/auth")
      .then((r) => r.json())
      .then((j) => setMe(j.user ?? null))
      .catch(() => setMe(null));
    if (id && !t) {
      const stored = readTokens()[id];
      if (stored) setToken(stored);
    }
  }, []);

  // Signed-in students can pick from their own runs. Never anyone else's.
  useEffect(() => {
    if (!me) return;
    fetch("/api/orders?scope=mine")
      .then((r) => r.json())
      .then((j) => setMine((j.orders ?? []) as PublicOrder[]))
      .catch(() => setMine([]));
  }, [me, orderId]);

  // Chat: only between this order's owner and the assigned rider.
  useEffect(() => {
    if (!orderId) return;
    let alive = true;
    const load = () => {
      const qs = new URLSearchParams({ orderId });
      if (token) qs.set("token", token);
      fetch(`/api/messages?${qs}`)
        .then((r) => (r.ok ? r.json() : { messages: [] }))
        .then((j) => alive && setMessages(j.messages ?? []))
        .catch(() => {});
    };
    load();
    const t = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [orderId, token]);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);

  async function send() {
    if (!orderId || !draft.trim()) return;
    setSending(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId, token, text: draft }),
      });
      const j = await res.json();
      if (res.ok && j.message) {
        setMessages((m) => [...m, j.message]);
        setDraft("");
      }
    } finally {
      setSending(false);
    }
  }

  if (!picked) {
    return <div className="mx-auto max-w-[1240px] px-6 py-20 text-[13px] text-[var(--color-soft)]">Opening your run…</div>;
  }

  if (!order) {
    return (
      <div className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6">
        <p className="eyebrow">Live tracking</p>
        <h1 className="mt-2 text-[30px] font-bold tracking-[-0.045em]">
          {me ? "Your runs." : "Tracking is private to your account."}
        </h1>
        <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-[var(--color-soft)]">
          {me
            ? "Open a run you placed to see the rider, the handover OTP and the live map."
            : "Open the tracker from your order confirmation, or sign in to see your own runs. No one else's order is ever listed here."}
        </p>

        {mine.length > 0 && (
          <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {mine.slice(0, 6).map((o) => (
              <button key={o.id} onClick={() => setOrderId(o.id)} className="panel p-4 text-left transition hover:border-white/25">
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-semibold">
                    {o.code} · {o.itemCount} items
                  </p>
                  <StatusPill stage={o.stage} />
                </div>
                <p className="mt-1 text-[10.5px] text-[var(--color-faint)]">
                  {o.slotWindow ?? "fastest run"} · {inr(o.total)}
                </p>
                <div className="mt-3">
                  <Progress value={o.progress} max={1} height={4} />
                </div>
                <div className="mt-2 flex items-center justify-between text-[10.5px]">
                  <span className="text-[var(--color-soft)]">{STAGES[o.stageIndex].title}</span>
                  <span className="tabular font-semibold">{o.stage === "DELIVERED" ? "delivered" : `${o.minutesLeft} min`}</span>
                </div>
              </button>
            ))}
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/store" className="btn btn-primary">
            Start an order
          </Link>
          {!me && (
            <Link href="/login" className="btn btn-ghost">
              Sign in
            </Link>
          )}
        </div>
      </div>
    );
  }

  const waiting = !order.partnerId;

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mono text-[11px] text-[var(--color-faint)]">{order.id}</span>
            <StatusPill stage={order.stage} />
            <span className={`pill !text-[9.5px] ${connected ? "pill-mint" : ""}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-[var(--color-mint)]" : "bg-white/30"}`} />
              {connected ? "live · server clock ×8" : "reconnecting"}
            </span>
            {order.batch.size > 1 && <span className="pill !text-[9.5px]">{order.batch.size} orders in this run</span>}
          </div>
          <h1 className="mt-2 text-[30px] font-bold tracking-[-0.045em]">
            {order.stage === "DELIVERED" ? "Delivered. Enjoy." : waiting ? "Waiting for a partner to claim the run." : `Arriving in ${order.minutesLeft} min`}
          </h1>
          <p className="mt-1 text-[13px] text-[var(--color-soft)]">
            {order.itemCount} items · {inr(order.total)}{" "}
            {order.payment.status === "paid" ? "paid" : order.payment.status === "cod" ? "cash on delivery" : "UPI pending check"} · {order.dropPointName}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/store" className="btn btn-ghost btn-sm">
            Order again
          </Link>
          <Link href="/account" className="btn btn-ghost btn-sm">
            My orders
          </Link>
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-4">
          <MapLive order={order} height={400} />

          <div className="panel grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
            <div>
              <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Rider now</p>
              <p className="mt-0.5 text-[12px] font-semibold">{order.partnerName ?? "Not claimed yet"}</p>
              <p className="text-[9.5px] text-[var(--color-soft)]">
                {order.stage === "DELIVERED"
                  ? "handover complete"
                  : `${metresLabel(order.riderDistanceKm)} away · ~${order.riderEtaMins} min`}
              </p>
            </div>
            <div>
              <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Run window</p>
              <p className="mt-0.5 text-[12px] font-semibold">{order.slotWindow ?? "Fastest run"}</p>
              <p className="text-[9.5px] text-[var(--color-soft)]">{order.slotLabel ?? "live batch"}</p>
            </div>
            <div>
              <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Payment</p>
              <p className={`mt-0.5 text-[12px] font-semibold ${order.payment.status === "paid" ? "text-[var(--color-mint)]" : "text-[var(--color-amber)]"}`}>
                {order.payment.status === "paid"
                  ? "Paid in full"
                  : order.payment.status === "cod"
                    ? "Cash on delivery"
                    : order.payment.status === "refunded"
                      ? "Refunded"
                      : "UPI pending check"}
              </p>
              <p className="text-[9.5px] text-[var(--color-soft)]">
                {order.payment.status === "cod"
                  ? `Keep ${inr(order.total)} ready at handover`
                  : order.payment.status === "pending"
                    ? `UTR ${order.payment.utr ?? order.payment.ref} · ops verifying`
                    : `${order.payment.method} · no split`}
              </p>
            </div>
            <div>
              <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Drop point</p>
              <p className="mt-0.5 text-[12px] font-semibold">{order.dropPointName.split("—")[0]}</p>
              <p className="text-[9.5px] text-[var(--color-soft)]">{order.batch.size} bags in this drop</p>
            </div>
          </div>

          <div className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/8 px-5 py-3">
              <p className="text-[12.5px] font-semibold">The batch, end to end</p>
              <span className="mono text-[10px] text-[var(--color-faint)]">
                {order.stageIndex + 1} / {STAGES.length}
              </span>
            </div>
            <div>
              {STAGES.map((s, i) => {
                const state = i < order.stageIndex ? "done" : i === order.stageIndex ? "current" : "next";
                return (
                  <div key={s.key} className="flex gap-3 px-5 py-2.5">
                    <div className="relative flex w-4 shrink-0 justify-center">
                      {i < STAGES.length - 1 && (
                        <span className={`absolute top-4 h-full w-px ${state === "done" ? "bg-[var(--color-brand)]/50" : "bg-white/10"}`} />
                      )}
                      <span
                        className={`relative z-10 mt-1 grid h-4 w-4 place-items-center rounded-full text-[8px] ${
                          state === "done"
                            ? "gradient-brand text-black"
                            : state === "current"
                              ? "border-2 border-[var(--color-brand)] bg-[#0b0c11] text-[var(--color-brand2)]"
                              : "border border-white/15 bg-[#0b0c11] text-white/30"
                        }`}
                      >
                        {state === "done" ? "✓" : ""}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 pb-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className={`text-[12px] font-semibold ${state === "next" ? "text-white/35" : "text-white"}`}>{s.title}</p>
                        <span className="mono shrink-0 text-[9.5px] text-[var(--color-faint)]">
                          {state === "next" ? "upcoming" : clock(new Date(new Date(order.createdAt).getTime() + s.at * 1000).toISOString())}
                        </span>
                      </div>
                      <p className={`mt-0.5 text-[10.5px] ${state === "next" ? "text-white/25" : "text-[var(--color-soft)]"}`}>{s.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
              <p className="text-[12.5px] font-semibold">Chat with your rider</p>
              <span className="pill !text-[9px]">{order.partnerName ? "open" : "waiting for a partner"}</span>
            </div>
            <div className="max-h-[260px] space-y-2 overflow-y-auto px-4 py-3">
              {messages.length === 0 && (
                <p className="py-6 text-center text-[10.5px] text-[var(--color-faint)]">
                  {order.partnerName ? "No messages yet. Say where you'll meet." : "A rider will claim this run soon; the thread opens then."}
                </p>
              )}
              {messages.map((m) => (
                <div key={m.id} className={`flex ${m.from === "customer" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[80%] rounded-2xl px-3 py-2 text-[11.5px] ${
                      m.from === "customer" ? "bg-[var(--color-brand)]/18 text-white" : "bg-white/8 text-[var(--color-soft)]"
                    }`}
                  >
                    <p className="text-[9px] uppercase tracking-[0.1em] text-[var(--color-faint)]">
                      {m.from === "customer" ? "You" : m.name} · {clock(m.at)}
                    </p>
                    <p className="mt-0.5">{m.text}</p>
                  </div>
                </div>
              ))}
              <div ref={chatEnd} />
            </div>
            <div className="flex gap-1.5 border-t border-white/8 px-3 py-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && send()}
                placeholder={order.partnerName ? "Message your rider…" : "Waiting for a rider…"}
                disabled={!order.partnerId}
                maxLength={240}
                className="field !py-2 !text-[11.5px] disabled:opacity-50"
              />
              <button onClick={send} disabled={!order.partnerId || sending || !draft.trim()} className="btn btn-primary btn-sm">
                Send
              </button>
            </div>
          </div>

          <div className="panel p-5">
            <div className="flex items-center justify-between">
              <p className="text-[12.5px] font-semibold">Live event feed</p>
              <span className="pill !text-[9px]">{order.events.length} events</span>
            </div>
            <div className="mt-3 space-y-2">
              {[...order.events].reverse().map((e, i) => (
                <div key={`${e.stage}-${i}`} className="flex items-start gap-2.5 rounded-xl border border-white/7 bg-white/3 px-3 py-2">
                  <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${i === 0 ? "bg-[var(--color-brand)]" : "bg-white/30"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11.5px] font-medium">{e.title}</p>
                    <p className="text-[10px] text-[var(--color-faint)]">{e.detail}</p>
                  </div>
                  <span className="mono shrink-0 text-[9px] text-white/30">{clock(e.at)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="panel p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--color-faint)]">Live distance</p>
              <span className="pill !text-[9px]">{order.stage === "DELIVERED" ? "closed" : "updating every second"}</span>
            </div>
            <div className="mt-2 flex items-end gap-3">
              <p className="tabular text-[30px] font-bold leading-none">
                {order.stage === "DELIVERED" ? "0" : order.riderDistanceKm.toFixed(1)}
                <span className="ml-1 text-[12px] font-medium text-[var(--color-soft)]">km</span>
              </p>
              <p className="mb-0.5 text-[11px] text-[var(--color-soft)]">
                {order.stage === "DELIVERED" ? "at your counter" : `≈ ${order.riderEtaMins} min to your drop point`}
              </p>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-[var(--color-faint)]">
              Straight-line distance from the rider&rsquo;s last GPS ping to {order.dropPointName.split("—")[0].trim()}.
              The map below shows the live road route.
            </p>
          </div>

          <div className={`panel p-5 ${order.stage === "AT_DROP" ? "panel-hot" : ""}`}>
            <div className="flex items-center justify-between">
              <p className="text-[10.5px] uppercase tracking-[0.16em] text-[var(--color-faint)]">Handover OTP</p>
              <span className="pill !text-[9px]">{order.dropPointName.split("—")[0].trim()}</span>
            </div>
            <p className="mt-2 text-[40px] font-bold tracking-[0.18em] tabular">{order.handoverOtp}</p>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-soft)]">
              {order.stage === "DELIVERED"
                ? "Verified by the rider. This order is closed."
                : "Read these 4 digits to the rider when they reach the drop point. It is the only way the drop can be closed."}
            </p>
            <div className="mt-3">
              <Progress value={order.progress} max={1} height={6} />
            </div>
            <div className="mt-2 flex items-center justify-between text-[10px] text-[var(--color-faint)]">
              <span>{STAGES[order.stageIndex].title}</span>
              <span>{Math.round(order.progress * 100)}%</span>
            </div>
          </div>

          <div className="panel p-4">
            <p className="text-[12.5px] font-semibold">Your bill</p>
            <div className="mt-2 space-y-1 text-[11px]">
              <div className="flex justify-between"><span className="text-[var(--color-soft)]">Food</span><span className="tabular">{inr(order.itemTotal)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--color-soft)]">Batch delivery</span><span className="tabular">{inr(order.deliveryFee)}</span></div>
              {order.lateFee > 0 && <div className="flex justify-between"><span className="text-[var(--color-soft)]">Late window</span><span className="tabular">{inr(order.lateFee)}</span></div>}
              <div className="flex justify-between"><span className="text-[var(--color-soft)]">Platform + GST</span><span className="tabular">{inr(order.platformFee + order.gst)}</span></div>
              <div className="flex justify-between border-t border-white/8 pt-1.5 font-semibold"><span>{order.payment.status === "cod" ? "Cash due" : order.payment.status === "paid" ? "Paid" : "Amount"}</span><span className="tabular text-[var(--color-mint)]">{inr(order.total)}</span></div>
            </div>
            <p className="mt-2 text-[9.5px] text-[var(--color-faint)]">
              {order.payment.status === "paid"
                ? `Paid by ${order.payment.method}`
                : order.payment.status === "cod"
                  ? "Cash on delivery · collected at OTP handover"
                  : `UPI ${order.payment.utr ?? ""} · awaiting ops verification`}{" "}
              · {inr(order.saved)} saved vs a solo order
            </p>
          </div>

          <div className="panel p-4">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-full gradient-brand text-[13px] font-bold text-black">
                {(order.partnerName ?? "?").trim()[0] ?? "?"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold">
                  {order.partnerName ?? "Partner not assigned"} {order.partnerName ? "· 4.9★" : ""}
                </p>
                <p className="text-[10px] text-[var(--color-faint)]">{order.partnerName ? "Delivery partner · one run, one bag" : "The run is in the open pool"}</p>
              </div>
              {order.partnerName && (
                <a href={`tel:${order.rider.phone.replace(/\s/g, "")}`} className="btn btn-ghost btn-sm">
                  Call
                </a>
              )}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-[10px]">
              <div className="rounded-lg bg-white/4 px-2.5 py-2">
                <p className="text-[var(--color-faint)]">Orders in run</p>
                <p className="tabular mt-0.5 text-[12px] font-bold">{order.batch.size}</p>
              </div>
              <div className="rounded-lg bg-white/4 px-2.5 py-2">
                <p className="text-[var(--color-faint)]">You saved</p>
                <p className="tabular mt-0.5 text-[12px] font-bold">{inr(order.saved)}</p>
              </div>
            </div>
          </div>

          <div className="panel p-4">
            <p className="text-[11.5px] font-semibold">Privacy on this run</p>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-[var(--color-soft)]">
              Only you, your assigned rider and the ops desk can read this page. Your name, email and OTP are never shown to
              other students, and the campus feed carries counts only.
            </p>
          </div>

          <div className="panel p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11.5px] font-semibold">Receipt email</p>
              <span className={`pill !text-[9px] ${order.emailStatus.ok ? "pill-mint" : ""}`}>
                {order.emailStatus.ok ? "sent via Gmail" : "not sent"}
              </span>
            </div>
            <p className="mt-1.5 truncate text-[10.5px] text-[var(--color-soft)]">{order.emailStatus.to}</p>
            <Link href="/mailbox" className="mt-2 inline-flex text-[10.5px] font-semibold text-[var(--color-brand2)]">
              Open it in my receipts →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
