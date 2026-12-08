// ─────────────────────────────────────────────────────────────────────────────
// Swiggy MCP client (server-only)
// ─────────────────────────────────────────────────────────────────────────────
// Swiggy Builders Club exposes 4 commerce servers over Streamable HTTP JSON-RPC.
// Food server: POST https://mcp.swiggy.com/food  (20 tools)
// Auth: OAuth 2.1 + PKCE — there is NO static API key. You bring a Bearer access
// token (≈5 days) from the Authenticate flow and refresh on 401 / JSON-RPC -32001.
//
// This module speaks the real protocol when SWIGGY_MCP_ACCESS_TOKEN is present,
// and returns contract-identical simulated results when it is not. The prototype
// therefore never breaks in a demo room with no wifi — but it also never lies
// about which mode it is in: every trace records `mode`.
// ─────────────────────────────────────────────────────────────────────────────

import { RESTAURANTS, CAMPUS, allMenuItems } from "./data";

export type McpMode = "live" | "simulated";

export interface ToolTrace {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  mode: McpMode;
  ok: boolean;
  ms: number;
  summary: string;
  note?: string;
}

const ENDPOINT = process.env.SWIGGY_MCP_URL || "https://mcp.swiggy.com/food";
const TOKEN = process.env.SWIGGY_MCP_ACCESS_TOKEN || "";
const PROTOCOL = "2025-06-18";

export function mcpConfigured() {
  return Boolean(TOKEN);
}

export function mcpStatus() {
  return {
    endpoint: ENDPOINT,
    mode: (TOKEN ? "live" : "simulated") as McpMode,
    protocol: PROTOCOL,
    tools: [
      "search_restaurants",
      "get_restaurant_menu",
      "search_menu",
      "update_food_cart",
      "get_food_cart",
      "fetch_food_coupons",
      "apply_food_coupon",
      "get_payment_options",
      "place_food_order",
      "track_food_order",
      "get_food_delivery_status",
      "get_food_order_details",
    ],
  };
}

/** Minimal SSE + JSON tolerant body reader (MCP streams responses). */
async function readJsonRpc(res: Response): Promise<any> {
  const text = await res.text();
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) return JSON.parse(trimmed);
  // Server-sent events: pick the last data: frame that parses.
  const frames = trimmed
    .split(/\r?\n/)
    .filter((l) => l.startsWith("data:"))
    .map((l) => l.slice(5).trim());
  for (let i = frames.length - 1; i >= 0; i--) {
    try {
      return JSON.parse(frames[i]);
    } catch {
      /* keep looking */
    }
  }
  throw new Error("Unparseable MCP response");
}

let sessionId: string | null = null;
let initialized = false;
let rpcId = 1;

async function rpc(method: string, params: unknown) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    authorization: `Bearer ${TOKEN}`,
  };
  if (sessionId) headers["mcp-session-id"] = sessionId;
  if (initialized) headers["mcp-protocol-version"] = PROTOCOL;

  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id: rpcId++, method, params }),
    signal: AbortSignal.timeout(9000),
  });
  const sid = res.headers.get("mcp-session-id");
  if (sid) sessionId = sid;
  if (!res.ok) throw new Error(`MCP HTTP ${res.status}`);
  const body = await readJsonRpc(res);
  if (body?.error) throw new Error(`MCP ${body.error.code}: ${body.error.message}`);
  return body?.result;
}

async function ensureSession() {
  if (initialized) return;
  await rpc("initialize", {
    protocolVersion: PROTOCOL,
    capabilities: {},
    clientInfo: { name: "swiggy-circles", version: "1.0.0" },
  });
  initialized = true;
}

