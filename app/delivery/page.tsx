"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLive, type PartnerProfile } from "@/lib/useLive";
import { MapLive } from "@/components/MapLive";
import { StatusPill } from "@/components/ui";
import { RunClock } from "@/components/RunClock";
import { RefreshButton } from "@/components/RefreshButton";
import { AiPanel } from "@/components/AiPanel";
import { inr, clock } from "@/lib/format";
import { metresLabel } from "@/lib/geo";
import type { ChatMessage, PublicOrder } from "@/lib/types";

const DEMO = [
  { name: "Karthik S.", phone: "9000041122", zone: "Chromepet · Gate 2" },
  { name: "Divya M.", phone: "9000041123", zone: "Velachery · Block C" },
  { name: "Suresh K.", phone: "9000041124", zone: "Mylapore · Library" },
];

export default function DeliveryApp() {
  const [partner, setPartner] = useState<PartnerProfile | null | undefined>(undefined);
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [tab, setTab] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [zone, setZone] = useState("Campus · main gate");
  const [vehicle, setVehicle] = useState("EV scooter");
  const [demoPinValue, setDemoPinValue] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [toast, setToast] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [otp, setOtp] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sharing, setSharing] = useState(false);
  const watchRef = useRef<number | null>(null);
  const simRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [gpsNote, setGpsNote] = useState("");

  const { orders, runs, connected } = useLive("delivery", { enabled: Boolean(partner) });
  const myOrders = useMemo(
    () => orders.filter((o) => !o.cancelledAt).sort((a, b) => a.stageIndex - b.stageIndex),
    [orders]
  );
  const active = myOrders.filter((o) => o.stage !== "DELIVERED");
  const done = myOrders.filter((o) => o.stage === "DELIVERED");
  const current = myOrders.find((o) => o.id === selected) ?? active[0] ?? myOrders[0] ?? null;

  useEffect(() => {
    fetch("/api/delivery/auth")
      .then((r) => r.json())
      .then((j) => {
        setPartner(j.partner ?? null);
        setDemoPinValue(j.demoPin ?? null);
      })
      .catch(() => setPartner(null));
  }, []);

  useEffect(() => {
    if (!current) return;
    let alive = true;
    const load = () => {
      fetch(`/api/messages?orderId=${encodeURIComponent(current.id)}`)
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
  }, [current?.id]);

  // Stop watching GPS on unmount / sign-out.
  useEffect(() => {
    return () => {
      if (watchRef.current !== null && typeof navigator !== "undefined") {
        navigator.geolocation.clearWatch(watchRef.current);
      }
      if (simRef.current) clearInterval(simRef.current);
    };
  }, []);

  async function signIn(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy("login");
    setError("");
    try {
      const res = await fetch("/api/delivery/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone, pin }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error ?? "Sign-in failed");
      setPartner(j.partner);
      setPin("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setBusy("");
    }
  }

  async function signUp(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy("signup");
    setError("");
    try {
      const res = await fetch("/api/delivery/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "signup", name, phone, pin, zone, vehicle }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error ?? "Could not create the account");
      setPartner(j.partner);
      setPin("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the account");
    } finally {
      setBusy("");
    }
  }

  async function logout() {
    await fetch("/api/delivery/auth", { method: "DELETE" });
    setPartner(null);
    setSharing(false);
  }

  async function accept(slotId: string) {
    setBusy(`accept:${slotId}`);
    setToast("");
    try {
      const res = await fetch("/api/delivery/accept", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slotId }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error ?? "Could not claim the run");
      setToast(`Run claimed · ${j.claimed} order${j.claimed === 1 ? "" : "s"} now yours`);
      setSelected(null);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Could not claim the run");
    } finally {
      setBusy("");
    }
  }

  async function setStage(orderId: string, stage: "PICKED_UP" | "EN_ROUTE" | "AT_DROP") {
    setBusy(`stage:${orderId}`);
    try {
      const res = await fetch("/api/delivery/update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "stage", orderId, stage }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error ?? "Could not update");
      setToast(`Marked ${stage.replace("_", " ").toLowerCase()}`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Could not update");
    } finally {
      setBusy("");
    }
  }

  async function submitOtp(orderId: string) {
    setBusy(`otp:${orderId}`);
    try {
      const res = await fetch("/api/delivery/update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "otp", orderId, otp: otp[orderId] ?? "" }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error ?? "OTP failed");
      setToast("OTP verified · drop closed ✓");
      setOtp((o) => ({ ...o, [orderId]: "" }));
    } catch (err) {
      setToast(err instanceof Error ? err.message : "OTP failed");
    } finally {
      setBusy("");
    }
  }

  async function send() {
    if (!current || !draft.trim()) return;
    const res = await fetch("/api/messages", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ orderId: current.id, text: draft }),
    });
    const j = await res.json();
    if (res.ok && j.message) {
      setMessages((m) => [...m, j.message]);
      setDraft("");
    }
  }

  function ping(lat: number, lng: number) {
    return fetch("/api/delivery/update", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "location", lat, lng }),
    }).catch(() => {});
  }

  function toggleSharing() {
    if (sharing) {
      if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
      if (simRef.current) clearInterval(simRef.current);
      watchRef.current = null;
      simRef.current = null;
      setSharing(false);
      setGpsNote("");
      return;
    }
    setSharing(true);
    setGpsNote("Starting GPS…");
    // Real GPS when the browser allows it; a steady simulated ping otherwise so
    // the customer's map and distance still move during a screen-share demo.
    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
      watchRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          setGpsNote(`Real GPS · ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`);
          void ping(pos.coords.latitude, pos.coords.longitude);
        },
        () => setGpsNote("Location blocked by the browser · using simulated pings"),
        { enableHighAccuracy: true, maximumAge: 4000, timeout: 8000 }
      );
    } else {
      setGpsNote("No geolocation in this browser · using simulated pings");
    }
    simRef.current = setInterval(() => {
      if (!current) return;
      void ping(current.riderLat + (Math.random() - 0.2) * 0.0009, current.riderLng + 0.0006);
    }, 6000);
  }

  async function notifyStudent(orderId: string) {
    setBusy(`notify:${orderId}`);
    try {
      const res = await fetch("/api/delivery/update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "notify", orderId }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error ?? "Could not notify");
      setToast(j.ok ? "Student emailed with your live position and ETA" : `Email failed: ${j.error ?? "email not configured"}`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Could not notify");
    } finally {
      setBusy("");
    }
  }

  if (partner === undefined) {
    return <div className="mx-auto max-w-lg px-4 py-24 text-[13px] text-[var(--color-soft)]">Opening the partner app…</div>;
  }

  if (!partner) {
    return (
      <div className="mx-auto w-full max-w-[520px] px-4 pb-24 pt-12 sm:px-6">
        <div className="panel-hot relative overflow-hidden p-6">
          <div className="grid-bg pointer-events-none absolute inset-0 opacity-30" />
          <div className="relative">
            <div className="flex items-center gap-2">
              <span className="pill pill-brand">Partner app</span>
              <span className="pill">separate sign-in</span>
            </div>
            <h1 className="mt-4 text-[28px] font-bold tracking-[-0.045em]">One run. One bag.</h1>
            <p className="mt-2 text-[12px] leading-relaxed text-[var(--color-soft)]">
              Claim a whole campus run, follow the live route, and close each drop with the student&rsquo;s 4-digit OTP.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
              {([
                { id: "signin" as const, label: "Sign in" },
                { id: "signup" as const, label: "Create account" },
              ]).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setError("");
                  }}
                  className={`rounded-lg py-2 text-[11.5px] font-semibold transition ${
                    tab === t.id ? "bg-[var(--color-brand)] text-black" : "text-[var(--color-soft)] hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === "signin" ? (
              <form onSubmit={signIn} className="mt-4 space-y-2.5">
                <div>
                  <label htmlFor="phone" className="text-[10px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Phone</label>
                  <input id="phone" className="field mt-1" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="90000 41122" autoComplete="tel" inputMode="tel" />
                </div>
                <div>
                  <label htmlFor="pin" className="text-[10px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Partner PIN</label>
                  <input id="pin" className="field mt-1" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Your fleet PIN" type="password" autoComplete="current-password" />
                </div>
                {error && <p className="text-[11px] text-[var(--color-rose)]">{error}</p>}
                <button disabled={busy === "login"} className="btn btn-primary w-full !py-3">
                  {busy === "login" ? "Checking…" : "Sign in as a partner"}
                </button>
                <button type="button" onClick={() => { setTab("signup"); setError(""); }} className="btn btn-quiet w-full !text-[11px]">
                  New rider? Create a partner account →
                </button>
              </form>
            ) : (
              <form onSubmit={signUp} className="mt-4 space-y-2.5">
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label htmlFor="rname" className="text-[10px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Your name</label>
                    <input id="rname" className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ravi Kumar" autoComplete="name" />
                  </div>
                  <div>
                    <label htmlFor="rphone" className="text-[10px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Mobile number</label>
                    <input id="rphone" className="field mt-1" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit number" autoComplete="tel" inputMode="tel" />
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label htmlFor="rpin" className="text-[10px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Choose a PIN</label>
                    <input id="rpin" className="field mt-1" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="At least 4 characters" type="password" autoComplete="new-password" />
                  </div>
                  <div>
                    <label htmlFor="rzone" className="text-[10px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Zone</label>
                    <input id="rzone" className="field mt-1" value={zone} onChange={(e) => setZone(e.target.value)} placeholder="Chromepet · Gate 2" />
                  </div>
                </div>
                <div>
                  <label htmlFor="rvehicle" className="text-[10px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Vehicle</label>
                  <input id="rvehicle" className="field mt-1" value={vehicle} onChange={(e) => setVehicle(e.target.value)} placeholder="EV scooter · TN 09 …" />
                </div>
                {error && <p className="text-[11px] text-[var(--color-rose)]">{error}</p>}
                <button disabled={busy === "signup"} className="btn btn-primary w-full !py-3">
                  {busy === "signup" ? "Creating…" : "Create partner account"}
                </button>
                <p className="text-center text-[9.5px] leading-relaxed text-[var(--color-faint)]">
                  Any number of riders can register — each one signs in with their own phone and PIN and sees the same open-run pool.
                </p>
              </form>
            )}

            <div className="mt-4 border-t border-white/8 pt-3">
              <p className="text-[9.5px] uppercase tracking-[0.14em] text-[var(--color-faint)]">
                Demo partners{demoPinValue ? ` · PIN ${demoPinValue}` : " · fleet PIN"}
              </p>
              <div className="mt-2 grid gap-1.5">
                {DEMO.map((d) => (
                  <button
                    key={d.phone}
                    onClick={() => {
                      setTab("signin");
                      setPhone(d.phone);
                      setPin(demoPinValue ?? "");
                    }}
                    className="flex items-center justify-between rounded-lg border border-white/8 bg-white/3 px-3 py-2 text-left text-[11px] hover:border-white/20"
                  >
                    <span>
                      <span className="font-semibold">{d.name}</span>
                      <span className="ml-2 text-[9.5px] text-[var(--color-faint)]">{d.zone}</span>
                    </span>
                    <span className="mono text-[9.5px] text-[var(--color-soft)]">{d.phone}</span>
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-3 text-center text-[9.5px] text-[var(--color-faint)]">
              {demoPinValue ? (
                <>Fleet PIN is <span className="mono text-white">{demoPinValue}</span>. Set <span className="mono">DELIVERY_PIN</span> to change it.</>
              ) : (
                <>Use the fleet PIN set in <span className="mono">DELIVERY_PIN</span>, or sign up with your own.</>
              )}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 pb-24 pt-5 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="pill pill-brand">Partner app</span>
            <span className={`pill ${connected ? "pill-mint" : ""}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-[var(--color-mint)]" : "bg-white/30"}`} />
              {connected ? "live" : "reconnecting"}
            </span>
            <span className="pill">{partner.status.replace("_", " ")}</span>
          </div>
          <h1 className="mt-2 text-[28px] font-bold tracking-[-0.045em]">Hi, {partner.name.split(" ")[0]}.</h1>
          <p className="mt-1 text-[12px] text-[var(--color-soft)]">
            {partner.vehicle} · {partner.zone} · ★ {partner.rating}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RunClock compact />
          <RefreshButton compact />
          <button onClick={toggleSharing} className={`btn btn-sm ${sharing ? "btn-primary" : "btn-ghost"}`}>
            {sharing ? "Sharing GPS" : "Share live GPS"}
          </button>
          <button onClick={logout} className="btn btn-ghost btn-sm">
            Sign out
          </button>
        </div>
      </div>

      {toast && <p className="mt-3 rounded-xl border border-[var(--color-brand)]/30 bg-[var(--color-brand)]/10 px-3 py-2 text-[11px] text-[var(--color-brand2)]">{toast}</p>}
      {gpsNote && <p className="mono mt-1 text-[9.5px] text-[var(--color-faint)]">{gpsNote}</p>}

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { k: "My active drops", v: active.length, n: "in your claimed run" },
          { k: "Completed", v: done.length, n: "this session" },
          { k: "Deliveries", v: partner.deliveries, n: "all time" },
          { k: "Earnings", v: inr(partner.earnings), n: "all time" },
        ].map((s) => (
          <div key={s.k} className="panel p-3.5">
            <p className="text-[9px] uppercase tracking-[0.13em] text-[var(--color-faint)]">{s.k}</p>
            <p className="tabular mt-1.5 text-[20px] font-bold leading-none">{s.v}</p>
            <p className="mt-1 text-[9.5px] text-[var(--color-faint)]">{s.n}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="space-y-4">
          {runs.length > 0 && (
            <div className="panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
                <div>
                  <p className="text-[12.5px] font-semibold">Open runs near you</p>
                  <p className="text-[10px] text-[var(--color-faint)]">
                    A new order appears here even while you are already carrying a run
                  </p>
                </div>
                <span className="pill !text-[9px]">{runs.length} available</span>
              </div>
              <div className="divide-y divide-white/6">
                {runs.map((r) => (
                  <div key={r.slotId} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-semibold">
                        {r.label} · {r.window}
                      </p>
                      <p className="text-[10px] text-[var(--color-faint)]">
                        {r.orders} orders · {r.itemCount} items · {r.meals} servings · {r.distanceKm} km · {r.dropPoints.join(" + ")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="tabular text-[13px] font-bold text-[var(--color-mint)]">{inr(r.payout)}</p>
                      <p className="text-[9px] text-[var(--color-faint)]">payout</p>
                    </div>
                    <button
                      onClick={() => accept(r.slotId)}
                      disabled={busy !== ""}
                      className="btn btn-primary btn-sm"
                    >
                      {busy === `accept:${r.slotId}` ? "Claiming…" : "Claim run"}
                    </button>
                  </div>
                ))}
                {runs.length === 0 && (
                  <p className="px-4 py-10 text-center text-[11.5px] text-[var(--color-soft)]">
                    No unclaimed runs right now. Ordered batches appear here as soon as a student pays.
                  </p>
                )}
              </div>
            </div>
          )}

          {active.length > 0 && (
            <div className="panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
                <div>
                  <p className="text-[12.5px] font-semibold">Your claimed run</p>
                  <p className="text-[10px] text-[var(--color-faint)]">
                    {active.length} drop{active.length === 1 ? "" : "s"} · {active[0]?.slotWindow ?? "live"} · {active[0]?.batch.size} orders
                  </p>
                </div>
                <span className="pill pill-mint !text-[9px]">assigned to you</span>
              </div>

              {active[0] && <MapLive order={current ?? active[0]} height={260} />}

              <div className="divide-y divide-white/6">
                {active.map((o) => (
                  <div key={o.id} className={`px-4 py-3 ${current?.id === o.id ? "bg-white/3" : ""}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <button onClick={() => setSelected(o.id)} className="min-w-0 flex-1 text-left">
                        <p className="text-[12px] font-semibold">
                          {o.userName} · {o.dropPointName.split("—")[0]}
                        </p>
                        <p className="text-[10px] text-[var(--color-faint)]">
                          {o.itemCount} items · {o.code} · {o.payment.status === "cod" ? "collect cash" : o.payment.status === "paid" ? "paid" : "UPI pending"} {inr(o.total)} ·{" "}
                          <span className="text-[var(--color-soft)]">
                            {metresLabel(o.riderDistanceKm)} · ~{o.riderEtaMins} min
                          </span>
                        </p>
                      </button>
                      <StatusPill stage={o.stage} />
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {(["PICKED_UP", "EN_ROUTE", "AT_DROP"] as const).map((s) => (
                        <button
                          key={s}
                          onClick={() => setStage(o.id, s)}
                          disabled={busy !== "" || o.stage === "DELIVERED" || o.stageIndex > ["PLACED", "BATCHING", "COOKING", "RIDER_ASSIGNED", "PICKED_UP", "EN_ROUTE", "AT_DROP"].indexOf(s)}
                          className="rounded-md border border-white/12 px-2 py-1 text-[9.5px] text-[var(--color-soft)] hover:border-white/30 disabled:opacity-30"
                        >
                          {s === "PICKED_UP" ? "Picked up" : s === "EN_ROUTE" ? "On the way" : "At drop"}
                        </button>
                      ))}
                      {o.stage !== "DELIVERED" && (
                        <button
                          onClick={() => notifyStudent(o.id)}
                          disabled={busy !== ""}
                          className="rounded-md border border-[var(--color-mint)]/30 bg-[var(--color-mint)]/8 px-2 py-1 text-[9.5px] text-[var(--color-mint)] hover:border-[var(--color-mint)]/60 disabled:opacity-30"
                        >
                          {busy === `notify:${o.id}` ? "sending…" : "Notify student"}
                        </button>
                      )}
                      {o.stage !== "DELIVERED" && (
                        <div className="ml-auto flex items-center gap-1">
                          <input
                            value={otp[o.id] ?? ""}
                            onChange={(e) => setOtp((v) => ({ ...v, [o.id]: e.target.value.replace(/\D/g, "").slice(0, 4) }))}
                            placeholder="OTP"
                            inputMode="numeric"
                            className="field !w-[74px] !py-1.5 text-center !text-[12px] tracking-[0.2em]"
                          />
                          <button
                            onClick={() => submitOtp(o.id)}
                            disabled={busy !== "" || (otp[o.id] ?? "").length !== 4}
                            className="btn btn-primary !px-2.5 !py-1.5 !text-[10px]"
                          >
                            Verify
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {done.map((o) => (
                  <div key={o.id} className="flex items-center gap-2 px-4 py-2.5 opacity-60">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--color-mint)]/15 text-[9px] text-[var(--color-mint)]">✓</span>
                    <p className="min-w-0 flex-1 text-[11px]">{o.userName} · {o.dropPointName.split("—")[0]}</p>
                    <span className="text-[9.5px] text-[var(--color-faint)]">{clock(o.deliveredAt ?? o.createdAt)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {current && (
            <div className="panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
                <p className="text-[12.5px] font-semibold">Chat · {current.userName}</p>
                <span className="pill !text-[9px]">order {current.code}</span>
              </div>
              <div className="max-h-[240px] space-y-2 overflow-y-auto px-4 py-3">
                {messages.length === 0 && <p className="py-5 text-center text-[10.5px] text-[var(--color-faint)]">No messages yet.</p>}
                {messages.map((m) => (
                  <div key={m.id} className={`flex ${m.from === "rider" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-[11.5px] ${m.from === "rider" ? "bg-[var(--color-brand)]/18" : "bg-white/8 text-[var(--color-soft)]"}`}>
                      <p className="text-[9px] uppercase tracking-[0.1em] text-[var(--color-faint)]">{m.from === "rider" ? "You" : m.name} · {clock(m.at)}</p>
                      <p className="mt-0.5">{m.text}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex gap-1.5 border-t border-white/8 px-3 py-2">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && send()}
                  placeholder="Message the student…"
                  maxLength={240}
                  className="field !py-2 !text-[11.5px]"
                />
                <button onClick={send} disabled={!draft.trim()} className="btn btn-primary btn-sm">Send</button>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <AiPanel
            portal="delivery"
            title="Rider assistant"
            hint="drop order, student message, OTP caution"
            context={{
              partner: { name: partner.name, zone: partner.zone, vehicle: partner.vehicle, rating: partner.rating },
              sharingGps: sharing,
              activeDrops: active.map((o) => ({
                code: o.code,
                student: o.userName,
                dropPoint: o.dropPointName,
                distanceKm: o.riderDistanceKm,
                etaMins: o.riderEtaMins,
                stage: o.stage,
                items: o.itemCount,
              })),
              note: "OTPs are only with students. Never ask anyone to send an OTP by chat.",
            }}
            suggestions={["Which drop first?", "Draft a message to the next student", "What if the OTP is wrong?"]}
          />

          <div className="panel p-4">
            <p className="text-[12.5px] font-semibold">How a drop works</p>
            <ol className="mt-2 space-y-2 text-[10.5px] leading-relaxed text-[var(--color-soft)]">
              <li>1. Claim the run from the pool. It vanishes for every other partner immediately.</li>
              <li>2. Mark picked up when the kitchen hands you the sealed bags.</li>
              <li>3. Start sharing GPS so the student sees you move.</li>
              <li>4. At the drop point, tap Notify student, then type the 4-digit OTP they read out. The order closes and the customer app updates instantly.</li>
            </ol>
          </div>

          <div className="panel p-4">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-semibold">This run&rsquo;s payout</p>
              <span className="pill !text-[9px]">{active.length} drop{active.length === 1 ? "" : "s"}</span>
            </div>
            <p className="tabular mt-2 text-[28px] font-bold leading-none">{inr(40 + active.length * 9)}</p>
            <p className="mt-1 text-[9.5px] text-[var(--color-faint)]">₹40 base + ₹9 per drop · credited on verified OTP</p>
          </div>

          <div className="panel p-4">
            <p className="text-[12px] font-semibold">Privacy</p>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-[var(--color-soft)]">
              You see the name, drop point and OTP for orders on your claimed run. You never see another partner&rsquo;s run,
              a customer&rsquo;s email, or an order you have not claimed.
            </p>
          </div>

          <Link href="/admin" className="btn btn-ghost w-full !py-2 text-[11px]">
Admin control room →
          </Link>
        </div>
      </div>
    </div>
  );
}
