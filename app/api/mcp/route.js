import { NextResponse } from "next/server";
import { mcpAllowed, handleMcp } from "@/lib/mcp";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Indirizzo da incollare come "connettore personalizzato" in Claude o ChatGPT:
//   https://<app>/api/mcp?t=<MCP_TOKEN>
// Protetto dal codice; senza MCP_TOKEN impostato resta chiuso.
export async function POST(request) {
  if (!mcpAllowed(request)) return NextResponse.json({ jsonrpc: "2.0", error: { code: -32001, message: "non autorizzato" }, id: null }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ jsonrpc: "2.0", error: { code: -32700, message: "JSON non valido" }, id: null }, { status: 400 });
  const sicuro = new URL(request.url).searchParams.get("sicuro") === "1";
  const out = await handleMcp(body, { sicuro });
  if (out === null) return new NextResponse(null, { status: 202 });
  return NextResponse.json(out);
}

export async function GET() {
  return new NextResponse("Metodo non consentito: questo server risponde solo a POST (MCP).", { status: 405, headers: { Allow: "POST" } });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: { Allow: "POST, OPTIONS" } });
}
