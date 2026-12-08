"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

interface Requirement {
  key: string;
  label: string;
  group: "email" | "ai" | "security" | "apps";
  powers: string;
  set: boolean;
  secret: boolean;
  steps: string[];
  where: string;
}

interface Health {
  ok: boolean;
  at: string;
  database: {
    backend: string;
    host?: string;
    serverVersion?: string;
    file?: string | null;
    persistent: boolean;
    writeMs: number;
    tables: { name: string; rows: number }[];
    counts: Record<string, number> | null;
  };
  email: { configured: boolean; mode: string; missing: string[]; adminCopy: string | null; from: string };
  ai: { configured: boolean; mode: string; model: string };
  config: { ready: boolean; missing: string[]; requirements: Requirement[]; summary: string };
}

const GROUP_LABEL: Record<string, string> = {
  email: "Email (Gmail SMTP)",
  ai: "AI (Google Gemini)",
  security: "Security",
  apps: "Apps",
};

export default function SetupPage() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((j: Health) => setHealth(j))
      .catch(() => setError("Could not read the health endpoint."));
  }, []);

  return (
    <div className="mx-auto w-full max-w-[980px] px-4 py-10 sm:px-6">
      <p className="eyebrow">Setup</p>
      <h1 className="mt-2 text-[clamp(1.9rem,4vw,2.8rem)] font-bold tracking-[-0.045em]">
        Every key, one place, <span className="gradient-text">no guessing.</span>
      </h1>
      <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-[var(--color-soft)]">
        Circles sends real email, calls a real AI model and signs real sessions. There are no optional keys and no silent
        simulation: if a key is missing, the feature is off and this page says exactly why. Add the values to{" "}
        <span className="mono">.env.local</span> (or your host&rsquo;s environment), restart, then reload this page.
      </p>

      {error && <p className="mt-4 text-[12px] text-[var(--color-rose)]">{error}</p>}

      {health && (
        <>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="panel p-4">
              <p className="text-[9.5px] uppercase tracking-[0.14em] text-[var(--color-faint)]">Database</p>
              <p className="mt-1 text-[15px] font-bold capitalize">{health.database.backend}</p>
              <p className="mt-1 text-[10.5px] text-[var(--color-soft)]">
                {health.database.persistent
                  ? `${health.database.backend} · committed before each response`
                  : "local fallback — set DATABASE_URL"}
              </p>
              <p className="mono mt-1 truncate text-[9px] text-white/30">
                {health.database.host ?? health.database.file ?? ""}
                {health.database.serverVersion ? ` · ${health.database.serverVersion}` : ""}
              </p>
            </div>
            <div className="panel p-4">
              <p className="text-[9.5px] uppercase tracking-[0.14em] text-[var(--color-faint)]">Email</p>
              <p className={`mt-1 text-[15px] font-bold ${health.email.configured ? "text-[var(--color-mint)]" : "text-[var(--color-rose)]"}`}>
                {health.email.configured ? "live" : "not configured"}
              </p>
              <p className="mt-1 text-[10.5px] text-[var(--color-soft)]">
                Gmail SMTP · copy to {health.email.adminCopy ?? "ADMIN_EMAIL"}
              </p>
            </div>
            <div className="panel p-4">
              <p className="text-[9.5px] uppercase tracking-[0.14em] text-[var(--color-faint)]">AI</p>
              <p className={`mt-1 text-[15px] font-bold ${health.ai.configured ? "text-[var(--color-mint)]" : "text-[var(--color-rose)]"}`}>
                {health.ai.configured ? "live" : "not configured"}
              </p>
              <p className="mt-1 text-[10.5px] text-[var(--color-soft)]">Gemini · {health.ai.model}</p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {[
              ["Students", health.database.counts?.users ?? 0],
              ["Orders", health.database.counts?.orders ?? 0],
              ["Messages", health.database.counts?.messages ?? 0],
              ["Emails", health.database.counts?.mail ?? 0],
              ["Audit events", health.database.counts?.events ?? 0],
            ].map(([label, value]) => (
              <span key={String(label)} className="pill !text-[10px]">
                {label} <b className="tabular ml-1 text-white">{value}</b>
              </span>
            ))}
          </div>

          <div className="mt-8 space-y-3">
            {(["email", "ai", "security", "apps"] as const).map((group) => {
              const rows = health.config.requirements.filter((r) => r.group === group);
              if (rows.length === 0) return null;
              return (
                <section key={group} className="panel overflow-hidden">
                  <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
                    <p className="text-[12.5px] font-semibold">{GROUP_LABEL[group]}</p>
                    <span className={`pill !text-[9px] ${rows.every((r) => r.set) ? "pill-mint" : ""}`}>
                      {rows.filter((r) => r.set).length}/{rows.length} set
                    </span>
                  </div>
                  <div className="divide-y divide-white/6">
                    {rows.map((r) => (
                      <div key={r.key} className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`h-1.5 w-1.5 rounded-full ${r.set ? "bg-[var(--color-mint)]" : "bg-[var(--color-rose)]"}`} />
                          <span className="mono text-[11.5px] font-semibold">{r.key}</span>
                          <span className="text-[10.5px] text-[var(--color-faint)]">{r.label}</span>
                          <span className={`ml-auto text-[10px] font-semibold ${r.set ? "text-[var(--color-mint)]" : "text-[var(--color-rose)]"}`}>
                            {r.set ? "set" : "missing"}
                          </span>
                        </div>
                        <p className="mt-1 text-[10.5px] text-[var(--color-soft)]">{r.powers}</p>
                        {!r.set && (
                          <ol className="mt-1.5 list-decimal space-y-0.5 pl-4 text-[10.5px] leading-relaxed text-[var(--color-soft)]">
                            {r.steps.map((s) => (
                              <li key={s}>{s}</li>
                            ))}
                          </ol>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>

          <p className="mt-6 text-[11px] leading-relaxed text-[var(--color-faint)]">
            On a hosted deploy, add the same names in the host&rsquo;s environment panel and redeploy.{" "}
            <Link href="/admin" className="underline">
              /admin → Setup
            </Link>{" "}
            shows the same checklist beside the live tables.
          </p>
        </>
      )}
    </div>
  );
}
