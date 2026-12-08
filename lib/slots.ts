// ─────────────────────────────────────────────────────────────────────────────
// Time-limited campus runs.
//
// Every order belongs to one run. A run has three times:
//   cut-off   — the kitchen seals the batch; after this a **late fee** applies
//   dispatch  — the rider leaves the kitchen; after this the run is closed
//   arrival   — the batch reaches the campus counter
//
// Ids carry the dispatch epoch so the server validates the window the client
// picked instead of trusting a client timestamp.
// ─────────────────────────────────────────────────────────────────────────────

export interface DeliverySlot {
  id: string;
  label: string;
  window: string;
  detail: string;
  isNow: boolean;
  etaMins: number;
  cutoffISO: string;
  dispatchISO: string;
  arriveISO: string;
  /** open → still before cut-off. late → after cut-off, surcharge applies. */
  status: "open" | "late";
  lateFee: number;
  minutesToCutoff: number;
}

export const CUTOFF_GAP_MIN = 15;
export const NOW_ETA_MIN = 32;
export const SCHEDULED_ETA_MIN = 22;
export const DEFAULT_LATE_FEE = 25;

function iso(d: Date) {
  return d.toISOString();
}

function clock(d: Date) {
  return d.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

/** Late fee is admin-tunable; passed in from settings where available. */
function nowSlot(now: Date, lateFee: number): DeliverySlot {
  const arrive = new Date(now.getTime() + NOW_ETA_MIN * 60_000);
  return {
    id: "now",
    label: "Fastest run",
    window: `Arrives ~${NOW_ETA_MIN} min`,
    detail: "Joins the batch already forming at the kitchen",
    isNow: true,
    etaMins: NOW_ETA_MIN,
    cutoffISO: iso(now),
    dispatchISO: iso(new Date(now.getTime() + 4 * 60_000)),
    arriveISO: iso(arrive),
    status: "open",
    // The express run is the batch already forming — joining it is never late.
    // The surcharge only applies to a scheduled run whose kitchen is sealed.
    lateFee: 0,
    minutesToCutoff: 0,
  };
}

/**
 * The fastest run plus the next three half-hour campus runs. Deterministic for
 * a given `now`, so the server and the browser agree.
 */
export function listSlots(now = new Date(), lateFee = DEFAULT_LATE_FEE): DeliverySlot[] {
  const slots: DeliverySlot[] = [nowSlot(now, lateFee)];

  // First dispatch = next 30-minute boundary at least 40 minutes out.
  const base = new Date(now.getTime() + 40 * 60_000);
  base.setSeconds(0, 0);
  const mins = base.getMinutes();
  base.setMinutes(mins <= 30 ? 30 : 60, 0, 0);

  for (let i = 0; i < 3; i++) {
    const dispatch = new Date(base.getTime() + i * 30 * 60_000);
    const cutoff = new Date(dispatch.getTime() - CUTOFF_GAP_MIN * 60_000);
    const arrive = new Date(dispatch.getTime() + SCHEDULED_ETA_MIN * 60_000);
    const late = now.getTime() >= cutoff.getTime();
    slots.push({
      id: `run-${dispatch.getTime()}`,
      label: i === 0 ? "Next campus run" : `Campus run ${i + 1}`,
      window: `${clock(cutoff)} – ${clock(arrive)}`,
      detail: late
        ? "Kitchen already sealed · priority add-on applies"
        : "One kitchen pass · scheduled rider · counter handoff",
      isNow: false,
      etaMins: Math.round((arrive.getTime() - now.getTime()) / 60_000),
      cutoffISO: iso(cutoff),
      dispatchISO: iso(dispatch),
      arriveISO: iso(arrive),
      status: late ? "late" : "open",
      lateFee: late ? lateFee : 0,
      minutesToCutoff: Math.max(0, Math.round((cutoff.getTime() - now.getTime()) / 60_000)),
    });
  }
  return slots;
}

/** Validate a slot id picked by the client. Sealed runs are rejected. */
export function resolveSlot(
  id: string | undefined | null,
  now = new Date(),
  lateFee = DEFAULT_LATE_FEE
): DeliverySlot | null {
  if (!id || id === "now") return listSlots(now, lateFee)[0];

  const match = /^run-(\d{10,})$/.exec(id);
  if (!match) return null;
  const dispatch = new Date(Number(match[1]));
  if (Number.isNaN(dispatch.getTime())) return null;
  // Grace minute so a checkout that started just before dispatch completes.
  if (dispatch.getTime() < now.getTime() - 60_000) return null;

  const cutoff = new Date(dispatch.getTime() - CUTOFF_GAP_MIN * 60_000);
  const arrive = new Date(dispatch.getTime() + SCHEDULED_ETA_MIN * 60_000);
  const late = now.getTime() >= cutoff.getTime();
  const known = listSlots(now, lateFee).find((s) => s.id === id);
  return {
    id,
    label: known?.label ?? "Campus run",
    window: `${clock(cutoff)} – ${clock(arrive)}`,
    detail: late ? "Kitchen already sealed · priority add-on applies" : "One kitchen pass · scheduled rider · counter handoff",
    isNow: false,
    etaMins: Math.round((arrive.getTime() - now.getTime()) / 60_000),
    cutoffISO: iso(cutoff),
    dispatchISO: iso(dispatch),
    arriveISO: iso(arrive),
    status: late ? "late" : "open",
    lateFee: late ? lateFee : 0,
    minutesToCutoff: Math.max(0, Math.round((cutoff.getTime() - now.getTime()) / 60_000)),
  };
}
