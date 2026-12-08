"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { findRestaurant, RESTAURANTS, itemsForCollection } from "@/lib/data";
import { DishCard } from "@/components/DishCard";
import { DishSheet } from "@/components/DishSheet";
import { CircleCart, CartBar } from "@/components/CircleCart";
import { inr } from "@/lib/format";
import type { MenuItem } from "@/lib/types";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "best", label: "Bestsellers" },
  { id: "veg", label: "Veg" },
  { id: "nonveg", label: "Non-veg" },
  { id: "budget", label: "Under ₹150" },
] as const;

export default function RestaurantPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const restaurant = findRestaurant(params.id);

  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [q, setQ] = useState("");
  const [sheet, setSheet] = useState<MenuItem | null>(null);

  useEffect(() => {
    if (!restaurant) return;
    const id = new URLSearchParams(window.location.search).get("item");
    if (id) {
      const found = restaurant.menu.find((m) => m.id === id);
      if (found) setSheet(found);
    }
  }, [restaurant]);

  const menu = useMemo(() => {
    if (!restaurant) return [];
    return restaurant.menu.filter((m) => {
      if (filter === "best" && !m.bestseller) return false;
      if (filter === "veg" && m.diet !== "veg") return false;
      if (filter === "nonveg" && m.diet === "veg") return false;
      if (filter === "budget" && m.price > 150) return false;
      if (q && !`${m.name} ${m.desc} ${(m.tags ?? []).join(" ")}`.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    });
  }, [restaurant, filter, q]);

  if (!restaurant) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-24 text-center">
        <p className="text-[15px] font-semibold">That kitchen is not on the roster.</p>
        <Link href="/store" className="btn btn-primary mt-4">
          Back to all kitchens
        </Link>
      </div>
    );
  }

  const also = itemsForCollection("bestseller")
    .filter((d) => d.restaurantId !== restaurant.id)
    .slice(0, 4);

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pb-24 pt-4 sm:px-6">
      <button onClick={() => router.push("/store")} className="text-[11.5px] text-[var(--color-soft)] hover:text-white">
        ← All kitchens
      </button>

      {/* restaurant hero */}
      <section className="relative mt-3 overflow-hidden rounded-3xl border border-white/8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={restaurant.image} alt={restaurant.name} className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#07070a] via-[#07070a]/88 to-[#07070a]/25" />
        <div className="relative px-6 py-7 sm:px-8">
          <div className="flex flex-wrap items-center gap-1.5">
            {restaurant.badge && <span className="pill pill-brand">{restaurant.badge}</span>}
            {restaurant.vegOnly && <span className="pill pill-mint">Pure veg</span>}
            {restaurant.lateNight && <span className="pill">🌙 Open past midnight</span>}
            <span className="pill">MCP menu cache</span>
          </div>
          <h1 className="display mt-3 text-[clamp(1.9rem,4vw,3rem)]">{restaurant.name}</h1>
          <p className="mt-1.5 text-[12.5px] text-[var(--color-soft)]">
            {restaurant.cuisines.join(" · ")} · {restaurant.area} · {restaurant.distanceKm} km from Gate 2
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <span className="flex items-center gap-1 rounded-lg bg-[var(--color-mint)] px-2 py-1 text-[11.5px] font-bold text-[#04120c]">
              ★ {restaurant.rating}
            </span>
            <span className="text-[10.5px] text-[var(--color-faint)]">{restaurant.ratingCount.toLocaleString("en-IN")} ratings</span>
            <span className="text-[10.5px] text-[var(--color-faint)]">·</span>
            <span className="text-[10.5px] text-[var(--color-soft)]">{inr(restaurant.costForTwo ?? 300)} for two</span>
            <span className="text-[10.5px] text-[var(--color-faint)]">·</span>
            <span className="text-[10.5px] text-[var(--color-soft)]">solo {restaurant.etaMins} min</span>
            <span className="pill pill-mint !text-[10px]">⚡ batch {restaurant.batchEtaMins} min</span>
          </div>
          {restaurant.offer && (
            <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-dashed border-[var(--color-brand)]/50 bg-[var(--color-brand)]/8 px-3 py-1.5">
              <span className="text-[13px]">🏷️</span>
              <p className="text-[11.5px] font-semibold text-[var(--color-brand2)]">{restaurant.offer}</p>
              <span className="text-[9.5px] text-[var(--color-faint)]">auto-applied at checkout</span>
            </div>
          )}
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_344px]">
        <div>
          {/* menu controls */}
          <div className="sticky top-16 z-20 -mx-1 flex flex-wrap items-center gap-2 rounded-2xl border border-white/8 bg-[#0b0c11]/92 px-2 py-2 backdrop-blur-xl">
            <div className="flex flex-1 items-center gap-2 px-1">
              <span className="text-[12px] text-[var(--color-faint)]">⌕</span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={`Search ${restaurant.name}'s menu`}
                className="w-full bg-transparent text-[12px] outline-none placeholder:text-[var(--color-faint)]"
              />
            </div>
            <div className="no-scrollbar flex gap-1 overflow-x-auto">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition ${
                    filter === f.id
                      ? "border-[var(--color-brand)]/60 bg-[var(--color-brand)]/14 text-white"
                      : "border-white/10 text-[var(--color-soft)] hover:border-white/25"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-2">
            <div className="flex items-center justify-between px-1 pb-1 pt-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--color-faint)]">
                {filter === "all" ? "The full menu" : FILTERS.find((f) => f.id === filter)?.label}
              </p>
              <p className="text-[10px] text-[var(--color-faint)]">{menu.length} dishes</p>
            </div>
            {menu.map((m) => (
              <DishCard
                key={m.id}
                item={m}
                restaurantId={restaurant.id}
                restaurantName={restaurant.name}
                onOpen={() => setSheet(m)}
              />
            ))}
            {menu.length === 0 && (
              <div className="panel mt-3 p-8 text-center">
                <p className="text-[12.5px] font-semibold">Nothing matches that filter.</p>
                <button
                  onClick={() => {
                    setQ("");
                    setFilter("all");
                  }}
                  className="btn btn-ghost btn-sm mt-3"
                >
                  Show the full menu
                </button>
              </div>
            )}
          </div>

          {/* also near you */}
          <section className="mt-8">
            <p className="text-[13.5px] font-semibold">Also popular with this circle</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {also.map((d) => (
                <Link
                  key={`${d.restaurantId}-${d.id}`}
                  href={`/store/${d.restaurantId}`}
                  className="flex items-center gap-2.5 rounded-xl border border-white/8 bg-white/3 p-2 transition hover:border-white/20"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={d.image} alt="" className="h-11 w-11 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-medium">{d.name}</p>
                    <p className="text-[9.5px] text-[var(--color-faint)]">{d.restaurantName}</p>
                  </div>
                  <span className="tabular text-[11px] font-semibold">{inr(d.price)}</span>
                </Link>
              ))}
            </div>
          </section>

          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-1 rounded-xl border border-white/8 bg-white/2 px-4 py-3 text-[10px] text-[var(--color-faint)]">
            <span>FSSAI 12422998000123</span>
            <span>·</span>
            <span>{RESTAURANTS.length} kitchens on the campus roster</span>
            <span>·</span>
            <span>Menu refreshed from MCP 2 min ago</span>
          </div>
        </div>

        <div className="hidden lg:sticky lg:top-20 lg:block lg:self-start">
          <CircleCart />
          <div className="panel mt-3 p-4">
            <p className="text-[10px] uppercase tracking-[0.16em] text-[var(--color-faint)]">Drop point</p>
            <p className="mt-1 text-[11.5px] font-semibold">{restaurant.area} → Gate 2 counter</p>
            <p className="mt-1 text-[10px] leading-relaxed text-[var(--color-soft)]">
              This kitchen joins the 12:30 batch. Cut-off is 78 minutes before the batch leaves the hub.
            </p>
          </div>
        </div>
      </div>

      <CartBar />
      <DishSheet open={!!sheet} onClose={() => setSheet(null)} restaurantId={restaurant.id} item={sheet} />
    </div>
  );
}
