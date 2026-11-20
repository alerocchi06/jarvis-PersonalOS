import { NextResponse } from "next/server";
import { widgetAllowed } from "@/lib/widgetAuth";
import { WIDGET_SCRIPT } from "@/lib/widgetScript";

export const dynamic = "force-dynamic";

export async function GET(request) {
  if (!widgetAllowed(request)) return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  return new NextResponse(WIDGET_SCRIPT, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
