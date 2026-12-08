"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useCircle, lineDetails } from "@/lib/store";
import { Countdown } from "@/components/Countdown";
import { RunClock } from "@/components/RunClock";
import { RunRules } from "@/components/RunRules";
import { COUPONS, DROP_POINTS } from "@/lib/data";
import { inr, clock } from "@/lib/format";
import { listSlots } from "@/lib/slots";
import type { PublicOrder } from "@/lib/types";

const STEPS = ["Your run", "Pay", "Done"] as const;

export default function CheckoutPage() {
  const { quote, lines, mode, setMode, tip, setTip, coupon, setCoupon, place, setQty, dropPoint, setDropPoint, slotId, setSlotId, batchSize } =
    useCircle();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [code, setCode] = useState("");
  const [nudge, setNudge] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [utr, setUtr] = useState("");
  const [method, setMethod] = useState<"upi" | "cod">("upi");
  const [payRef] = useState(() => `CC${Date.now().toString(36).toUpperCase().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`);
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [qr, setQr] = useState<{ dataUrl: string | null; upiId: string; name: string; link?: string; error?: string } | null>(null);
  const [qrNonce, setQrNonce] = useState(0);

  const slots = useMemo(() => listSlots(), []);
  const slot = slots.find((s) => s.id === slotId) ?? slots[0];
  const lateFee = slot?.status === "late" ? slot.lateFee : 0;
  const dropName = (DROP_POINTS.find((d) => d.id === dropPoint) ?? DROP_POINTS[0]).name;

  const details = lineDetails(lines);
  const grouped = useMemo(() => {
    const map = new Map<string, typeof details>();
    for (const d of details) map.set(d.restaurantId, [...(map.get(d.restaurantId) ?? []), d]);
    return [...map.entries()];
  }, [details]);

  useEffect(() => {
    fetch("/api/auth")
      .then((r) => r.json())
      .then((j) => j.user?.email && setEmail((e) => e || j.user.email))
      .catch(() => {});
  }, []);

  // Load the universal QR as soon as the payment step opens, and again if the
  // total changes (coupon, tip, late fee, run).
  useEffect(() => {
    if (step !== 1 || method !== "upi") return;
    let alive = true;
    setQr(null);
    fetch(`/api/pay/qr?amount=${quote.total}&ref=${payRef}&note=${encodeURIComponent(`Order ${quote.itemCount} items`)}`)
      .then((r) => r.json())
      .then((j) =>
        alive &&
        setQr({
          dataUrl: j.dataUrl ?? null,
          upiId: j.upiId ?? "",
          name: j.name ?? "",
          link: j.link,
          error: j.error,
        })
      )
      .catch(() => alive && setQr({ dataUrl: null, upiId: "", name: "", error: "Network error — retry the QR." }));
    return () => {
      alive = false;
    };
  }, [step, method, quote.total, quote.itemCount, payRef, qrNonce]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  function applyCoupon() {
    const c = code.trim().toUpperCase();
    if (!c) return;
    if (!COUPONS[c]) {
      setNudge("That code does not exist. Try CAMPUS50.");
      return;
    }
    setCoupon(c);
    setNudge(`${c} applied · ${COUPONS[c].label}`);
    setCode("");
  }

  async function onPlace() {
    if (!email.includes("@")) {
      setStep(0);
      return setError("Add an email so the receipt and OTP can reach you.");
    }
    if (method === "upi" && !/^\d{12}$/.test(utr.trim())) {
      return setError("Pay the QR first, then enter the 12-digit UTR printed in your UPI app. An order cannot be marked paid by ticking a box.");
    }
    setBusy(true);
    setError("");
    try {
      const placed = await place(email, note, slot?.id, method === "upi" ? utr.trim() : undefined, method);
      setOrder(placed.order);
      setStep(2);
    } catch (e) {
      const err = e as Error & { status?: number; code?: string };
      if (err.status === 401 || err.code === "auth") {
        router.push("/login?next=/checkout");
        return;
      }
      setError(err.message || "Order failed");
    } finally {
      setBusy(false);
    }
  }

  if (order) {
    const stored =
      typeof window !== "undefined"
        ? (() => {
            try {
              return (JSON.parse(localStorage.getItem("sc_order_tokens") ?? "{}") as Record<string, string>)[order.id];
            } catch {
              return undefined;
            }
          })()
        : undefined;
    return <Confirmation order={order} onTrack={() => router.push(`/track?id=${order.id}${stored ? `&token=${stored}` : ""}`)} />;
  }

  const summary = (
    <div className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
        <p className="text-[12.5px] font-semibold">Order summary</p>
        <span className="pill !py-0.5 !text-[9px]">{quote.itemCount} items</span>
      </div>

      <div className="max-h-[230px] overflow-y-auto px-4 py-3">
        {grouped.length === 0 && <p className="py-4 text-center text-[11px] text-[var(--color-soft)]">Your cart is empty.</p>}
        {grouped.map(([rid, rows]) => (
          <div key={rid} className="mb-2.5 last:mb-0">
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[var(--color-faint)]">{rows[0].restaurant.name}</p>
            {rows.map((d) => (
              <div key={d.key} className="mt-1 flex items-baseline gap-2 text-[11px]">
                <span className="text-[12px]">{d.item.emoji}</span>
                <span className="min-w-0 flex-1 truncate">{d.item.name}</span>
                <span className="tabular text-[var(--color-faint)]">×{d.qty}</span>
                <span className="tabular w-12 text-right font-semibold">{inr(d.item.price * d.qty)}</span>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="border-t border-white/8 px-4 py-3 text-[11px]">
        <Row k="Item total" v={inr(quote.itemTotal)} />
        <Row k="Batch delivery" v={inr(quote.deliveryFee)} tone="mint" />
        {quote.platformFee > 0 && <Row k="Platform fee" v={inr(quote.platformFee)} />}
        {quote.tip > 0 && <Row k="Rider tip" v={inr(quote.tip)} />}
        {quote.lateFee > 0 && <Row k="Late-window fee" v={inr(quote.lateFee)} tone="rose" />}
        {quote.surcharges.map((s) => (
          <Row key={s.key} k={s.label} v={inr(s.amount)} tone="rose" />
        ))}
        {quote.discount > 0 && <Row k="Coupon" v={`− ${inr(quote.discount)}`} tone="mint" />}
        <div className="mt-2 flex items-baseline justify-between border-t border-white/8 pt-2">
          <span className="text-[12px] font-semibold">You pay</span>
          <span className="tabular text-[18px] font-bold">{inr(quote.total)}</span>
        </div>
        <p className="mt-1 text-[9.5px] text-[var(--color-faint)]">Saved {inr(quote.saved)} vs ordering alone · paid once, no split</p>
      </div>

      <div className="border-t border-white/8 px-4 py-3 text-[10.5px]">
        <p className="flex justify-between gap-2">
          <span className="text-[var(--color-faint)]">Drop point</span>
          <span className="text-right font-medium">{dropName.split("—")[0]}</span>
        </p>
        <p className="mt-1 flex justify-between gap-2">
          <span className="text-[var(--color-faint)]">Run</span>
          <span className="text-right font-medium">{slot?.label} · {slot?.window}</span>
        </p>
        <p className="mt-1 flex justify-between gap-2">
          <span className="text-[var(--color-faint)]">Handover</span>
          <span className="text-right font-medium">{mode === "door" ? "Hostel door" : "Counter"} · OTP</span>
        </p>
        <p className="mt-1 flex justify-between gap-2">
          <span className="text-[var(--color-faint)]">Receipt to</span>
          <span className="max-w-[170px] truncate text-right font-medium">{email || "sign in first"}</span>
        </p>
      </div>

      <div className="px-4 pb-4">
        {step === 0 && (
          <button className="btn btn-primary w-full !py-3" onClick={() => setStep(1)} disabled={quote.uniqueItems === 0}>
            Continue to payment · {inr(quote.total)}
          </button>
        )}
        {step === 1 && (
          <>
            <button className="btn btn-primary w-full !py-3" onClick={onPlace} disabled={busy || !email.includes("@")}>
              {busy
                ? "Placing the order…"
                : method === "cod"
                  ? `Place order · pay ${inr(quote.total)} on delivery`
                  : "Place order · UTR pending ops check"}
            </button>
            <button className="btn btn-quiet mt-1 w-full !text-[11px]" onClick={() => setStep(0)}>
              ← change the run
            </button>
          </>
        )}
        <p className="mt-2 text-center text-[9px] leading-relaxed text-[var(--color-faint)]">
          UPI is checked against a 12-digit UTR; cash is collected at handover. The order, OTP and receipt are real.
        </p>
      </div>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[1180px] px-4 pb-24 pt-5 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="pill pill-brand">Checkout</span>
            {slot?.isNow ? (
              <span className="pill pill-mint">fastest run · leaves now</span>
            ) : (
              <Countdown
                targetISO={slot?.cutoffISO ?? new Date().toISOString()}
                label={slot?.status === "late" ? "run leaves in" : "kitchen locks in"}
              />
            )}
            <span className="pill">{batchSize} in this run</span>
            {lateFee > 0 && <span className="pill pill-rose">late fee +{inr(lateFee)}</span>}
          </div>
          <h1 className="mt-3 text-[28px] font-bold tracking-[-0.045em]">
            {step === 0 ? "Build your run" : step === 1 ? (method === "cod" ? "Pay on delivery" : "Scan once, pay once") : "Order placed"}
          </h1>
        </div>
        <Link href="/store" className="btn btn-ghost btn-sm">
          ← Add more dishes
        </Link>
      </div>

      <div className="mt-4">
        <RunClock lateFee={lateFee || 25} />
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2">
        {STEPS.map((s, i) => (
          <button
            key={s}
            onClick={() => i < step && setStep(i)}
            className={`rounded-xl border px-3 py-2 text-left transition ${
              i === step
                ? "border-[var(--color-brand)]/60 bg-[var(--color-brand)]/10"
                : i < step
                  ? "border-[var(--color-mint)]/30 bg-[var(--color-mint)]/5"
                  : "border-white/8 bg-white/2"
            }`}
          >
            <div className="flex items-center gap-1.5">
              <span
                className={`grid h-4 w-4 place-items-center rounded-full text-[9px] font-bold ${
                  i < step ? "bg-[var(--color-mint)] text-black" : i === step ? "gradient-brand text-black" : "bg-white/10 text-[var(--color-faint)]"
                }`}
              >
                {i < step ? "✓" : i + 1}
              </span>
              <span className={`text-[11px] font-semibold ${i === step ? "text-white" : i < step ? "text-[var(--color-mint)]" : "text-[var(--color-faint)]"}`}>{s}</span>
            </div>
          </button>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          {step === 0 && (
            <>
              <section className="panel p-5">
                <StepTitle n="1" title="Pick your run" hint="The kitchen seals it at the cut-off" />
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {slots.map((s) => {
                    const on = s.id === slotId;
                    return (
                      <button
                        key={s.id}
                        onClick={() => setSlotId(s.id)}
                        className={`rounded-xl border p-3 text-left transition ${
                          on ? "border-[var(--color-brand)]/60 bg-[var(--color-brand)]/10" : "border-white/8 bg-white/3 hover:border-white/20"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-[11px] font-semibold">{s.label}</p>
                          {s.status === "late" && <span className="rounded bg-[var(--color-rose)]/15 px-1 py-0.5 text-[8px] font-bold uppercase text-[var(--color-rose)]">late</span>}
                        </div>
                        <p className="tabular mt-0.5 text-[12.5px] font-bold text-white">{s.window}</p>
                        <p className="mt-1 text-[9.5px] text-[var(--color-faint)]">
                          {s.isNow ? `~${s.etaMins} min` : s.status === "late" ? `+${inr(s.lateFee)} late fee` : `${s.minutesToCutoff} min to cut-off`}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              <RunRules
                compact
                applied={[
                  ...quote.surcharges,
                  ...(quote.lateFee > 0
                    ? [{ key: "late-window", label: "Late-window fee", amount: quote.lateFee, detail: "you joined after the cut-off" }]
                    : []),
                ]}
              />

              <section className="panel p-5">
                <StepTitle n="2" title="Where it lands" hint="One rider, one drop point" />
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {[
                    { id: "hub" as const, t: "Campus counter", price: 29, d: "Collect at the counter with your OTP" },
                    { id: "door" as const, t: "Hostel doorstep", price: 59, d: "A runner brings the bag to your room" },
                  ].map((o) => {
                    const on = mode === o.id;
                    return (
                      <button
                        key={o.id}
                        onClick={() => setMode(o.id)}
                        className={`rounded-xl border p-3 text-left transition ${
                          on ? "border-[var(--color-brand)]/60 bg-[var(--color-brand)]/10" : "border-white/8 bg-white/3 hover:border-white/20"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <p className="text-[12px] font-semibold">{o.t}</p>
                          <span className={`grid h-4 w-4 place-items-center rounded-full border ${on ? "border-[var(--color-brand)]" : "border-white/25"}`}>
                            {on && <span className="h-2 w-2 rounded-full bg-[var(--color-brand)]" />}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-[var(--color-soft)]">{o.d}</p>
                        <p className="tabular mt-1.5 text-[11px] font-bold">from {inr(o.price)}</p>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3">
                  <label htmlFor="drop" className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Drop point</label>
                  <select id="drop" value={dropPoint} onChange={(e) => setDropPoint(e.target.value)} className="field mt-1 !py-2 !text-[12px]">
                    {DROP_POINTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} · {d.walkMins} min walk
                      </option>
                    ))}
                  </select>
                </div>
              </section>

              <section className="panel overflow-hidden">
                <div className="flex items-center justify-between border-b border-white/8 px-5 py-3">
                  <StepTitle n="3" title="Your items" hint="Adjust portions here" inline />
                  <Link href="/store" className="text-[10.5px] text-[var(--color-brand2)] hover:underline">+ add</Link>
                </div>
                <div className="divide-y divide-white/6">
                  {grouped.map(([rid, rows]) => (
                    <div key={rid} className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={rows[0].restaurant.image} alt="" className="h-7 w-7 rounded-md object-cover" />
                        <p className="text-[11.5px] font-semibold">{rows[0].restaurant.name}</p>
                        <span className="ml-auto text-[9.5px] text-[var(--color-mint)]">batch {rows[0].restaurant.batchEtaMins} min</span>
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {rows.map((d) => (
                          <div key={d.key} className="flex items-center gap-2">
                            <span className="text-[13px]">{d.item.emoji}</span>
                            <span className="min-w-0 flex-1 truncate text-[11.5px]">{d.item.name}</span>
                            <div className="flex items-center gap-1">
                              <button onClick={() => setQty(d.key, d.qty - 1)} className="grid h-5 w-5 place-items-center rounded border border-white/12 text-[10px]">−</button>
                              <span className="tabular w-3 text-center text-[10.5px]">{d.qty}</span>
                              <button onClick={() => setQty(d.key, d.qty + 1)} className="grid h-5 w-5 place-items-center rounded border border-white/12 text-[10px]">+</button>
                            </div>
                            <span className="tabular w-12 text-right text-[11px] font-semibold">{inr(d.item.price * d.qty)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  {grouped.length === 0 && <p className="px-5 py-8 text-center text-[12px] text-[var(--color-soft)]">The cart is empty. Add dishes first.</p>}
                </div>
              </section>

              <section className="panel p-5">
                <StepTitle n="4" title="Contact & extras" hint="Receipt and OTP go to this email" />
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="email" className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Email</label>
                    <input id="email" className="field mt-1" type="email" placeholder="you@college.edu" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor="note" className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Kitchen note (optional)</label>
                    <input id="note" className="field mt-1" placeholder="Less spicy, extra raita…" value={note} onChange={(e) => setNote(e.target.value)} maxLength={160} />
                  </div>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Coupon</p>
                    <div className="mt-1 flex gap-1.5">
                      <input
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && applyCoupon()}
                        placeholder="CAMPUS50"
                        className="field !py-2 !text-[11.5px]"
                      />
                      <button onClick={applyCoupon} className="btn btn-ghost btn-sm">Apply</button>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {Object.keys(COUPONS).map((c) => (
                        <button
                          key={c}
                          onClick={() => {
                            setCoupon(coupon === c ? null : c);
                            setNudge(coupon === c ? "" : `${c} applied · ${COUPONS[c].label}`);
                          }}
                          className={`mono rounded border px-1.5 py-0.5 text-[9px] ${
                            coupon === c ? "border-[var(--color-mint)]/50 bg-[var(--color-mint)]/10 text-[var(--color-mint)]" : "border-white/10 text-[var(--color-faint)]"
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Tip the rider</p>
                    <div className="mt-1 flex gap-1.5">
                      {[0, 10, 20, 30].map((t) => (
                        <button
                          key={t}
                          onClick={() => setTip(t)}
                          className={`flex-1 rounded-lg border px-1 py-2 text-[11px] font-semibold transition ${
                            tip === t ? "border-[var(--color-brand)]/60 bg-[var(--color-brand)]/12 text-[var(--color-brand2)]" : "border-white/10 text-[var(--color-soft)]"
                          }`}
                        >
                          {t === 0 ? "None" : `₹${t}`}
                        </button>
                      ))}
                    </div>
                    {coupon && <p className="mt-1.5 text-[10px] text-[var(--color-mint)]">{COUPONS[coupon]?.label} · saves {inr(quote.discount)}</p>}
                  </div>
                </div>

                {nudge && <p className="mt-2 text-[10.5px] text-[var(--color-mint)]">{nudge}</p>}
                {error && <p className="mt-2 text-[11px] text-[var(--color-rose)]">{error}</p>}
              </section>
            </>
          )}

          {step === 1 && (
            <>
              <section className="panel p-5">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-[var(--color-faint)]">Pay the campus account</p>
                    <p className="tabular mt-1 text-[32px] font-bold leading-none">{inr(quote.total)}</p>
                    <p className="mt-1 text-[11px] text-[var(--color-soft)]">
                      {method === "cod" ? "Pay the rider in cash when the OTP is verified" : "One payment · your food only · no split bill"}
                    </p>
                  </div>
                  <span className={`pill ${method === "cod" ? "" : "pill-mint"}`}>
                    {method === "cod" ? "Cash on delivery" : "UPI · any app"}
                  </span>
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {[
                    { id: "upi" as const, title: "UPI · scan once", detail: "Universal QR + a real 12-digit UTR. Ops verifies before dispatch.", badge: "recommended" },
                    { id: "cod" as const, title: "Cash on delivery", detail: "Pay the rider at the drop point. The OTP still closes the order.", badge: "no UTR needed" },
                  ].map((m) => {
                    const on = method === m.id;
                    return (
                      <button
                        key={m.id}
                        onClick={() => {
                          setMethod(m.id);
                          setError("");
                        }}
                        className={`rounded-xl border p-3 text-left transition ${
                          on ? "border-[var(--color-brand)]/60 bg-[var(--color-brand)]/10" : "border-white/8 bg-white/3 hover:border-white/20"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[12px] font-semibold">{m.title}</p>
                          <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${on ? "border-[var(--color-brand)]" : "border-white/25"}`}>
                            {on && <span className="h-2 w-2 rounded-full bg-[var(--color-brand)]" />}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] leading-relaxed text-[var(--color-soft)]">{m.detail}</p>
                        <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.1em] text-[var(--color-brand2)]">{m.badge}</p>
                      </button>
                    );
                  })}
                </div>

                {method === "upi" ? (
                  <div className="mt-4 grid gap-4 sm:grid-cols-[210px_1fr] sm:items-start">
                    <div className="mx-auto w-full max-w-[210px]">
                      <div className="rounded-2xl bg-white p-3">
                        {qr?.dataUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={qr.dataUrl} alt={`Universal UPI QR for ${inr(quote.total)}`} className="h-auto w-full" />
                        ) : (
                          <div className="grid aspect-square place-items-center px-2 text-center text-[10px] leading-relaxed text-[#555]">
                            {qr?.error ? "QR unavailable. Use the UPI ID instead." : "Rendering your QR…"}
                          </div>
                        )}
                      </div>
                      {!qr?.dataUrl && (
                        <button onClick={() => setQrNonce((n) => n + 1)} className="btn btn-ghost btn-sm mt-2 w-full">
                          Retry QR
                        </button>
                      )}
                      <p className="mt-1.5 text-center text-[9px] text-[var(--color-faint)]">
                        Ref {payRef} · {inr(quote.total)} · live QR
                      </p>
                    </div>

                    <div>
                      <p className="text-[10px] uppercase tracking-[0.14em] text-[var(--color-faint)]">Payee</p>
                      <p className="text-[12.5px] font-semibold">{qr?.name || "Swiggy CampusCircle"}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="mono rounded-lg border border-white/12 bg-white/4 px-2 py-1 text-[11px]">{qr?.upiId || "loading…"}</span>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => qr?.upiId && navigator.clipboard?.writeText(qr.upiId).catch(() => {})}
                        >
                          Copy UPI ID
                        </button>
                        {qr?.link && (
                          <a href={qr.link} className="btn btn-ghost btn-sm">
                            Open UPI app
                          </a>
                        )}
                      </div>
                      <ol className="mt-3 space-y-1.5 text-[11px] leading-relaxed text-[var(--color-soft)]">
                        <li><b className="text-white">1.</b> Scan the QR with GPay, PhonePe, Paytm or any bank app.</li>
                        <li><b className="text-white">2.</b> Pay exactly <b className="text-white">{inr(quote.total)}</b> to the payee above.</li>
                        <li><b className="text-white">3.</b> Copy the 12-digit UTR from the success screen and paste it below.</li>
                      </ol>
                      <div className="mt-3 rounded-xl border border-white/8 bg-white/3 p-3">
                        <label htmlFor="utr" className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--color-faint)]">
                          UPI reference / UTR (12 digits, required)
                        </label>
                        <input
                          id="utr"
                          value={utr}
                          onChange={(e) => setUtr(e.target.value.replace(/\D/g, "").slice(0, 12))}
                          inputMode="numeric"
                          placeholder="e.g. 412345678901"
                          className="field mono mt-1 !py-2 !text-[12px] tracking-[0.08em]"
                        />
                        <p className={`mt-1 text-[9.5px] ${utr.length === 12 ? "text-[var(--color-mint)]" : "text-[var(--color-faint)]"}`}>
                          {utr.length === 12 ? "✓ 12 digits — ready to submit for verification" : `${12 - utr.length} digits left · found under the payment in your UPI app`}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-[var(--color-brand)]/30 bg-[var(--color-brand)]/8 p-4">
                    <p className="text-[12.5px] font-semibold">Pay ₹{quote.total} in cash at the drop point</p>
                    <ol className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-[var(--color-soft)]">
                      <li><b className="text-white">1.</b> Place the order now — no UPI reference is needed.</li>
                      <li><b className="text-white">2.</b> Track the rider and keep your 4-digit handover OTP ready.</li>
                      <li><b className="text-white">3.</b> Hand the cash to the rider, then read the OTP. The order is marked paid on handover.</li>
                    </ol>
                    <p className="mt-2 text-[10px] text-[var(--color-faint)]">
                      Please keep exact change. Unpaid cash orders cannot be closed by the rider.
                    </p>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <p className="max-w-[360px] text-[10px] leading-relaxed text-[var(--color-faint)]">
                    {method === "upi"
                      ? "A UTR can be used once. Ops matches it against the campus account before the kitchen seals the run."
                      : "Cash is collected by the rider at OTP handover; nothing is due before that."}
                  </p>
                  <button
                    className="btn btn-primary !px-5 !py-2.5"
                    onClick={onPlace}
                    disabled={busy || !email.includes("@") || (method === "upi" && utr.length !== 12)}
                  >
                    {busy
                      ? "Placing…"
                      : method === "upi"
                        ? `Place order · UTR ${utr.length === 12 ? "ready" : "required"}`
                        : `Place order · pay ${inr(quote.total)} on delivery`}
                  </button>
                </div>
                {error && <p className="mt-2 text-[11px] text-[var(--color-rose)]">{error}</p>}
              </section>

              <section className="panel p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-[var(--color-faint)]">Receipt + OTP to</p>
                    <p className="truncate text-[12px] font-semibold">{email || "not set"}</p>
                  </div>
                  <button onClick={() => setStep(0)} className="btn btn-ghost btn-sm">Edit</button>
                </div>
                <p className="mt-2 text-[10px] text-[var(--color-soft)]">
                  A 4-digit handover OTP is generated the moment this order is placed, emailed to you, and also printed in your tracker.
                </p>
              </section>
            </>
          )}
        </div>

        <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">{summary}</div>
      </div>
    </div>
  );
}

function StepTitle({ n, title, hint, inline = false }: { n: string; title: string; hint: string; inline?: boolean }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/8 text-[10px] font-bold text-white">{n}</span>
      <div>
        <p className="text-[12.5px] font-semibold">{title}</p>
        <p className="text-[10px] text-[var(--color-faint)]">{hint}</p>
      </div>
    </div>
  );
}

function Row({ k, v, tone }: { k: string; v: string; tone?: "mint" | "rose" }) {
  return (
    <div className="flex items-center justify-between py-0.5">
      <span className="text-[var(--color-soft)]">{k}</span>
      <span className={`tabular font-semibold ${tone === "mint" ? "text-[var(--color-mint)]" : tone === "rose" ? "text-[var(--color-rose)]" : ""}`}>{v}</span>
    </div>
  );
}

function Confirmation({ order, onTrack }: { order: PublicOrder; onTrack: () => void }) {
  return (
    <div className="mx-auto w-full max-w-[720px] px-4 pb-24 pt-8 sm:px-6">
      <div className="fade-up panel-hot relative overflow-hidden p-6 text-center sm:p-8">
        <div className="pointer-events-none absolute inset-0 opacity-40 grid-bg" />
        <div className="relative">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[var(--color-mint)] text-[22px] text-[#04120c]">✓</span>
          <p className="eyebrow mt-3">The run is locked</p>
          <h1 className="display mt-2 text-[clamp(1.6rem,4vw,2.2rem)]">
            {order.payment.status === "cod" ? "Order placed. Pay on delivery." : "Order placed. Payment in check."}
          </h1>
          <p className="mt-2 text-[12px] text-[var(--color-soft)]">
            Order <span className="mono font-semibold text-white">{order.code}</span> · {order.itemCount} items · arriving {clock(order.etaISO)}
          </p>
          <p className={`mx-auto mt-2 max-w-md rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${order.payment.status === "cod" ? "border-[var(--color-brand)]/35 bg-[var(--color-brand)]/10 text-[var(--color-brand2)]" : "border-[var(--color-amber)]/30 bg-[var(--color-amber)]/8 text-[var(--color-amber)]"}`}>
            {order.payment.status === "cod"
              ? `Cash on delivery · keep ${inr(order.total)} ready. The rider collects it when your OTP is verified.`
              : `UPI reference ${order.payment.utr ?? order.payment.ref} submitted. Ops matches it to the campus account before the kitchen seals the run — the tracker shows when it is verified.`}
          </p>

          <div className="mx-auto mt-4 max-w-xs rounded-2xl border border-[var(--color-brand)]/40 bg-black/30 p-4">
            <p className="text-[9.5px] uppercase tracking-[0.16em] text-[var(--color-faint)]">Handover OTP</p>
            <p className="mt-1 text-[36px] font-bold tracking-[0.28em]">{order.handoverOtp}</p>
            <p className="text-[10px] text-[var(--color-soft)]">Read these 4 digits to your rider at the drop point.</p>
          </div>

          <div className="mx-auto mt-3 grid max-w-md gap-2 sm:grid-cols-3">
            {[
              { k: order.payment.status === "cod" ? "Cash due" : "Amount", v: inr(order.total) },
              { k: "You saved", v: inr(order.saved) },
              { k: "Drop point", v: order.dropPointName.split("—")[0] },
            ].map((s) => (
              <div key={s.k} className="rounded-xl border border-white/10 bg-black/20 p-3">
                <p className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--color-faint)]">{s.k}</p>
                <p className="tabular mt-0.5 text-[13px] font-bold">{s.v}</p>
              </div>
            ))}
          </div>

          <p className={`mx-auto mt-3 max-w-md text-[11px] ${order.emailStatus.ok ? "text-[var(--color-mint)]" : "text-[var(--color-rose)]"}`}>
            {order.emailStatus.ok
              ? `Receipt and OTP emailed to ${order.emailStatus.to}`
              : `Receipt not sent: ${order.emailStatus.error ?? "email is not configured"}`}
          </p>

          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button onClick={onTrack} className="btn btn-primary">Track the rider live →</button>
            <Link href="/account" className="btn btn-ghost">My orders</Link>
            <Link href="/store" className="btn btn-quiet">Order again</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
