"use client";

import { DROP_POINTS, RESTAURANTS } from "@/lib/data";
import { project, routeFor } from "@/lib/orders";
import type { PublicOrder } from "@/lib/types";

const AREAS = [
  { name: "Mylapore", lat: 13.033, lng: 80.268 },
  { name: "Velachery", lat: 12.979, lng: 80.221 },
  { name: "Chromepet", lat: 12.951, lng: 80.146 },
  { name: "Pallavaram", lat: 12.967, lng: 80.149 },
  { name: "Tambaram", lat: 12.924, lng: 80.11 },
];

export function LiveMap({
  order,
  height = 380,
  compact = false,
}: {
  order?: PublicOrder | null;
  height?: number;
  compact?: boolean;
}) {
  const activeRoute = routeFor(order?.restaurantIds[0] ?? "r1");
  const rider = order ? { lat: order.riderLat, lng: order.riderLng } : null;
  const points = activeRoute.map((p) => project(p.lat, p.lng));
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const hub = project(DROP_POINTS[0].lat, DROP_POINTS[0].lng);

  return (
    <div
      className="relative overflow-hidden rounded-2xl border border-[var(--color-line)]"
      style={{ height, background: "#0a0c10" }}
    >
      <svg viewBox="0 0 1000 620" preserveAspectRatio="xMidYMid meet" className="h-full w-full">
        <defs>
          <linearGradient id="routeGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffb03a" />
            <stop offset="100%" stopColor="#ff5a00" />
          </linearGradient>
          <radialGradient id="riderGlow">
            <stop offset="0%" stopColor="#ff6a00" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#ff6a00" stopOpacity="0" />
          </radialGradient>
          <pattern id="mapGrid" width="52" height="52" patternUnits="userSpaceOnUse">
            <path d="M52 0H0V52" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
          </pattern>
        </defs>

        <rect width="1000" height="620" fill="#0a0c10" />
        <rect width="1000" height="620" fill="url(#mapGrid)" />

        {/* coastline */}
        <path
          d="M1000 0 L1000 620 L905 620 C930 520 915 430 940 320 C960 220 930 110 950 0 Z"
          fill="rgba(40,90,120,0.22)"
          stroke="rgba(80,150,190,0.25)"
        />
        <path d="M950 0 C930 110 960 220 940 320 C915 430 930 520 905 620" fill="none" stroke="rgba(90,170,210,0.35)" strokeWidth="2" />

        {/* arterial roads */}
        {[
          "M120 520 C300 470 380 380 560 340 C720 305 840 250 980 190",
          "M60 250 C240 260 400 300 520 400 C640 500 800 520 980 500",
          "M260 40 C300 180 360 260 420 360 C480 460 500 560 520 610",
          "M700 20 C660 150 640 240 600 340 C560 440 560 540 580 620",
        ].map((p, i) => (
          <path key={i} d={p} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={i % 2 ? 12 : 18} strokeLinecap="round" />
        ))}

        {/* area labels */}
        {AREAS.map((a) => {
          const p = project(a.lat, a.lng);
          return (
            <g key={a.name} opacity="0.7">
              <rect x={p.x - 4} y={p.y - 4} width="8" height="8" rx="2" fill="rgba(255,255,255,0.25)" />
              <text x={p.x + 10} y={p.y + 4} fill="rgba(255,255,255,0.42)" fontSize="15" fontFamily="Circles Sans, sans-serif">
                {a.name}
              </text>
            </g>
          );
        })}

        {/* kitchens */}
        {RESTAURANTS.map((r) => {
          const p = project(r.lat, r.lng);
          const isActive = order?.restaurantIds.includes(r.id);
          return (
            <g key={r.id}>
              <circle cx={p.x} cy={p.y} r={isActive ? 15 : 9} fill={isActive ? "rgba(255,176,58,0.18)" : "rgba(255,255,255,0.05)"} />
              <rect
                x={p.x - 6}
                y={p.y - 6}
                width="12"
                height="12"
                rx="3"
                fill={isActive ? "#ffb03a" : "rgba(255,255,255,0.35)"}
              />
            </g>
          );
        })}

        {/* hub */}
        <g>
          <circle cx={hub.x} cy={hub.y} r="46" fill="rgba(70,224,161,0.08)" />
          <circle cx={hub.x} cy={hub.y} r="20" fill="rgba(70,224,161,0.16)" stroke="rgba(70,224,161,0.55)" />
          <circle cx={hub.x} cy={hub.y} r="7" fill="#46e0a1" />
          {!compact && (
            <text x={hub.x + 30} y={hub.y + 5} fill="#8ff3c8" fontSize="15" fontWeight="600" fontFamily="Circles Sans, sans-serif">
              Campus · Gate 2
            </text>
          )}
        </g>

        {/* route */}
        <path d={d} fill="none" stroke="rgba(255,106,0,0.22)" strokeWidth="10" strokeLinecap="round" />
        <path d={d} fill="none" stroke="url(#routeGrad)" strokeWidth="3.5" strokeLinecap="round" className="route-dash" />

        {/* rider */}
        {rider &&
          (() => {
            const p = project(rider.lat, rider.lng);
            return (
              <g style={{ transition: "transform 1.1s linear" }}>
                <circle cx={p.x} cy={p.y} r="46" fill="url(#riderGlow)" />
                <circle cx={p.x} cy={p.y} r="16" fill="#ff6a00" stroke="#fff" strokeWidth="2.5" />
                <path
                  d={`M${p.x - 5} ${p.y + 3} L${p.x} ${p.y - 6} L${p.x + 5} ${p.y + 3}`}
                  stroke="#160b02"
                  strokeWidth="2.4"
                  fill="none"
                  strokeLinecap="round"
                />
              </g>
            );
          })()}
      </svg>

      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
        <span className="pill !bg-black/50 !backdrop-blur-md">
          <span className="live-dot" />
          Live map · Chennai
        </span>
        {order && (
          <span className="pill pill-brand !bg-black/60 !backdrop-blur-md">
            {order.stage === "DELIVERED" ? "Delivered" : `${order.minutesLeft} min out`}
          </span>
        )}
      </div>

    </div>
  );
}
