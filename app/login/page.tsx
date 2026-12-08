"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";

type Mode = "login" | "signup";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [next, setNext] = useState("/account");

  // The cart lives in localStorage, so a sign-in detour never loses an order.
  useEffect(() => {
    const n = new URLSearchParams(window.location.search).get("next");
    if (n && n.startsWith("/")) setNext(n);
  }, []);

  async function submit(action: Mode | "demo") {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, name, email, phone, password }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error ?? "Could not sign in.");
      router.push(next);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative mx-auto grid w-full max-w-[1100px] gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_420px] lg:py-20">
      <div className="hidden lg:block">
        <span className="pill pill-brand">Your account</span>
        <h1 className="display mt-6 text-[clamp(2.6rem,4.6vw,4rem)]">
          Your orders,
          <br />
          your OTP,
          <br />
          <span className="gradient-text">your history.</span>
        </h1>
        <p className="mt-5 max-w-md text-[13.5px] leading-relaxed text-[var(--color-soft)]">
          Your account is stored in the app database with a salted scrypt hash and an HTTP-only session cookie. Orders,
          receipts and runs attach to the account — not to a browser tab.
        </p>

        <div className="mt-10 space-y-3">
          {[
            ["Orders persist", "every batch, receipt and pickup code"],
            ["Streaks carry over", "5 days unlocks a permanent ₹4 off"],
            ["Savings tracked", "what batching kept vs ordering alone"],
          ].map(([t, d]) => (
            <div key={t} className="flex items-start gap-3">
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--color-mint)]/15 text-[10px] text-[var(--color-mint)]">✓</span>
              <div>
                <p className="text-[12.5px] font-semibold">{t}</p>
                <p className="text-[11px] text-[var(--color-faint)]">{d}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="panel p-6">
        <div className="flex rounded-xl border border-white/8 bg-white/3 p-1">
          {(["signup", "login"] as Mode[]).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`flex-1 rounded-lg px-3 py-1.5 text-[12px] font-medium transition ${
                mode === m ? "bg-white/12 text-white" : "text-[var(--color-faint)]"
              }`}
            >
              {m === "signup" ? "Create account" : "Sign in"}
            </button>
          ))}
        </div>

        <form
          className="mt-5 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(mode);
          }}
        >
          {mode === "signup" && (
            <div>
              <label className="text-[10.5px] font-medium text-[var(--color-soft)]" htmlFor="name">Your name</label>
              <input id="name" className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Arjun R." required />
            </div>
          )}
          <div>
            <label className="text-[10.5px] font-medium text-[var(--color-soft)]" htmlFor="email">Campus email</label>
            <input id="email" type="email" className="field mt-1" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@college.edu" required />
          </div>
          {mode === "signup" && (
            <div>
              <label className="text-[10.5px] font-medium text-[var(--color-soft)]" htmlFor="phone">Phone (for rider calls)</label>
              <input id="phone" className="field mt-1" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" />
            </div>
          )}
          <div>
            <div className="flex items-baseline justify-between">
              <label className="text-[10.5px] font-medium text-[var(--color-soft)]" htmlFor="password">Password</label>
              {mode === "login" && (
                <Link href="/forgot-password" className="text-[10px] text-[var(--color-brand)] underline">
                  Forgot password?
                </Link>
              )}
            </div>
            <input id="password" type="password" className="field mt-1" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="at least 6 characters" required minLength={6} autoComplete={mode === "signup" ? "new-password" : "current-password"} />
          </div>
          {mode === "signup" && (
            <p className="text-[10px] leading-relaxed text-[var(--color-faint)]">
              We email a welcome receipt to this address, and the same address can reset the password later.
            </p>
          )}

          {error && <p className="text-[11px] text-[var(--color-rose)]">{error}</p>}

          <button className="btn btn-primary w-full !py-2.5" disabled={busy}>
            {busy ? "Working…" : mode === "signup" ? "Create my account" : "Sign in"}
          </button>
        </form>

        <div className="my-4 flex items-center gap-3">
          <span className="h-px flex-1 bg-white/8" />
          <span className="text-[9.5px] uppercase tracking-[0.16em] text-[var(--color-faint)]">or</span>
          <span className="h-px flex-1 bg-white/8" />
        </div>

        <button onClick={() => submit("demo")} disabled={busy} className="btn btn-ghost w-full">
          Continue as the demo student
        </button>
        <p className="mt-2 text-center text-[9.5px] leading-relaxed text-[var(--color-faint)]">
          arjun@campus.edu · circles123 · seeded with a 6-day streak
        </p>

        <p className="mt-5 text-center text-[9.5px] leading-relaxed text-[var(--color-faint)]">
          Prototype accounts only. Do not reuse a real password. By continuing you agree this is a student concept, not
          a Swiggy service. <Link href="/docs" className="underline">How it works</Link>
        </p>
      </div>
    </div>
  );
}
