import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { dbReady, readDB } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The universal campus QR. Every checkout scans the same operator account
 * (settings.upiId); the amount, an order reference and the note ride in the
 * NPCI payload, so any UPI app — GPay, PhonePe, Paytm, a bank app — can pay it.
 * Money never moves between students, and no card details touch this app.
 *
 * The response always carries a renderable image: if PNG rendering fails we
 * fall back to an SVG data URL, so the checkout can never show "undefined".
 */
function cleanUpi(raw: string) {
  const value = raw.replace(/^upi:\/\//i, "").replace(/\s+/g, "").trim();
  return /^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(value) ? value : "";
}

function cleanRef(raw: string) {
  return raw.replace(/[^A-Za-z0-9]/g, "").slice(0, 14).toUpperCase();
}

export async function GET(req: Request) {
  await dbReady();
  const url = new URL(req.url);
  const raw = Number(url.searchParams.get("amount") ?? 0);
  const amount = Math.max(1, Math.min(200000, Math.round(Number.isFinite(raw) ? raw : 0)));
  const note = (url.searchParams.get("note") ?? "Campus run")
    .replace(/[^\w \-.#]/g, "")
    .trim()
    .slice(0, 40);
  const ref = cleanRef(url.searchParams.get("ref") ?? "");

  const settings = readDB().settings;
  const upiId = cleanUpi(settings.upiId || "campuscircle@upi") || "campuscircle@upi";
  const name = (settings.upiName || "Swiggy CampusCircle").trim().slice(0, 40);

  // Standard NPCI deep link. `tr` is the transaction reference and makes each
  // order's QR unique; `tn` is what the payer and the bank statement show.
  const params = new URLSearchParams({
    pa: upiId,
    pn: name,
    am: String(amount),
    cu: "INR",
    tn: ref ? `${note} ${ref}`.slice(0, 50) : note,
  });
  if (ref) params.set("tr", ref);
  const link = `upi://pay?${params.toString()}`;

  let dataUrl: string | null = null;
  try {
    dataUrl = await QRCode.toDataURL(link, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 480,
      color: { dark: "#0b0c11ff", light: "#ffffffff" },
    });
  } catch {
    try {
      const svg = await QRCode.toString(link, {
        type: "svg",
        errorCorrectionLevel: "M",
        margin: 1,
        color: { dark: "#0b0c11", light: "#ffffff" },
      });
      dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
    } catch {
      dataUrl = null;
    }
  }

  return NextResponse.json({
    ok: Boolean(dataUrl),
    upiId,
    name,
    amount,
    ref: ref || null,
    link,
    dataUrl,
    error: dataUrl ? undefined : "Could not render the QR. Pay to the UPI ID shown instead.",
  });
}
