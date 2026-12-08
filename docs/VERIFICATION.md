# Verification — current build

Date: 6 December 2026 · Next.js 15.5.29 · Node 24 · **PostgreSQL 19** through the `pg` driver
(the exact code path Neon uses) · outbound email captured by a local SMTP server.

## Commands

| Command | Result |
| --- | --- |
| `npx tsc --noEmit` | exit 0 |
| `npm run build` | compiled, 22 routes |
| `npm run start` | listening on `0.0.0.0:3000` |
| `bash tools/e2e.sh` | **31 checks, 0 failures** |
| `unzip -tq` on both zips | no errors |

## Database

The app ran against a real PostgreSQL server with `DATABASE_URL` set, using the same
batched transactional writer as Neon. On first boot it created every table and imported the existing
local demo dataset exactly once (2 users, 9 orders, 13 receipts, 3 partners), recording
`system · migrate` in the audit table.

```json
"database": {
  "backend": "postgres",
  "host": "127.0.0.1",
  "serverVersion": "PostgreSQL 19.0",
  "persistent": true,
  "tables": [
    {"name":"users","rows":2},{"name":"sessions","rows":3},{"name":"orders","rows":9},
    {"name":"partners","rows":3},{"name":"partner_sessions","rows":2},{"name":"messages","rows":2},
    {"name":"mail","rows":13},{"name":"password_resets","rows":0},{"name":"audit","rows":1}
  ],
  "writeMs": 15
}
```

## End-to-end checks (`tools/e2e.sh`)

### Accounts, sessions and password reset

| Scenario | Expected | Observed |
| --- | --- | --- |
| Sign up in browser A | 200 + session cookie + row in `users` | 200, session persisted on reload |
| Sign in from browser B (separate cookie jar, same password) | 200 | 200 — this is the "wrong password / auto logout" bug, gone |
| Wrong password | 401 with a specific message | 401 "Wrong password. Use Forgot password?…" |
| Forgot password | 200, email delivered, token stored hashed | 200, `password_resets` row, admin copy sent |
| Reset link | token valid, 64 hex chars, points at `APP_URL/reset-password` | valid, emailed link captured |
| Reset in browser C | 200, signed in, new password active | 200, cookie set |
| Browsers A and B afterwards | signed out | both `user: null` |
| Old password | rejected | 401 |
| New password in a fresh browser D | 200 | 200 |
| Replaying the used link | rejected | 400 |

### Orders, delivery and handover

| Scenario | Expected | Observed |
| --- | --- | --- |
| Place order (signed in) | 200, server-priced, OTP stored | 200, `CC-MXC4DOW7-VNT` |
| Receipt email | delivered to the student, copied to the operator | captured in the SMTP sink |
| Customer reads own order | visible | visible |
| Anonymous read | empty | empty |
| Admin without cookie | 401 | 401 |
| Admin login + overview | 200 with table counts, audit | 200, live counts |
| Partner phone + PIN login | 200 | 200 |
| Claim the whole run | 200, atomic | 200 |
| Rider stage `EN_ROUTE` | 200 | 200 |
| Wrong OTP | 400 | 400 |
| Correct OTP read from Postgres | delivered | 200 |
| Customer stage afterwards | `DELIVERED` | `DELIVERED` on the same row |
| Audit trail | append-only rows | 36 rows across sign-ins, orders, claims, stages, OTP |

## Interconnection verified

- The OTP the rider types is read from the same Postgres row the customer tracker renders; the
  delivered state appears on the customer side without a reload of server state.
- Claiming writes the rider's name, vehicle and phone onto every order in the run, so the customer
  tracker and the `assigned` email use live data.
- New accounts are usable immediately from a different browser and after a server restart, because
  sessions are rows, not cookies with in-memory state.

## Not verified in this environment

- **Neon itself**: no `DATABASE_URL` for a Neon project was provided, so the run used a local
  PostgreSQL 19 instance over the identical `pg` code path (`DATABASE_URL`, TLS enabled automatically
  for non-loopback hosts). Add the Neon string and `/api/health` should report `neon-postgres`.
- **A real Gmail delivery to a real inbox**: outbound mail was captured by a local SMTP server. The
  same Nodemailer transport, templates and admin copy were exercised; only the final hop to Google
  was not.
- **A real Gemini answer**: `GEMINI_API_KEY` is not present here, so `/api/ai` returns its documented
  503 with instructions instead of an answer.
- Real UPI settlement, live Swiggy MCP/OAuth, physical GPS permission prompts.
- Visual rendering of the 3.4-second intro was not screenshotted in this environment; it is CSS-only,
  runs once per session and is disabled under `prefers-reduced-motion`.

## Round 2 — payments, partner accounts and UI pass

