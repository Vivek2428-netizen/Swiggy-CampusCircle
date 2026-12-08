"use client";

import { useEffect, useRef, useState } from "react";
import type { PublicOrder } from "./types";

export interface OpsSnapshot {
  active: number;
  ready: number;
  total: number;
  gov: number;
  saved: number;
  riders: number;
  batches: number;
  bags: number;
  soloTripsAvoided: number;
  hubLoad: { id: string; name: string; orders: number; capacity: number }[];
}

export interface CampusPulse {
  active: number;
  ready: number;
  batches: number;
  riders: number;
  meals: number;
  saved: number;
}

export interface AvailableRun {
  slotId: string;
  label: string;
  window: string;
  dispatchISO: string;
  orders: number;
  meals: number;
  itemCount: number;
  dropPoints: string[];
  payout: number;
  distanceKm: number;
}

export interface PartnerProfile {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
  zone: string;
  rating: number;
  deliveries: number;
  earnings: number;
  status: "available" | "on_run" | "offline";
  lat: number;
  lng: number;
}

interface LiveState {
  orders: PublicOrder[];
  pulse: CampusPulse | null;
  ops: OpsSnapshot | null;
  runs: AvailableRun[];
  partner: PartnerProfile | null;
  connected: boolean;
  at: string | null;
}

export type LiveScope = "mine" | "public" | "order" | "delivery" | "admin";

/**
 * One EventSource per tab.
 *
 * `public` carries counts only — never another student's order. `mine`,
 * `order`, `delivery` and `admin` are authorised server-side, so a changed
 * query string cannot widen what this tab is allowed to read.
 */
export function useLive(
  scope: LiveScope = "public",
  options: { enabled?: boolean; orderId?: string | null; token?: string | null } | boolean = {}
): LiveState {
  const opts = typeof options === "boolean" ? { enabled: options } : options;
  const enabled = opts.enabled ?? true;
  const orderId = opts.orderId ?? null;
  const token = opts.token ?? null;

  const [state, setState] = useState<LiveState>({
    orders: [],
    pulse: null,
    ops: null,
    runs: [],
    partner: null,
    connected: false,
    at: null,
  });
  const sourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!enabled) return;
    if (scope === "order" && !orderId) return;
    let closed = false;
    const qs = new URLSearchParams({ scope });
    if (orderId) qs.set("id", orderId);
    if (token) qs.set("token", token);
    const es = new EventSource(`/api/stream?${qs.toString()}`);
    sourceRef.current = es;

    es.onopen = () => setState((s) => ({ ...s, connected: true }));
    es.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (closed) return;
        setState({
          orders: data.orders ?? [],
          pulse: data.pulse ?? null,
          ops: data.ops ?? null,
          runs: data.runs ?? [],
          partner: data.partner ?? null,
          connected: true,
          at: data.at ?? null,
        });
      } catch {
        /* ignore malformed frame */
      }
    };
    es.onerror = () => {
      setState((s) => ({ ...s, connected: false }));
      // EventSource retries on its own; don't hammer it.
    };

    return () => {
      closed = true;
      es.close();
      sourceRef.current = null;
    };
  }, [scope, enabled, orderId, token]);

  return state;
}

/** Small helper for pages that only need their own order. */
export function useOrder(orderId: string | null, token?: string | null) {
  const { orders, connected } = useLive("order", { enabled: Boolean(orderId), orderId, token });
  return {
    order: orderId ? orders.find((o) => o.id === orderId) ?? null : null,
    connected,
  };
}
