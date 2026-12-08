import Link from "next/link";
import { inr } from "@/lib/format";

export function Eyebrow({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`eyebrow ${className}`}>{children}</p>;
}

export function Stat({
  value,
  label,
  note,
  tone = "ink",
  size = "md",
}: {
  value: React.ReactNode;
  label: string;
  note?: string;
  tone?: "ink" | "brand" | "mint" | "violet";
  size?: "sm" | "md" | "lg";
}) {
  const color =
    tone === "brand"
      ? "text-[var(--color-brand2)]"
      : tone === "mint"
        ? "text-[var(--color-mint)]"
        : tone === "violet"
          ? "text-[var(--color-violet)]"
          : "text-[var(--color-ink)]";
  const sz = size === "lg" ? "text-[2.6rem]" : size === "sm" ? "text-[1.35rem]" : "text-[1.9rem]";
  return (
    <div>
      <div className={`tabular ${sz} font-bold leading-none tracking-[-0.04em] ${color}`}>{value}</div>
      <div className="mt-2 text-[11.5px] font-medium text-[var(--color-soft)]">{label}</div>
      {note && <div className="mt-1 text-[10.5px] leading-snug text-[var(--color-faint)]">{note}</div>}
    </div>
  );
}

export function Avatar({
  initials,
  tint,
  size = 30,
  ring,
}: {
  initials: string;
  tint: string;
  size?: number;
  ring?: boolean;
}) {
  return (
    <span
      className={`grid place-items-center rounded-full font-bold text-white ${ring ? "ring-2 ring-[#0b0c11]" : ""}`}
      style={{ width: size, height: size, background: tint, fontSize: size * 0.36, letterSpacing: "-0.02em" }}
      title={initials}
    >
      {initials}
    </span>
  );
}

export function AvatarStack({
  people,
  size = 26,
  max = 6,
}: {
  people: { initials: string; tint: string; name: string }[];
  size?: number;
  max?: number;
}) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <div className="flex items-center">
      {shown.map((p, i) => (
        <span key={p.name + i} style={{ marginLeft: i === 0 ? 0 : -size * 0.3 }}>
          <Avatar initials={p.initials} tint={p.tint} size={size} ring />
        </span>
      ))}
      {rest > 0 && (
        <span
          className="grid place-items-center rounded-full bg-[#23242e] font-bold text-[var(--color-soft)] ring-2 ring-[#0b0c11]"
          style={{ width: size, height: size, marginLeft: -size * 0.3, fontSize: size * 0.34 }}
        >
          +{rest}
        </span>
      )}
    </div>
  );
}

export function DietDot({ diet }: { diet: "veg" | "nonveg" | "egg" }) {
  const color = diet === "veg" ? "#46e0a1" : diet === "egg" ? "#ffb03a" : "#ff6b8b";
  return (
    <span
      className="grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[3px] border"
      style={{ borderColor: color }}
      title={diet}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
    </span>
  );
}

export function Progress({
  value,
  max,
  tone = "brand",
  height = 8,
}: {
  value: number;
  max: number;
  tone?: "brand" | "mint" | "violet" | "ink";
  height?: number;
}) {
  const p = Math.max(0, Math.min(100, (value / Math.max(0.0001, max)) * 100));
  const bg =
    tone === "mint"
      ? "bg-[var(--color-mint)]"
      : tone === "violet"
        ? "bg-[var(--color-violet)]"
        : tone === "ink"
          ? "bg-white"
          : "gradient-brand";
  return (
    <div className="w-full overflow-hidden rounded-full bg-white/8" style={{ height }}>
      <div className={`bar-fill h-full rounded-full ${bg}`} style={{ width: `${p}%`, transition: "width .6s ease" }} />
    </div>
  );
}

export function SectionHead({
  eyebrow,
  title,
  sub,
  right,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  sub?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h2 className="mt-2 text-[26px] font-bold tracking-[-0.04em] sm:text-[32px]">{title}</h2>
        {sub && <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-[var(--color-soft)]">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function KV({ k, v, strong }: { k: string; v: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <span className={`text-[12.5px] ${strong ? "font-semibold text-[var(--color-ink)]" : "text-[var(--color-soft)]"}`}>{k}</span>
      <span className={`tabular text-[12.5px] ${strong ? "font-bold" : "font-medium"}`}>{v}</span>
    </div>
  );
}

export function ModeTag({ live, label }: { live: boolean; label?: string }) {
  return (
    <span className={`pill ${live ? "pill-mint" : ""} !text-[10.5px]`}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: live ? "#46e0a1" : "#8a8797" }} />
      {label ?? (live ? "Live" : "Simulated")}
    </span>
  );
}

export function StatusPill({ stage }: { stage: string }) {
  const map: Record<string, string> = {
    PLACED: "pill-violet",
    BATCHING: "pill-violet",
    COOKING: "pill-brand",
    RIDER_ASSIGNED: "pill-brand",
    PICKED_UP: "pill-brand",
    EN_ROUTE: "pill-brand",
    AT_DROP: "pill-mint",
    DELIVERED: "pill-mint",
  };
  const label: Record<string, string> = {
    PLACED: "Placed",
    BATCHING: "Batching",
    COOKING: "Cooking",
    RIDER_ASSIGNED: "Rider assigned",
    PICKED_UP: "Picked up",
    EN_ROUTE: "On the way",
    AT_DROP: "At drop point",
    DELIVERED: "Delivered",
  };
  return (
    <span className={`pill ${map[stage] ?? ""} !text-[10.5px]`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label[stage] ?? stage}
    </span>
  );
}

export function NextStep({
  href,
  label,
  hint,
  cta = "Continue",
}: {
  href: string;
  label: string;
  hint?: string;
  cta?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-line)] bg-white/4 p-4">
      <div>
        <p className="text-[13px] font-semibold">{label}</p>
        {hint && <p className="text-[11.5px] text-[var(--color-soft)]">{hint}</p>}
      </div>
      <Link href={href} className="btn btn-primary btn-sm">
        {cta} →
      </Link>
    </div>
  );
}

export function Money({ n, className = "" }: { n: number; className?: string }) {
  return <span className={`tabular ${className}`}>{inr(n)}</span>;
}

export function Sparkline({ values, tone = "#ff6a00" }: { values: number[]; tone?: string }) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const pts = values
    .map((v, i) => {
      const x = (i / Math.max(1, values.length - 1)) * 100;
      const y = 28 - ((v - min) / Math.max(1, max - min)) * 26;
      return `${x},${y}`;
    })
    .join(" ");
  return (
    <svg viewBox="0 0 100 30" className="h-7 w-full" preserveAspectRatio="none">
      <polyline points={pts} fill="none" stroke={tone} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}
