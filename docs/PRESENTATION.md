# Presentation guide

Six minutes, five slides, one live prototype. Every number here matches the app.

- **Deck:** `deliverables/Swiggy-Circles-Pitch-Deck.pptx` (5 slides, speaker notes on each)
- **Live prototype:** `npm run start`, then open `/store`
- **Student demo:** `arjun@campus.edu` / `circles123`
- **Partner demo:** `9000041122` / `rider123`
- **Admin demo:** `/admin` · your `ADMIN_PASSWORD` (no default exists in the source)

---

## Run of show

| Time | Slide | Message | Number to land |
|---|---|---|---|
| 0:00–1:00 | 1 · Campus insight | The behaviour, not the product | **71%** abandon at the fee screen |
| 1:00–2:15 | 2 · Proposed solution | Personal cart inside a timed run | **₹59 → ₹29 → ₹11** |
| 2:15–3:45 | 3 · Working prototype | Three apps: customer, partner, admin | **8 stages · 4-digit OTP** |
| 3:45–5:00 | 4 · Business impact | Batch cost, not subsidy | **₹16 vs ₹55 · ₹62 contribution** |
| 5:00–6:00 | 5 · Execution | Small, measurable, gated | **₹19 L · 12 weeks** |

If you get a live-demo slot, take 90 seconds after slide 3: place an order, claim it as a rider, close it with the OTP, then show the same order in admin.

---

## Slide 1 · Campus insight

**Open with behaviour.** 4,800 students, 2,100 in hostels, already ordering together — in WhatsApp, on one person's card, with friends settling up later.

**Say:** "We surveyed 214 students across three campuses and interviewed fourteen hostel residents. Seventy-one percent have abandoned an order at the delivery-fee screen. Sixty-four percent say the food arrives lukewarm at least half the time. Fifty-eight percent ordered 'together' through WhatsApp last month. But the real cost is coordination: every group order needs a payer, a messenger and someone to chase."

**Land:** "The fee is the complaint. The unit of ordering is the problem."

**If asked "is n=214 enough?"** It is not a national sample and we do not present it as one. It establishes a behaviour worth piloting; the pilot measures 1,700 active orderers per campus.

---

## Slide 2 · Proposed solution

Walk the four cards, then stop at the fee ladder.

**Say:** "One — a personal cart. Your account, your dishes, your caps. No member list, no floor directory, no shared bill. Two — a time window: cut-off, dispatch, arrival, validated on the server from the run id. Three — one direct payment per order, priced on the server. Four — a 4-digit OTP that only the claimed rider can enter to close the handover."

**The line that matters:** "The batch does not split the bill. It shares the rider. Door delivery is ₹59, a campus counter is ₹29, a full basket is ₹11 — because one rider carries eight orders instead of one."

**On the late fee:** "Joining after the kitchen cut-off costs ₹25. It is not a penalty we want; it protects the batch from a late add. The express run is never late."

**If asked "why would Swiggy discount?"** It is a cost reduction passed through. Rider cost per order falls from ₹55 solo to roughly ₹16 in a full run.

---

## Slide 3 · Working prototype

**Say:** "This is built, not mocked. The customer app has the catalogue, timed runs, a personal cart, checkout, live map, chat and OTP. The partner app is a separate surface: phone and PIN, an open-run pool, one-tap claim of a whole run, GPS, stages and OTP entry. The admin console is password-gated and controls orders, fleet, messages, receipts, the late fee and a global pause."

**Slow down on the claim:** "A run belongs to one partner. The claim is atomic on the server — the moment Karthik takes it, it disappears from Divya's and Suresh's pools. No double pickup, no repeated run."

**Slow down on the OTP:** "The student sees four digits. The rider types them at the counter. A wrong OTP is rejected server-side; only then does the order become delivered and the receipt go out."

**If asked "what is private?"** The public feed is aggregate counts only. A tracker needs the owner session, the claimed rider, an admin session or the private token. A partner sees only their claimed run.

---

## Slide 4 · Business impact

Three numbers, in this order: cost per meal, contribution per order, trips removed.

**Say:** "It costs about ₹55 to move one student's meal today. In a run, a rider carries eight personal orders for about ₹70, plus ₹7 for the staffed counter and ₹5 support — roughly ₹16 a meal, down 71 percent. The order is still a normal Swiggy order: a ₹250 basket, 20 percent commission, a ₹29 counter delivery fee, about ₹62 of contribution after the batch cost."

