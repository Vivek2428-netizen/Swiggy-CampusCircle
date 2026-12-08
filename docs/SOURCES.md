# Sources

Every external number used in the deck, the app or the README, with its link. Internal
numbers come from our own campus instrument (`docs/RESEARCH.md`) and the model in
`lib/pricing.ts`.

## Swiggy — company and segment data

| Claim used | Source |
|---|---|
| Food delivery GOV ₹28,783 Cr in FY25; AOV ₹458; contribution margin 7.07%; ~14.7 mn average MTU | Swiggy Limited, Annual Report 2024-25 (segment review + key metrics), <https://www.swiggy.com/corporate/wp-content/uploads/2025/07/Swiggy-Annual-Report-FY-2024-25.pdf> |
| Food delivery GOV grew 16.4% YoY; adjusted EBITDA margin 2% for FY25; MTU growth >15% | Same annual report, "Segment Review — Food Delivery" |
| Q4 FY25: food delivery GOV ₹7,347 Cr, +17.6% YoY; adj. EBITDA ₹212 Cr at 2.9% of GOV; platform MTU 19.8 mn | Swiggy press release, 9 May 2025, <https://www.swiggy.com/corporate/wp-content/uploads/2025/05/Press-release_Q4FY25-results.pdf> |
| Instamart AOV ₹697 (Q2 FY26) — used for the "same circle is the grocery basket" argument | Swiggy corporate presentation, Nov 2025, <https://nsearchives.nseindia.com/corporate/CSSWIGGY_10112025084937_Swiggy_Corporate_Presentation_Nov_25.pdf> |
| Bolt: 10-minute delivery, 500+ cities, >1 in 10 orders — evidence Swiggy rewards *new formats* on the same fleet | AGM transcript, 21 Aug 2025, <https://www.swiggy.com/corporate/wp-content/uploads/2025/11/SwiggyAGM-Aug21-2025-Transcript.pdf> |

## Swiggy MCP (Builders Club)

| Claim used | Source |
|---|---|
| Four MCP servers (Food, Instamart, Dineout, Scenes), 62 tools; Food server has 20 tools at `mcp.swiggy.com/food` | <https://mcp.swiggy.com/builders/docs/start/what-is-swiggy-mcp> and <https://mcp.swiggy.com/builders/docs/reference/food> |
| OAuth 2.1 + PKCE, no static API key; access token ~5 days; refresh not wired in v1.0 | <https://mcp.swiggy.com/builders/docs/start/developer/build-an-agent> |
| Streamable HTTP JSON-RPC, one endpoint per domain, standard MCP client works | <https://mcp.swiggy.com/builders/docs/reference/protocol> |
| Local development needs no approval; production OAuth is an application with a demo video | <https://mcp.swiggy.com/builders/docs/start/developer> |
| Announced MCP across Food, Instamart and Dineout for ChatGPT/Claude/Gemini, 27 Jan 2026 | <https://www.swiggy.com/corporate/press-release/swiggy-now-lets-you-order-food-dineout-and-shop-on-instamart-directly-inside-chatgpt-and-claude/> |
| Tool names implemented in `lib/mcp.ts` | search_restaurants, get_restaurant_menu, search_menu, update_food_cart, get_food_cart, fetch_food_coupons, apply_food_coupon, get_payment_options, place_food_order, track_food_order, get_food_delivery_status |

## Competition

| Claim used | Source |
|---|---|
| 5 slides; business case 70% / prototype 30%; required sections and primary-research requirement; MCP usage rewarded; consent clause | Food for Thought 2.0 brief, <https://www.foodforthoughtchallenge.in/> |
| Dates: registration 7 Dec 2026, submission 22 Dec 2026, Round 1 result 31 Dec 2026, finale 15 Jan 2027 | Same page |

## Internal (ours)

| Number | Where it lives |
|---|---|
| n=214, 71% / 58% / 47% / 64%, medians | `docs/RESEARCH.md`, `lib/data.ts → SURVEY` |
| ₹178 solo AOV, ₹486 circle basket, 3.4 heads, ₹55 rider cost, ₹65 batch run, ₹7 drop-point handling | `lib/data.ts → ASSUMPTIONS` |
| Fee ladder (₹59 → ₹32 → ₹9) | `lib/pricing.ts → unlockLadder / feeFor` |
| Campus model and GOV maths | `lib/pricing.ts → modelCampus`, rendered live at `/impact` |

### Notes on citation hygiene

- Swiggy figures are **company-reported** and rounded as published; the deck labels the model
  output as illustrative, not Swiggy guidance.
- The ₹55 solo rider cost, ₹65 batch run cost and ₹7 counter handling fee are **our
  assumptions**, sized from campus distance and typical Indian last-mile cost structures. The
  pilot is designed to replace them with measured values in week 4.
- No claim in this deck asserts a Swiggy partnership or endorsement.
