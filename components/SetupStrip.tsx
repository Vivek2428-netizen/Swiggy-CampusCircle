"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

interface Health {
  ok: boolean;
  config?: { missing: string[]; summary: string };
  database?: { backend: string; tables?: { name: string; rows: number }[] };
  email?: { configured: boolean; mode: string };
  ai?: { configured: boolean; mode: string };
}

/**
 * A single, honest line about the live stack. It stays out of the way when
 * everything is configured, and names the missing keys when it is not — the
 * same status the admin console and /setup show.
 */
export function SetupStrip() {
  const [health, setHealth] = useState<Health | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((j: Health) => setHealth(j))
      .catch(() => setHealth(null));
  }, []);

  if (!health || health.ok) return null;
  const missing = health.config?.missing ?? [];
  if (missing.length === 0) return null;
  const needsEmail = missing.some((k) => k.startsWith("EMAIL"));
  const needsAI = missing.some((k) => k.includes("GEMINI") || k.includes("GOOGLE") || k.includes("AI_"));
  const affected = [needsEmail ? "email" : null, needsAI ? "the AI analyst" : null].filter(Boolean).join(" and ");

  return (
    <Link
      href="/setup"
      className="block border-b border-amber-400/25 bg-amber-400/10 px-4 py-1.5 text-center text-[11px] text-amber-200 transition hover:bg-amber-400/15"
    >
      <span className="font-semibold">Setup needed:</span>{" "}
      <span className="mono">{missing.join(" · ")}</span>
      {affected ? ` — ${affected} stays off until ${missing.length > 1 ? "these are" : "this is"} set.` : " — set this to unlock the remaining integration."}{" "}
      <span className="underline">Open the step-by-step guide →</span>
    </Link>
  );
}
