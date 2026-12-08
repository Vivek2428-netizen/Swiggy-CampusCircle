"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { DROP_POINTS, RESTAURANTS } from "./data";
import { buildQuote } from "./pricing";
import { listSlots } from "./slots";
import type { CartLine, FulfilmentMode, Quote } from "./types";

interface Ctx {
  lines: CartLine[];
  mode: FulfilmentMode;
  tip: number;
  coupon: string | null;
  dropPoint: string;
  slotId: string;
  hydrated: boolean;
  quote: Quote;
  batchSize: number;
  favourites: string[];
  toggleFav: (restaurantId: string, itemId: string) => void;
  qtyOf: (restaurantId: string, itemId: string) => number;
  add: (restaurantId: string, itemId: string, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  clear: () => void;
  setMode: (m: FulfilmentMode) => void;
  setTip: (n: number) => void;
  setCoupon: (c: string | null) => void;
  setDropPoint: (d: string) => void;
  setSlotId: (id: string) => void;
  place: (
    email: string,
    note?: string,
    slot?: string,
    paymentRef?: string,
    paymentMethod?: "upi" | "cod"
  ) => Promise<{ order: import("./types").PublicOrder; accessToken?: string }>;
  reset: () => void;
}

const CartCtx = createContext<Ctx | null>(null);
// v4 is a personal cart: no members, no split lines. The old key is ignored.
const KEY = "swiggy-circles-v4";

export function CircleProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [mode, setMode] = useState<FulfilmentMode>("hub");
  const [tip, setTip] = useState(0);
  const [coupon, setCoupon] = useState<string | null>(null);
  const [dropPoint, setDropPoint] = useState(DROP_POINTS[0].id);
  const [slotId, setSlotIdState] = useState("now");
  const [favourites, setFavourites] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [batchSize, setBatchSize] = useState(1);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw);
        setLines(Array.isArray(s.lines) ? s.lines.filter((l: CartLine) => l.itemId) : []);
        setMode(s.mode === "door" ? "door" : "hub");
        setTip(Number(s.tip) || 0);
        setCoupon(typeof s.coupon === "string" ? s.coupon : null);
        setDropPoint(s.dropPoint ?? DROP_POINTS[0].id);
        setSlotIdState(s.slotId ?? "now");
        setFavourites(Array.isArray(s.favourites) ? s.favourites : []);
      }
    } catch {
      /* ignore corrupt storage */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(KEY, JSON.stringify({ lines, mode, tip, coupon, dropPoint, slotId, favourites }));
    } catch {
      /* storage full / private mode */
    }
  }, [lines, mode, tip, coupon, dropPoint, slotId, favourites, hydrated]);

  // How many orders already sit in the selected run. Display only: the price
  // never depends on someone else paying.
  useEffect(() => {
    if (!hydrated) return;
    let alive = true;
    fetch(`/api/runs?slotId=${encodeURIComponent(slotId)}`)
      .then((r) => r.json())
      .then((j) => {
        if (!alive) return;
        const run = (j.runs ?? []).find((x: { slotId: string }) => x.slotId === slotId);
        setBatchSize(Math.max(1, run?.orders ?? 1));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [slotId, hydrated]);

  const limitFor = useCallback((restaurantId: string, itemId: string) => {
    const r = RESTAURANTS.find((x) => x.id === restaurantId);
    return r?.menu.find((m) => m.id === itemId)?.maxQty ?? 6;
  }, []);

  const add = useCallback(
    (restaurantId: string, itemId: string, qty = 1) => {
      const key = `${restaurantId}::${itemId}`;
      const cap = limitFor(restaurantId, itemId);
      setLines((prev) => {
        const found = prev.find((l) => l.key === key);
        if (found) return prev.map((l) => (l.key === key ? { ...l, qty: Math.min(cap, l.qty + qty) } : l));
        return [...prev, { key, restaurantId, itemId, qty: Math.min(cap, qty) }];
      });
    },
    [limitFor]
  );

  const qtyOf = useCallback(
    (restaurantId: string, itemId: string) =>
      lines.find((l) => l.restaurantId === restaurantId && l.itemId === itemId)?.qty ?? 0,
    [lines]
  );

  const toggleFav = useCallback((restaurantId: string, itemId: string) => {
    const key = `${restaurantId}:${itemId}`;
    setFavourites((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }, []);

  const setQty = useCallback(
    (key: string, qty: number) => {
      setLines((prev) => {
        const line = prev.find((l) => l.key === key);
        const cap = line ? limitFor(line.restaurantId, line.itemId) : 99;
        const next = Math.min(cap, qty);
        return next <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, qty: next } : l));
      });
    },
    [limitFor]
  );

  const clear = useCallback(() => setLines([]), []);

  const setSlotId = useCallback((id: string) => {
    setSlotIdState(id);
    // A late run carries a surcharge; switching back clears it automatically
    // because the quote recomputes from the slot.
    try {
      const slots = listSlots();
      const slot = slots.find((s) => s.id === id);
      if (slot?.status === "late") setTip((t) => t);
    } catch {
      /* server renders the authoritative quote anyway */
    }
  }, []);

  const lateFee = useMemo(() => {
    const slot = listSlots().find((s) => s.id === slotId);
    return slot?.status === "late" ? slot.lateFee : 0;
  }, [slotId]);

  const quote = useMemo(
    () => buildQuote({ lines, mode, tip, coupon, lateFee, batchSize }),
    [lines, mode, tip, coupon, lateFee, batchSize]
  );

  const place = useCallback(
    async (email: string, note?: string, slot?: string, paymentRef?: string, paymentMethod: "upi" | "cod" = "upi") => {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email,
          note,
          slotId: slot ?? slotId,
          mode,
          coupon,
          tip,
          paymentMethod,
          paymentRef,
          dropPointId: dropPoint,
          lines: lines.map((l) => ({
            restaurantId: l.restaurantId,
            itemId: l.itemId,
            qty: l.qty,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        const err = new Error(json?.error ?? "Could not place the order.") as Error & { status?: number; code?: string };
        err.status = res.status;
        err.code = json?.code;
        throw err;
      }
      const order = json.order as import("./types").PublicOrder;
      const accessToken = json.accessToken as string | undefined;
      if (accessToken && typeof window !== "undefined") {
        try {
          const key = "sc_order_tokens";
          const map = JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, string>;
          map[order.id] = accessToken;
          const ids = Object.keys(map).slice(-20);
          localStorage.setItem(key, JSON.stringify(Object.fromEntries(ids.map((id) => [id, map[id]]))));
        } catch {
          /* private mode */
        }
      }
      setLines([]);
      return { order, accessToken };
    },
    [lines, mode, coupon, tip, slotId, dropPoint]
  );

  const reset = useCallback(() => {
    setLines([]);
    setMode("hub");
    setTip(0);
    setCoupon(null);
    setDropPoint(DROP_POINTS[0].id);
    setSlotIdState("now");
    setFavourites([]);
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* noop */
    }
  }, []);

  const value: Ctx = {
    lines,
    mode,
    tip,
    coupon,
    dropPoint,
    slotId,
    hydrated,
    quote,
    batchSize,
    favourites,
    toggleFav,
    qtyOf,
    add,
    setQty,
    clear,
    setMode,
    setTip,
    setCoupon,
    setDropPoint,
    setSlotId,
    place,
    reset,
  };

  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

export function useCircle() {
  const ctx = useContext(CartCtx);
  if (!ctx) throw new Error("useCircle must be used inside <CircleProvider>");
  return ctx;
}

export function lineDetails(lines: CartLine[]) {
  return lines
    .map((l) => {
      const r = RESTAURANTS.find((x) => x.id === l.restaurantId);
      const item = r?.menu.find((m) => m.id === l.itemId);
      if (!r || !item) return null;
      return { ...l, item, restaurant: r };
    })
    .filter(Boolean) as {
    key: string;
    restaurantId: string;
    itemId: string;
    qty: number;
    item: (typeof RESTAURANTS)[number]["menu"][number];
    restaurant: (typeof RESTAURANTS)[number];
  }[];
}

export { DROP_POINTS };
