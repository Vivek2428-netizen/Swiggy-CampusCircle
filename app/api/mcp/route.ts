import { NextResponse } from "next/server";
import { callTool, mcpStatus } from "@/lib/mcp";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    ...mcpStatus(),
    docs: "https://mcp.swiggy.com/builders/docs/reference/food",
    note:
      "Swiggy MCP is OAuth 2.1 + PKCE with no static API key. Set SWIGGY_MCP_ACCESS_TOKEN with a Bearer token from the Authenticate flow to switch this app from simulated to live.",
  });
}

export async function POST(req: Request) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  const tool = String(body?.tool ?? "");
  const allowed = mcpStatus().tools as string[];
  if (!allowed.includes(tool)) {
    return NextResponse.json(
      { error: `tool not allowlisted: ${tool}`, allowed },
      { status: 400 }
    );
  }
  const { result, trace } = await callTool(tool, body?.args ?? {});
  return NextResponse.json({ result, trace });
}
