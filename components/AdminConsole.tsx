"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { inr, clock } from "@/lib/format";
import { AiPanel } from "./AiPanel";
import { RunClock } from "./RunClock";
import { RefreshButton } from "./RefreshButton";

interface PaymentRecord {
  method: string;
  status: string;
  amount: number;
  at?: string;
  ref: string;
  utr?: string;
  verified?: boolean;
  collectedAt?: string;
}

interface AdminOrder {
  id: string;
  code: string;
  user: string;
  email: string;
  stage: string;
  stageIndex: number;
  slot: string;
  slotLabel: string;
  slotId: string;
  batchSize: number;
  total: number;
  saved: number;
  lateFee: number;
  surcharges?: { key: string; label: string; amount: number }[];
  headcount: number;
  itemCount: number;
  dropPoint: string;
  mode: string;
  emailOk: boolean;
  emailSimulated: boolean;
  emailError?: string;
  cancelledAt?: string;
  deliveredAt?: string;
  createdAt: string;
  partnerId?: string;
  partnerName?: string;
  handoverOtp: string;
  rider: { name: string; phone: string; vehicle: string };
  lines: { name: string; qty: number; price: number }[];
  payment: PaymentRecord;
}

interface Partner {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
  zone: string;
  rating: number;
  deliveries: number;
  earnings: number;
  status: string;
  lat: number;
  lng: number;
  activeOrders: number;
}

interface Mail {
  id: string;
  to: string;
  subject: string;
  kind: string;
  html: string;
  ok: boolean;
  simulated: boolean;
  error?: string;
  createdAt: string;
  orderId?: string;
}

interface Overview {
  at: string;
  database: {
    backend: string;
    configured: boolean;
    persistent?: boolean;
    host?: string;
    serverVersion?: string;
    sizeBytes?: number;
    file?: string | null;
    error?: string | null;
    savedAt?: string | null;
    writeMs?: number;
    tables?: { name: string; rows: number }[];
    counts?: Record<string, number> | null;
    health?: { ok: boolean; latencyMs: number; error?: string } | null;
  };
  email: { configured: boolean; mode: string; from: string; replyTo?: string | null; adminCopy?: string | null; missing?: string[] };
  ai?: { configured: boolean; mode: string; model: string };
  config?: {
    ready: boolean;
    missing: string[];
    summary: string;
    requirements: { key: string; label: string; group: string; powers: string; set: boolean; steps: string[]; where: string }[];
  };
  audit?: { id: number; at: string; actor: string; action: string; detail: string; orderId: string }[];
  stageCounts?: Record<string, number>;
  settings: {
    openRuns: boolean;
    lateFee: number;
    maxPerItem: number;
    supportEmail: string;
    announcement: string;
    opsPhone: string;
    adminEmail?: string;
    upiId?: string;
    upiName?: string;
  };
  totals: {
    orders: number;
    active: number;
    ready: number;
    cancelled: number;
    gmv: number;
    paid: number;
    pendingPayments: number;
    cashDue: number;
    refunded: number;
    pendingCount: number;
    cashCount: number;
    lateFees: number;
    batches: number;
    users: number;
    partners: number;
    partnersOnRun: number;
    mail: number;
    realMail: number;
    failedMail?: number;
    messages: number;
    sessions: number;
  };
  orders: AdminOrder[];
  partners: Partner[];
  mail: Mail[];
  messages: { id: string; orderId: string; from: string; name: string; text: string; at: string }[];
  users: { id: string; name: string; email: string; phone: string; room: string; createdAt: string; streakDays: number; totalSaved: number; orders: number }[];
  counters: { id: string; name: string; walkMins: number; capacity: number; host: string }[];
}

const STAGE_KEYS = ["PLACED", "BATCHING", "COOKING", "RIDER_ASSIGNED", "PICKED_UP", "EN_ROUTE", "AT_DROP", "DELIVERED"] as const;

const TABS = [
  "Overview",
  "Business",
  "Orders",
  "Fleet",
  "Messages",
  "Outbox",
  "Customers",
  "Transactions",
  "AI insights",
  "Audit",
  "Setup",
  "Settings",
] as const;

function Badge({ tone, children }: { tone: "mint" | "brand" | "rose" | "grey"; children: React.ReactNode }) {
  const map = {
    mint: "border-[var(--color-mint)]/40 text-[var(--color-mint)] bg-[var(--color-mint)]/10",
    brand: "border-[var(--color-brand)]/40 text-[var(--color-brand2)] bg-[var(--color-brand)]/10",
    rose: "border-[var(--color-rose)]/40 text-[var(--color-rose)] bg-[var(--color-rose)]/10",
    grey: "border-white/15 text-[var(--color-soft)] bg-white/5",
  } as const;
  return <span className={`mono rounded-full border px-2 py-0.5 text-[9px] uppercase tracking-[0.08em] ${map[tone]}`}>{children}</span>;
}

