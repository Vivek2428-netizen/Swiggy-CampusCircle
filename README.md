# Swiggy CampusCircle

**Smart Campus Group Food Delivery Platform**

**One Kitchen Run Instead of Thirty Rider Trips.**
An independent student entry for **Swiggy Food for Thought 2.0** — three working apps, one Neon Postgres database, email-verified accounts with password reset, live email, live AI and OTP-verified handover.

> Not affiliated with, endorsed by, or deployed for Swiggy. No real payment is taken. Publish only as a private preview pending Swiggy's written approval.

---

## The three apps

| App | Route | Who | What it does |
| --- | --- | --- | --- |
| **Customer** | `/` | Students | 12 kitchens, 72 dishes, a personal cart, a live campus run board with cut-offs, itemised run fees (small basket, distance, fresh-cook, late), one direct payment, live map with distance + ETA, chat, handover OTP, receipts |
| **Partner** | `/delivery` | Riders | Separate sign-in, atomic run claiming, GPS sharing, stage updates, per-drop distance/ETA, student notifications, OTP handover, earnings, AI assistant |
| **Admin console** | `/admin` | Campus ops | Password-gated: every order by category, assign/advance/cancel, fleet, messages, outbox, customers, pricing rules, pause switch, audit log, AI analyst, setup checklist, exports |

All three read and write the **same Neon Postgres database**, so an OTP typed in the partner app appears in the customer tracker within a second, an account created on a phone signs in on a laptop, and every action lands in the admin audit table.

---

## What actually works (not mocked)

- **Database** — **Neon Postgres** is the source of truth, with one real table per entity: `users`, `sessions`, `orders`, `partners`, `partner_sessions`, `messages`, `mail`, `password_resets`, `audit`, `settings`, `meta`. Writes are transactional and committed **before** the response is sent; each write reloads the latest snapshot so simultaneous orders merge instead of clobbering. The schema is created on first boot and an existing local dataset is imported once.
- **Accounts** — sign-up, sign-in and **password reset by emailed one-time link**. A reset works in any browser, expires in 30 minutes, is single-use, and signs out every other device. Sessions are database rows, never `localStorage`, so a different browser can always sign in with the same email and password.
- **Sessions** — HTTP-only cookie backed by a DB row, 30 days, `Secure` only when the request really is HTTPS (this is what used to log people out on an HTTP preview).
- **Email** — Gmail SMTP through Nodemailer. Receipt, OTP, rider-assigned, on-the-way, delivered and welcome templates. **Every send is copied to `ADMIN_EMAIL`.**
- **AI** — Google Gemini in all three apps: the customer copilot, the rider assistant and the admin operations analyst. Prices and counts are always sent as verified context; the model never invents a number.
- **Real-time** — Server-Sent Events per screen. SSE scopes are enforced server-side: own orders, one order + token, partner's claimed run, or admin.
- **OTP handover** — a 4-digit code generated on the server the moment an order is placed, emailed to the student and shown in their tracker. Only the assigned rider can type it, and only a correct code closes the drop.
- **Payments** — one **universal UPI QR** at checkout, generated from `settings.upiId` (editable in `/admin → Settings`). The QR encodes the exact amount and an order reference, so any UPI app can pay it. The order stays **payment pending** until ops verify the 12-digit UTR in `/admin → Transactions`; cash on delivery is collected by the rider at OTP handover. Students never pay each other, and the browser cannot mark itself paid.
- **Run rules, charged by the server** — every campus run has a cut-off, dispatch and arrival time. A cart under ₹199 adds a ₹15 small-basket stop; a kitchen over 10 km adds ₹12; a dish needing 18+ minutes adds ₹8 for fresh-cook priority; joining after the cut-off adds the admin-set late fee (default ₹25). All four are itemised in the cart, receipt and admin ledger — never a hidden charge.
- **Refresh on every app** — the customer header, partner app and admin console each have an explicit refresh control beside the live clock. SSE keeps them live; refresh recovers a dropped demo connection.
- **Partner accounts** — any rider can create an account (name, phone, zone, PIN) on `/delivery`; the three demo riders still work. `DELIVERY_PIN` always works as the fleet PIN, even when it is changed in the host dashboard after the partners were seeded.
- **Live location** — the rider app streams GPS (or a simulated fallback); the customer sees straight-line distance, ETA and the route on the map.
- **Atomic claiming** — the check and assignment happen in one transaction; a claimed run disappears for every other partner.
- **Time limits** — a live clock in every header: IST time, kitchen cut-off countdown, dispatch, arrival, and the late fee once the window is sealed.
- **Audit trail** — sign-ins, orders, claims, stage changes, OTP failures, emails and settings changes are append-only rows in the `audit` table, visible in `/admin → Audit`.

---

## Quick start

```bash
npm ci
cp .env.example .env.local     # fill the REQUIRED keys
npm run build
npm run start                  # http://localhost:3000
```

### Neon Postgres in four steps

1. <https://console.neon.tech> → **New project** (free tier is enough).
2. Dashboard → **Connect** → copy the **pooled** connection string.
3. Put it in `.env.local` as `DATABASE_URL` (it ends with `?sslmode=require`).
4. Restart. Tables are created automatically and any existing local demo data is imported once.

Then open **`/setup`** — it reads `/api/health` and lists every key that is still missing, with the exact steps.

**Postgres is required for a real deployment.** Without `DATABASE_URL` the app still runs on a local SQLite file (Node 22.5+) so you can click through it offline, and `/setup` labels the database as a local fallback.

