"use client";

import { useEffect, useState } from "react";
import { listSlots } from "@/lib/slots";

/**
 * The clock the whole product is built around. It appears in every header so a
 * student can never wonder when the kitchen locks or what the surcharge is.
 */
export function RunClock({ lateFee = 25, compact = false }: { lateFee?: number; compact?: boolean }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!now) {
    return (
      <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/4 px-3 py-1.5 text-[10.5px] text-[var(--color-faint)]">
        <span className="h-1.5 w-1.5 rounded-full bg-white/30" />
        run clock…
      </div>
    );
  }

  const slots = listSlots(now, lateFee);
  const express = slots[0];
  const next = slots[1] ?? slots[0];
  const ms = Math.max(0, new Date(next.cutoffISO).getTime() - now.getTime());
  const mins = Math.floor(ms / 60_000);
  const secs = Math.floor((ms % 60_000) / 1000);
  const countdown = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  const late = next.status === "late";
  const clock = now.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: compact ? undefined : "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });

  if (compact) {
    return (
      <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/4 px-3 py-1.5 text-[10.5px]">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--color-mint)]" />
        <span className="mono tabular text-[var(--color-soft)]">{clock} IST</span>
        <span className="text-white/20">·</span>
        <span className="text-[var(--color-soft)]">kitchen locks</span>
        <span className={`mono tabular font-bold ${late ? "text-[var(--color-rose)]" : "text-[var(--color-brand2)]"}`}>
          {countdown}
        </span>
        {late && <span className="text-[var(--color-rose)]">+₹{lateFee}</span>}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-white/8 bg-white/3 px-4 py-3">
      <div>
        <p className="text-[9px] uppercase tracking-[0.14em] text-[var(--color-faint)]">Campus clock</p>
        <p className="mono tabular text-[13px] font-semibold">{clock} IST</p>
      </div>
      <div className="h-8 w-px bg-white/8" />
      <div>
        <p className="text-[9px] uppercase tracking-[0.14em] text-[var(--color-faint)]">
          {late ? "Kitchen sealed · late window" : "Kitchen locks in"}
        </p>
        <p className={`mono tabular text-[15px] font-bold ${late ? "text-[var(--color-rose)]" : "text-[var(--color-brand2)]"}`}>
          {countdown}
        </p>
      </div>
      <div className="h-8 w-px bg-white/8" />
      <div>
        <p className="text-[9px] uppercase tracking-[0.14em] text-[var(--color-faint)]">{next.label} leaves</p>
        <p className="tabular text-[12px] font-semibold">
          {new Date(next.dispatchISO).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}
          <span className="ml-2 text-[10px] font-normal text-[var(--color-faint)]">
            at counter{" "}
            {new Date(next.arriveISO).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}
          </span>
        </p>
      </div>
      {late && (
        <span className="rounded-full border border-[var(--color-rose)]/35 bg-[var(--color-rose)]/10 px-2.5 py-1 text-[10px] font-semibold text-[var(--color-rose)]">
          late fee +₹{lateFee} applies now
        </span>
      )}
      <span className="ml-auto rounded-full border border-white/10 px-2.5 py-1 text-[10px] text-[var(--color-soft)]">
        Express run · {express.etaMins} min · no surcharge
      </span>
    </div>
  );
}
