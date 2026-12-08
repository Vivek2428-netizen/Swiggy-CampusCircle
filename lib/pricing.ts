import { ASSUMPTIONS, COUPONS, findItem, findRestaurant } from "./data";
import type { CartLine, FulfilmentMode, Quote } from "./types";

// ─── The pricing engine ──────────────────────────────────────────────────────
// One order, one payer. The batch does not split the bill; it lowers the
// delivery fee because the same rider carries every order in the run.
//
//   delivery = max(₹9, base − basket unlocks) + late fee (if the run is sealed)
//
// All of it is recomputed on the server when the order is placed, so the
// number on screen and the number stored cannot drift.

const BASE_FEE: Record<FulfilmentMode, number> = { hub: 29, door: 59 };
const PLATFORM_FEE = 4;
const GST_RATE = 0.05;
export const FEE_FLOOR = 9;
export const DEFAULT_LATE_FEE = 25;

// ─── Run economics a student can understand ─────────────────────────────────
// A campus run is cheap because one rider carries many orders. The price only
// moves for a reason the student can see: a tiny basket costs the same trip as
// a full one, a kitchen across town burns rider time, and a dish cooked to
// order holds the whole batch. The cut-off fee is passed in from the run.
export const SMALL_BASKET_MIN = 199;
export const SMALL_BASKET_FEE = 15;
export const LONG_DISTANCE_KM = 10;
export const LONG_DISTANCE_FEE = 12;
export const FRESH_COOK_MINS = 18;
export const FRESH_COOK_FEE = 8;

export interface Surcharge {
  key: string;
  label: string;
  amount: number;
  detail: string;
}

/** The same rules the checkout shows, in one place for server and client. */
export const RUN_RULES = [
  {
    key: "small-basket",
    title: "Small basket",
    amount: SMALL_BASKET_FEE,
    detail: `A cart under \u20b9${SMALL_BASKET_MIN} still takes a full rider stop. Add \u20b9${SMALL_BASKET_FEE}, or add a dish and the fee disappears.`,
  },
  {
    key: "long-distance",
    title: "Long-distance kitchen",
    amount: LONG_DISTANCE_FEE,
    detail: `A kitchen over ${LONG_DISTANCE_KM} km from campus gets \u20b9${LONG_DISTANCE_FEE} for the extra rider time.`,
  },
  {
    key: "fresh-cook",
    title: "Fresh-cook priority",
    amount: FRESH_COOK_FEE,
    detail: `A dish that needs ${FRESH_COOK_MINS}+ minutes is cooked to order, not held in the batch. \u20b9${FRESH_COOK_FEE}.`,
  },
  {
    key: "late-window",
    title: "Missed the cut-off",
    amount: DEFAULT_LATE_FEE,
    detail: `Joining after the kitchen seals adds \u20b9${DEFAULT_LATE_FEE}, so the kitchen can start a fresh batch for you.`,
  },
] as const;

export function unlockLadder(uniqueItems: number, itemTotal: number) {
  return [
    { label: "3+ distinct dishes in one run", off: 4, done: uniqueItems >= 3 },
    { label: "6+ distinct dishes in one run", off: 6, done: uniqueItems >= 6 },
    { label: `Basket over ₹499`, off: 4, done: itemTotal >= 499 },
    { label: `Basket over ₹799`, off: 4, done: itemTotal >= 799 },
  ];
}

export function feeFor(mode: FulfilmentMode, uniqueItems: number, itemTotal: number) {
  const off = unlockLadder(uniqueItems, itemTotal)
    .filter((u) => u.done)
    .reduce((s, u) => s + u.off, 0);
  return Math.max(FEE_FLOOR, BASE_FEE[mode] - off);
}

/** Coupon discount for a given subtotal. Validated again on the server. */
export function couponDiscount(code: string | null | undefined, itemTotal: number) {
  if (!code) return 0;
  const c = COUPONS[code.trim().toUpperCase()];
  if (!c) return 0;
  const raw = c.kind === "flat" ? c.value : itemTotal * c.value;
  const capped = c.cap ? Math.min(raw, c.cap) : raw;
  return Math.round(Math.min(capped, itemTotal * 0.5) * 100) / 100;
}

export interface QuoteInput {
  lines: CartLine[];
  mode: FulfilmentMode;
  tip?: number;
  coupon?: string | null;
  /** Non-zero when the selected run is past cut-off. */
  lateFee?: number;
  /** How many orders already sit in the run (display only). */
  batchSize?: number;
}

