"use client";

import { useEffect, useRef, useState } from "react";
import { useCircle, lineDetails } from "@/lib/store";
import { useRouter } from "next/navigation";
import { Avatar, ModeTag } from "@/components/ui";
import { inr } from "@/lib/format";

interface Trace {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  mode: "live" | "simulated";
  ok: boolean;
  ms: number;
  summary: string;
  note?: string;
}

interface Msg {
  role: "you" | "bot";
  text: string;
  traces?: Trace[];
  suggestions?: { restaurantId: string; itemId: string; name: string; price: number; restaurantName: string; why: string }[];
  llm?: boolean;
}

const STARTERS = [
  "We're short of the lowest fee. Fix it for ₹60 total.",
  "Feed 6 people veg dinner under ₹150 a head",
  "Any coupon that actually stacks?",
  "What should we order tonight?",
];

export default function CopilotPage() {
  const { lines, quote, mode, add } = useCircle();
  const router = useRouter();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ mcp: string; llm: boolean }>({ mcp: "…", llm: false });
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/copilot")
      .then((r) => r.json())
      .then((j) => setStatus({ mcp: j.mcp, llm: j.llm }))
      .catch(() => setStatus({ mcp: "unknown", llm: false }));
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, busy]);

  const details = lineDetails(lines);
  const lastTraces = msgs.filter((m) => m.role === "bot" && m.traces?.length).slice(-1)[0]?.traces ?? [];

  async function send(text: string) {
    if (!text.trim() || busy) return;
    setMsgs((m) => [...m, { role: "you", text }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/copilot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          message: text,
          context: {
            members: quote.batchSize,
            itemTotal: quote.itemTotal,
            uniqueItems: quote.uniqueItems,
            mode,
            deliveryFee: quote.deliveryFee,
            streak: 0,
            cartNames: details.map((d) => d.item.name),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "copilot failed");
      setMsgs((m) => [...m, { role: "bot", text: json.reply, traces: json.traces, suggestions: json.suggestions, llm: json.llm }]);
    } catch (err) {
      setMsgs((m) => [
        ...m,
        { role: "bot", text: `That call failed (${err instanceof Error ? err.message : "unknown"}). The rest of the app still works — try again.` },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="pill pill-brand">agent</span>
            <ModeTag live={status.mcp === "live"} label={status.mcp === "live" ? "Swiggy MCP · live" : "Swiggy MCP · simulated"} />
            <ModeTag live={status.llm} label={status.llm ? "LLM phrasing on" : "rule-based planner"} />
          </div>
          <h1 className="mt-3 text-[30px] font-bold tracking-[-0.045em]">Circles Copilot</h1>
          <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-[var(--color-soft)]">
            One agent owns the annoying part of ordering: closing the gap to the cheapest delivery tier, finding a
            coupon that stacks, and fitting the basket into the next timed run. Every answer is grounded in tool calls
            shown on the right — no invented prices.
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="panel flex h-[600px] flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-full gradient-brand text-[12px] font-bold text-black">✦</span>
              <div>
                <p className="text-[12.5px] font-semibold leading-none">Circle agent</p>
                <p className="mt-1 text-[10.5px] text-[var(--color-faint)]">
                  {quote.itemCount} items · {quote.uniqueItems} dishes · {inr(quote.total)}
                </p>
              </div>
            </div>
            <span className="pill pill-mint !text-[10px]">cart-aware</span>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            <div className="rounded-2xl rounded-tl-md border border-white/8 bg-white/4 p-3.5">
              <p className="text-[12.5px] leading-relaxed text-white/90">
                I can see your cart. Ask me to close the delivery-fee gap, find cheap veg adds, or check a coupon.
                I&rsquo;ll show every Swiggy MCP call I make.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="rounded-full border border-white/10 bg-white/4 px-2.5 py-1 text-[10.5px] font-medium text-[var(--color-soft)] transition hover:border-[var(--color-brand)]/50 hover:text-white"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {msgs.map((m, i) =>
              m.role === "you" ? (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-md bg-[var(--color-brand)] px-3.5 py-2.5 text-[12.5px] font-medium text-black">
                    {m.text}
                  </div>
                </div>
              ) : (
                <div key={i} className="flex gap-2">
                  <Avatar initials="AI" tint="#FF6A00" size={26} />
                  <div className="min-w-0 flex-1">
                    <div className="rounded-2xl rounded-tl-md border border-white/8 bg-white/4 px-3.5 py-2.5">
                      <p className="text-[12.5px] leading-relaxed text-white/90">{m.text}</p>
                      {m.llm && <p className="mt-1.5 text-[9.5px] text-[var(--color-faint)]">phrased by LLM · numbers from tool results only</p>}
                    </div>
                    {m.suggestions && m.suggestions.length > 0 && (
                      <div className="mt-2 space-y-1.5">
                        {m.suggestions.map((s) => (
                          <div key={s.itemId} className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-white/3 px-2.5 py-2">
                            <div className="min-w-0">
                              <p className="truncate text-[11.5px] font-semibold">{s.name}</p>
                              <p className="truncate text-[10px] text-[var(--color-faint)]">
                                {s.restaurantName} · {inr(s.price)} · {s.why}
                              </p>
                            </div>
                            <button className="btn btn-ghost btn-sm !text-[10px]" onClick={() => add(s.restaurantId, s.itemId)}>
                              + Add
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {m.traces && (
                      <p className="mt-1.5 text-[10px] text-[var(--color-faint)]">
                        {m.traces.length} MCP calls · {m.traces.reduce((s, t) => s + t.ms, 0)} ms
                      </p>
                    )}
                  </div>
                </div>
              )
            )}

            {busy && (
              <div className="flex items-center gap-2 text-[11.5px] text-[var(--color-soft)]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--color-brand)]" />
                calling tools…
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            className="border-t border-white/8 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <div className="flex gap-2">
              <input className="field" placeholder="Ask about the cart, a coupon, or the fee gap…" value={input} onChange={(e) => setInput(e.target.value)} />
              <button className="btn btn-primary" disabled={busy || !input.trim()}>Send</button>
            </div>
          </form>
        </div>

        <div className="space-y-4">
          <div className="panel flex h-[424px] flex-col p-4">
            <div className="flex items-center justify-between">
              <p className="text-[10.5px] uppercase tracking-[0.16em] text-[var(--color-faint)]">Tool trace</p>
              <span className="pill mono !text-[9px]">JSON-RPC 2.0</span>
            </div>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-[var(--color-faint)]">
              The same tool names the production server exposes at{" "}
              <span className="mono text-[10px] text-white/70">mcp.swiggy.com/food</span>.
            </p>
            <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
              {lastTraces.map((t) => (
                <div key={t.id} className="rounded-xl border border-white/8 bg-white/4 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate mono text-[10.5px] text-[var(--color-brand2)]">{t.tool}</p>
                    <span className={`pill !px-1.5 !py-0.5 !text-[8.5px] ${t.ok ? "pill-mint" : "pill-rose"}`}>
                      {t.mode} · {t.ms}ms
                    </span>
                  </div>
                  <p className="mt-1 truncate mono text-[9.5px] text-white/35">{JSON.stringify(t.args).slice(0, 90)}</p>
                  <p className="mt-0.5 text-[10px] text-white/70">{t.summary}</p>
                  {t.note && <p className="mt-0.5 text-[9px] leading-tight text-white/30">{t.note}</p>}
                </div>
              ))}
              {lastTraces.length === 0 && (
                <p className="rounded-xl border border-dashed border-white/12 p-3 text-[10.5px] text-[var(--color-faint)]">
                  Ask something to see the calls.
                </p>
              )}
            </div>
          </div>

          <div className="panel p-4">
            <p className="text-[10.5px] uppercase tracking-[0.16em] text-[var(--color-faint)]">Why an agent, not a form</p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--color-soft)]">
              Campus orders fail on arithmetic and timing: the coupon needs ₹499, the cut-off is in 40 minutes, the
              basket is one dish short of the cheapest delivery tier. A form cannot chase that. An agent with cart tools can.
            </p>
            <div className="mt-3 space-y-1.5 text-[10.5px]">
              {[
                ["Grounding", "tool results only, no free-form pricing"],
                ["Fallback", "deterministic planner if the LLM is down"],
                ["Scope", "never places an order without a member tapping pay"],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <span className="w-14 shrink-0 font-semibold">{k}</span>
                  <span className="text-[var(--color-soft)]">{v}</span>
                </div>
              ))}
            </div>
          </div>

          <button className="btn btn-ink w-full" onClick={() => router.push("/checkout")}>
            Go to checkout →
          </button>
        </div>
      </div>
    </div>
  );
}
