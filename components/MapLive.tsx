"use client";

import dynamic from "next/dynamic";

// Leaflet touches `window` at import time, so the map is client-only.
export const MapLive = dynamic(() => import("./MapCanvas").then((m) => m.MapCanvas), {
  ssr: false,
  loading: () => (
    <div className="grid h-[380px] place-items-center rounded-2xl border border-[var(--color-line)] bg-[#0a0c10] text-[12px] text-[var(--color-soft)]">
      Loading the live map…
    </div>
  ),
});
