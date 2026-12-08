import { RUN_RULES, SMALL_BASKET_MIN } from "@/lib/pricing";
import { inr } from "@/lib/format";

/**
 * The rules of a campus run, written the way a student would explain them.
 * Every number here is charged by lib/pricing.ts — this is not marketing copy.
 */
export function RunRules({
  applied = [],
  compact = false,
  limit = 4,
}: {
  applied?: { key?: string; label: string; amount: number; detail?: string }[];
  compact?: boolean;
  limit?: number;
}) {
  const appliedKeys = new Set(applied.map((a) => a.key ?? a.label));
  const extra = applied.filter((a) => !RUN_RULES.some((r) => r.key === (a.key ?? "")));

  return (
    <section className={compact ? "" : "panel p-5"}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow">The run rules</p>
          <h2 className="mt-1 text-[18px] font-bold tracking-[-0.035em]">A batch is cheap. These are the only extras.</h2>
        </div>
        <span className="pill !text-[9px]">charged by the server</span>
      </div>

      <div className={`mt-3 grid gap-2 ${compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-4"}`}>
        {RUN_RULES.slice(0, limit).map((r) => {
          const on = appliedKeys.has(r.key);
          return (
            <div
              key={r.key}
              className={`rounded-xl border p-3 ${
                on
                  ? "border-[var(--color-brand)]/45 bg-[var(--color-brand)]/8"
                  : "border-white/8 bg-white/2"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11.5px] font-semibold">{r.title}</p>
                <span className={`mono text-[11px] font-bold ${on ? "text-[var(--color-brand2)]" : "text-[var(--color-soft)]"}`}>
                  +₹{r.amount}
                </span>
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-[var(--color-soft)]">{r.detail}</p>
              {on && <p className="mt-1.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[var(--color-brand2)]">on this cart</p>}
            </div>
          );
        })}
      </div>

      {applied.length > 0 && (
        <div className="mt-3 rounded-xl border border-white/8 bg-black/20 px-3 py-2">
          <p className="text-[9px] uppercase tracking-[0.14em] text-[var(--color-faint)]">Applied to your basket</p>
          <ul className="mt-1 space-y-1">
            {applied.map((a, i) => (
              <li key={`${a.label}-${i}`} className="flex items-baseline justify-between gap-2 text-[10.5px]">
                <span className="text-[var(--color-soft)]">
                  {a.label}
                  {a.detail ? <span className="text-[var(--color-faint)]"> · {a.detail}</span> : null}
                </span>
                <span className="tabular font-semibold">+{inr(a.amount)}</span>
              </li>
            ))}
            {extra.map((a, i) => (
              <li key={`extra-${i}`} className="flex items-baseline justify-between gap-2 text-[10.5px]">
                <span className="text-[var(--color-soft)]">{a.label}</span>
                <span className="tabular font-semibold">+{inr(a.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!compact && (
        <p className="mt-3 text-[10px] leading-relaxed text-[var(--color-faint)]">
          A cart over ₹{SMALL_BASKET_MIN} drops the small-basket stop. Ordering with your floor is still separate carts —
          each person pays their own bill, and the run shares one rider, one kitchen pass and one counter handoff.
        </p>
      )}
    </section>
  );
}
