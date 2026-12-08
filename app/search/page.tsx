"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CATEGORIES, RESTAURANTS, searchCatalogue, type SearchHit } from "@/lib/data";
import { DishCard } from "@/components/DishCard";
import { DishSheet } from "@/components/DishSheet";
import { RestaurantCard } from "@/components/RestaurantCard";
import { inr } from "@/lib/format";
import type { MenuItem } from "@/lib/types";

const TRENDING = ["biryani", "dosa", "momos", "late night", "protein bowl", "under 150", "burger", "filter coffee"];

export default function SearchPage() {
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"all" | "dish" | "restaurant">("all");
  const [sheet, setSheet] = useState<{ restaurantId: string; item: MenuItem } | null>(null);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    const url = new URLSearchParams(window.location.search).get("q") ?? "";
    setQ(url);
    try {
      setRecent(JSON.parse(localStorage.getItem("sc_recent_searches") ?? "[]").slice(0, 6));
    } catch {
      /* ignore */
    }
  }, []);

  const hits = useMemo(() => searchCatalogue(q, 60), [q]);

  function commit(term: string) {
    setQ(term);
    const next = [term, ...recent.filter((r) => r !== term)].slice(0, 6);
    setRecent(next);
    try {
      localStorage.setItem("sc_recent_searches", JSON.stringify(next));
    } catch {
      /* ignore */
    }
    window.history.replaceState(null, "", `/search?q=${encodeURIComponent(term)}`);
  }

  const dishes = hits.filter((h) => h.type === "dish") as (SearchHit & { type: "dish" })[];
  const kitchens = hits.filter((h) => h.type === "restaurant");
  const suggested = useMemo(() => RESTAURANTS.slice(0, 3), []);

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pb-24 pt-5 sm:px-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          commit(q);
        }}
        className="flex items-center gap-2 rounded-2xl border border-white/12 bg-white/4 px-4 py-3 focus-within:border-[var(--color-brand)]/55"
      >
        <span className="text-[15px] text-[var(--color-faint)]">⌕</span>
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search 12 kitchens, 72 dishes, cuisines, offers…"
          className="w-full bg-transparent text-[14px] outline-none placeholder:text-[var(--color-faint)]"
        />
        {q && (
          <button type="button" onClick={() => setQ("")} className="text-[12px] text-[var(--color-faint)]">
            clear
          </button>
        )}
        <button className="btn btn-primary btn-sm">Search</button>
      </form>

      {!q && (
        <div className="mt-5 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--color-faint)]">Trending on campus</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {TRENDING.map((t) => (
                <button
                  key={t}
                  onClick={() => commit(t)}
                  className="rounded-full border border-white/10 bg-white/3 px-3 py-1.5 text-[11.5px] text-[var(--color-soft)] transition hover:border-[var(--color-brand)]/50 hover:text-white"
                >
                  {t}
                </button>
              ))}
            </div>

            {recent.length > 0 && (
              <>
                <p className="mt-6 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--color-faint)]">Recent</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {recent.map((t) => (
                    <button key={t} onClick={() => commit(t)} className="rounded-full border border-white/8 px-3 py-1.5 text-[11px] text-[var(--color-soft)] hover:text-white">
                      {t}
                    </button>
                  ))}
                </div>
              </>
            )}

            <p className="mt-6 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--color-faint)]">Browse by category</p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CATEGORIES.slice(0, 9).map((c) => (
                <Link
                  key={c.id}
                  href={`/collections/${c.id === "late-night" ? "late-night" : "bestsellers"}?category=${c.id}`}
                  className="flex items-center gap-2 rounded-xl border border-white/8 bg-white/3 px-3 py-2.5 text-[11.5px] hover:border-white/20"
                >
                  <span>{c.icon}</span>
                  {c.label}
                </Link>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--color-faint)]">Popular kitchens</p>
            <div className="mt-2 space-y-2">
              {suggested.map((r) => (
                <Link key={r.id} href={`/store/${r.id}`} className="flex items-center gap-3 rounded-xl border border-white/8 bg-white/3 p-2 hover:border-white/20">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.image} alt="" className="h-12 w-12 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-semibold">{r.name}</p>
                    <p className="text-[10px] text-[var(--color-faint)]">
                      ★ {r.rating} · {r.batchEtaMins} min batch
                    </p>
                  </div>
                  <span className="text-[10px] text-[var(--color-soft)]">{inr(r.costForTwo ?? 300)}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {q && (
        <>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12px] text-[var(--color-soft)]">
              <span className="font-semibold text-white">{hits.length}</span> results for “{q}”
            </p>
            <div className="flex gap-1">
              {(["all", "dish", "restaurant"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`rounded-full border px-2.5 py-1 text-[10.5px] capitalize ${
                    tab === t ? "border-[var(--color-brand)]/55 bg-[var(--color-brand)]/12 text-white" : "border-white/10 text-[var(--color-soft)]"
                  }`}
                >
                  {t === "dish" ? `Dishes (${dishes.length})` : t === "restaurant" ? `Kitchens (${kitchens.length})` : `All (${hits.length})`}
                </button>
              ))}
            </div>
          </div>

          {(tab === "all" || tab === "restaurant") && kitchens.length > 0 && (
            <section className="mt-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--color-faint)]">Kitchens</p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {kitchens.map((k) => {
                  const r = RESTAURANTS.find((x) => x.id === k.id);
                  return r ? <RestaurantCard key={k.id} restaurant={r} compact /> : null;
                })}
              </div>
            </section>
          )}

          {(tab === "all" || tab === "dish") && (
            <section className="mt-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--color-faint)]">Dishes</p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {dishes.map((d) => {
                  const r = RESTAURANTS.find((x) => x.id === d.restaurantId);
                  const menuItem = r?.menu.find((m) => m.id === d.itemId);
                  if (!r || !menuItem) return null;
                  return (
                    <DishCard
                      key={`${r.id}-${menuItem.id}`}
                      item={menuItem}
                      restaurantId={r.id}
                      restaurantName={r.name}
                      layout="grid"
                      onOpen={() => setSheet({ restaurantId: r.id, item: menuItem })}
                    />
                  );
                })}
              </div>
            </section>
          )}

          {hits.length === 0 && (
            <div className="panel mt-6 p-10 text-center">
              <p className="text-[14px] font-semibold">No dish or kitchen matches “{q}”.</p>
              <p className="mt-1 text-[11.5px] text-[var(--color-soft)]">Try biryani, dosa, momos or filter coffee.</p>
              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                {TRENDING.slice(0, 4).map((t) => (
                  <button key={t} onClick={() => commit(t)} className="pill hover:text-white">
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <DishSheet open={!!sheet} onClose={() => setSheet(null)} restaurantId={sheet?.restaurantId ?? "r1"} item={sheet?.item ?? null} />
    </div>
  );
}
