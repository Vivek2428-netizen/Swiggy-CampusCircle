import { NextResponse } from "next/server";
import QRCode from "qrcode";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Real PNG QR for a circle invite. Generated server-side so the join code in
// the UI is actually scannable.
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const url = new URL(req.url);
  const target = url.searchParams.get("url") || `https://swiggy-circles.vercel.app/circle?join=${code}`;
  try {
    const png = await QRCode.toBuffer(target, {
      width: 320,
      margin: 1,
      color: { dark: "#101117", light: "#ffffff" },
    });
    return new NextResponse(new Uint8Array(png), {
      headers: { "content-type": "image/png", "cache-control": "public, max-age=3600" },
    });
  } catch {
    return NextResponse.json({ error: "qr failed" }, { status: 500 });
  }
}
