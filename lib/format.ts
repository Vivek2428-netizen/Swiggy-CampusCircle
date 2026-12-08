/** ₹1,234 formatting that keeps the demo readable. */
export function inr(n: number, opts: { decimals?: boolean } = {}) {
  const v = opts.decimals ? n : Math.round(n);
  return "₹" + v.toLocaleString("en-IN", { maximumFractionDigits: opts.decimals ? 2 : 0 });
}

export function pct(n: number, digits = 0) {
  return `${(n * 100).toFixed(digits)}%`;
}

export function mins(iso: string, now = Date.now()) {
  return Math.max(0, Math.round((new Date(iso).getTime() - now) / 60000));
}

export function clock(iso: string) {
  return new Date(iso).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

export function clockTime(d: Date) {
  return d.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}
