"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { clock } from "@/lib/format";

interface Mail {
  id: string;
  to: string;
  subject: string;
  kind: string;
  html: string;
  simulated: boolean;
  ok: boolean;
  error?: string;
  createdAt: string;
  orderId?: string;
}

export default function MailboxPage() {
  const [mail, setMail] = useState<Mail[]>([]);
  const [configured, setConfigured] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(true);

  async function load() {
    try {
      const res = await fetch("/api/mail", { cache: "no-store" });
      const j = await res.json();
      setMail(j.mail ?? []);
      setConfigured(Boolean(j.configured));
      setSignedIn(j.signedIn !== false);
      setSelected((s) => s ?? j.mail?.[0]?.id ?? null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  const current = mail.find((m) => m.id === selected) ?? mail[0] ?? null;

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Your email</p>
          <h1 className="mt-2 text-[32px] font-bold tracking-[-0.045em]">Your receipts.</h1>
          <p className="mt-1.5 max-w-2xl text-[13px] text-[var(--color-soft)]">
            Every email sent to your address — order receipts, payment confirmations and pickup codes. Nobody
            else&rsquo;s inbox is visible here.
          </p>
        </div>
        <span className={`pill !text-[10px] ${configured ? "pill-mint" : ""}`}>
          {configured ? "Gmail SMTP live · real sends" : "email off · set EMAIL_USER"}
        </span>
      </div>

      {!signedIn && (
        <div className="panel mt-6 p-6">
          <p className="text-[13px] font-semibold">Sign in to see your receipts</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--color-soft)]">
            Receipts are addressed to the email on your account, so you need to be signed in. Nothing from another student&rsquo;s inbox is ever shown.
          </p>
          <Link href="/login?next=/mailbox" className="btn btn-primary mt-4">Sign in</Link>
        </div>
      )}

      <div className={`mt-6 grid gap-4 lg:grid-cols-[360px_1fr] ${!signedIn ? "hidden" : ""}`}>
        <div className="panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
            <p className="text-[12px] font-semibold">Messages</p>
            <span className="pill !text-[9px]">{mail.length}</span>
          </div>
          <div className="max-h-[620px] divide-y divide-white/6 overflow-y-auto">
            {mail.map((m) => (
              <button
                key={m.id}
                onClick={() => setSelected(m.id)}
                className={`block w-full px-4 py-3 text-left transition hover:bg-white/4 ${current?.id === m.id ? "bg-white/5" : ""}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="pill !px-1.5 !py-0 !text-[8.5px]">{m.kind}</span>
                  <span className="mono text-[9px] text-[var(--color-faint)]">{clock(m.createdAt)}</span>
                </div>
                <p className="mt-1.5 truncate text-[11.5px] font-medium">{m.subject}</p>
                <p className="truncate text-[10px] text-[var(--color-faint)]">to {m.to}</p>
              </button>
            ))}
            {!loading && mail.length === 0 && (
              <div className="px-4 py-12 text-center">
                <p className="text-[11.5px] text-[var(--color-soft)]">No mail yet.</p>
                <Link href="/store" className="btn btn-primary btn-sm mt-3">Place an order →</Link>
              </div>
            )}
          </div>
        </div>

        <div className="panel overflow-hidden">
          {current ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] font-semibold">{current.subject}</p>
                  <p className="text-[10px] text-[var(--color-faint)]">to {current.to} · {current.kind} · {current.ok ? "delivered" : "failed"}</p>
                </div>
                <div className="flex gap-1.5">
                  {current.orderId && (
                    <Link href={`/track?id=${current.orderId}`} className="btn btn-ghost btn-sm">Open order</Link>
                  )}
                  <span className={`pill !text-[9px] ${current.ok ? "pill-mint" : "pill-rose"}`}>{current.ok ? "ok" : "failed"}</span>
                </div>
              </div>
              <iframe
                title="Email preview"
                srcDoc={current.html}
                className="h-[560px] w-full bg-white"
                sandbox=""
              />
            </>
          ) : (
            <div className="grid h-[400px] place-items-center px-6 text-center">
              <div>
                <p className="text-[13px] text-[var(--color-soft)]">Pick a message to preview it here.</p>
                <p className="mt-1 text-[10.5px] text-[var(--color-faint)]">
                  Templates live in <span className="mono">lib/email.ts</span>; sends go through Gmail SMTP and a copy goes to the operator.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-3">
        {[
          { t: "Receipt + pickup code", d: "Sent the moment a batch is placed. Includes the code, the counter and every member's share." },
          { t: "Order receipt", d: "Direct payment, handover OTP, the run window and the drop point." },
          { t: "Settle nudge", d: "A polite UPI reminder with the exact amount — no screenshots, no chasing." },
        ].map((c) => (
          <div key={c.t} className="panel p-4">
            <p className="text-[11.5px] font-semibold">{c.t}</p>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-[var(--color-soft)]">{c.d}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
