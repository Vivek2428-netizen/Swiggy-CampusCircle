"use client";

import { useState } from "react";

/**
 * One explicit refresh for every app. SSE normally keeps the screen live, but
 * a demo screen-share can lose a connection (sleeping laptop, blocked proxy).
 * This button always forces a fresh server render, on customer, partner and
 * admin surfaces.
 */
export function RefreshButton({ label = "Refresh", compact = false }: { label?: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false);

  async function reload() {
    setBusy(true);
    try {
      await fetch("/api/health", { cache: "no-store" });
    } catch {
      /* offline — a reload may still recover from cache */
    }
    window.location.reload();
  }

  return (
    <button
      type="button"
      onClick={reload}
      disabled={busy}
      title="Reload live orders, runs and payment status"
      className={`btn btn-ghost ${compact ? "!px-2.5 !py-1.5 !text-[10.5px]" : "btn-sm"} ${busy ? "opacity-60" : ""}`}
    >
      <span aria-hidden className={`inline-block ${busy ? "animate-spin" : ""}`}>
        ↻
      </span>{" "}
      {busy ? "Refreshing…" : label}
    </button>
  );
}
