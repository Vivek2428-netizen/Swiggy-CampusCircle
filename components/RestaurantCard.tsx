"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCircle } from "@/lib/store";
import { inr } from "@/lib/format";
import type { Restaurant } from "@/lib/types";

/** The ⋯ menu under a kitchen picture: open, add its bestseller, copy, share. */
function KitchenMenu({ restaurant }: { restaurant: Restaurant }) {
  const router = useRouter();
  const { add } = useCircle();
  const [note, setNote] = useState("");
  const bestseller = restaurant.menu.find((m) => m.bestseller) ?? restaurant.menu[0];

  function close(e: React.MouseEvent) {
    const details = (e.currentTarget as HTMLElement).closest("details");
    if (details) details.open = false;
  }

  return (
    <details className="dish-menu" onClick={(e) => e.stopPropagation()}>
      <summary aria-label={`More options for ${restaurant.name}`} title="More options">
        ⋯
      </summary>
      <div className="dish-menu-panel" role="menu">
        <p className="dish-menu-head">{restaurant.name}</p>
        <button
          role="menuitem"
          onClick={(e) => {
            e.stopPropagation();
            router.push(`/store/${restaurant.id}`);
            close(e);
          }}
        >
          <span>▤</span> Open full menu
        </button>
        {bestseller && (
          <button
            role="menuitem"
            onClick={(e) => {
              e.stopPropagation();
              add(restaurant.id, bestseller.id);
              setNote(`${bestseller.name} added`);
              close(e);
            }}
          >
            <span>＋</span> Add {bestseller.name.length > 22 ? `${bestseller.name.slice(0, 22)}…` : bestseller.name}
          </button>
        )}
        <button
          role="menuitem"
          onClick={async (e) => {
            e.stopPropagation();
            try {
              await navigator.clipboard?.writeText(`${window.location.origin}/store/${restaurant.id}`);
              setNote("Link copied");
              window.setTimeout(() => setNote(""), 1600);
            } catch {
              setNote("Could not copy");
            }
            close(e);
          }}
        >
          <span>↗</span> Copy share link
        </button>
        {note && <p className="dish-menu-note">{note}</p>}
      </div>
    </details>
  );
}

export function RestaurantCard({
  restaurant,
  compact = false,
  delay = 0,
}: {
  restaurant: Restaurant;
  compact?: boolean;
  delay?: number;
}) {
  return (
    <div
      className="fade-up group relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/8 bg-[#0f1016] transition duration-300 hover:-translate-y-1 hover:border-white/22 hover:shadow-[0_30px_60px_-30px_rgba(0,0,0,0.9)]"
      style={{ animationDelay: `${delay}ms` }}
    >
      <Link href={`/store/${restaurant.id}`} className="absolute inset-0 z-0" aria-label={`Open ${restaurant.name}`} />

      <div className={`pointer-events-none relative z-10 w-full overflow-hidden rounded-t-2xl bg-white/4 ${compact ? "h-[126px]" : "h-[168px]"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={restaurant.image}
          alt={restaurant.name}
          loading="lazy"
          className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.06]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0f1016] via-[#0f1016]/10 to-transparent" />
        {restaurant.badge && (
          <span className="absolute left-2.5 top-2.5 rounded-md bg-[#0b0c11]/80 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-white/90 backdrop-blur">
            {restaurant.badge}
          </span>
        )}
        <span className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-md bg-[var(--color-mint)] px-1.5 py-0.5 text-[10px] font-bold text-[#04120c]">
          ★ {restaurant.rating}
        </span>
        {restaurant.offer && (
          <div className="absolute inset-x-2.5 bottom-2 truncate rounded-md bg-gradient-to-r from-[var(--color-brand)] to-[#ff8a2b] px-2 py-1 text-[10px] font-bold text-[#190a02]">
            {restaurant.offer}
          </div>
        )}
      </div>

      <div className="pointer-events-none relative z-10 flex flex-1 flex-col p-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-1 text-[13.5px] font-semibold tracking-[-0.01em]">{restaurant.name}</h3>
          {restaurant.vegOnly && <span className="mt-0.5 shrink-0 text-[9px] font-bold text-[var(--color-mint)]">PURE VEG</span>}
        </div>
        <p className="mt-0.5 line-clamp-1 text-[10.5px] text-[var(--color-faint)]">
          {restaurant.cuisines.join(" · ")} · {restaurant.area}
        </p>
        <div className="mt-2 flex items-center gap-2 text-[10.5px] text-[var(--color-soft)]">
          <span>{restaurant.distanceKm} km</span>
          <span className="h-2.5 w-px bg-white/15" />
          <span>{restaurant.etaMins} min solo</span>
          <span className="h-2.5 w-px bg-white/15" />
          <span>{inr(restaurant.costForTwo ?? 300)} for two</span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/6 pt-2">
          <span className="text-[10px] font-medium text-[var(--color-mint)]">
            ⚡ batched in {restaurant.batchEtaMins} min
          </span>
          <span className="flex items-center gap-1.5 text-[9.5px] text-[var(--color-faint)]">
            {restaurant.menu.length} dishes
            <span className="pointer-events-auto">
              <KitchenMenu restaurant={restaurant} />
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}

export function CollectionCard({ href, title, subtitle, image }: { href: string; title: string; subtitle: string; image: string }) {
  return (
    <Link
      href={href}
      className="group relative block h-[168px] w-[268px] shrink-0 overflow-hidden rounded-2xl border border-white/8"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} alt={title} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
      <div className="absolute inset-x-3 bottom-3">
        <p className="text-[13.5px] font-bold leading-tight">{title}</p>
        <p className="mt-0.5 line-clamp-1 text-[10px] text-white/65">{subtitle}</p>
      </div>
      <span className="absolute right-2.5 top-2.5 rounded-full border border-white/25 bg-black/40 px-2 py-0.5 text-[9px] font-semibold text-white/85 backdrop-blur transition group-hover:bg-white group-hover:text-black">
        View all →
      </span>
    </Link>
  );
}