Re-run on the same local stack (PostgreSQL 19 + SMTP sink), after the checkout,
delivery and admin changes:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | exit 0 |
| `npm run build` | clean, all routes built |
| `bash tools/e2e.sh` | **PASS=31 FAIL=0** (signup, cross-browser login, reset link, order, claim, OTP) |
| `GET /api/pay/qr?amount=377` | `ok:true`, `upiId`, `dataUrl` (PNG data URL), `upi://pay?...&am=377&cu=INR` |
| Order with `paymentRef` | stored as `UPI · universal QR` / `paid` / `ref: UTR…`, OTP generated |
| `POST /api/delivery/auth` `{action:"signup"}` | creates a rider, sets the session cookie |
| Sign in with a new partner PIN | 200 (env `DELIVERY_PIN` also accepted for seeded riders) |
| PPTX background | all 5 slides `SOLID 0B0C11` (dark), verified with python-pptx |
| Pages `/ /store /checkout /delivery /docs /admin /track` | 200 |

Not verified here: a real UPI payment (no merchant account), a real Neon host and
a real Gmail inbox — the same limitation as round 1. The deck was not opened in
PowerPoint or LibreOffice (not installed in this environment); its background
and text colours were checked programmatically.

---

## Round 3 — categories, payment proof, live assignment, admin ledger

Re-run on 6 Dec after the storefront, payment, delivery-claim and admin changes.

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | exit 0 |
| `npm run build` | clean, 22/22 routes |
| `bash tools/e2e.sh` | **PASS=31 FAIL=0** |
| Category chips (browser, Biryani) | `12 dishes`, `2 kitchens`, real dish grid, sticky `⋯` menu opens with 4 working actions |
| `GET /api/pay/qr?amount=223&ref=CCTEST1` | `ok:true`, PNG `dataUrl`, `upi://pay?...&tr=CCTEST1` |
| UPI order with no UTR | `400` “Enter the 12-digit UTR…” — a browser cannot mark itself paid |
| UPI order, UTR `999888777666` | created as `payment.status = pending`, UTR stored once |
| Admin `verifyPayment` | `status = paid`, `verified = true`, ledger total moves from pending to verified |
| COD order | `payment.status = cod`, method “Cash on delivery · pay the rider” |
| Rider claims run | 4 orders assigned at once; customer API returns `partnerName` + rider phone |
| OTP on the COD order | `cashCollected: true`, stage `DELIVERED`, payment becomes `paid`, handover email queued |
| Demo mail routing | `@campus.edu` recipients delivered to the operator's real inbox (no `550 NoSuchUser` bounce) |
| Admin → Transactions | ledger with every order, method, UTR/reference, status, verify/cash/refund actions |
| Deck | 5 slides, real app screenshots on slide 2 (checkout) and slide 3 (all three apps), dark backgrounds, Pillow preview reports no overflow |

Screenshots used by the deck and this document:

- `deliverables/app-shots/store-category-v3.png` — category actually filters dishes
- `deliverables/app-shots/store-menu-v3.png` — working `⋯` options under a dish
- `deliverables/app-shots/checkout-v4-pay.png`, `checkout-v4-qr.png` — QR + UTR + COD
- `deliverables/app-shots/delivery-v3.png` — claimed run and OTP entry
- `deliverables/app-shots/admin-transactions-v3.png` — payment ledger

Not verified here: a real bank/PSP settlement (the UTR is verified by an operator,
not by a bank API), a real Gmail inbox beyond the local SMTP sink, and the PPTX in
PowerPoint/LibreOffice (not installed; Pillow preview and python-pptx inspected).

---

## Round 4 — fast checkout, always-visible orders, run economics

Run on 7 Dec against the production build with the local SQLite store and SMTP sink.

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | exit 0 |
| `npm run build` | clean, all routes built |
| Student sign-in | 200 in ~0.5s; session write no longer waits on a full Postgres reload |
| COD order response | 200 in **0.038s** — order committed before the receipt is attempted |
| Rider open-run pool | new `now` order visible immediately; pool is no longer hidden when the rider already carries a run |
| Admin overview | new order visible at `PLACED` on the next 3s poll / refresh |
| Run fees on a ₹180 basket from an 11.4 km kitchen | ₹15 small-basket + ₹12 long-distance, both itemised in the order |
| Receipt email | captured by the SMTP sink, redirected to the operator inbox; order email status patched to `ok` after the response |
| Rider claim → EN_ROUTE → wrong OTP | 200 → 200 → 400 |
| Correct OTP | 200; customer API returns `DELIVERED`, `partnerName: Karthik S.`, COD `paid` and `collectedAt` set |
| Refresh controls | customer header, partner header and admin header each expose a refresh action |
| Run board | `/api/runs` returns each window’s cut-off, dispatch, orders, meals and late fee; home renders it with live countdowns |
| Deck | rebuilt; slide 2 now states the four itemised run rules; preview reports no overflow |

Not verified: real Postgres/Neon and real Gmail credentials were not available in this
restored sandbox, so those runs used the SQLite fallback and local SMTP sink. The live
SSE path was checked through the API; a manual refresh is available if a demo network
drops the stream.
