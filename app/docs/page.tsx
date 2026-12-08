import Link from "next/link";
import { LIMITS } from "@/lib/limits";
import { DEFAULT_LATE_FEE } from "@/lib/slots";

export const metadata = { title: "How Swiggy CampusCircle works" };

const STEPS = [
  { n: "1", t: "Pick a run", d: "Choose a time window. The kitchen seals it at the cut-off." },
  { n: "2", t: "Fill your cart", d: `Up to ${LIMITS.linesPerOrder} dishes. Yours alone — no shared bill.` },
  { n: "3", t: "Pay once", d: "Scan the campus UPI QR. Your food only, one payment." },
  { n: "4", t: "Track & collect", d: "Follow the rider live and hand over your 4-digit OTP." },
];

const APPS = [
  { t: "Customer app", href: "/store", who: "students", d: "Menu, timed runs, checkout, receipts and live tracking." },
  { t: "Partner app", href: "/delivery", who: "riders", d: "Create an account, claim a whole run, share GPS, verify OTPs." },
  { t: "Admin console", href: "/admin", who: "ops", d: "Every order, partner, message, receipt, price rule and export." },
];

const FAQ = [
  {
    q: "How do riders sign in?",
    a: "Any rider creates an account with their name, phone, zone and a PIN on /delivery. Demo riders 9000041122–24 also work with the fleet PIN in DELIVERY_PIN (rider123 by default).",
  },
  {
    q: "Where does the money go?",
    a: "One payment per student to the operator's UPI account, shown as a universal QR at checkout. Students never pay each other and there is no split bill.",
  },
  {
    q: "What is the late fee?",
    a: `A run closes its cart before dispatch. Joining a sealed run costs ₹${DEFAULT_LATE_FEE}, shown before you pay and printed on the receipt.`,
  },
  {
    q: "How is the OTP assigned?",
    a: "A 4-digit handover code is generated the moment the order is placed, emailed to the student, and printed in their tracker. Only the rider who claimed the run can type it.",
  },
  {
    q: "Does it work across browsers?",
    a: "Yes. Accounts, sessions and orders live in Postgres, so signing in on another browser or device finds the same account and orders.",
  },
];

export default function DocsPage() {
  return (
    <div className="mx-auto w-full max-w-[980px] px-4 pb-24 pt-8 sm:px-6">
      <p className="eyebrow">Help</p>
      <h1 className="mt-2 text-[32px] font-bold tracking-[-0.045em]">One order. One run. One payment.</h1>
      <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[var(--color-soft)]">
        Campus orders are batched into timed kitchen runs, so a single rider carries the whole window. You still pay only for
        your own food.
      </p>

      <div className="mt-7 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((s) => (
          <div key={s.n} className="panel p-4">
            <span className="grid h-6 w-6 place-items-center rounded-full gradient-brand text-[11px] font-bold text-black">{s.n}</span>
            <p className="mt-2.5 text-[12.5px] font-semibold">{s.t}</p>
            <p className="mt-1 text-[10.5px] leading-relaxed text-[var(--color-soft)]">{s.d}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-9 text-[18px] font-bold tracking-[-0.03em]">Open an app</h2>
      <div className="mt-3 grid gap-2.5 md:grid-cols-3">
        {APPS.map((a) => (
          <Link key={a.t} href={a.href} className="panel group p-4 transition hover:border-white/25">
            <div className="flex items-center justify-between">
              <p className="text-[12.5px] font-semibold">{a.t}</p>
              <span className="pill !py-0.5 !text-[9px]">{a.who}</span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--color-soft)]">{a.d}</p>
            <span className="mt-2.5 inline-block text-[11px] text-[var(--color-brand2)]">Open →</span>
          </Link>
        ))}
      </div>

      <h2 className="mt-9 text-[18px] font-bold tracking-[-0.03em]">Questions</h2>
      <div className="mt-3 divide-y divide-white/6 overflow-hidden rounded-2xl border border-white/8">
        {FAQ.map((f) => (
          <details key={f.q} className="group bg-white/2 px-4 py-3 open:bg-white/4">
            <summary className="flex cursor-pointer items-center justify-between gap-3 text-[12px] font-semibold marker:content-none">
              {f.q}
              <span className="text-[var(--color-faint)] transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--color-soft)]">{f.a}</p>
          </details>
        ))}
      </div>

      <h2 className="mt-9 text-[18px] font-bold tracking-[-0.03em]">Demo logins</h2>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
        <div className="panel p-4">
          <p className="text-[11.5px] font-semibold">Student</p>
          <p className="mono mt-1 text-[10.5px] text-[var(--color-soft)]">arjun@campus.edu / circles123</p>
        </div>
        <div className="panel p-4">
          <p className="text-[11.5px] font-semibold">Rider</p>
          <p className="mono mt-1 text-[10.5px] text-[var(--color-soft)]">9000041122 / DELIVERY_PIN</p>
        </div>
        <div className="panel p-4">
          <p className="text-[11.5px] font-semibold">Admin</p>
          <p className="mono mt-1 text-[10.5px] text-[var(--color-soft)]">/admin · ADMIN_PASSWORD</p>
        </div>
      </div>

      <div className="mt-7 flex flex-wrap gap-2">
        <Link href="/store" className="btn btn-primary">Order food</Link>
        <Link href="/track" className="btn btn-ghost">Track an order</Link>
        <Link href="/delivery" className="btn btn-ghost">Partner app</Link>
        <Link href="/setup" className="btn btn-quiet">Key status</Link>
      </div>
    </div>
  );
}
