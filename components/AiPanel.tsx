"use client";

import { useState } from "react";

interface Turn {
  role: "you" | "ai";
  text: string;
  meta?: string;
}

/**
 * Shared Gemini panel for the partner app and the admin console. The portal
 * picks the system prompt server-side; the numbers below are read from the
 * live database, so the model can only talk about what is actually happening.
 */
export function AiPanel({
  portal,
  title,
  hint,
  context,
  suggestions = [],
  className = "",
}: {
  portal: "customer" | "delivery" | "admin";
  title: string;
  hint: string;
  context: Record<string, unknown>;
  suggestions?: string[];
  className?: string;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setBusy(true);
    setError("");
    setTurns((t) => [...t, { role: "you", text: q }]);
    setDraft("");
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ portal, message: q, context }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "The assistant did not answer.");
      setTurns((t) => [
        ...t,
        { role: "ai", text: String(json.reply), meta: `${json.model} · ${json.latencyMs}ms` },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The assistant did not answer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`panel overflow-hidden ${className}`}>
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
        <div>
          <p className="text-[12.5px] font-semibold">{title}</p>
          <p className="text-[9.5px] text-[var(--color-faint)]">{hint}</p>
        </div>
        <span className="pill !text-[8.5px]">Gemini</span>
      </div>

      <div className="max-h-[260px] space-y-2 overflow-y-auto px-3 py-3">
        {turns.length === 0 && (
          <p className="px-1 py-2 text-[10.5px] leading-relaxed text-[var(--color-faint)]">
            Ask about this run. Answers use only the live numbers in this app.
          </p>
        )}
        {turns.map((t, i) => (
          <div key={i} className={`flex ${t.role === "you" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[88%] rounded-2xl px-3 py-2 text-[11.5px] leading-relaxed ${
                t.role === "you" ? "bg-[var(--color-brand)]/18 text-white" : "bg-white/6 text-[var(--color-soft)]"
              }`}
            >
              <p className="whitespace-pre-wrap">{t.text}</p>
              {t.meta && <p className="mono mt-1 text-[8.5px] text-white/30">{t.meta}</p>}
            </div>
          </div>
        ))}
        {busy && <p className="px-1 text-[10.5px] text-[var(--color-faint)]">Thinking with the live run…</p>}
        {error && <p className="rounded-lg border border-[var(--color-rose)]/30 bg-[var(--color-rose)]/10 px-2.5 py-2 text-[10.5px] text-[var(--color-rose)]">{error}</p>}
      </div>

      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1 border-t border-white/6 px-3 py-2">
          {suggestions.map((s) => (
            <button
              key={s}
              onClick={() => ask(s)}
              disabled={busy}
              className="rounded-full border border-white/10 px-2 py-1 text-[9px] text-[var(--color-soft)] transition hover:border-white/30 disabled:opacity-40"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="flex gap-1.5 border-t border-white/8 px-3 py-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void ask(draft);
            }
          }}
          placeholder="Ask the assistant…"
          maxLength={300}
          className="field !py-2 !text-[11px]"
        />
        <button onClick={() => ask(draft)} disabled={busy || !draft.trim()} className="btn btn-primary btn-sm">
          Ask
        </button>
      </div>
    </div>
  );
}
