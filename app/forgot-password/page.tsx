"use client";

import Link from "next/link";
import { useState } from "react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSent("");
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "forgot", email }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error ?? "Could not send the reset email.");
      setSent(j?.message ?? "If that email has an account, a reset link is on its way.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the reset email.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[460px] px-4 py-14 sm:px-6">
      <span className="pill pill-brand">Account recovery</span>
      <h1 className="display mt-5 text-[2rem] leading-tight">
        Forgot your
        <br />
        <span className="gradient-text">password?</span>
      </h1>
      <p className="mt-3 text-[12.5px] leading-relaxed text-[var(--color-soft)]">
        Enter the email you signed up with. We will send a one-time link that works in any browser and expires in 30
        minutes. Nothing changes until you set a new password.
      </p>

      <form className="panel mt-6 space-y-3 p-6" onSubmit={submit}>
        <div>
          <label className="text-[10.5px] font-medium text-[var(--color-soft)]" htmlFor="email">
            Campus email
          </label>
          <input
            id="email"
            type="email"
            required
            className="field mt-1"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@college.edu"
            autoComplete="email"
          />
        </div>

        {sent && (
          <p className="rounded-xl border border-[var(--color-mint)]/30 bg-[var(--color-mint)]/10 px-3 py-2 text-[11px] leading-relaxed text-[var(--color-mint)]">
            {sent}
          </p>
        )}
        {error && <p className="text-[11px] leading-relaxed text-[var(--color-rose)]">{error}</p>}

        <button className="btn btn-primary w-full !py-2.5" disabled={busy}>
          {busy ? "Sending…" : "Email me a reset link"}
        </button>

        <p className="text-center text-[10.5px] text-[var(--color-faint)]">
          <Link href="/login" className="underline">
            Back to sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
