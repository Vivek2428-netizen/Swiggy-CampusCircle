# API keys — the exact steps

Circles has **four required credentials** and two app passwords. Nothing is optional and nothing silently simulates:
if a key is missing, the feature is off, and `/setup`, `/api/health` and `/admin → Setup` all name the missing key.

Open **`/setup`** after every change — it is the checklist.

---

## 1 · Gmail SMTP (real email to students and to you)

**Why:** receipts, OTPs, "your rider is assigned", "your rider is on the way", "delivered".
Every message is also copied to `ADMIN_EMAIL`, so the operator's inbox sees exactly what the student got.

1. Create a **new** Gmail account for the product, e.g. `circles.mail@gmail.com`.
   Do not use a personal or banking inbox.
2. Open **Google Account → Security** and turn on **2-Step Verification**.
3. Open <https://myaccount.google.com/apppasswords>.
   - App name: `Swiggy CampusCircle`
   - Google shows a 16-character password like `abcd efgh ijkl mnop`.
4. Copy it **without spaces**.
5. Set in `.env.local` (or the host's environment panel):

```env
EMAIL_USER=circles.mail@gmail.com
EMAIL_PASS=abcdefghijklmnop
ADMIN_EMAIL=you@gmail.com      # where the copy goes; defaults to EMAIL_USER
EMAIL_FROM="Swiggy CampusCircle <circles.mail@gmail.com>"   # optional
```

6. Restart the server. Open `/admin → Setup → Send test email`.
   You should receive two messages: one to the test address, one `[Circles admin]` copy.

**If it fails**
- `535 Username and Password not accepted` → you used the normal password, or spaces are still in it, or 2-Step is off.
- `Email is not configured` → `EMAIL_USER`/`EMAIL_PASS` are not visible to the process (wrong file, or the host needs a redeploy).
- Gmail free accounts have a daily send limit (~500). For scale, move to a domain provider later; the templates stay the same.

---

## 2 · Google Gemini (AI in all three apps)

**Why:** the customer copilot, the rider assistant and the admin operations analyst.

1. Open <https://aistudio.google.com/app/apikey>.
2. **Create API key** (a Google Cloud project is created for you if needed).
3. Copy it into:

```env
GEMINI_API_KEY=AIza...
GEMINI_MODEL=gemini-2.5-flash    # optional override
```

4. Restart. `/setup` should show **AI: live**.
5. Try it: `/delivery` → Rider assistant → "Which drop first?"; `/admin → AI insights`.

The app sends only verified numbers as context. It never sends passwords, OTPs or other students' data. Rate limit: 30 calls / 5 minutes per IP.

---

## 3 · Session secret

```bash
openssl rand -hex 32
```

```env
SESSION_SECRET=paste-the-output
```

Used to sign the admin cookie. Rotating it signs every admin out — that is intended.

---

## 4 · App passwords

```env
ADMIN_PASSWORD=a-long-password-you-choose
DELIVERY_PIN=a-pin-for-riders
```

- `ADMIN_PASSWORD` has **no default in the source**. If unset, `/admin` stays locked and says so.
- `DELIVERY_PIN` signs in the three seeded riders (`9000041122`, `…23`, `…24`).

---

## 5 · Database — Neon Postgres

1. <https://console.neon.tech> → **New project** (free tier is enough). Pick the region closest to you.
2. Dashboard → **Connect** → copy the **pooled** connection string. It looks like
   `postgresql://user:password@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`.
3. Paste it as `DATABASE_URL` in `.env.local` (or your host's environment) and restart.

On first boot the app creates every table (`users`, `sessions`, `orders`, `partners`,
`partner_sessions`, `messages`, `mail`, `password_resets`, `audit`, `settings`, `meta`) and, if the
database is empty, imports an existing local `data/circles.sqlite` / `data/db.json` once so the demo
keeps its history.

- Sessions, reset links and orders live in Postgres, so signing in from another browser or after a
  redeploy works. Nothing is stored in `localStorage` for authentication.
- Writes are transactional and serialised: two people ordering at the same second do not overwrite
  each other.
- Without `DATABASE_URL` the app falls back to a local SQLite file and `/setup` says so — that is a
  laptop mode, not a deployment.
- Neon free tier sleeps when idle; the first request after a pause takes about a second.

---

## Verify everything

```bash
curl -s http://localhost:3000/api/health | python3 -m json.tool
```

Look for:

```json
"database": { "backend": "neon-postgres", "persistent": true, "tables": [ ... ] },
"email":    { "configured": true, "mode": "live", "adminCopy": "you@gmail.com" },
"ai":       { "configured": true, "mode": "live", "model": "gemini-2.5-flash" },
"config":   { "ready": true, "missing": [] }
```

If `ready` is false, the `missing` array is the exact list of keys to add.
