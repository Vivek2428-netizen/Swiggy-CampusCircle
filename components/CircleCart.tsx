"use client";

import Link from "next/link";
import { useCircle, lineDetails } from "@/lib/store";
import { QuotePanel } from "@/components/QuotePanel";
import { inr } from "@/lib/format";

export function CircleCart({ compact = false }: { compact?: boolean }) {
  const { lines, quote, setQty, clear } = useCircle();
  const details = lineDetails(lines);
  const byRestaurant = details.reduce<{ restaurant: (typeof details)[number]["restaurant"]; rows: typeof details }[]>(
    (acc, d) => {
      const found = acc.find((g) => g.restaurant.id === d.restaurantId);
      if (found) found.rows.push(d);
      else acc.push({ restaurant: d.restaurant, rows: [d] });
      return acc;
    },
    []
  );

  return (
    <div className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
        <div>
          <p className="text-[12.5px] font-semibold">Your cart</p>
          <p className="text-[10px] text-[var(--color-faint)]">
            {quote.uniqueItems} dishes · {quote.itemCount} items
          </p>
        </div>
        <button onClick={clear} className="text-[10px] text-[var(--color-faint)] hover:text-white">
          Clear
        </button>
      </div>

      <div className={`${compact ? "max-h-[240px]" : "max-h-[320px]"} overflow-y-auto px-3 py-2`}>
        {details.length === 0 && (
          <div className="px-2 py-7 text-center">
            <p className="text-[11.5px] text-[var(--color-soft)]">The cart is empty.</p>
            <p className="mt-1 text-[10px] text-[var(--color-faint)]">Add a dish; the batch fee moves with your basket.</p>
          </div>
        )}
        {byRestaurant.map(({ restaurant, rows }) => (
          <div key={restaurant.id} className="mb-3">
            <div className="flex items-center gap-1.5 px-1 py-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={restaurant.image} alt="" className="h-4 w-4 rounded object-cover" />
              <span className="text-[10px] font-semibold text-[var(--color-soft)]">{restaurant.name}</span>
              <span className="ml-auto text-[9px] text-[var(--color-faint)]">batch {restaurant.batchEtaMins}m</span>
            </div>
            {rows.map((d) => (
              <div key={d.key} className="flex items-center gap-2 rounded-lg px-1 py-1.5 hover:bg-white/3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-medium">{d.item.name}</p>
                  <p className="text-[9px] text-[var(--color-faint)]">{inr(d.item.price)} each</p>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => setQty(d.key, d.qty - 1)} className="grid h-5 w-5 place-items-center rounded border border-white/12 text-[10px] text-[var(--color-soft)]">
                    −
                  </button>
                  <span className="tabular w-3 text-center text-[10.5px]">{d.qty}</span>
                  <button onClick={() => setQty(d.key, d.qty + 1)} className="grid h-5 w-5 place-items-center rounded border border-white/12 text-[10px] text-[var(--color-soft)]">
                    +
                  </button>
                </div>
                <span className="tabular w-10 text-right text-[10.5px] font-semibold">{inr(d.item.price * d.qty)}</span>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="border-t border-white/8 px-4 pt-3">
        <QuotePanel quote={quote} compact />
      </div>

      <div className="px-3 pb-3 pt-2">
        <Link href="/checkout" className={`btn btn-primary w-full !py-2.5 ${quote.uniqueItems === 0 ? "pointer-events-none opacity-40" : ""}`}>
          Review & pay · {inr(quote.total)}
        </Link>
        <div className="mt-1.5 flex items-center justify-between px-1 text-[9.5px] text-[var(--color-faint)]">
          <Link href="/copilot" className="hover:text-white">
            Need a suggestion?
          </Link>
          <Link href="/track" className="hover:text-white">
            Track a live order →
          </Link>
        </div>
      </div>
    </div>
  );
}

export function CartBar() {
  const { quote } = useCircle();
  if (quote.uniqueItems === 0) return null;
  return (
    <div className="fixed inset-x-3 bottom-3 z-40 lg:hidden">
      <Link href="/checkout" className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-[#ff8a2b] to-[#ff5a00] px-4 py-3 text-[#190a02] shadow-[0_18px_40px_-12px_rgba(255,106,0,0.8)]">
        <div>
          <p className="text-[11.5px] font-bold">
            {quote.itemCount} items · {quote.uniqueItems} dishes
          </p>
          <p className="text-[9.5px] font-medium opacity-80">Delivery {inr(quote.deliveryFee)} · paid once</p>
        </div>
        <span className="text-[13px] font-bold">{inr(quote.total)} →</span>
      </Link>
    </div>
  );
}
