"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { listSlots } from "@/lib/slots";

/** The time limit, on the landing page: the next campus run and its countdown. */
export function NextRun() {
  const slots = useMemo(() => listSlots(), []);
  const next = slots[1] ?? slots[0];
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const ms = now === null ? null : Math.max(0, new Date(next.cutoffISO).getTime() - now);
  const total = ms === null ? null : Math.floor(ms / 1000);
  const hh = total === null ? "--" : String(Math.floor(total / 3600)).padStart(2, "0");
  const mm = total === null ? "--" : String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const ss = total === null ? "--" : String(total % 60).padStart(2, "0");

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="pill pill-brand">
        <span className="live-dot" />
        Next run {next.window}
      </span>
      <span className="pill">
        cart locks in{" "}
        <span className="tabular ml-1 font-bold text-white">
          {total === null ? "--:--:--" : total <= 0 ? "locked" : `${hh}:${mm}:${ss}`}
        </span>
      </span>
      <Link href="/checkout" className="text-[11.5px] text-[var(--color-brand2)] hover:underline">
        pick a window →
      </Link>
    </div>
  );
}