**Land the model:** "620 meals a day become about 78 rider runs instead of 620 trips. The pilot pays back inside six months even at 30 percent adoption."

**If asked "where do the assumptions live?"** `lib/pricing.ts` and `lib/data.ts`; the deck and the product read the same numbers. The current `modelCampus` function is the campus model used for the pilot plan.

**If asked "what about the late fee?"** It is priority-ops revenue, not a profit line. It exists to hold the cut-off so the kitchen can seal and dispatch on time.

---

## Slide 5 · Execution plan

**Say:** "Nineteen lakh rupees, twelve weeks, three campuses. Six for counters and hosting, five for rider batch incentives, three for product and MCP integration, two and a half for research, two and a half contingency."

**Land the gates:** "Week twelve must show 40 percent repeat runs, 92 percent on-time, 99 percent OTP success, cost per order at ₹18 or less, and a counter handoff under 90 seconds. If those hold, thirty campuses. If not, we learned it for nineteen lakh instead of a national rollout."

**Close with the boundary:** "This stays a private preview until Swiggy gives written approval. No public launch, no live merchant integration without it."

---

## The 90-second live demo

Open `/store`, `/delivery` and `/admin` in three tabs before you start.

1. **`/store`** — "Twelve kitchens, seventy-two dishes, veg filters, per-dish caps."
2. **Open a dish** — "Portion, prep time, calories, a hard cap per order."
3. **Add two dishes** — "The quote updates: item total, delivery, platform, GST. No member list anywhere."
4. **`/checkout`** — pick a run. "Cut-off and late fee are explicit. One payment, one order."
5. **Place it** — the order appears in `/track` with an OTP and a receipt in `/mailbox`.
6. **`/track`** — "Eight server-owned stages, live rider position, chat, OTP."
7. **`/delivery`** — sign in `9000041122` / `rider123`, claim the run. "It disappears for every other partner."
8. **Advance to EN_ROUTE, then type the OTP** — "Wrong OTP rejected; correct OTP closes delivery and sends the receipt."
9. **`/admin`** — "The same order, the fleet, the messages and the outbox, behind a password."

If the network fails, the seeded live orders keep the tracker, partner pool and admin populated.

---

## Q&A bank

**"Isn't this just a group order?"** No. There is no shared cart and no group payment. Each student has a personal cart and pays once, directly. The sharing is the run — a kitchen pass and a rider — not a bill.

**"Why remove split payments?"** They create a payer, a chase and a data trail of who owes whom. Direct payment removes the social debt and the privacy exposure. The batch still lowers the fee, which was the real benefit.

**"Why would students change behaviour?"** They already coordinate in WhatsApp; we replace the coordination, not the demand.

**"What stops Swiggy from copying it?"** Nothing, and that is fine: it runs on their kitchens, riders and MCP surface. The defensible part is the campus operating model and counter partnerships, which is what the pilot buys.

**"How is ₹11 sustainable?"** At eight orders per run the rider cost is about ₹8.75 per order, plus ₹7 counter and ₹5 support. The ₹11 fee applies only to a full basket; the base counter fee is ₹29 and door delivery is ₹59.

**"What happens if a rider never arrives?"** Admin can reassign, advance or cancel the order. The student keeps the tracker and receipt; the OTP is invalid until a claimed rider completes it.

**"What about food quality in a batch?"** One kitchen pass, sealed and labelled per order, temperature noted at pickup. The batch ETA is 32–38 minutes because the route is one trip, not eight.

**"Regulatory / Swiggy approval?"** Private preview only. Nothing is published publicly without written approval; no Swiggy asset is used beyond concept framing.

**"What did you actually build?"** Three apps — customer, partner, admin — on one Next.js backend: scrypt accounts with emailed password reset, Neon Postgres sessions that work across browsers, SSE, real Gmail SMTP receipts and OTPs copied to the operator, Gemini in all three portals, live GPS with distance/ETA, an append-only audit table, 72 dishes, checkout, maps, chat, CSV exports.

**"What is not real?"** Payments and the Swiggy MCP session are simulated. Email and Gemini are real and require the keys listed on `/setup` — there is no silent simulation; a missing key is shown in every header. GPS falls back to simulated pings only when the browser blocks location.

---

## Delivery notes

- 16:9, dark; present in a dim room.
- Speaker notes are in the PPTX (View → Notes Page).
- Never read a slide: say the number, then what it means.
