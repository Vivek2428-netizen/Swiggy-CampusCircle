// ─────────────────────────────────────────────────────────────────────────────
// Required configuration.
//
// Circles is a live product: it sends real email, calls a real AI model and
// keeps real sessions. That needs four credentials, and the app refuses to
// pretend otherwise. This module is the single place that knows what is
// required, what it powers, and the exact steps to get it.
//
// `/setup` renders this list; `/api/health` returns it as JSON.
// ─────────────────────────────────────────────────────────────────────────────

export interface Requirement {
  key: string;
  label: string;
  group: "email" | "ai" | "security" | "apps";
  powers: string;
  set: boolean;
  /** Never print the value — only whether it exists. */
  secret: boolean;
  steps: string[];
  where: string;
}

function has(key: string) {
  return Boolean((process.env[key] ?? "").trim());
}

export function configStatus() {
  const requirements: Requirement[] = [
    {
      key: "EMAIL_USER",
      label: "Gmail sender address",
      group: "email",
      powers: "Order receipts, OTPs, rider-assigned alerts and admin copies",
      set: has("EMAIL_USER"),
      secret: false,
      where: "https://myaccount.google.com/",
      steps: [
        "Create a dedicated Gmail account (example: circles.mail@gmail.com). Never use a personal banking inbox.",
        "Google Account → Security → turn on 2-Step Verification.",
        "Open https://myaccount.google.com/apppasswords and create an app password named 'Swiggy CampusCircle'.",
        "Copy the 16-character password (spaces removed) into EMAIL_PASS.",
      ],
    },
    {
      key: "EMAIL_PASS",
      label: "Gmail app password",
      group: "email",
      powers: "Authenticates SMTP sends through smtp.gmail.com",
      set: has("EMAIL_PASS"),
      secret: true,
      where: "https://myaccount.google.com/apppasswords",
      steps: [
        "Use the app password, never the normal Gmail password.",
        "Paste all 16 characters with no spaces.",
        "Restart the server after changing it.",
      ],
    },
    {
      key: "GEMINI_API_KEY",
      label: "Google Gemini API key",
      group: "ai",
      powers: "Copilot in the customer app, the rider assistant and admin insights",
      set: has("GEMINI_API_KEY"),
      secret: true,
      where: "https://aistudio.google.com/app/apikey",
      steps: [
        "Open Google AI Studio → Get API key → Create API key.",
        "Copy the key into GEMINI_API_KEY.",
        "Optional: set GEMINI_MODEL (default gemini-2.5-flash).",
      ],
    },
    {
      key: "DATABASE_URL",
      label: "Neon Postgres connection string",
      group: "apps",
      powers: "Every account, order, session, receipt and reset token — the single source of truth all three apps share",
      set: Boolean((process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? "").trim()),
      secret: true,
      where: "https://console.neon.tech/app/projects",
      steps: [
        "Create a project at console.neon.tech (free tier is enough) and open Dashboard → Connect.",
        "Copy the pooled connection string; it looks like postgresql://user:pass@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require",
        "Paste it as DATABASE_URL in .env.local (or your host's environment) and restart.",
        "Tables are created automatically on first boot; existing local demo data is imported once.",
      ],
    },
    {
      key: "SESSION_SECRET",
      label: "Session signing secret",
      group: "security",
      powers: "Signs the admin cookie; rotates with every deployment you choose",
      set: has("SESSION_SECRET"),
      secret: true,
      where: "terminal",
      steps: [
        "Run: openssl rand -hex 32",
        "Paste the output into SESSION_SECRET.",
        "Changing it signs every admin out, which is the intended rotation behaviour.",
      ],
    },
    {
      key: "ADMIN_PASSWORD",
      label: "Admin console password",
      group: "apps",
      powers: "The only way into /admin — orders, fleet, messages, settings, email",
      set: has("ADMIN_PASSWORD"),
      secret: true,
      where: "your environment",
      steps: [
        "Choose a long password (12+ characters) and set ADMIN_PASSWORD.",
        "Never commit it; the app only stores a hash-derived signature in the cookie.",
      ],
    },
    {
      key: "DELIVERY_PIN",
      label: "Delivery partner PIN",
      group: "apps",
      powers: "Shared PIN for the three seeded rider accounts in /delivery",
      set: has("DELIVERY_PIN"),
      secret: true,
      where: "your environment",
      steps: [
        "Set DELIVERY_PIN to a 6+ character PIN.",
        "Give it to riders only; sessions are revocable from the admin Fleet tab.",
      ],
    },
    {
      key: "ADMIN_EMAIL",
      label: "Admin inbox for copies",
      group: "email",
      powers: "Every order/OTP/claim email is copied here for the operator",
      set: has("ADMIN_EMAIL") || has("EMAIL_USER"),
      secret: false,
      where: "your environment",
      steps: [
        "Set ADMIN_EMAIL to the inbox you actually read.",
        "If unset, copies go to EMAIL_USER.",
      ],
    },
  ];

  const missing = requirements.filter((r) => !r.set).map((r) => r.key);
  const requires = requirements.filter((r) => r.group !== "email" || r.key !== "ADMIN_EMAIL");
  return {
    ready: requires.every((r) => r.set),
    missing,
    requirements,
    emailConfigured: has("EMAIL_USER") && has("EMAIL_PASS"),
    aiConfigured: has("GEMINI_API_KEY"),
    sessionSecret: has("SESSION_SECRET") ? "set" : "missing",
    backend: (() => {
      const url = (process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? process.env.NEON_DATABASE_URL ?? "").trim();
      if (!url) return "local-sqlite";
      return /neon\.tech|neon\.build|neon\.com/i.test(url) ? "neon-postgres" : "postgres";
    })(),
    summary: missing.length === 0
      ? "Every required key is set. Live email, live AI and signed sessions are on."
      : `${missing.length} required key${missing.length === 1 ? "" : "s"} missing: ${missing.join(", ")}.`,
    databaseConfigured: Boolean((process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? "").trim()),
  };
}

export function requireKey(key: string): string {
  const value = (process.env[key] ?? "").trim();
  if (!value) {
    throw new Error(
      `${key} is required. Add it to .env.local (or your host's environment) and restart. Open /admin → Setup for step-by-step instructions.`
    );
  }
  return value;
}

export function emailEnv() {
  return {
    user: (process.env.EMAIL_USER ?? "").trim(),
    pass: (process.env.EMAIL_PASS ?? "").replace(/\s+/g, ""),
    from: (process.env.EMAIL_FROM ?? "").trim(),
    admin: (process.env.ADMIN_EMAIL ?? process.env.EMAIL_USER ?? "").trim(),
    host: (process.env.EMAIL_HOST ?? "smtp.gmail.com").trim(),
    port: Number(process.env.EMAIL_PORT ?? 465),
  };
}
