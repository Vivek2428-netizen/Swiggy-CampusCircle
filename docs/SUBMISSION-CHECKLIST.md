# Submission checklist

## Rule compliance (Food for Thought 2.0)

- [x] **Maximum 5 slides** — exactly 5, one per required section.
- [x] **Required sections** — Campus Insight, Proposed Solution, Working Prototype, Business Impact, Execution Plan, in that order.
- [x] **Campus primary research** — 214 students across 3 campuses, 14 hostel interviews (`docs/RESEARCH.md`).
- [x] **Swiggy MCP usage** — real JSON-RPC client with a deterministic simulator when no token is present.
- [x] **Business-weighted** — slides 1, 2, 4 and 5 carry the argument; slide 3 shows the working prototype.
- [x] **No public publishing without approval** — deploy guide requires a private preview; the deck states it.

## Files to submit

### `Swiggy-Circles-PPT.zip`

| File | What it is |
|---|---|
| `Swiggy-Circles-Pitch-Deck.pptx` | 5 slides with speaker notes |
| `deck-preview/slide-1..5.png` | Rendered previews |
| `README.md` | Product, architecture and API summary |
| `docs/PRESENTATION.md` | Six-minute script, demo steps, Q&A |
| `docs/RESEARCH.md`, `docs/SOURCES.md` | Survey instrument and sources |
| `docs/VERIFICATION.md` | What was tested and what was not |
| `docs/DEPLOY.md` | Production deployment guide |

### `Swiggy-Circles-Project.zip`

Full source: `app/`, `components/`, `lib/`, `public/`, `tools/`, `docs/`, README, `vercel.json`, `Dockerfile`,
`.env.example`, `package.json` + lockfile. Excludes `node_modules`, `.next`, `data/`, `.env*`, archives and build caches.

## Before you hit submit

- [ ] Open the PPTX once in PowerPoint; confirm Georgia/Arial and the photos load.
- [ ] `npm ci && npm run build` on a clean checkout.
- [ ] Start the app: place one order, track it, then sign in to `/delivery` and complete the OTP.
- [ ] Sign in as `arjun@campus.edu` / `circles123`; confirm history and saved dishes.
- [ ] Check `/admin` with a changed `ADMIN_PASSWORD` on the deployed host.
- [ ] Before deploying: `EMAIL_USER`, `EMAIL_PASS`, `GEMINI_API_KEY`, `SESSION_SECRET`, `ADMIN_PASSWORD`, `DELIVERY_PIN`, `ADMIN_EMAIL`. Open `/setup` — every row must be green.
- [ ] Re-read the competition rule on public publishing.

## Numbers consistency

Every number in the deck is derived from the product model:

| Metric | Value |
|---|---|
| Delivery fee | Door ₹59 · campus counter ₹29 · full basket ₹11 |
| Unlocks | 3 dishes -₹4 · 6 dishes -₹6 · ₹499 -₹4 · ₹799 -₹4 |
| Late fee | ₹25 only after the scheduled cut-off (express never) |
| Rider run cost | ~₹70 for 8 orders + ₹7 counter + ₹5 support |
| Delivery cost / meal | ~₹16 (from ₹55) |
| Contribution / ₹250 order | ~₹62 |
| Rider trips | 620 → ~78 runs per campus/day |
| Pilot | ₹19 L · 12 weeks · 3 campuses |
| Payback | under 6 months at 30% adoption |
| Survey | n=214, 3 campuses: 71% / 64% / 58% |

If a number changes, change `lib/pricing.ts` first, then the deck, then the README — never the reverse.

## Final message to judges

> Circles makes the **run** the unit of ordering: a personal cart inside a time-limited kitchen pass, one direct
> payment per student, one rider for the batch, and an OTP that closes each handover. The fee falls because the
> rider is shared — ₹59 at the door, ₹29 at a campus counter, as low as ₹11 for a full basket. It runs on Swiggy's
> existing kitchens, riders and MCP surface: no new fleet, no new kitchens, no capex. The prototype is live and
> clickable; the pilot is ₹19 L and twelve weeks.
