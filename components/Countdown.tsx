"use client";

import { useEffect, useState } from "react";
import { clock, mins } from "@/lib/format";
import { listSlots } from "@/lib/slots";

/** Live countdown to the kitchen cut-off. Renders a placeholder until mounted
 *  so server and client markup always agree. */
export function Countdown({
  targetISO,
  label = "closes in",
  size = "md",
  tone = "brand",
}: {
  targetISO: string;
  label?: string;
  size?: "sm" | "md" | "lg";
  tone?: "brand" | "light" | "ink";
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const ms = now === null ? null : Math.max(0, new Date(targetISO).getTime() - now);
  const total = ms === null ? 0 : Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const cls =
    size === "lg"
      ? "text-[30px]"
      : size === "sm"
        ? "text-[15px]"
        : "text-[21px]";
  const color =
    tone === "light" ? "text-white" : tone === "ink" ? "text-[var(--color-ink)]" : "text-[var(--color-brand)]";

  return (
    <div className="flex items-baseline gap-2">
      {label && (
        <span
          className={`text-[11px] font-semibold uppercase tracking-[0.12em] ${
            tone === "light" ? "text-white/55" : "text-[var(--color-soft)]"
          }`}
        >
          {label}
        </span>
      )}
      <span className={`tabular font-extrabold tracking-[-0.03em] ${cls} ${color}`}>
        {ms === null
          ? "--:--"
          : total <= 0
            ? "locked"
            : `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`}
      </span>
    </div>
  );
}

export function RunTimeline({ compact = false }: { compact?: boolean }) {
  const slot = listSlots()[0];
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  const steps = [
    { t: slot.cutoffISO, label: "Cart locks", note: "kitchen batch confirmed" },
    { t: slot.dispatchISO, label: "Rider leaves city", note: "one consolidated pickup" },
    { t: slot.arriveISO, label: "At drop point", note: "Gate 2 counter" },
  ];

  return (
    <div className={compact ? "grid grid-cols-3 gap-2" : "grid gap-3 sm:grid-cols-3"}>
      {steps.map((s, i) => {
        const past = now !== null && new Date(s.t).getTime() < now;
        return (
          <div
            key={s.label}
            className={`relative rounded-xl border p-3 ${
              past ? "border-[#cfe8dd] bg-[#f2faf6]" : "border-[var(--color-line)] bg-white"
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className={`grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold ${
                  past ? "bg-[var(--color-money)] text-white" : "bg-[#f4ece2] text-[var(--color-soft)]"
                }`}
              >
                {past ? "✓" : i + 1}
              </span>
              <span className="tabular text-[12.5px] font-bold">{clock(s.t)}</span>
            </div>
            <p className="mt-1.5 text-[12px] font-semibold leading-tight">{s.label}</p>
            <p className="mt-0.5 text-[10.5px] leading-tight text-[var(--color-soft)]">{s.note}</p>
          </div>
        );
      })}
    </div>
  );
}

export function CutoffChip() {
  const slot = listSlots()[0];
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const left = now === null ? null : mins(slot.cutoffISO);
  return (
    <span className="pill pill-brand">
      <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-brand)] pulse-dot" />
      {left === null ? "cut-off soon" : left > 0 ? `${left} min to cut-off` : "window locked"}
    </span>
  );
}