export function buildQuote({
  lines,
  mode,
  tip = 0,
  coupon = null,
  lateFee = 0,
  batchSize = 1,
}: QuoteInput): Quote {
  const priced = lines
    .map((l) => ({ ...l, item: findItem(l.restaurantId, l.itemId) }))
    .filter((l) => l.item);

  const itemTotal = priced.reduce((s, l) => s + l.item!.price * l.qty, 0);
  const uniqueItems = new Set(priced.map((l) => l.itemId)).size;
  const itemCount = priced.reduce((s, l) => s + l.qty, 0);
  const deliveryBase = BASE_FEE[mode];

  if (priced.length === 0) {
    return {
      itemTotal: 0,
      deliveryFee: 0,
      deliveryBase,
      platformFee: 0,
      gst: 0,
      tip: 0,
      discount: 0,
      lateFee: 0,
      total: 0,
      uniqueItems: 0,
      itemCount: 0,
      batchSize,
      surcharges: [],
      unlocks: unlockLadder(0, 0),
      soloTotal: 0,
      saved: 0,
      opsCost: {
        soloPerOrder: ASSUMPTIONS.soloRiderCost,
        batchPerOrder: batchCostPerOrder(),
        savedPerOrder: Math.round((ASSUMPTIONS.soloRiderCost - batchCostPerOrder()) * 10) / 10,
      },
    };
  }

  const unlocks = unlockLadder(uniqueItems, itemTotal);
  const deliveryFee = feeFor(mode, uniqueItems, itemTotal);

  // Only charge an add-on when the basket actually triggers the reason. Every
  // line is itemised on the bill, so the total never has an unexplained rupee.
  const farthestKm = Math.max(
    ...priced.map((l) => findRestaurant(l.restaurantId)?.distanceKm ?? 0)
  );
  const cookedToOrder = priced.some((l) => (l.item?.prepMins ?? 0) >= FRESH_COOK_MINS);
  const surcharges: Surcharge[] = [];
  if (itemTotal < SMALL_BASKET_MIN) {
    surcharges.push({
      key: "small-basket",
      label: "Small-basket stop",
      amount: SMALL_BASKET_FEE,
      detail: `Under \u20b9${SMALL_BASKET_MIN} in one cart`,
    });
  }
  if (farthestKm > LONG_DISTANCE_KM) {
    surcharges.push({
      key: "long-distance",
      label: "Long-distance kitchen",
      amount: LONG_DISTANCE_FEE,
      detail: `${farthestKm.toFixed(1)} km from campus`,
    });
  }
  if (cookedToOrder) {
    surcharges.push({
      key: "fresh-cook",
      label: "Fresh-cook priority",
      amount: FRESH_COOK_FEE,
      detail: `A dish needs ${FRESH_COOK_MINS}+ min, cooked to order`,
    });
  }
  const surchargeTotal = surcharges.reduce((s, x) => s + x.amount, 0);

  const gst = Math.round((itemTotal + deliveryFee + lateFee + surchargeTotal + PLATFORM_FEE) * GST_RATE * 100) / 100;
  const discount = couponDiscount(coupon, itemTotal);
  const total =
    Math.round((itemTotal + deliveryFee + lateFee + surchargeTotal + PLATFORM_FEE + gst + tip - discount) * 100) / 100;

  // The counterfactual: this basket delivered on its own, at the door, with no
  // run and no unlock. Used to show what the batch actually saved.
  const soloFees = BASE_FEE.door + 5;
  const soloGst = Math.round((itemTotal + soloFees) * GST_RATE * 100) / 100;
  const soloTotal = Math.round((itemTotal + soloFees + soloGst) * 100) / 100;

  return {
    itemTotal,
    deliveryFee,
    deliveryBase,
    platformFee: PLATFORM_FEE,
    gst,
    tip,
    discount,
    lateFee,
    total,
    uniqueItems,
    itemCount,
    batchSize,
    surcharges,
    unlocks,
    soloTotal,
    saved: Math.max(0, Math.round((soloTotal - total) * 100) / 100),
    opsCost: {
      soloPerOrder: ASSUMPTIONS.soloRiderCost,
      batchPerOrder: batchCostPerOrder(),
      savedPerOrder: Math.round((ASSUMPTIONS.soloRiderCost - batchCostPerOrder()) * 10) / 10,
    },
  };
}

export function batchCostPerOrder() {
  const a = ASSUMPTIONS;
  return (
    Math.round(((a.batchRunCost + a.batchOrdersPerRun * a.dropPointCost) / a.batchOrdersPerRun) * 10) / 10
  );
}

export function modelCampus(opts: { campuses: number; mealsPerDay: number; adoption: number }) {
  const a = ASSUMPTIONS;
  const { campuses, mealsPerDay, adoption } = opts;
  const days = 365;

  const soloMeals = mealsPerDay * (1 - adoption);
  const circleMeals = mealsPerDay * adoption * a.frequencyLift;
  const groupOrders = circleMeals / a.groupSize;

  const govDay = soloMeals * a.soloAov + groupOrders * a.groupBasket;
  const govBaseline = mealsPerDay * a.soloAov;

  const costDay = soloMeals * a.soloRiderCost + groupOrders * batchCostPerOrder();
  const costBaseline = mealsPerDay * a.soloRiderCost;

  const mealsDay = soloMeals + circleMeals;
  const ordersDay = soloMeals + groupOrders;

  return {
    mealsPerDay,
    ordersPerDay: ordersDay,
    coverageUplift: mealsDay / mealsPerDay - 1,
    govPerDay: govDay,
    govPerCampusYear: Math.round(govDay * days),
    govUplift: govDay / govBaseline - 1,
    govTotalYear: Math.round(govDay * days * campuses),
    govTotalCr: Math.round((govDay * days * campuses) / 1e7 * 10) / 10,
    deliveriesSavedPerDay: Math.round(mealsPerDay - ordersDay),
    deliveryCostPerOrderNow: costDay / ordersDay,
    deliveryCostPerOrderBaseline: costBaseline / mealsPerDay,
    deliveryCostPerMeal: costDay / mealsDay,
    deliveryCostPerMealBaseline: costBaseline / mealsPerDay,
    savingPerCampusYear: Math.round((costBaseline - costDay) * days),
    savingsTotalYear: Math.round((costBaseline - costDay) * days * campuses),
    coalescing: 1 - ordersDay / mealsDay,
    adoption,
  };
}
