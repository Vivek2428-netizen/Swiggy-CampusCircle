// Domain types for the Swiggy CampusCircle prototype.
//
// Three apps, one domain:
//   • customer  — a personal cart placed into a time-limited campus run
//   • delivery  — a partner claims a whole run and hands each order over by OTP
//   • admin     — the password-gated control room
//
// There is no shared bill anywhere in this file. One order = one payer.

export type Diet = "veg" | "nonveg" | "egg";

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  /** Compare-at price for the strike-through (optional). */
  mrp?: number;
  diet: Diet;
  emoji: string;
  desc: string;
  bestseller?: boolean;
  prepMins: number;
  serves: number;
  image: string;
  /** Per-person cap, enforced in the UI and on the server. */
  maxQty?: number;
  tags?: string[];
  calories?: number;
  rating?: number;
  spicy?: 0 | 1 | 2;
  /** Sold-out items stay visible but cannot be added. */
  soldOut?: boolean;
}

export interface Restaurant {
  id: string;
  mcpId: string;
  name: string;
  area: string;
  cuisines: string[];
  rating: number;
  ratingCount: number;
  distanceKm: number;
  etaMins: number;
  batchEtaMins: number;
  lat: number;
  lng: number;
  menu: MenuItem[];
  image: string;
  offer?: string;
  badge?: string;
  vegOnly?: boolean;
  lateNight?: boolean;
  costForTwo?: number;
  categories: string[];
}

export interface Collection {
  slug: string;
  title: string;
  subtitle: string;
  image: string;
  kind: "bestseller" | "budget" | "late" | "veg" | "share" | "new";
}

/** One person's cart line. No member id: a cart belongs to its account. */
export interface CartLine {
  key: string;
  restaurantId: string;
  itemId: string;
  qty: number;
}

export type FulfilmentMode = "hub" | "door";

export interface Quote {
  itemTotal: number;
  deliveryFee: number;
  deliveryBase: number;
  platformFee: number;
  gst: number;
  tip: number;
  discount: number;
  /** Charged only when the chosen run has passed its cut-off. */
  lateFee: number;
  total: number;
  uniqueItems: number;
  itemCount: number;
  /** How many orders are already in the chosen run. Display only. */
  batchSize: number;
  /** Every extra fee applied to this basket, with the reason a student can read. */
  surcharges: { key: string; label: string; amount: number; detail: string }[];
  unlocks: { label: string; off: number; done: boolean }[];
  /** What the same basket would cost as a single, unscheduled order. */
  soloTotal: number;
  saved: number;
  opsCost: { soloPerOrder: number; batchPerOrder: number; savedPerOrder: number };
}

// ─── Server-side domain ─────────────────────────────────────────────────────

export type OrderStage =
  | "PLACED"
  | "BATCHING"
  | "COOKING"
  | "RIDER_ASSIGNED"
  | "PICKED_UP"
  | "EN_ROUTE"
  | "AT_DROP"
  | "DELIVERED";

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  room: string;
  salt: string;
  hash: string;
  createdAt: string;
  streakDays: number;
  totalSaved: number;
  ordersCount: number;
}

export interface OrderLine {
  restaurantId: string;
  restaurantName: string;
  itemId: string;
  name: string;
  qty: number;
  price: number;
}

/** A single payment record. There is exactly one per order. */
export interface PaymentRecord {
  method: string;
  /** "cod" = cash to the rider at handover; "pending" = UPI reference awaiting ops. */
  status: "paid" | "pending" | "cod" | "refunded";
  amount: number;
  at?: string;
  ref: string;
  /** UPI reference the payer pasted from their bank app. */
  utr?: string;
  /** True only after ops verify the UTR, or the rider collects cash at handover. */
  verified?: boolean;
  collectedAt?: string;
  verifiedBy?: string;
}

export interface StoredOrder {
  id: string;
  code: string;
  userId: string;
  userName: string;
  email: string;
  mode: FulfilmentMode;
  dropPointId: string;
  dropPointName: string;
  restaurantIds: string[];
  lines: OrderLine[];
  itemTotal: number;
  deliveryFee: number;
  platformFee: number;
  gst: number;
  discount: number;
  tip: number;
  lateFee: number;
  /** Small-basket, long-distance and fresh-cook add-ons, itemised. */
  surcharges?: { key: string; label: string; amount: number; detail: string }[];
  total: number;
  saved: number;
  /** People the food serves (sum of item serves), not payers. */
  headcount: number;
  itemCount: number;
  payment: PaymentRecord;
  createdAt: string;
  etaISO: string;
  rider: { id: string; name: string; rating: number; vehicle: string; phone: string };
  /** The partner who claimed this run. Absent until claimed. */
  partnerId?: string;
  partnerName?: string;
  acceptedAt?: string;
  /** 4-digit handover code; the rider types it to close the drop. */
  handoverOtp: string;
  emailStatus: { ok: boolean; simulated: boolean; to: string; error?: string };
  mcp: { mode: string; orderId: string; tools: string[] };
  note?: string;
  slotId?: string;
  slotLabel?: string;
  slotWindow?: string;
  dispatchISO?: string;
  deliveryMailSent?: boolean;
  cancelledAt?: string;
  deliveredAt?: string;
  /** Ops can push an order forward from the admin console. */
  manualStage?: OrderStage;
  /** Private bearer token: only the person who placed the order can reopen it. */
  accessToken?: string;
  /** Last known rider position pushed from the delivery app. */
  riderLatOverride?: number;
  riderLngOverride?: number;
  locationAt?: string;
}

export interface DeliveryPartner {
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
  salt: string;
  hash: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  orderId: string;
  from: "customer" | "rider";
  name: string;
  text: string;
  at: string;
}

export interface MailRecord {
  id: string;
  to: string;
  subject: string;
  kind: string;
  html: string;
  simulated: boolean;
  ok: boolean;
  error?: string;
  createdAt: string;
  orderId?: string;
}

export interface BatchInfo {
  id: string;
  size: number;
  meals: number;
  dispatchISO: string;
  window: string;
  partnerName?: string;
}

export interface PublicOrder extends StoredOrder {
  stage: OrderStage;
  stageIndex: number;
  progress: number;
  stageProgress: number;
  minutesLeft: number;
  riderLat: number;
  riderLng: number;
  /** Straight-line distance from the rider's last GPS ping to the drop point. */
  riderDistanceKm: number;
  /** Minutes at an urban two-wheeler average; always at least 1. */
  riderEtaMins: number;
  events: { at: string; stage: OrderStage; title: string; detail: string }[];
  batch: BatchInfo;
}
