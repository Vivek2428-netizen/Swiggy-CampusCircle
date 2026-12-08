"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CATEGORIES, RESTAURANTS, findCollection, itemsForCollection } from "@/lib/data";
import { DishCard } from "@/components/DishCard";
import { DishSheet } from "@/components/DishSheet";
import { RestaurantCard } from "@/components/RestaurantCard";
import { CartBar } from "@/components/CircleCart";
import type { MenuItem } from "@/lib/types";

const SORTS = [
  { id: "popular", label: "Most ordered" },
  { id: "priceLow", label: "Price: low to high" },
  { id: "priceHigh", label: "Price: high to low" },
  { id: "rating", label: "Rating" },
] as const;

export default function CollectionPage() {
  const params = useParams<{ slug: string }>();
  const collection = findCollection(params.slug);
  const [sort, setSort] = useState<(typeof SORTS)[number]["id"]>("popular");
  const [vegOnly, setVegOnly] = useState(false);
  const [category, setCategory] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ restaurantId: string; item: MenuItem } | null>(null);

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("category");
    if (c && CATEGORIES.some((x) => x.id === c)) setCategory(c);
  }, []);

  const items = useMemo(() => {
    if (!collection) return [];
    let list = itemsForCollection(collection.kind);
    if (vegOnly) list = list.filter((i) => i.diet === "veg");
    if (category) {
      list = list.filter((i) => {
        const r = RESTAURANTS.find((x) => x.id === i.restaurantId);
        return r?.categories.includes(category) || (category === "late-night" && r?.lateNight);
      });
    }
    switch (sort) {
      case "priceLow":
        return [...list].sort((a, b) => a.price - b.price);
      case "priceHigh":
        return [...list].sort((a, b) => b.price - a.price);
      case "rating":
        return [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
      default:
        return [...list].sort((a, b) => Number(!!b.bestseller) - Number(!!a.bestseller));
    }
  }, [collection, sort, vegOnly, category]);

  if (!collection) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-24 text-center">
        <p className="text-[15px] font-semibold">That collection has moved.</p>
        <Link href="/store" className="btn btn-primary mt-4">
          Browse kitchens
        </Link>
      </div>
    );
  }

  const kitchens = RESTAURANTS.filter((r) => items.some((i) => i.restaurantId === r.id)).slice(0, 6);

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pb-24 pt-4 sm:px-6">
      <Link href="/store" className="text-[11.5px] text-[var(--color-soft)] hover:text-white">
        ← All kitchens
      </Link>

      <section className="relative mt-3 overflow-hidden rounded-3xl border border-white/8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={collection.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#07070a] via-[#07070a]/85 to-transparent" />
        <div className="relative px-6 py-9 sm:px-9">
          <span className="pill pill-brand">Collection</span>
          <h1 className="display mt-3 text-[clamp(2rem,4vw,3rem)]">{collection.title}</h1>
          <p className="mt-2 max-w-lg text-[12.5px] text-[var(--color-soft)]">{collection.subtitle}</p>
          <p className="mt-3 text-[11px] text-[var(--color-faint)]">{items.length} dishes · {kitchens.length} kitchens</p>
        </div>
      </section>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="no-scrollbar flex flex-1 gap-1 overflow-x-auto">
          <button
            onClick={() => setCategory(null)}
            className={`shrink-0 rounded-full border px-2.5 py-1 text-[10.5px] ${!category ? "border-[var(--color-brand)]/55 bg-[var(--color-brand)]/12 text-white" : "border-white/10 text-[var(--color-soft)]"}`}
          >
            All dishes
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategory(category === c.id ? null : c.id)}
              className={`shrink-0 rounded-full border px-2.5 py-1 text-[10.5px] ${category === c.id ? "border-[var(--color-brand)]/55 bg-[var(--color-brand)]/12 text-white" : "border-white/10 text-[var(--color-soft)]"}`}
            >
              {c.icon} {c.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => setVegOnly((v) => !v)}
          className={`rounded-full border px-2.5 py-1 text-[10.5px] ${vegOnly ? "border-[var(--color-mint)]/50 bg-[var(--color-mint)]/12 text-[var(--color-mint)]" : "border-white/10 text-[var(--color-soft)]"}`}
        >
          Pure veg
        </button>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as (typeof SORTS)[number]["id"])}
          className="rounded-full border border-white/10 bg-white/4 px-2.5 py-1 text-[10.5px] text-[var(--color-soft)] outline-none"
        >
          {SORTS.map((s) => (
            <option key={s.id} value={s.id} className="bg-[#14151c]">
              {s.label}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((d) => {
          const r = RESTAURANTS.find((x) => x.id === d.restaurantId)!;
          return (
            <DishCard
              key={`${d.restaurantId}-${d.id}`}
              item={d}
              restaurantId={d.restaurantId}
              restaurantName={r.name}
              layout="grid"
              onOpen={() => setSheet({ restaurantId: d.restaurantId, item: d })}
            />
          );
        })}
      </div>

      {items.length === 0 && (
        <div className="panel mt-4 p-10 text-center">
          <p className="text-[13px] font-semibold">Nothing in this rail with those filters.</p>
          <button
            onClick={() => {
              setVegOnly(false);
              setCategory(null);
            }}
            className="btn btn-ghost btn-sm mt-3"
          >
            Reset
          </button>
        </div>
      )}

      {kitchens.length > 0 && (
        <section className="mt-9">
          <p className="text-[15px] font-semibold">Kitchens behind this collection</p>
          <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {kitchens.map((r) => (
              <RestaurantCard key={r.id} restaurant={r} compact />
            ))}
          </div>
        </section>
      )}

      <CartBar />
      <DishSheet open={!!sheet} onClose={() => setSheet(null)} restaurantId={sheet?.restaurantId ?? "r1"} item={sheet?.item ?? null} />
    </div>
  );
}