export default function AdminConsole() {
  const [data, setData] = useState<Overview | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [toast, setToast] = useState("");
  const [openOrder, setOpenOrder] = useState<string | null>(null);
  const [preview, setPreview] = useState<Mail | null>(null);
  const [filter, setFilter] = useState("active");
  const [testTo, setTestTo] = useState("");
  const [testKind, setTestKind] = useState("receipt");
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [broadcast, setBroadcast] = useState("");
  const [settings, setSettings] = useState<Overview["settings"] | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.status === 401) {
        window.location.reload();
        return;
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "Could not load the console.");
      setData(json);
      setSettings((s) => s ?? json.settings);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the console.");
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [load]);

  async function act(path: string, body: unknown, method = "PATCH", label = "Done") {
    setBusy(path + label);
    setToast("");
    try {
      const res = await fetch(path, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "Action failed");
      setToast(`${label} ✓`);
      await load();
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy("");
    }
  }

  const visibleOrders = useMemo(() => {
    if (!data) return [];
    if (filter === "active") return data.orders.filter((o) => o.stage !== "DELIVERED" && !o.cancelledAt);
    if (filter === "unclaimed") return data.orders.filter((o) => !o.partnerId && o.stage !== "DELIVERED" && !o.cancelledAt);
    if (filter === "moving") return data.orders.filter((o) => ["PICKED_UP", "EN_ROUTE", "AT_DROP"].includes(o.stage) && !o.cancelledAt);
    if (filter === "otp") return data.orders.filter((o) => o.stage === "AT_DROP" && !o.cancelledAt);
    if (filter === "late") return data.orders.filter((o) => o.lateFee > 0);
    if (filter === "delivered") return data.orders.filter((o) => o.stage === "DELIVERED");
    if (filter === "cancelled") return data.orders.filter((o) => o.cancelledAt);
    return data.orders;
  }, [data, filter]);

  const orderFilters = useMemo(() => {
    const rows = data?.orders ?? [];
    const live = rows.filter((o) => o.stage !== "DELIVERED" && !o.cancelledAt);
    return [
      { id: "all", label: "All orders", n: rows.length },
      { id: "active", label: "Active", n: live.length },
      { id: "unclaimed", label: "Waiting for partner", n: live.filter((o) => !o.partnerId).length },
      { id: "moving", label: "On the way", n: live.filter((o) => ["PICKED_UP", "EN_ROUTE", "AT_DROP"].includes(o.stage)).length },
      { id: "otp", label: "OTP pending", n: live.filter((o) => o.stage === "AT_DROP").length },
      { id: "late", label: "Late fee", n: rows.filter((o) => o.lateFee > 0).length },
      { id: "delivered", label: "Delivered", n: rows.filter((o) => o.stage === "DELIVERED").length },
      { id: "cancelled", label: "Cancelled", n: rows.filter((o) => o.cancelledAt).length },
    ];
  }, [data]);

  const biz = useMemo(() => {
    if (!data) return null;
    const orders = data.orders.filter((o) => !o.cancelledAt);
    const meals = orders.reduce((s, o) => s + o.headcount, 0);
    const gmv = orders.reduce((s, o) => s + o.total, 0);
    const saved = orders.reduce((s, o) => s + o.saved, 0);
    const lateFees = orders.reduce((s, o) => s + o.lateFee, 0);
    const repeat = data.users.filter((u) => u.orders >= 2).length;
    const buyers = data.users.filter((u) => u.orders >= 1).length;
    const days = Array.from({ length: 7 }).map((_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const key = d.toISOString().slice(0, 10);
      const rows = orders.filter((o) => o.createdAt.slice(0, 10) === key);
      return { day: key.slice(5), orders: rows.length, meals: rows.reduce((s, o) => s + o.headcount, 0) };
    });
    const hubs = new Map<string, number>();
    for (const o of orders) hubs.set(o.dropPoint.split("—")[0].trim(), (hubs.get(o.dropPoint.split("—")[0].trim()) ?? 0) + 1);
    return {
      meals,
      runs: orders.length,
      gmv,
      saved,
      lateFees,
      avgBasket: orders.length ? gmv / orders.length : 0,
      repeatRate: data.users.length ? (repeat / data.users.length) * 100 : 0,
      buyers,
      days,
      hubs: [...hubs.entries()].sort((a, b) => b[1] - a[1]),
      otpPending: orders.filter((o) => o.stage !== "DELIVERED" && !o.cancelledAt).length,
    };
  }, [data]);

  if (!data || !biz) {
    return (
      <div className="mx-auto max-w-[1240px] px-4 py-16 text-[13px] text-[var(--color-soft)]">
        {error || "Loading the admin console…"}
      </div>
    );
  }

  const dbLive = data.database.configured && (data.database.health?.ok ?? false);

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-24 pt-6 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="pill pill-brand">Admin console</span>
            <Badge tone={data.database.configured ? (dbLive ? "mint" : "rose") : "grey"}>
              {`${data.database.backend} · ${data.database.writeMs ?? 0}ms write`}
            </Badge>
            <Badge tone={data.email.configured ? "mint" : "rose"}>{data.email.configured ? "gmail live" : "email off"}</Badge>
            <Badge tone={data.ai?.configured ? "mint" : "rose"}>{data.ai?.configured ? "gemini live" : "ai off"}</Badge>
            <Badge tone={data.settings.openRuns ? "mint" : "rose"}>{data.settings.openRuns ? "runs open" : "runs paused"}</Badge>
            <Badge tone="grey">late fee {inr(data.settings.lateFee)}</Badge>
          </div>
          <h1 className="mt-2 text-[30px] font-bold tracking-[-0.045em]">Platform control room</h1>
          <p className="mt-1 text-[12px] text-[var(--color-soft)]">
            {data.totals.orders} orders · {inr(data.totals.gmv)} GMV · {inr(data.totals.paid)} verified ·{" "}
            {inr(data.totals.pendingPayments)} awaiting UTR check · {data.totals.partners} partners · {data.totals.sessions} live sessions
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RunClock compact lateFee={data.settings.lateFee} />
          <RefreshButton compact />
          <Link href="/" className="btn btn-ghost btn-sm">← Customer app</Link>
          <Link href="/delivery" className="btn btn-ghost btn-sm">Partner app</Link>
          <a href="/api/stats" className="btn btn-ghost btn-sm" target="_blank" rel="noreferrer">Stats JSON</a>
          <button
            className="btn btn-ghost btn-sm"
            onClick={async () => {
              await fetch("/api/admin/login", { method: "DELETE" });
              window.location.reload();
            }}
          >
            Sign out
          </button>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-1.5 border-b border-white/8 pb-2">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition ${
              tab === t ? "bg-white text-black" : "text-[var(--color-soft)] hover:bg-white/8 hover:text-white"
            }`}
          >
            {t}
          </button>
        ))}
        {toast && <span className="ml-auto self-center text-[11px] text-[var(--color-mint)]">{toast}</span>}
      </div>

      {tab === "Overview" && (
        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {[
              { k: "GMV", v: inr(data.totals.gmv), n: `${data.totals.orders} orders` },
              { k: "Paid directly", v: inr(data.totals.paid), n: `${inr(data.totals.lateFees)} late fees` },
              { k: "Active runs", v: data.totals.active, n: `${data.totals.batches} batches` },
              { k: "Delivered", v: data.totals.ready, n: "OTP verified" },
              { k: "Customers", v: data.totals.users, n: `${data.totals.sessions} sessions` },
              { k: "Partners", v: `${data.totals.partnersOnRun}/${data.totals.partners}`, n: "on a run" },
              { k: "Messages", v: data.totals.messages, n: "customer ↔ rider" },
              { k: "Emails", v: data.totals.mail, n: `${data.totals.realMail} real sends` },
            ].map((s) => (
              <div key={s.k} className="panel p-4">
                <p className="text-[9.5px] uppercase tracking-[0.14em] text-[var(--color-faint)]">{s.k}</p>
                <p className="tabular mt-1 text-[21px] font-bold tracking-[-0.03em]">{s.v}</p>
                <p className="mt-0.5 text-[10px] text-[var(--color-soft)]">{s.n}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.4fr_0.6fr]">
            <div className="panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
                <p className="text-[12.5px] font-semibold">Latest orders</p>
                <button onClick={() => setTab("Orders")} className="text-[10.5px] text-[var(--color-brand2)]">manage →</button>
              </div>
              <table className="w-full text-left text-[11px]">
                <thead className="text-[9px] uppercase tracking-[0.1em] text-[var(--color-faint)]">
                  <tr>
                    <th className="px-4 py-2">Order</th>
                    <th className="py-2">Student</th>
                    <th className="py-2">Run</th>
                    <th className="py-2">Partner</th>
                    <th className="py-2">Stage</th>
                    <th className="px-4 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {data.orders.slice(0, 8).map((o) => (
                    <tr key={o.id} className="border-t border-white/6">
                      <td className="mono px-4 py-2 text-[10px] text-[var(--color-soft)]">{o.code}</td>
                      <td className="py-2">{o.user}</td>
                      <td className="py-2 text-[10px] text-[var(--color-soft)]">{o.slotLabel}</td>
                      <td className="py-2 text-[10px] text-[var(--color-soft)]">{o.partnerName ?? "—"}</td>
                      <td className="py-2"><Badge tone={o.cancelledAt ? "rose" : o.stage === "DELIVERED" ? "mint" : "brand"}>{o.cancelledAt ? "cancelled" : o.stage.toLowerCase()}</Badge></td>
                      <td className="tabular px-4 py-2 text-right">{inr(o.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-4">
              <div className="panel p-4">
                <p className="text-[12.5px] font-semibold">Infrastructure</p>
                <div className="mt-2 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--color-soft)]">Database</span>
                    <Badge tone={data.database.configured ? (dbLive ? "mint" : "rose") : "grey"}>
                      {data.database.backend}
                    </Badge>
                  </div>
                  <p className="text-[10px] text-[var(--color-faint)]">
                    {data.database.persistent ? `committed to ${data.database.backend} before each response` : "local fallback"} · last write{" "}
                    {data.database.writeMs ?? 0}ms
                  </p>
                  <div className="mt-1 grid grid-cols-2 gap-1">
                    {(data.database.tables ?? []).map((t) => (
                      <span key={t.name} className="mono flex items-center justify-between rounded bg-white/4 px-1.5 py-0.5 text-[9px]">
                        <span className="text-[var(--color-soft)]">{t.name}</span>
                        <span className="tabular text-white">{t.rows}</span>
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[var(--color-soft)]">Email</span>
                    <Badge tone={data.email.configured ? "mint" : "rose"}>{data.email.mode}</Badge>
                  </div>
                  <p className="break-all text-[10px] text-[var(--color-faint)]">{data.email.from || "EMAIL_USER not set"}</p>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--color-soft)]">AI</span>
                    <Badge tone={data.ai?.configured ? "mint" : "rose"}>{data.ai?.model ?? "gemini"}</Badge>
                  </div>
                </div>
              </div>

              <div className="panel p-4">
                <p className="text-[12.5px] font-semibold">Campus counters</p>
                <div className="mt-2 space-y-1.5 text-[11px]">
                  {data.counters.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-2">
                      <span className="text-[var(--color-soft)]">{c.name.split("—")[0]}</span>
                      <span className="mono text-[10px] text-[var(--color-faint)]">{c.walkMins} min · {c.capacity} cap</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "Business" && (
        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {[
              { k: "Servings sold", v: biz.meals, n: `${biz.runs} orders` },
              { k: "Avg basket", v: inr(Math.round(biz.avgBasket)), n: "per order" },
              { k: "Student savings", v: inr(biz.saved), n: "vs solo delivery" },
              { k: "Late fees", v: inr(biz.lateFees), n: "priority joins" },
              { k: "Repeat rate", v: `${biz.repeatRate.toFixed(0)}%`, n: `${biz.buyers} of ${data.totals.users} ordered` },
              { k: "Paid", v: inr(data.totals.paid), n: "direct, no split" },
              { k: "Active", v: data.totals.active, n: `${biz.otpPending} awaiting OTP` },
              { k: "Email delivery", v: `${data.totals.realMail}/${data.totals.mail}`, n: data.email.configured ? "real Gmail sends" : "email off" },
            ].map((s) => (
              <div key={s.k} className="panel p-4">
                <p className="text-[9.5px] uppercase tracking-[0.14em] text-[var(--color-faint)]">{s.k}</p>
                <p className="tabular mt-1 text-[21px] font-bold tracking-[-0.03em]">{s.v}</p>
                <p className="mt-0.5 text-[10px] text-[var(--color-soft)]">{s.n}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
            <div className="panel p-4">
              <div className="flex items-center justify-between">
                <p className="text-[12.5px] font-semibold">Last seven days</p>
                <span className="text-[10px] text-[var(--color-faint)]">orders · servings</span>
              </div>
              <div className="mt-4 flex items-end gap-2">
                {biz.days.map((d) => {
                  const max = Math.max(1, ...biz.days.map((x) => x.orders));
                  return (
                    <div key={d.day} className="flex flex-1 flex-col items-center gap-1.5">
                      <span className="mono text-[9px] text-[var(--color-soft)]">{d.orders || ""}</span>
                      <div className="flex h-28 w-full items-end gap-1">
                        <div className="w-1/2 rounded-t bg-[var(--color-brand)]" style={{ height: `${(d.orders / max) * 100}%` }} />
                        <div className="w-1/2 rounded-t bg-[var(--color-mint)]/70" style={{ height: `${(d.meals / Math.max(1, max * 8)) * 100}%` }} />
                      </div>
                      <span className="mono text-[9px] text-[var(--color-faint)]">{d.day}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="panel p-4">
              <p className="text-[12.5px] font-semibold">Funnel & counter mix</p>
              <div className="mt-3 space-y-2.5">
                {[
                  { k: "Accounts", v: data.totals.users, max: Math.max(1, data.totals.users) },
                  { k: "Placed a run", v: biz.buyers, max: Math.max(1, data.totals.users) },
                  { k: "Came back", v: data.users.filter((u) => u.orders >= 2).length, max: Math.max(1, data.totals.users) },
                ].map((f) => (
                  <div key={f.k}>
                    <div className="flex items-baseline justify-between text-[10.5px]">
                      <span className="text-[var(--color-soft)]">{f.k}</span>
                      <span className="tabular font-semibold">{f.v}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/8">
                      <div className="h-full gradient-brand" style={{ width: `${(f.v / f.max) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 border-t border-white/8 pt-3">
                <p className="text-[10px] uppercase tracking-[0.14em] text-[var(--color-faint)]">Counter mix</p>
                {biz.hubs.map(([name, n]) => (
                  <div key={name} className="mt-1.5 flex items-center justify-between text-[10.5px]">
                    <span className="text-[var(--color-soft)]">{name}</span>
                    <span className="tabular">{n} orders</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="panel p-4">
            <p className="text-[12.5px] font-semibold">Exports</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href="/api/admin/export?format=csv" className="btn btn-ghost btn-sm">Orders CSV</a>
              <a href="/api/admin/export?format=users" className="btn btn-ghost btn-sm">Customers CSV</a>
              <a href="/api/admin/export?format=partners" className="btn btn-ghost btn-sm">Partners CSV</a>
              <button onClick={() => setTab("Orders")} className="btn btn-ghost btn-sm">Open live orders</button>
            </div>
          </div>
        </div>
      )}

      {tab === "Orders" && (
        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {orderFilters.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`rounded-full border px-2.5 py-1 text-[10.5px] ${filter === f.id ? "border-[var(--color-brand)]/50 bg-[var(--color-brand)]/10 text-[var(--color-brand2)]" : "border-white/10 text-[var(--color-soft)]"}`}
              >
                {f.label} <span className="tabular opacity-60">{f.n}</span>
              </button>
            ))}
            <span className="ml-auto text-[10.5px] text-[var(--color-faint)]">{visibleOrders.length} rows · live</span>
          </div>

          <div className="panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-[11px]">
                <thead className="text-[9px] uppercase tracking-[0.1em] text-[var(--color-faint)]">
                  <tr className="border-b border-white/8">
                    <th className="px-3 py-2">Order</th>
                    <th className="py-2">Student</th>
                    <th className="py-2">Run / batch</th>
                    <th className="py-2">Stage</th>
                    <th className="py-2">Partner + OTP</th>
                    <th className="py-2">Money</th>
                    <th className="py-2">Email</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleOrders.map((o) => (
                    <tr key={o.id} className="border-b border-white/5 align-top">
                      <td className="px-3 py-2">
                        <button onClick={() => setOpenOrder(openOrder === o.id ? null : o.id)} className="mono text-[10px] text-[var(--color-brand2)]">
                          {o.code}
                        </button>
                        <p className="mono mt-0.5 text-[9px] text-[var(--color-faint)]">{o.dropPoint.split("—")[0]}</p>
                      </td>
                      <td className="py-2">
                        <p>{o.user}</p>
                        <p className="text-[9.5px] text-[var(--color-faint)]">{o.email}</p>
                      </td>
                      <td className="py-2 text-[10px]">
                        <p>{o.slotLabel}</p>
                        <p className="text-[9px] text-[var(--color-faint)]">{o.batchSize} orders · {o.slot}</p>
                      </td>
                      <td className="py-2">
                        <Badge tone={o.cancelledAt ? "rose" : o.stage === "DELIVERED" ? "mint" : "brand"}>
                          {o.cancelledAt ? "cancelled" : o.stage.toLowerCase()}
                        </Badge>
                        <select
                          className="mt-1 block max-w-[118px] rounded border border-white/12 bg-[#14151c] px-1 py-0.5 text-[9px] text-[var(--color-soft)]"
                          value={o.stage}
                          onChange={(e) => act("/api/admin/orders", { id: o.id, action: "setStage", stage: e.target.value }, "PATCH", "Stage set")}
                          disabled={busy !== "" || Boolean(o.cancelledAt)}
                        >
                          {STAGE_KEYS.map((s) => (
                            <option key={s} value={s}>{s.replace("_", " ").toLowerCase()}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2">
                        <p className="text-[10px]">{o.partnerName ?? "unclaimed"}</p>
                        <p className="mono text-[9.5px] text-[var(--color-faint)]">OTP {o.handoverOtp}</p>
                        <select
                          className="mt-1 max-w-[120px] rounded border border-white/12 bg-[#14151c] px-1 py-0.5 text-[9px] text-[var(--color-soft)]"
                          value={o.partnerId ?? ""}
                          onChange={(e) => e.target.value && act("/api/admin/orders", { id: o.id, action: "assign", partnerId: e.target.value }, "PATCH", "Partner assigned")}
                          disabled={busy !== "" || Boolean(o.cancelledAt)}
                        >
                          <option value="">assign…</option>
                          {data.partners.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 tabular text-[10.5px]">
                        <p>{inr(o.total)}</p>
                        <p className={`text-[9.5px] ${o.payment.status === "paid" ? "text-[var(--color-mint)]" : "text-[var(--color-amber)]"}`}>
                          {o.payment.status === "paid" ? "verified" : o.payment.status === "cod" ? "cash due" : o.payment.status} · {o.payment.method}
                        </p>
                        {(o.payment.utr || o.payment.ref) && (
                          <p className="mono text-[8.5px] text-[var(--color-faint)]">{o.payment.utr ?? o.payment.ref}</p>
                        )}
                        {o.lateFee > 0 && <p className="text-[9.5px] text-[var(--color-brand2)]">{inr(o.lateFee)} late</p>}
                      </td>
                      <td className="py-2">
                        <Badge tone={o.emailOk ? (o.emailSimulated ? "grey" : "mint") : "rose"}>
                          {o.emailOk ? "sent" : "failed"}
                        </Badge>
                        {o.emailError && <p className="mt-1 max-w-[110px] text-[9px] text-[var(--color-rose)]">{o.emailError}</p>}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap justify-end gap-1">
                          {o.payment.status === "pending" && (
                            <button className="btn btn-primary !px-2 !py-1 !text-[9.5px]" disabled={busy !== ""} onClick={() => act("/api/admin/orders", { id: o.id, action: "verifyPayment" }, "PATCH", "Payment verified")}>
                              Verify UTR
                            </button>
                          )}
                          {o.payment.status === "cod" && (
                            <button className="btn btn-ghost !px-2 !py-1 !text-[9.5px]" disabled={busy !== ""} onClick={() => act("/api/admin/orders", { id: o.id, action: "markCollected" }, "PATCH", "Cash collected")}>
                              Mark cash
                            </button>
                          )}
                          <button className="btn btn-ghost !px-2 !py-1 !text-[9.5px]" disabled={busy !== "" || Boolean(o.cancelledAt) || o.stageIndex >= 7} onClick={() => act("/api/admin/orders", { id: o.id, action: "advance" }, "PATCH", "Advanced")}>
                            Advance
                          </button>
                          <button className="btn btn-ghost !px-2 !py-1 !text-[9.5px]" disabled={busy !== ""} onClick={() => act("/api/admin/orders", { id: o.id, action: "resend" }, "PATCH", "Receipt queued")}>
                            Gmail
                          </button>
                          <button className="btn btn-ghost !px-2 !py-1 !text-[9.5px]" disabled={busy !== ""} onClick={() => act("/api/admin/orders", { id: o.id, action: "pickupMail" }, "PATCH", "Handover mail")}>
                            Handover mail
                          </button>
                          <button className="btn btn-ghost !px-2 !py-1 !text-[9.5px] !text-[var(--color-rose)]" disabled={busy !== "" || Boolean(o.cancelledAt)} onClick={() => act("/api/admin/orders", { id: o.id, action: "cancel" }, "PATCH", "Cancelled")}>
                            Cancel
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {visibleOrders.length === 0 && (
                    <tr><td colSpan={8} className="px-3 py-8 text-center text-[11px] text-[var(--color-faint)]">No orders in this view.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {openOrder && (() => {
            const o = data.orders.find((x) => x.id === openOrder);
            if (!o) return null;
            return (
              <div className="panel p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="mono text-[11px] text-[var(--color-brand2)]">{o.id}</p>
                  <button onClick={() => setOpenOrder(null)} className="text-[10.5px] text-[var(--color-soft)]">close</button>
                </div>
                <div className="mt-3 grid gap-4 md:grid-cols-3">
                  <div>
                    <p className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Items</p>
                    {o.lines.map((l, i) => (
                      <p key={i} className="mt-1 text-[10.5px]">{l.qty} × {l.name}</p>
                    ))}
                  </div>
                  <div>
                    <p className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Payment</p>
                    <p className="mt-1 text-[10.5px]">{o.payment.method} · {o.payment.status} · {inr(o.payment.amount)}</p>
                    <p className="mono mt-1 text-[9px] text-[var(--color-faint)]">{o.payment.ref}</p>
                    <p className="mt-2 text-[10px] text-[var(--color-soft)]">Paid {clock(o.payment.at ?? o.createdAt)} · no split</p>
                  </div>
                  <div>
                    <p className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Rider & route</p>
                    <p className="mt-1 text-[10.5px]">{o.partnerName ?? "unclaimed"} · {o.handoverOtp}</p>
                    <p className="mt-1 text-[10px] text-[var(--color-soft)]">{o.dropPoint} · {o.mode === "hub" ? "counter pickup" : "doorstep"}</p>
                    <p className="mt-1 text-[10px] text-[var(--color-faint)]">dispatch {new Date(o.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {tab === "Fleet" && (
        <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_0.7fr]">
          <div className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
              <p className="text-[12.5px] font-semibold">Partner fleet</p>
              <span className="text-[10px] text-[var(--color-faint)]">{data.partners.length} accounts</span>
            </div>
            <table className="w-full text-left text-[11px]">
              <thead className="text-[9px] uppercase tracking-[0.1em] text-[var(--color-faint)]">
                <tr className="border-b border-white/8">
                  <th className="px-3 py-2">Partner</th>
                  <th className="py-2">Zone</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Active</th>
                  <th className="py-2">Delivered</th>
                  <th className="px-3 py-2 text-right">Earnings</th>
                </tr>
              </thead>
              <tbody>
                {data.partners.map((p) => (
                  <tr key={p.id} className="border-b border-white/5">
                    <td className="px-3 py-2">
                      <p>{p.name} · ★{p.rating}</p>
                      <p className="text-[9px] text-[var(--color-faint)]">{p.vehicle} · {p.phone}</p>
                    </td>
                    <td className="py-2 text-[10px] text-[var(--color-soft)]">{p.zone}</td>
                    <td className="py-2"><Badge tone={p.status === "on_run" ? "brand" : p.status === "available" ? "mint" : "grey"}>{p.status.replace("_", " ")}</Badge></td>
                    <td className="py-2 tabular">{p.activeOrders}</td>
                    <td className="py-2 tabular">{p.deliveries}</td>
                    <td className="tabular px-3 py-2 text-right">{inr(p.earnings)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-4">
            <div className="panel p-4">
              <p className="text-[12.5px] font-semibold">Open pool</p>
              <p className="mt-1 text-[10px] text-[var(--color-soft)]">Runs nobody has claimed yet.</p>
              <div className="mt-3 space-y-2">
                {[...new Set(data.orders.filter((o) => !o.partnerId && !o.cancelledAt && o.stage !== "DELIVERED").map((o) => o.slotId))].map((slot) => {
                  const rows = data.orders.filter((o) => o.slotId === slot && !o.cancelledAt && !o.partnerId);
                  return (
                    <div key={slot} className="flex items-center justify-between rounded-lg bg-white/4 px-3 py-2">
                      <div>
                        <p className="text-[11px] font-medium">{rows[0]?.slotLabel ?? slot}</p>
                        <p className="text-[9.5px] text-[var(--color-faint)]">{rows.length} orders · {rows.reduce((s, o) => s + o.itemCount, 0)} items</p>
                      </div>
                      <Badge tone="brand">unclaimed</Badge>
                    </div>
                  );
                })}
                {data.orders.every((o) => o.partnerId || o.cancelledAt || o.stage === "DELIVERED") && (
                  <p className="text-[10.5px] text-[var(--color-faint)]">Every active run has a partner.</p>
                )}
              </div>
            </div>
            <div className="panel p-4">
              <p className="text-[12.5px] font-semibold">Assign a partner</p>
              <p className="mt-1 text-[10.5px] leading-relaxed text-[var(--color-soft)]">
                Open <button className="text-[var(--color-brand2)]" onClick={() => setTab("Orders")}>Orders</button> and use the partner dropdown on any unclaimed row.
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === "Messages" && (
        <div className="mt-5 panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
            <p className="text-[12.5px] font-semibold">Customer ↔ rider threads</p>
            <span className="text-[10px] text-[var(--color-faint)]">{data.messages.length} recent messages</span>
          </div>
          <div className="divide-y divide-white/6">
            {data.messages.map((m) => (
              <div key={m.id} className="flex items-start gap-2.5 px-4 py-2.5">
                <Badge tone={m.from === "rider" ? "brand" : "grey"}>{m.from}</Badge>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px]">{m.text}</p>
                  <p className="mono text-[9px] text-[var(--color-faint)]">{m.name} · order {m.orderId}</p>
                </div>
                <span className="mono shrink-0 text-[9px] text-white/30">{clock(m.at)}</span>
              </div>
            ))}
            {data.messages.length === 0 && <p className="px-4 py-10 text-center text-[11px] text-[var(--color-faint)]">No messages yet.</p>}
          </div>
        </div>
      )}

      {tab === "Outbox" && (
        <div className="mt-5 space-y-3">
          <div className="panel flex flex-wrap items-end gap-2 p-4">
            <div className="min-w-[220px] flex-1">
              <label htmlFor="test-to" className="text-[10px] uppercase tracking-[0.12em] text-[var(--color-faint)]">Send a test email</label>
              <input id="test-to" className="field mt-1" placeholder="you@college.edu" value={testTo} onChange={(e) => setTestTo(e.target.value)} />
            </div>
            <select className="field !w-auto" value={testKind} onChange={(e) => setTestKind(e.target.value)}>
              {["receipt", "pickup", "welcome", "paid", "ops"].map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
            <button
              className="btn btn-primary btn-sm"
              disabled={!testTo.includes("@") || busy !== ""}
              onClick={() => act("/api/admin/mail", { to: testTo, kind: testKind }, "POST", "Test email")}
            >
              Send
            </button>
            <span className="text-[10px] text-[var(--color-faint)]">
              {data.email.configured ? "Delivered through Gmail SMTP, copied to the operator." : "EMAIL_USER is missing: renders in the outbox only."}
            </span>
          </div>

          <div className="panel flex flex-wrap items-end gap-2 p-4">
            <div className="min-w-[240px] flex-1">
              <label htmlFor="broadcast" className="text-[10px] uppercase tracking-[0.12em] text-[var(--color-faint)]">
                Email every customer ({data.totals.users})
              </label>
              <input
                id="broadcast"
                className="field mt-1"
                placeholder="Run update, rain pause, new counter…"
                value={broadcast}
                onChange={(e) => setBroadcast(e.target.value)}
                maxLength={400}
              />
            </div>
            <button
              className="btn btn-primary btn-sm"
              disabled={busy !== ""}
              onClick={() => act("/api/admin/mail", { broadcast: true, message: broadcast }, "POST", "Broadcast sent")}
            >
              Send to all
            </button>
            <span className="text-[10px] text-[var(--color-faint)]">One send per customer, copied to the operator inbox. Demo @campus.edu addresses are delivered to the universal inbox so nothing bounces.</span>
          </div>

          <div className="panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[11px]">
                <thead className="text-[9px] uppercase tracking-[0.1em] text-[var(--color-faint)]">
                  <tr className="border-b border-white/8">
                    <th className="px-3 py-2">Subject</th>
                    <th className="py-2">To</th>
                    <th className="py-2">Kind</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">When</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.mail.map((m) => (
                    <tr key={m.id} className="border-b border-white/5">
                      <td className="px-3 py-2">{m.subject}</td>
                      <td className="py-2 text-[10px] text-[var(--color-soft)]">{m.to}</td>
                      <td className="py-2"><Badge tone="grey">{m.kind}</Badge></td>
                      <td className="py-2">
                        <Badge tone={m.ok ? "mint" : "rose"}>{m.ok ? "sent" : "failed"}</Badge>
                      </td>
                      <td className="py-2 text-[9.5px] text-[var(--color-faint)]">{new Date(m.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                      <td className="px-3 py-2">
                        <div className="flex justify-end gap-1">
                          <button className="btn btn-ghost !px-2 !py-1 !text-[9.5px]" onClick={() => setPreview(m)}>Preview</button>
                          <button className="btn btn-ghost !px-2 !py-1 !text-[9.5px]" disabled={busy !== ""} onClick={() => act("/api/admin/mail", { id: m.id }, "POST", "Resent")}>
                            Gmail
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {data.mail.length === 0 && (
                    <tr><td colSpan={6} className="px-3 py-6 text-center text-[11px] text-[var(--color-faint)]">No emails yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "Customers" && (
        <div className="mt-5 grid gap-4 lg:grid-cols-[0.62fr_1.38fr]">
          <div className="panel p-4">
            <p className="text-[12.5px] font-semibold">Create a customer</p>
            <p className="mt-1 text-[10.5px] text-[var(--color-soft)]">Writes a salted scrypt hash into the database.</p>
            <div className="mt-3 space-y-2">
              {[
                { k: "name", label: "Name", type: "text" },
                { k: "email", label: "Email", type: "email" },
                { k: "phone", label: "Phone", type: "text" },
                { k: "password", label: "Temp password", type: "text" },
              ].map((f) => (
                <div key={f.k}>
                  <label htmlFor={`new-${f.k}`} className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--color-faint)]">{f.label}</label>
                  <input
                    id={`new-${f.k}`}
                    className="field mt-0.5 !py-2 !text-[11.5px]"
                    type={f.type}
                    value={form[f.k as keyof typeof form]}
                    onChange={(e) => setForm((s) => ({ ...s, [f.k]: e.target.value }))}
                  />
                </div>
              ))}
              <button
                className="btn btn-primary btn-sm w-full"
                disabled={busy !== "" || !form.email || form.password.length < 6}
                onClick={async () => {
                  await act("/api/admin/users", form, "POST", "Customer created");
                  setForm({ name: "", email: "", phone: "", password: "" });
                }}
              >
                Create account
              </button>
            </div>
          </div>

          <div className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
              <p className="text-[12.5px] font-semibold">Customers</p>
              <span className="text-[10px] text-[var(--color-faint)]">{data.users.length} accounts</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-[11px]">
                <thead className="text-[9px] uppercase tracking-[0.1em] text-[var(--color-faint)]">
                  <tr className="border-b border-white/8">
                    <th className="px-3 py-2">Student</th>
                    <th className="py-2">Email</th>
                    <th className="py-2">Orders</th>
                    <th className="py-2">Saved</th>
                    <th className="py-2">Streak</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.users.map((u) => (
                    <tr key={u.id} className="border-b border-white/5">
                      <td className="px-3 py-2">
                        <p>{u.name}</p>
                        <p className="text-[9px] text-[var(--color-faint)]">{u.room} · joined {new Date(u.createdAt).toLocaleDateString("en-IN")}</p>
                      </td>
                      <td className="py-2 text-[10px] text-[var(--color-soft)]">{u.email}</td>
                      <td className="py-2 tabular">{u.orders}</td>
                      <td className="py-2 tabular">{inr(u.totalSaved)}</td>
                      <td className="py-2">{u.streakDays}d</td>
                      <td className="px-3 py-2">
                        <div className="flex justify-end gap-1">
                          <button
                            className="btn btn-ghost !px-2 !py-1 !text-[9.5px]"
                            onClick={async () => {
                              const pw = window.prompt(`New password for ${u.email}`, "");
                              if (pw && pw.length >= 6) await act("/api/admin/users", { id: u.id, password: pw }, "PATCH", "Password reset");
                            }}
                          >
                            Reset
                          </button>
                          <button
                            className="btn btn-ghost !px-2 !py-1 !text-[9.5px] !text-[var(--color-rose)]"
                            onClick={() => act(`/api/admin/users?id=${encodeURIComponent(u.id)}`, {}, "DELETE", "Customer removed")}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "Transactions" && (() => {
        const rows = data.orders.filter((o) => !o.cancelledAt);
        const totals = {
          verified: rows.filter((o) => o.payment.status === "paid").reduce((s, o) => s + o.payment.amount, 0),
          pending: rows.filter((o) => o.payment.status === "pending").reduce((s, o) => s + o.payment.amount, 0),
          cod: rows.filter((o) => o.payment.status === "cod").reduce((s, o) => s + o.payment.amount, 0),
          refunded: rows.filter((o) => o.payment.status === "refunded").reduce((s, o) => s + o.payment.amount, 0),
        };
        return (
          <div className="mt-5 space-y-3">
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              {[
                { k: "Verified UPI", v: inr(totals.verified), n: "matched to the campus account" },
                { k: "Pending UTR", v: inr(totals.pending), n: `${rows.filter((o) => o.payment.status === "pending").length} orders to check` },
                { k: "Cash due", v: inr(totals.cod), n: `${rows.filter((o) => o.payment.status === "cod").length} pay at handover` },
                { k: "Refunded", v: inr(totals.refunded), n: "cancelled orders" },
              ].map((s) => (
                <div key={s.k} className="panel p-4">
                  <p className="text-[9.5px] uppercase tracking-[0.14em] text-[var(--color-faint)]">{s.k}</p>
                  <p className="tabular mt-1 text-[21px] font-bold tracking-[-0.03em]">{s.v}</p>
                  <p className="mt-0.5 text-[10px] text-[var(--color-soft)]">{s.n}</p>
                </div>
              ))}
            </div>

            <div className="panel overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-4 py-3">
                <p className="text-[12.5px] font-semibold">Payment ledger · every transaction</p>
                <span className="text-[10px] text-[var(--color-faint)]">
                  UPI needs a 12-digit UTR checked by ops · cash is marked paid by the rider at OTP handover
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-[11px]">
                  <thead className="text-[9px] uppercase tracking-[0.1em] text-[var(--color-faint)]">
                    <tr className="border-b border-white/8">
                      <th className="px-3 py-2">When</th>
                      <th className="py-2">Order</th>
                      <th className="py-2">Customer</th>
                      <th className="py-2">Method</th>
                      <th className="py-2">UTR / reference</th>
                      <th className="py-2">Status</th>
                      <th className="py-2 text-right">Amount</th>
                      <th className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((o) => (
                      <tr key={o.id} className="border-b border-white/5">
                        <td className="px-3 py-2 text-[9.5px] text-[var(--color-faint)]">{clock(o.payment.at ?? o.createdAt)}</td>
                        <td className="mono py-2 text-[10px] text-[var(--color-brand2)]">{o.code}</td>
                        <td className="py-2">
                          <p>{o.user}</p>
                          <p className="text-[9px] text-[var(--color-faint)]">{o.email}</p>
                        </td>
                        <td className="py-2 text-[10px]">{o.payment.method}</td>
                        <td className="mono py-2 text-[9.5px] text-[var(--color-soft)]">{o.payment.utr ?? o.payment.ref}</td>
                        <td className="py-2">
                          <Badge tone={o.payment.status === "paid" ? "mint" : o.payment.status === "refunded" ? "rose" : "brand"}>
                            {o.payment.status === "paid" ? "verified" : o.payment.status === "cod" ? "cash due" : o.payment.status}
                          </Badge>
                        </td>
                        <td className="tabular py-2 text-right">
                          {inr(o.payment.amount)}
                          {(o.lateFee > 0 || (o.surcharges?.length ?? 0) > 0) && (
                            <p className="text-[8.5px] font-normal text-[var(--color-faint)]">
                              {[
                                o.lateFee > 0 ? `late ${inr(o.lateFee)}` : null,
                                ...(o.surcharges ?? []).map((s) => `${s.label} ${inr(s.amount)}`),
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex justify-end gap-1">
                            {o.payment.status === "pending" && (
                              <button className="btn btn-primary !px-2 !py-1 !text-[9px]" disabled={busy !== ""} onClick={() => act("/api/admin/orders", { id: o.id, action: "verifyPayment" }, "PATCH", "Payment verified")}>
                                Verify UTR
                              </button>
                            )}
                            {o.payment.status === "cod" && (
                              <button className="btn btn-ghost !px-2 !py-1 !text-[9px]" disabled={busy !== ""} onClick={() => act("/api/admin/orders", { id: o.id, action: "markCollected" }, "PATCH", "Cash collected")}>
                                Mark cash
                              </button>
                            )}
                            {(o.payment.status === "paid" || o.payment.status === "pending") && !o.cancelledAt && (
                              <button className="btn btn-ghost !px-2 !py-1 !text-[9px] !text-[var(--color-rose)]" disabled={busy !== ""} onClick={() => act("/api/admin/orders", { id: o.id, action: "refund" }, "PATCH", "Refunded")}>
                                Refund
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {rows.length === 0 && (
                      <tr><td colSpan={8} className="px-3 py-8 text-center text-[11px] text-[var(--color-faint)]">No transactions yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {tab === "Settings" && settings && (
        <div className="mt-5 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="panel p-5">
            <p className="text-[12.5px] font-semibold">Operations & pricing rules</p>
            <div className="mt-3 space-y-3">
              <label className="flex items-start justify-between gap-3 rounded-xl border border-white/8 bg-white/3 p-3">
                <span>
                  <span className="block text-[11.5px] font-semibold">Accept new campus runs</span>
                  <span className="block text-[10px] text-[var(--color-faint)]">Off pauses checkout for everyone immediately.</span>
                </span>
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-[var(--color-brand)]"
                  checked={settings.openRuns}
                  onChange={(e) => setSettings({ ...settings, openRuns: e.target.checked })}
                />
              </label>

              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label htmlFor="late-fee" className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--color-faint)]">Late-window fee (₹)</label>
                  <input id="late-fee" type="number" min={0} max={200} className="field mt-0.5 !py-2 !text-[11.5px]" value={settings.lateFee} onChange={(e) => setSettings({ ...settings, lateFee: Number(e.target.value) })} />
                </div>
                <div>
                  <label htmlFor="max-item" className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--color-faint)]">Max qty per dish</label>
                  <input id="max-item" type="number" min={1} max={20} className="field mt-0.5 !py-2 !text-[11.5px]" value={settings.maxPerItem} onChange={(e) => setSettings({ ...settings, maxPerItem: Number(e.target.value) })} />
                </div>
                <div>
                  <label htmlFor="support" className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--color-faint)]">Support email</label>
                  <input id="support" className="field mt-0.5 !py-2 !text-[11.5px]" value={settings.supportEmail} onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="ops-phone" className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--color-faint)]">Ops phone</label>
                  <input id="ops-phone" className="field mt-0.5 !py-2 !text-[11.5px]" value={settings.opsPhone} onChange={(e) => setSettings({ ...settings, opsPhone: e.target.value })} />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="admin-email" className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--color-faint)]">Operator copy inbox</label>
                  <input id="admin-email" className="field mt-0.5 !py-2 !text-[11.5px]" placeholder="you@gmail.com" value={settings.adminEmail ?? ""} onChange={(e) => setSettings({ ...settings, adminEmail: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="upi-id" className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--color-faint)]">Payments UPI ID</label>
                  <input id="upi-id" className="field mono mt-0.5 !py-2 !text-[11.5px]" placeholder="campuscircle@upi" value={settings.upiId ?? ""} onChange={(e) => setSettings({ ...settings, upiId: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="upi-name" className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--color-faint)]">Payee name</label>
                  <input id="upi-name" className="field mt-0.5 !py-2 !text-[11.5px]" placeholder="Swiggy CampusCircle" value={settings.upiName ?? ""} onChange={(e) => setSettings({ ...settings, upiName: e.target.value })} />
                </div>
              </div>
              <div>
                <label htmlFor="announce" className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--color-faint)]">Banner announcement</label>
                <input id="announce" className="field mt-0.5 !py-2 !text-[11.5px]" placeholder="Runs paused for rain until 8 pm" value={settings.announcement} onChange={(e) => setSettings({ ...settings, announcement: e.target.value })} />
              </div>

              <p className="rounded-lg border border-white/8 bg-white/3 px-3 py-2 text-[10px] leading-relaxed text-[var(--color-soft)]">
                The universal QR at checkout pays this UPI ID directly. Update it before the demo so students pay your account, not a placeholder.
              </p>

              <div className="flex gap-2">
                <button className="btn btn-primary btn-sm" disabled={busy !== ""} onClick={() => act("/api/admin/settings", settings, "PUT", "Settings saved")}>
                  Save settings
                </button>
                <button className="btn btn-ghost btn-sm" disabled={busy !== ""} onClick={() => act("/api/admin/settings", {}, "POST", "Snapshot written")}>
                  Write snapshot now
                </button>
              </div>
            </div>
          </div>

          <div className="panel p-5">
            <p className="text-[12.5px] font-semibold">Connections</p>
            <div className="mt-3 space-y-2 text-[11px]">
              {(data.config?.requirements ?? []).map((r) => (
                <div key={r.key} className="flex items-center justify-between gap-2 border-b border-white/6 pb-1.5">
                  <span className="mono text-[10px] text-[var(--color-soft)]">{r.key}</span>
                  <Badge tone={r.set ? "mint" : "rose"}>{r.set ? "set" : "missing"}</Badge>
                </div>
              ))}
            </div>
            <p className="mt-4 text-[10.5px] leading-relaxed text-[var(--color-soft)]">
              Paste these into your host&rsquo;s environment panel. Nothing here is bundled into the browser. Full setup is in{" "}
              <span className="mono">docs/DEPLOY.md</span>.
            </p>
            <button
              className="btn btn-ghost btn-sm mt-3"
              onClick={() => {
                const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `circles-admin-${Date.now()}.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              Export everything (JSON)
            </button>
          </div>
        </div>
      )}

      {tab === "AI insights" && (
        <div className="mt-5 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="space-y-4">
            <div className="panel p-5">
              <div className="flex items-center justify-between">
                <p className="text-[12.5px] font-semibold">Order mix by stage</p>
                <Badge tone="grey">{data.totals.orders} total</Badge>
              </div>
              <div className="mt-3 space-y-1.5">
                {["PLACED", "BATCHING", "COOKING", "RIDER_ASSIGNED", "PICKED_UP", "EN_ROUTE", "AT_DROP", "DELIVERED"].map((stage) => {
                  const n = data.stageCounts?.[stage] ?? 0;
                  const pct = data.totals.orders ? (n / data.totals.orders) * 100 : 0;
                  return (
                    <div key={stage} className="flex items-center gap-2 text-[10.5px]">
                      <span className="w-[104px] shrink-0 text-[var(--color-soft)]">{stage.replace("_", " ").toLowerCase()}</span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/8">
                        <span className="block h-full gradient-brand" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="tabular w-6 text-right text-white">{n}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="panel p-5">
              <p className="text-[12.5px] font-semibold">What the analyst can see</p>
              <div className="mt-2 space-y-1.5 text-[10.5px] text-[var(--color-soft)]">
                <div className="flex justify-between"><span>GMV</span><span className="tabular text-white">{inr(data.totals.gmv)}</span></div>
                <div className="flex justify-between"><span>Late fees collected</span><span className="tabular text-white">{inr(data.totals.lateFees)}</span></div>
                <div className="flex justify-between"><span>Unclaimed / moving runs</span><span className="tabular text-white">{data.totals.active}</span></div>
                <div className="flex justify-between"><span>Failed emails</span><span className="tabular text-white">{data.totals.failedMail ?? 0}</span></div>
                <div className="flex justify-between"><span>Riders on a run</span><span className="tabular text-white">{data.totals.partnersOnRun}/{data.totals.partners}</span></div>
              </div>
            </div>
          </div>

          <AiPanel
            portal="admin"
            title="Operations analyst"
            hint="reads the live tables, names the next action"
            context={{
              totals: data.totals,
              stageCounts: data.stageCounts ?? {},
              settings: data.settings,
              partners: data.partners.map((p) => ({ name: p.name, status: p.status, activeOrders: p.activeOrders, zone: p.zone })),
              recentOrders: data.orders.slice(0, 12).map((o) => ({
                code: o.code, stage: o.stage, total: o.total, slot: o.slotLabel, partner: o.partnerName ?? null, lateFee: o.lateFee,
              })),
              failedEmails: data.mail.filter((m) => !m.ok).slice(0, 5).map((m) => ({ to: m.to, subject: m.subject, error: m.error })),
            }}
            suggestions={["What needs attention now?", "Is the late fee working?", "Which run is at risk?", "Summarise today for my handover"]}
          />
        </div>
      )}

      {tab === "Audit" && (
        <div className="mt-5 panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
            <div>
              <p className="text-[12.5px] font-semibold">Database event log</p>
              <p className="text-[10px] text-[var(--color-faint)]">Append-only rows in the audit table · sign-ins, orders, claims, OTPs, emails, settings</p>
            </div>
            <Badge tone="grey">{data.audit?.length ?? 0} latest</Badge>
          </div>
          <div className="max-h-[68vh] overflow-y-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="sticky top-0 bg-[#0b0c11] text-[9px] uppercase tracking-[0.1em] text-[var(--color-faint)]">
                <tr className="border-b border-white/8">
                  <th className="px-4 py-2">When</th>
                  <th className="py-2">Actor</th>
                  <th className="py-2">Action</th>
                  <th className="py-2">Detail</th>
                </tr>
              </thead>
              <tbody>
                {(data.audit ?? []).map((a) => (
                  <tr key={a.id} className="border-b border-white/5">
                    <td className="mono px-4 py-1.5 text-[9.5px] text-[var(--color-faint)]">{clock(a.at)}</td>
                    <td className="py-1.5 text-[10.5px]">{a.actor}</td>
                    <td className="py-1.5"><Badge tone={a.action.includes("otp-failed") ? "rose" : "grey"}>{a.action}</Badge></td>
                    <td className="py-1.5 text-[10.5px] text-[var(--color-soft)]">{a.detail}</td>
                  </tr>
                ))}
                {(data.audit ?? []).length === 0 && (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-[11px] text-[var(--color-faint)]">No events yet. Place an order or claim a run.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "Setup" && (
        <div className="mt-5 grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
              <div>
                <p className="text-[12.5px] font-semibold">Required configuration</p>
                <p className="text-[10px] text-[var(--color-faint)]">{data.config?.summary ?? "Reading the environment…"}</p>
              </div>
              <Badge tone={data.config?.ready ? "mint" : "rose"}>{data.config?.ready ? "all set" : `${data.config?.missing.length ?? 0} missing`}</Badge>
            </div>
            <div className="divide-y divide-white/6">
              {(data.config?.requirements ?? []).map((r) => (
                <div key={r.key} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`h-1.5 w-1.5 rounded-full ${r.set ? "bg-[var(--color-mint)]" : "bg-[var(--color-rose)]"}`} />
                    <span className="mono text-[11px] font-semibold">{r.key}</span>
                    <span className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--color-faint)]">{r.group}</span>
                    <Badge tone={r.set ? "mint" : "rose"}>{r.set ? "set" : "missing"}</Badge>
                  </div>
                  <p className="mt-1 text-[10.5px] text-[var(--color-soft)]">{r.powers}</p>
                  {!r.set && (
                    <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[10px] leading-relaxed text-[var(--color-faint)]">
                      {r.steps.map((s) => <li key={s}>{s}</li>)}
                    </ol>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="panel p-4">
              <p className="text-[12.5px] font-semibold">Live tables</p>
              <p className="mono mt-0.5 break-all text-[9px] text-white/30">
                {data.database.host ?? data.database.file ?? data.database.backend}
                {data.database.serverVersion ? ` · ${data.database.serverVersion}` : ""}
              </p>
              <div className="mt-2 space-y-1">
                {(data.database.tables ?? []).map((t) => (
                  <div key={t.name} className="flex items-center justify-between text-[10.5px]">
                    <span className="mono text-[var(--color-soft)]">{t.name}</span>
                    <span className="tabular text-white">{t.rows} rows</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[9.5px] text-[var(--color-faint)]">
                {data.database.persistent
                  ? `${data.database.backend} · committed before each response`
                  : "local fallback in this runtime — set DATABASE_URL"}
              </p>
            </div>

            <div className="panel p-4">
              <p className="text-[12.5px] font-semibold">Send a test email</p>
              <p className="mt-1 text-[10px] text-[var(--color-soft)]">Goes to the operator inbox. Uses the real Gmail transport.</p>
              <button
                className="btn btn-primary btn-sm mt-2 w-full"
                disabled={busy !== "" || !data.email.configured}
                onClick={async () => {
                  setBusy("test-mail");
                  try {
                    const res = await fetch("/api/admin/mail", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ to: data.email.adminCopy || data.email.from, kind: "receipt" }),
                    });
                    const j = await res.json();
                    setToast(j.ok ? "Test email sent" : `Failed: ${j.error ?? "unknown"}`);
                  } finally {
                    setBusy("");
                  }
                }}
              >
                {busy === "test-mail" ? "Sending…" : data.email.configured ? "Send test email" : "Set EMAIL_USER first"}
              </button>
              <Link href="/setup" className="mt-2 block text-center text-[10px] text-[var(--color-brand2)] underline">
                Public setup guide →
              </Link>
            </div>
          </div>
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-black/70 p-4" onClick={() => setPreview(null)}>
          <div className="max-h-[86vh] w-full max-w-[720px] overflow-hidden rounded-2xl border border-white/10 bg-[#0b0c11]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-white/8 px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-[11.5px] font-semibold">{preview.subject}</p>
                <p className="truncate text-[9.5px] text-[var(--color-faint)]">{preview.to} · {preview.kind}</p>
              </div>
              <button onClick={() => setPreview(null)} className="text-[11px] text-[var(--color-soft)]">close</button>
            </div>
            <iframe title="Email preview" srcDoc={preview.html} className="h-[70vh] w-full bg-white" />
          </div>
        </div>
      )}
    </div>
  );
}
