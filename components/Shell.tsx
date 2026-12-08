"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useCircle } from "@/lib/store";
import { useLive } from "@/lib/useLive";
import { inr } from "@/lib/format";
import { RunClock } from "./RunClock";
import { RefreshButton } from "./RefreshButton";
import { SetupStrip } from "./SetupStrip";

// Four things a student actually does. Everything else lives under "More" so
// the header stays quiet — the product should feel small even though it is big.
const NAV = [
  { href: "/store", label: "Order food" },
  { href: "/track", label: "Live track" },
  { href: "/account", label: "My orders" },
  { href: "/docs", label: "How it works" },
];

const MORE = [
  { href: "/search", label: "Search", hint: "dishes, kitchens, cuisines" },
  { href: "/dashboard", label: "My dashboard", hint: "orders, runs, savings" },
  { href: "/mailbox", label: "My receipts", hint: "emails sent to you" },
  { href: "/delivery", label: "Delivery app", hint: "partners · runs · OTP handover" },
  { href: "/admin", label: "Admin console", hint: "orders · riders · payments" },
];

const SWATCHES = [
  { href: "/", label: "Home", hint: "today's run" },
  { href: "/store", label: "Order food", hint: "12 kitchens · 72 dishes · personal cart" },
  { href: "/search", label: "Search everything", hint: "dishes, kitchens, cuisines" },
  { href: "/collections/bestsellers", label: "Bestsellers", hint: "what campus reorders" },
  { href: "/collections/late-night", label: "Late night", hint: "open past midnight" },
  { href: "/checkout", label: "Checkout", hint: "review → pay → OTP" },
  { href: "/track", label: "Track my order", hint: "live rider, OTP, chat" },
  { href: "/account", label: "My orders", hint: "orders, saved dishes, payments" },
  { href: "/dashboard", label: "My dashboard", hint: "runs, savings, habits" },
  { href: "/mailbox", label: "My receipts", hint: "every receipt, rendered" },
  { href: "/delivery", label: "Delivery app", hint: "claim runs, verify OTP" },
  { href: "/admin", label: "Admin console", hint: "orders · riders · payments" },
  { href: "/docs", label: "Help", hint: "windows, payments, OTP" },
  { href: "/login", label: "Sign in", hint: "or use the demo student" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { lines, quote } = useCircle();
  const { pulse } = useLive("public");
  const [open, setOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const [query, setQuery] = useState("");
  const [more, setMore] = useState(false);
  const [apps, setApps] = useState(false);
  const [hits, setHits] = useState<{ type: string; id: string; title: string; subtitle: string; image: string; href: string }[]>([]);
  const [user, setUser] = useState<{ name: string; streakDays: number } | null>(null);
  const isLanding = pathname === "/";

  useEffect(() => {
    setOpen(false);
    setMore(false);
    setApps(false);
  }, [pathname]);

  useEffect(() => {
    fetch("/api/auth")
      .then((r) => r.json())
      .then((j) => setUser(j.user ?? null))
      .catch(() => setUser(null));
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((v) => !v);
      }
      if (e.key === "Escape") setPalette(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = useCallback(
    (href: string) => {
      setPalette(false);
      setQuery("");
      router.push(href);
    },
    [router]
  );

  const filtered = SWATCHES.filter(
    (s) => s.label.toLowerCase().includes(query.toLowerCase()) || s.hint.toLowerCase().includes(query.toLowerCase())
  );

  // Universal search: dishes and kitchens straight from the catalogue API.
  useEffect(() => {
    if (!palette || query.trim().length < 2) {
      setHits([]);
      return;
    }
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(query)}&limit=6`)
        .then((r) => r.json())
        .then((j) => setHits(j.results ?? []))
        .catch(() => setHits([]));
    }, 170);
    return () => clearTimeout(t);
  }, [query, palette]);

  // The partner app and the control room are separate surfaces, not pages of
  // the customer storefront. They get their own minimal chrome.
  if (pathname.startsWith("/delivery") || pathname.startsWith("/admin")) {
    return (
      <div className="flex min-h-screen flex-col">
        <SetupStrip />
        <div className="sticky top-0 z-40 border-b border-white/8 bg-[#07070a]/85 backdrop-blur-xl">
          <div className="mx-auto flex h-12 w-full max-w-[1440px] items-center gap-3 px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-2">
              <span className="relative grid h-6 w-6 place-items-center rounded-full gradient-brand">
                <span className="absolute h-2.5 w-2.5 rounded-full border-2 border-black/85" />
              </span>
              <span className="text-[12.5px] font-bold tracking-[-0.02em]">Swiggy CampusCircle</span>
            </Link>
            <span className="pill !py-0.5 !text-[8.5px] uppercase tracking-[0.12em]">
              {pathname.startsWith("/admin") ? "admin app" : "partner app"}
            </span>
            <div className="ml-auto flex items-center gap-1 text-[11px]">
              <span className="mr-2 hidden sm:block">
                <RunClock compact />
              </span>
              <RefreshButton compact />
              <Link href="/store" className={`rounded-full px-2.5 py-1 ${!pathname.startsWith("/admin") && !pathname.startsWith("/delivery") ? "bg-white/10" : "text-[var(--color-soft)]"}`}>
                Customer
              </Link>
              <Link href="/delivery" className={`rounded-full px-2.5 py-1 ${pathname.startsWith("/delivery") ? "bg-white/10 text-white" : "text-[var(--color-soft)]"}`}>
                Partner
              </Link>
              <Link href="/admin" className={`rounded-full px-2.5 py-1 ${pathname.startsWith("/admin") ? "bg-white/10 text-white" : "text-[var(--color-soft)]"}`}>
                Admin
              </Link>
            </div>
          </div>
        </div>
        <main className="flex-1">{children}</main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SetupStrip />
      <header className="sticky top-0 z-40 border-b border-white/8 bg-[#07070a]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-[1240px] items-center gap-3 px-4 sm:px-6">
          <Link href="/" className="group flex shrink-0 items-center gap-2.5">
            <span className="relative grid h-8 w-8 place-items-center rounded-full gradient-brand shadow-[0_6px_18px_-6px_rgba(255,106,0,0.9)]">
              <span className="absolute h-[15px] w-[15px] rounded-full border-[2.5px] border-black/85" />
              <span className="absolute h-[5px] w-[5px] rounded-full bg-black/85" />
            </span>
            <span className="text-[15px] font-bold tracking-[-0.03em]">
              Swiggy <span className="text-[var(--color-brand)]">CampusCircle</span>
            </span>
          </Link>

          <nav className="ml-2 hidden items-center gap-0.5 lg:flex">
            {NAV.map((l) => {
              const active = pathname === l.href || pathname.startsWith(l.href + "/");
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`rounded-full px-3 py-1.5 text-[12.5px] font-medium transition ${
                    active ? "bg-white/10 text-white" : "text-[var(--color-soft)] hover:bg-white/5 hover:text-white"
                  }`}
                >
                  {l.label}
                </Link>
              );
            })}

            <div className="relative" onMouseLeave={() => setMore(false)}>
              <button
                onClick={() => setMore((v) => !v)}
                className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-[12.5px] font-medium transition ${
                  more ? "bg-white/10 text-white" : "text-[var(--color-soft)] hover:text-white"
                }`}
              >
                More <span className="text-[9px]">▾</span>
              </button>
              {more && (
                <div className="absolute left-0 top-full z-50 mt-1 w-[236px] rounded-2xl border border-white/10 bg-[#0e0f15] p-1.5 shadow-2xl">
                  {MORE.map((l) => (
                    <Link
                      key={l.href}
                      href={l.href}
                      onClick={() => setMore(false)}
                      className="block rounded-xl px-3 py-2 transition hover:bg-white/6"
                    >
                      <span className="block text-[12px] font-medium text-white">{l.label}</span>
                      <span className="block text-[9.5px] text-[var(--color-faint)]">{l.hint}</span>
                    </Link>
                  ))}
                  <div className="mt-1 border-t border-white/8 pt-1">
                    <Link href="/track" onClick={() => setMore(false)} className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] text-[var(--color-soft)] hover:bg-white/6">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-mint)]" />
                      {pulse ? `${pulse.batches} batches moving on campus` : "campus feed connecting"}
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden 2xl:block">
              <RunClock compact />
            </span>
            <RefreshButton compact />
            <button
              onClick={() => setPalette(true)}
              aria-label="Jump to a screen"
              className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/4 px-3 py-1.5 text-[11.5px] text-[var(--color-soft)] transition hover:border-white/20 hover:text-white sm:flex"
            >
              <span aria-hidden>⌕</span>
              <kbd className="mono rounded border border-white/15 bg-black/30 px-1.5 py-0.5 text-[9.5px]">⌘K</kbd>
            </button>

            {!isLanding && (
              <Link
                href="/checkout"
                className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11.5px] font-semibold transition hover:border-white/25 sm:flex"
              >
                <span className="grid h-4.5 min-w-4.5 place-items-center rounded-full gradient-brand px-1 text-[10px] font-bold text-black">
                  {lines.length}
                </span>
                <span className="tabular">{inr(quote.total)}</span>
                <span className="text-[var(--color-soft)]">· {quote.itemCount} items</span>
              </Link>
            )}

            {user ? (
              <Link href="/account" className="flex items-center gap-2 rounded-full border border-white/10 bg-white/4 py-1 pl-1 pr-3 hover:border-white/25">
                <span className="grid h-6 w-6 place-items-center rounded-full gradient-brand text-[10.5px] font-bold text-black">
                  {user.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="text-[11.5px] font-medium">{user.name.split(" ")[0]}</span>
              </Link>
            ) : (
              <Link href="/login" className="btn btn-ghost btn-sm hidden sm:inline-flex">
                Sign in
              </Link>
            )}

            <div className="relative">
              <button
                onClick={() => setApps((v) => !v)}
                aria-label="Open app and options menu"
                aria-expanded={apps}
                className={`grid h-8 w-8 place-items-center rounded-full border text-[16px] leading-none transition ${
                  apps ? "border-white/30 bg-white/10 text-white" : "border-white/10 bg-white/4 text-[var(--color-soft)] hover:border-white/30 hover:text-white"
                }`}
              >
                ⋮
              </button>
              {apps && (
                <div className="absolute right-0 top-full z-[80] mt-1.5 w-[236px] rounded-2xl border border-white/10 bg-[#0e0f15] p-1.5 shadow-2xl">
                  <p className="px-3 py-1 text-[8.5px] font-bold uppercase tracking-[0.18em] text-[var(--color-faint)]">Switch app</p>
                  {[
                    { href: "/store", label: "Customer app", hint: "menu · cart · pay · track" },
                    { href: "/delivery", label: "Delivery partner app", hint: "claim runs · GPS · OTP" },
                    { href: "/admin", label: "Admin control room", hint: "orders · riders · money" },
                  ].map((l) => (
                    <Link key={l.href} href={l.href} onClick={() => setApps(false)} className="block rounded-xl px-3 py-2 transition hover:bg-white/6">
                      <span className="block text-[12px] font-medium text-white">{l.label}</span>
                      <span className="block text-[9.5px] text-[var(--color-faint)]">{l.hint}</span>
                    </Link>
                  ))}
                  <div className="mt-1 border-t border-white/8 pt-1">
                    {[
                      { href: "/account", label: "My orders" },
                      { href: "/mailbox", label: "My receipts" },
                      { href: "/docs", label: "Help & how runs work" },
                    ].map((l) => (
                      <Link key={l.href} href={l.href} onClick={() => setApps(false)} className="block rounded-xl px-3 py-1.5 text-[11px] text-[var(--color-soft)] hover:bg-white/6 hover:text-white">
                        {l.label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button className="btn btn-ghost nav-burger !px-3" onClick={() => setOpen((v) => !v)} aria-label="Menu">
              <span className="text-base">{open ? "✕" : "☰"}</span>
            </button>
          </div>
        </div>

        {open && (
          <div className="border-t border-white/8 bg-[#0b0c11] px-4 py-3 lg:hidden">
            <div className="grid grid-cols-2 gap-1.5">
              {[...NAV, ...MORE].map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`rounded-xl px-3 py-2 text-sm font-medium ${
                    pathname === l.href ? "bg-white/10 text-white" : "text-[var(--color-soft)]"
                  }`}
                >
                  {l.label}
                </Link>
              ))}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="mt-20 border-t border-white/8">
        <div className="mx-auto w-full max-w-[1240px] px-4 py-10 sm:px-6">
          <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
            <div className="max-w-md">
              <div className="flex items-center gap-2">
                <span className="relative grid h-7 w-7 place-items-center rounded-full gradient-brand">
                  <span className="absolute h-3 w-3 rounded-full border-2 border-black/85" />
                </span>
                <p className="text-[13.5px] font-bold">Swiggy CampusCircle</p>
              </div>
              <p className="mt-1.5 text-[11px] font-medium text-[var(--color-brand)]">
                One Kitchen Run Instead of Thirty Rider Trips.
              </p>
              <p className="mt-3 text-[11.5px] leading-relaxed text-[var(--color-faint)]">
                An independent student entry for Swiggy Food for Thought 2.0. Not affiliated with, endorsed by, or
                deployed for Swiggy. This prototype simulates orders, payments and delivery. It is published only as a
                private preview pending Swiggy&rsquo;s written approval.
              </p>
            </div>
            <div className="flex flex-wrap gap-x-8 gap-y-2 text-[11.5px] text-[var(--color-soft)]">
              <Link href="/store" className="hover:text-white">Order food</Link>
              <Link href="/track" className="hover:text-white">Track an order</Link>
              <Link href="/delivery" className="hover:text-white">Delivery app</Link>
              <Link href="/docs" className="hover:text-white">Help</Link>
              <Link href="/admin" className="hover:text-white">Admin console</Link>
            </div>
          </div>
          <p className="mono mt-8 text-[10px] text-white/25">
            FOOD FOR THOUGHT 2.0 · CAMPUS GROUP COMMERCE · CHENNAI · {new Date().getFullYear()}
          </p>
        </div>
      </footer>

      {palette && (
        <div className="fixed inset-0 z-[90] flex items-start justify-center bg-black/70 px-4 pt-[14vh] backdrop-blur-sm" onClick={() => setPalette(false)}>
          <div className="panel w-full max-w-lg overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 border-b border-white/8 px-4 py-3">
              <span className="text-[var(--color-soft)]">⌕</span>
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    if (hits[0]) go(hits[0].href);
                    else if (filtered[0]) go(filtered[0].href);
                  }
                }}
                placeholder="Search dishes, kitchens, screens…"
                className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-[var(--color-faint)]"
              />
              <kbd className="mono rounded border border-white/15 bg-black/30 px-1.5 py-0.5 text-[9.5px] text-[var(--color-soft)]">ESC</kbd>
            </div>
            <div className="max-h-[380px] overflow-y-auto p-1.5">
              {hits.length > 0 && (
                <p className="px-3 pb-1 pt-2 text-[9px] font-bold uppercase tracking-[0.16em] text-[var(--color-faint)]">Dishes & kitchens</p>
              )}
              {hits.map((h) => (
                <button
                  key={h.type + h.id}
                  onClick={() => go(h.href)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-white/6"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={h.image} alt="" className="h-8 w-8 rounded-md object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-medium">{h.title}</span>
                    <span className="block truncate text-[10px] text-[var(--color-faint)]">{h.subtitle}</span>
                  </span>
                  <span className="rounded border border-white/10 px-1 py-0.5 text-[8.5px] uppercase tracking-[0.08em] text-[var(--color-faint)]">
                    {h.type === "dish" ? "dish" : "kitchen"}
                  </span>
                </button>
              ))}
              {hits.length > 0 && filtered.length > 0 && (
                <p className="px-3 pb-1 pt-2 text-[9px] font-bold uppercase tracking-[0.16em] text-[var(--color-faint)]">Screens</p>
              )}
              {filtered.map((s) => (
                <button
                  key={s.href}
                  onClick={() => go(s.href)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-white/6"
                >
                  <span className="text-[13px] font-medium">{s.label}</span>
                  <span className="text-[11px] text-[var(--color-faint)]">{s.hint}</span>
                </button>
              ))}
              {filtered.length === 0 && hits.length === 0 && (
                <p className="px-3 py-6 text-center text-[12px] text-[var(--color-faint)]">
                  {query.length > 1 ? `No dish, kitchen or screen matches “${query}”.` : "Type to search the catalogue."}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
