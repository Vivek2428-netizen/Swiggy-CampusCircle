import { RIDERS } from "./data";
import { readDB, writeDBAsync } from "./db";
import type { StoredOrder } from "./types";

// A few live orders from other students, so the delivery app and the admin
// console are populated the moment a judge opens them. Seeds age naturally
// through the state machine and are rolled forward when every run has ended.

type SeedSpec = {
  id: string;
  name: string;
  email: string;
  userId: string;
  drop: [string, string];
  slot: [string, string, string]; // id, label, window
  restaurants: string[];
  /** [restaurantId, restaurantName, itemId, name, price, qty] */
  lines: [string, string, string, string, number, number][];
  ageSec: number;
  total: number;
  saved: number;
  rider: number;
  partner?: [string, string];
  otp: string;
  delivered?: boolean;
};

function makeSeed(o: SeedSpec): StoredOrder {
  const created = new Date(Date.now() - o.ageSec * 1000);
  const rider = RIDERS[o.rider % RIDERS.length];
  const itemTotal = o.lines.reduce((s, l) => s + l[4] * l[5], 0);
  const itemCount = o.lines.reduce((s, l) => s + l[5], 0);
  const headcount = o.lines.reduce((s, l) => s + l[5], 0);
  const dispatch = new Date(created.getTime() + 4 * 60_000);
  return {
    id: o.id,
    code: String(1000 + Math.floor(Math.random() * 9000)),
    accessToken: `${o.id.toLowerCase()}-demo-token`,
    userId: o.userId,
    userName: o.name,
    email: o.email,
    mode: "hub",
    dropPointId: o.drop[0],
    dropPointName: o.drop[1],
    restaurantIds: o.restaurants,
    lines: o.lines.map((l) => ({
      restaurantId: l[0],
      restaurantName: l[1],
      itemId: l[2],
      name: l[3],
      price: l[4],
      qty: l[5],
    })),
    itemTotal,
    deliveryFee: 9,
    platformFee: 4,
    gst: Math.round((itemTotal + 13) * 0.05 * 100) / 100,
    discount: 0,
    tip: 0,
    lateFee: 0,
    total: o.total,
    saved: o.saved,
    headcount,
    itemCount,
    payment: {
      method: "UPI",
      status: "paid",
      amount: o.total,
      at: created.toISOString(),
      ref: `pay_${o.id.toLowerCase()}`,
    },
    createdAt: created.toISOString(),
    etaISO: new Date(created.getTime() + 240_000).toISOString(),
    rider: { ...rider },
    partnerId: o.partner?.[0],
    partnerName: o.partner?.[1],
    acceptedAt: o.partner ? new Date(created.getTime() + 45_000).toISOString() : undefined,
    handoverOtp: o.otp,
    deliveredAt: o.delivered ? new Date(created.getTime() + 240_000).toISOString() : undefined,
    emailStatus: { ok: true, simulated: true, to: o.email },
    mcp: { mode: "simulate", orderId: o.id, tools: ["get_food_cart", "search_restaurants", "place_food_order"] },
    slotId: o.slot[0],
    slotLabel: o.slot[1],
    slotWindow: o.slot[2],
    dispatchISO: dispatch.toISOString(),
  };
}

const SLOT_A: [string, string, string] = ["now", "Fastest run", "arrives ~32 min"];
const SLOT_B: [string, string, string] = ["run-demo-b", "Campus run", "1:10 pm – 1:32 pm"];

export async function ensureSeedOrders() {
  await ensureHistoryOrders();
  const db = readDB();
  const seeds = db.orders.filter((o) => o.id.startsWith("CIR-SEED-"));
  if (seeds.length > 0) {
    await reviveStaleSeeds();
    return;
  }

  const seed: StoredOrder[] = [
    makeSeed({
      id: "CIR-SEED-ANANYA",
      name: "Ananya R.",
      email: "ananya@campus.edu",
      userId: "u_seed_ananya",
      drop: ["gate2", "Gate 2 — Nandhini Stores counter"],
      slot: SLOT_A,
      restaurants: ["r1"],
      lines: [
        ["r1", "Ambur Star Biryani", "r1m1", "Ambur Chicken Biryani", 289, 1],
        ["r1", "Ambur Star Biryani", "r1m6", "Raita + Salan combo", 59, 1],
      ],
      ageSec: 122,
      total: 377,
      saved: 131,
      rider: 0,
      partner: ["dp_karthik", "Karthik S."],
      otp: "4417",
    }),
    makeSeed({
      id: "CIR-SEED-VIKRAM",
      name: "Vikram T.",
      email: "vikram@campus.edu",
      userId: "u_seed_vikram",
      drop: ["gate2", "Gate 2 — Nandhini Stores counter"],
      slot: SLOT_A,
      restaurants: ["r3"],
      lines: [
        ["r3", "Madras Fried Co.", "r3m1", "Crispy Chicken Burger", 179, 1],
        ["r3", "Madras Fried Co.", "r3m2", "Peri Peri Fries (large)", 139, 1],
      ],
      ageSec: 120,
      total: 348,
      saved: 118,
      rider: 0,
      partner: ["dp_karthik", "Karthik S."],
      otp: "8026",
    }),
    makeSeed({
      id: "CIR-SEED-MEERA",
      name: "Meera J.",
      email: "meera@campus.edu",
      userId: "u_seed_meera",
      drop: ["library", "Library annexe — Chai kiosk"],
      slot: SLOT_B,
      restaurants: ["r2"],
      lines: [
        ["r2", "Karpagambal Mess", "r2m1", "Full Meals (unlimited)", 180, 1],
        ["r2", "Karpagambal Mess", "r2m3", "Filter Coffee (tumbler)", 45, 1],
      ],
      ageSec: 38,
      total: 253,
      saved: 96,
      rider: 2,
      otp: "1934",
    }),
  ];

  await writeDBAsync((d) => {
    d.orders.push(...seed);
    d.meta.createdAt = new Date().toISOString();
  });
}

