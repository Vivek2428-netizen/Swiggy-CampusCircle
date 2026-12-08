import { NextResponse } from "next/server";
import { CATEGORIES, RESTAURANTS, searchCatalogue } from "@/lib/data";

export const dynamic = "force-dynamic";

/**
 * Universal search. Used by the ⌘K palette and available to the Swiggy MCP
 * client: dishes, kitchens and the browse taxonomy in one payload.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") ?? 24)));
  const type = url.searchParams.get("type");

  const started = Date.now();
  let hits = q ? searchCatalogue(q, limit * 2) : [];
  if (type === "dish" || type === "restaurant") hits = hits.filter((h) => h.type === type);
  hits = hits.slice(0, limit);

  const categoryHits = q
    ? CATEGORIES.filter((c) => c.label.toLowerCase().includes(q.toLowerCase())).map((c) => ({
        type: "category" as const,
        id: c.id,
        title: c.label,
        href: `/collections/bestsellers?category=${c.id}`,
        image: null,
      }))
    : [];

  return NextResponse.json({
    query: q,
    tookMs: Date.now() - started,
    counts: {
      dishes: hits.filter((h) => h.type === "dish").length,
      restaurants: hits.filter((h) => h.type === "restaurant").length,
      kitchensIndexed: RESTAURANTS.length,
      dishesIndexed: RESTAURANTS.reduce((s, r) => s + r.menu.length, 0),
    },
    categories: categoryHits,
    results: hits,
  });
}
