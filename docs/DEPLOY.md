# Deploying Swiggy CampusCircle

From a clean clone to three working apps: customer, partner, admin. About 20 minutes.

> ⚠️ **Approval first.** This is an independent student entry for Swiggy Food for Thought 2.0. Do not publish it
> publicly, advertise with Swiggy marks, or connect a live Swiggy merchant account without Swiggy's written approval.
> A private, unguessable preview is the intended deployment.

---

## 0. What you are deploying

| Component | Requirement |
| --- | --- |
| Next.js 15 app (App Router, React 19) | **Node 20+** (Node 22.5+ if you run without Postgres) |
| Database | **Neon Postgres** — `DATABASE_URL`, tables created on first boot |
| Email | Gmail SMTP + app password → `EMAIL_USER`, `EMAIL_PASS` |
| AI | Google Gemini → `GEMINI_API_KEY` |
| Maps | Leaflet tiles, canvas fallback |
| Payments / Swiggy MCP | Simulated in the prototype |

One deployment serves `/`, `/delivery` and `/admin`; they share one database.

---

## 1. Local production test (do this first)

```bash
npm ci
cp .env.example .env.local
# fill DATABASE_URL (Neon pooled string), EMAIL_USER, EMAIL_PASS,
#      GEMINI_API_KEY, SESSION_SECRET, ADMIN_PASSWORD, DELIVERY_PIN, ADMIN_EMAIL
# APP_URL must be the public origin so emailed reset links point at this site.
npm run build
npm run start
```

Open <http://localhost:3000/setup>. Every row must be green before you continue.

### Walk this checklist

- [ ] `/setup` shows `neon-postgres`, table row counts, email **live**, AI **live**.
- [ ] Sign in (`arjun@campus.edu` / `circles123`). Reload — you stay signed in. Open a second browser and sign in with the same account.
- [ ] Sign up a new account, sign out, then use **Forgot password** → the emailed link opens `/reset-password` and sets a new password.
- [ ] Place an order. The confirmation shows the OTP, the receipt address and the privacy note.
- [ ] The receipt arrives in the student inbox **and** a `[Circles admin]` copy arrives in `ADMIN_EMAIL`.
- [ ] `/track` shows the live distance in km and ETA in minutes.
- [ ] `/delivery` → `9000041122` / your `DELIVERY_PIN` → claim the run → Notify student → EN_ROUTE → type the OTP.
- [ ] The customer tab flips to **Delivered** on its own (SSE).
- [ ] `/admin` → Orders: filter by *Waiting for partner / On the way / OTP pending / Late fee / Delivered*.
- [ ] `/admin → Audit` shows sign-in, order, claim, OTP rows. `/admin → AI insights` answers with Gemini.
- [ ] Signed-out `GET /api/admin/overview` → 401. Another account cannot read the first account's orders.

---

## 2. Environment variables

| Name | Required | Notes |
| --- | --- | --- |
| `EMAIL_USER` | ✅ | Gmail sender account |
| `EMAIL_PASS` | ✅ | 16-character Google **app password** |
| `ADMIN_EMAIL` | ✅ | Copy of every email goes here (defaults to `EMAIL_USER`) |
| `GEMINI_API_KEY` | ✅ | <https://aistudio.google.com/app/apikey> |
| `GEMINI_MODEL` | – | Default `gemini-2.5-flash` |
| `SESSION_SECRET` | ✅ | `openssl rand -hex 32` |
| `ADMIN_PASSWORD` | ✅ | No default exists; unset = console locked |
| `DELIVERY_PIN` | ✅ | Rider PIN |
| `APP_URL` | – | `https://your-host` so cookies are marked Secure |
| `DATABASE_URL` | **required** | Neon pooled connection string |
| `SC_DB_DIR` | – | Local fallback only: where `circles.sqlite` lives (Docker volume) |
| `SWIGGY_MCP_ACCESS_TOKEN` | – | Only for a real MCP session |

Step-by-step screenshots for Gmail and Gemini: [API-KEYS.md](API-KEYS.md).

---

## 3. Deploy on a VM with Docker (recommended for the database)

```bash
git clone <your-repo> circles && cd circles
cp .env.example .env        # fill the required keys
docker build -t swiggy-circles .
docker run -d --name circles \
  -p 3000:3000 \
  --env-file .env \
  -v "$PWD/data:/app/data" \
  --restart unless-stopped \
  swiggy-circles
```

With Neon, the container is stateless: point `DATABASE_URL` at your Neon project and redeploy freely.
The local fallback still writes `data/circles.sqlite` to `/app/data`, so keep the volume if you use it.

Put Caddy or Nginx in front for HTTPS:

```
circles.example.com {
  reverse_proxy 127.0.0.1:3000
}
```

HTTPS also makes the app mark cookies `Secure` automatically and lets GPS prompt properly.

---

## 4. Deploy on Vercel / serverless

Works for the UI and APIs, with two caveats:

1. **Set `SC_DB_DIR=/tmp/circles`.** Serverless filesystems are read-only outside `/tmp`, and `/tmp`
   is per-instance — data does not survive a cold start.
2. For durable storage on serverless, replace `lib/db.ts` with a hosted Postgres driver. The tables
   are plain SQL (`users`, `sessions`, `orders`, `partners`, `partner_sessions`, `messages`, `mail`,
   `audit`, `settings`), so the swap is mechanical.

Add every required key in **Project → Settings → Environment Variables**, then redeploy.
`APP_URL=https://your-app.vercel.app`.

---

## 5. After deploying

Open these five URLs on the deployed origin:

| URL | Expected |
| --- | --- |
| `/setup` | all rows green |
| `/api/health` | `"ready": true`, `"persistent": true` |
| `/delivery` | partner login |
| `/admin` | password prompt (not a 500) |
| `/track` | tracker |

Then repeat the checklist from section 1 on the real origin — cookies, SSE and GPS all behave
differently across HTTP vs HTTPS.

---

## 6. Operations

- **Pause ordering:** `/admin → Settings → Accept new campus runs`.
- **Late fee:** `/admin → Settings → Late-window fee` (default ₹25). The customer clock updates immediately.
- **Reassign a run:** `/admin → Orders → Assign partner`.
- **Resend an email:** `/admin → Outbox → Resend`, or open the message and resend verbatim.
- **Backup:** Neon keeps point-in-time restore; use Dashboard → Branches → Restore. For the local fallback, copy `data/circles.sqlite`.
- **Rotate the admin password:** change `ADMIN_PASSWORD`, restart, optionally rotate `SESSION_SECRET`.

---

## 7. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| Signed in, then logged out | cookie marked `Secure` on HTTP | Set `APP_URL` to the real `http(s)://` origin |
| `email off` everywhere | `EMAIL_USER`/`EMAIL_PASS` missing or wrong | App password, no spaces, 2-Step enabled |
| `535` from Gmail | normal password used | Create an app password |
| AI returns 503 | `GEMINI_API_KEY` missing | Add key, restart |
| `/admin` says locked | `ADMIN_PASSWORD` missing | Add it (there is no default) |
| Orders disappear after redeploy | serverless `/tmp` | Use the Docker volume or Postgres |
| `ECONNREFUSED` / `password authentication failed` | wrong `DATABASE_URL` | Re-copy the pooled Neon string; it must end in `?sslmode=require` |
| Rows vanish after a redeploy | no `DATABASE_URL` | The app fell back to local SQLite; set Postgres |
| Reset email links to `localhost` | `APP_URL` unset | Set `APP_URL` to the public origin |
| Partner can't see a run | another partner claimed it, or it left the kitchen | Open runs are atomic and time-boxed by design |