/**
 * Signed-in demo students get a believable order history, so the account and
 * admin dashboards are useful on first load instead of showing zeroes.
 */
export async function ensureHistoryOrders() {
  const db = readDB();
  if (db.orders.some((o) => o.id.startsWith("CIR-HIST-"))) return;

  const specs: SeedSpec[] = [
    {
      id: "CIR-HIST-1",
      name: "Arjun R.",
      email: "arjun@campus.edu",
      userId: "u_demo_arjun",
      drop: ["gate2", "Gate 2 — Nandhini Stores counter"],
      slot: SLOT_B,
      restaurants: ["r1"],
      lines: [
        ["r1", "Ambur Star Biryani", "r1m1", "Ambur Chicken Biryani", 289, 1],
        ["r1", "Ambur Star Biryani", "r1m6", "Raita + Salan combo", 59, 1],
      ],
      ageSec: 3 * 86400,
      total: 377,
      saved: 131,
      rider: 0,
      partner: ["dp_divya", "Divya M."],
      otp: "2288",
      delivered: true,
    },
    {
      id: "CIR-HIST-2",
      name: "Arjun R.",
      email: "arjun@campus.edu",
      userId: "u_demo_arjun",
      drop: ["blockC", "Block C — Warden's mess porch"],
      slot: SLOT_B,
      restaurants: ["r3"],
      lines: [
        ["r3", "Madras Fried Co.", "r3m1", "Crispy Chicken Burger", 179, 1],
        ["r3", "Madras Fried Co.", "r3m5", "Cold Coffee Shake", 119, 1],
      ],
      ageSec: 6 * 86400,
      total: 320,
      saved: 108,
      rider: 1,
      partner: ["dp_suresh", "Suresh K."],
      otp: "5510",
      delivered: true,
    },
    {
      id: "CIR-HIST-3",
      name: "Arjun R.",
      email: "arjun@campus.edu",
      userId: "u_demo_arjun",
      drop: ["library", "Library annexe — Chai kiosk"],
      slot: SLOT_B,
      restaurants: ["r2"],
      lines: [
        ["r2", "Karpagambal Mess", "r2m1", "Full Meals (unlimited)", 180, 1],
        ["r2", "Karpagambal Mess", "r2m3", "Filter Coffee (tumbler)", 45, 1],
      ],
      ageSec: 11 * 86400,
      total: 253,
      saved: 96,
      rider: 2,
      partner: ["dp_karthik", "Karthik S."],
      otp: "7043",
      delivered: true,
    },
  ];

  const history = specs.map((s) => makeSeed(s));
  await writeDBAsync((d) => {
    d.orders.push(...history);
  });
}

/**
 * The demo must never look dead. When every seeded run has finished, roll the
 * seeds forward: same students, same carts, fresh kitchen run.
 */
async function reviveStaleSeeds() {
  const now = Date.now();
  const db = readDB();
  const seeds = db.orders.filter((o) => o.id.startsWith("CIR-SEED-"));
  const anyActive = seeds.some((o) => now - Date.parse(o.createdAt) < 235_000);
  if (anyActive) return;
  // A real order placed in the last few minutes is the demo. Do not roll the
  // seeded students forward on top of it — that made a fresh checkout look
  // buried under "new" seed orders after a server restart.
  const recentReal = db.orders.some(
    (o) => !o.id.startsWith("CIR-") && now - Date.parse(o.createdAt) < 235_000
  );
  if (recentReal) return;
  await writeDBAsync((d) => {
    let n = 0;
    d.orders.forEach((o) => {
      if (!o.id.startsWith("CIR-SEED-")) return;
      const created = new Date(now - (16 + n * 44) * 1000);
      n += 1;
      o.createdAt = created.toISOString();
      o.etaISO = new Date(created.getTime() + 240_000).toISOString();
      o.dispatchISO = new Date(created.getTime() + 4 * 60_000).toISOString();
      o.deliveredAt = undefined;
      o.deliveryMailSent = false;
      o.manualStage = undefined;
    });
  });
}
