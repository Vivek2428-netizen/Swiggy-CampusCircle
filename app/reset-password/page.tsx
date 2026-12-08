"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type TokenState =
  | { status: "checking" }
  | { status: "valid"; email: string; name: string }
  | { status: "invalid"; message: string };

export default function ResetPasswordPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [state, setState] = useState<TokenState>({ status: "checking" });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("token") ?? "";
    setToken(t);
    if (!t) {
      setState({ status: "invalid", message: "This link has no reset token. Request a new email." });
      return;
    }
    fetch(`/api/auth?reset=${encodeURIComponent(t)}`)
      .then((r) => r.json())
      .then((j) => {
        if (j?.reset?.valid) setState({ status: "valid", email: j.reset.email, name: j.reset.name });
        else setState({ status: "invalid", message: "This link is invalid or has expired. Request a new one." });
      })
      .catch(() => setState({ status: "invalid", message: "Could not check the link. Try again." }));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "reset", token, password }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error ?? "Could not set the new password.");
      setDone(true);
      setTimeout(() => {
        router.push("/account");
        router.refresh();
      }, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not set the new password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[460px] px-4 py-14 sm:px-6">
      <span className="pill pill-brand">New password</span>
      <h1 className="display mt-5 text-[2rem] leading-tight">
        Set a new
        <br />
        <span className="gradient-text">password.</span>
      </h1>

      {state.status === "checking" && (
        <p className="mt-4 text-[12px] text-[var(--color-soft)]">Checking your link…</p>
      )}

      {state.status === "invalid" && (
        <div className="panel mt-6 p-6">
          <p className="text-[12px] leading-relaxed text-[var(--color-rose)]">{state.message}</p>
          <Link href="/forgot-password" className="btn btn-primary mt-4 w-full !py-2.5">
            Request a new link
          </Link>
        </div>
      )}

      {state.status === "valid" && (
        <form className="panel mt-6 space-y-3 p-6" onSubmit={submit}>
          <p className="text-[12px] leading-relaxed text-[var(--color-soft)]">
            For <span className="font-semibold text-white">{state.email}</span>. Setting a new password signs out every
            other browser, then signs you in here.
          </p>
          <div>
            <label className="text-[10.5px] font-medium text-[var(--color-soft)]" htmlFor="password">
              New password
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={6}
              className="field mt-1"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="at least 6 characters"
              autoComplete="new-password"
            />
          </div>
          <div>
            <label className="text-[10.5px] font-medium text-[var(--color-soft)]" htmlFor="confirm">
              Repeat the password
            </label>
            <input
              id="confirm"
              type="password"
              required
              minLength={6}
              className="field mt-1"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="same password again"
              autoComplete="new-password"
            />
          </div>

          {error && <p className="text-[11px] leading-relaxed text-[var(--color-rose)]">{error}</p>}
          {done && (
            <p className="rounded-xl border border-[var(--color-mint)]/30 bg-[var(--color-mint)]/10 px-3 py-2 text-[11px] text-[var(--color-mint)]">
              Password updated. Signing you in…
            </p>
          )}

          <button className="btn btn-primary w-full !py-2.5" disabled={busy || done}>
            {busy ? "Saving…" : done ? "Signed in" : "Save password and sign in"}
          </button>
        </form>
      )}
    </div>
  );
}