### Required environment

| Key | Powers |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string — accounts, orders, sessions, receipts, reset tokens |
| `EMAIL_USER` | Gmail sender address (dedicated account) |
| `EMAIL_PASS` | Gmail **app password** (16 characters) |
| `GEMINI_API_KEY` | Copilot, rider assistant, admin analyst |
| `SESSION_SECRET` | Signs the admin session cookie (`openssl rand -hex 32`) |
| `ADMIN_PASSWORD` | The only way into `/admin`. No default exists in the source. |
| `DELIVERY_PIN` | Shared PIN for the three seeded riders |
| `ADMIN_EMAIL` | Inbox that receives a copy of every email (defaults to `EMAIL_USER`) |

There is no simulation mode for these: if a key is missing, that feature is off and every screen says which key to add. [docs/API-KEYS.md](docs/API-KEYS.md) is the click-by-click guide.

### Demo accounts

| App | Credentials |
| --- | --- |
| Customer | `arjun@campus.edu` / `circles123` (or the demo button) |
| Partner | `9000041122` / `DELIVERY_PIN` (also `…23`, `…24`) |
| Admin | `ADMIN_PASSWORD` |

Password reset: open **`/login` → Forgot password?**, enter the account email, and the link in the email
opens `/reset-password?token=…`. The link is single-use, expires in 30 minutes and works in any browser.
`APP_URL` must be the public origin (for example `https://your-app.example.com`) so the emailed link
points at the deployed site.

---

## How a run works

1. **Pick a run.** The fastest run joins the batch already forming. Scheduled runs lock 15 minutes before dispatch.
2. **Fill your own cart.** One account, one cart. No member list, no shared bill, no exposure of other students' data.
3. **Pay once.** One UPI/card authorisation. Batching lowers the delivery fee; it never splits a bill.
4. **Late window.** After the cut-off, a late fee (default ₹25, admin-tunable) applies until dispatch, then the run closes.
5. **Track.** Rider details, live GPS, distance, ETA, chat and the handover OTP.
6. **Hand over.** The rider types the student's 4-digit OTP. Only then does the order become `DELIVERED`, and the customer screen updates live.

---

## API surface

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/health` | GET | Database tables, email/AI status, required-key checklist |
| `/api/auth` | GET/POST | Session, sign-up, sign-in, demo, sign-out |
| `/api/orders` | GET/POST | Own orders / place a server-priced order |
| `/api/runs` | GET | Open runs and their load |
| `/api/stream` | GET (SSE) | Scoped live snapshots |
| `/api/messages` | GET/POST | Customer ↔ rider thread (ownership enforced) |
| `/api/delivery/auth` | GET/POST/DELETE | Partner session |
| `/api/delivery/accept` | POST | Atomically claim a whole run |
| `/api/delivery/update` | POST | GPS, stage, notify, OTP |
| `/api/ai` | GET/POST | Gemini, scoped per portal |
| `/api/admin/*` | varies | Overview, orders, settings, users, mail, export, login |
| `/api/admin/overview` | GET | Live totals, stage counts, table row counts, audit, config |

---

## Privacy and security

- Passwords: salted **scrypt**; never returned by any API.
- Sessions: random 24-byte tokens stored in `sessions` / `partner_sessions`, HTTP-only, SameSite=Lax.
- Order access: owner session **or** a one-time-issued bearer token. SSE re-checks the scope on the server.
- Public campus pulse: counts only — no names, emails, codes or order ids.
- Admin: password compared in constant time, HMAC-signed cookie; no fallback password in the source.
- Rate limits: orders, auth, email and AI, per IP/account.
- Every AI prompt carries verified numbers from the database, not free-form user data.

---

## Project layout

```
app/                 routes: customer, /delivery, /admin, /setup, APIs
components/          Shell, RunClock, AiPanel, AdminConsole, cart, maps…
lib/db.ts            Neon Postgres store (schema, transactions, audit) + local fallback
lib/db-local.ts      SQLite/JSON fallback used only without DATABASE_URL
lib/config.ts        required keys, steps, status
lib/email.ts         Gmail SMTP + templates + admin copy
lib/ai.ts            Gemini client + per-portal prompts
lib/orders.ts        stage machine, route geometry, distance/ETA
lib/delivery.ts      partner sessions and fleet seeds
docs/                DEPLOY.md, API-KEYS.md, PRESENTATION.md, VERIFICATION.md
tools/               deck builder
```

## Scripts

```bash
npm run dev        # next dev on 0.0.0.0:3000
npm run build      # production build
npm run start      # production server
npm run typecheck  # tsc --noEmit
```

## Known limitations

- The UPI QR is a real NPCI deep link to the operator's UPI ID. The prototype does not call a bank/PSP API: a UPI order stays pending until an operator verifies its 12-digit UTR in the admin ledger, and COD becomes paid only when the rider collects cash and verifies the OTP. Swiggy MCP is simulated; no live merchant credentials are used.
- Email and AI need the keys above — they are intentionally not simulated.
- GPS depends on browser permission; the rider app falls back to simulated pings.
- The store is written for one app instance. Postgres keeps the data safe across redeploys; horizontally scaling to several instances would need row-level advisory locking around the batched commit.

## Credits

Built for Swiggy Food for Thought 2.0 as an independent student concept. Catalogue imagery is illustrative.
"# Swiggy-CampusCircle" 