// ─── Simulation (contract-identical shapes) ─────────────────────────────────
function simulate(tool: string, args: Record<string, any>): unknown {
  switch (tool) {
    case "search_restaurants": {
      const q = String(args.query ?? "").toLowerCase();
      const list = RESTAURANTS.filter(
        (r) =>
          !q ||
          r.name.toLowerCase().includes(q) ||
          r.cuisines.some((c) => c.toLowerCase().includes(q))
      );
      return {
        success: true,
        data: {
          restaurants: list.map((r) => ({
            restaurantId: r.mcpId,
            name: r.name,
            area: r.area,
            cuisines: r.cuisines,
            rating: r.rating,
            distanceKm: r.distanceKm,
            deliveryTimeMinutes: r.etaMins,
            availableForScheduled: true,
          })),
        },
      };
    }
    case "get_restaurant_menu": {
      const r = RESTAURANTS.find((x) => x.mcpId === args.restaurantId) ?? RESTAURANTS[0];
      return {
        success: true,
        data: {
          restaurantId: r.mcpId,
          items: r.menu.map((m) => ({
            itemId: m.id,
            name: m.name,
            price: m.price,
            category: "Recommended",
            isBestseller: Boolean(m.bestseller),
            isVeg: m.diet === "veg",
          })),
        },
      };
    }
    case "search_menu": {
      const q = String(args.query ?? "").toLowerCase();
      const hits = allMenuItems().filter(
        (m) => !q || m.name.toLowerCase().includes(q) || m.desc.toLowerCase().includes(q)
      );
      return {
        success: true,
        data: { items: hits.slice(0, 12).map((m) => ({ itemId: m.id, name: m.name, price: m.price, restaurantId: m.restaurantId })) },
      };
    }
    case "fetch_food_coupons":
      return {
        success: true,
        data: {
          coupons: [
            { code: "CIRCLE60", description: "₹60 off on carts above ₹499", minCart: 499, maxDiscount: 60 },
            { code: "HOSTEL20", description: "20% off up to ₹100 on scheduled campus runs", minCart: 299, maxDiscount: 100 },
          ],
        },
      };
    case "get_food_cart":
    case "update_food_cart":
      return {
        success: true,
        data: {
          cartId: "cart_demo_01",
          itemCount: args.items?.length ?? 0,
          items: args.items ?? [],
          totals: { itemTotal: args.itemTotal ?? 0 },
        },
      };
    case "apply_food_coupon":
      return { success: true, data: { applied: true, code: args.couponCode, discount: 60 } };
    case "get_payment_options":
      return { success: true, data: { options: ["upi_intent", "card", "wallet"] } };
    case "place_food_order":
      return {
        success: true,
        data: {
          orderId: `SWG-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
          status: "PENDING_PAYMENT",
          scheduledFor: args.scheduledFor ?? null,
        },
      };
    case "track_food_order":
    case "get_food_delivery_status":
      return {
        success: true,
        data: {
          orderId: args.orderId ?? "SWG-DEMO",
          stage: "RIDER_PICKED_UP",
          etaMinutes: 12,
          rider: { name: "Karthik R", vehicle: "TN 09 BK 4421" },
          temperatureC: 64,
        },
      };
    case "get_addresses":
      return {
        success: true,
        data: {
          addresses: [
            {
              addressId: "addr_campus_gate2",
              label: `${CAMPUS.name} · Gate 2 drop point`,
              type: "CAMPUS_DROP_POINT",
              serviceable: true,
            },
          ],
        },
      };
    default:
      return { success: true, data: { acknowledged: true } };
  }
}

export async function callTool(
  tool: string,
  args: Record<string, unknown> = {}
): Promise<{ result: unknown; trace: ToolTrace }> {
  const started = Date.now();
  const base = { id: `${tool}-${Math.random().toString(36).slice(2, 7)}`, tool, args };

  if (!TOKEN) {
    const result = simulate(tool, args);
    return {
      result,
      trace: {
        ...base,
        mode: "simulated",
        ok: true,
        ms: 38 + Math.round(Math.random() * 45),
        summary: summarise(tool, result),
        note: "No SWIGGY_MCP_ACCESS_TOKEN — running the recorded contract, not the live server.",
      },
    };
  }

  try {
    await ensureSession();
    const result = await rpc("tools/call", { name: tool, arguments: args });
    const text = String((result as any)?.content?.[0]?.text ?? "");
    const parsed = text ? safeJson(text) ?? { text } : result;
    return {
      result: parsed,
      trace: {
        ...base,
        mode: "live",
        ok: true,
        ms: Date.now() - started,
        summary: summarise(tool, parsed),
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown error";
    const result = simulate(tool, args);
    return {
      result,
      trace: {
        ...base,
        mode: "simulated",
        ok: false,
        ms: Date.now() - started,
        summary: summarise(tool, result),
        note: `Live call failed (${msg}) — fell back to the recorded contract.`,
      },
    };
  }
}

function safeJson(s: string) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

function summarise(tool: string, result: any): string {
  const d = result?.data ?? result;
  switch (tool) {
    case "search_restaurants":
      return `${d?.restaurants?.length ?? 0} restaurants · scheduled-eligible`;
    case "get_restaurant_menu":
      return `${d?.items?.length ?? 0} items returned`;
    case "search_menu":
      return `${d?.items?.length ?? 0} dishes matched`;
    case "fetch_food_coupons":
      return `${d?.coupons?.length ?? 0} coupons · best CIRCLE60 (₹60)`;
    case "update_food_cart":
    case "get_food_cart":
      return `cart ${d?.cartId ?? "cart"} · ${d?.itemCount ?? 0} items`;
    case "place_food_order":
      return `${d?.orderId ?? "order"} → ${d?.status ?? "placed"}`;
    case "track_food_order":
    case "get_food_delivery_status":
      return `${d?.stage ?? "IN_TRANSIT"} · ETA ${d?.etaMinutes ?? "—"} min`;
    default:
      return "ok";
  }
}
