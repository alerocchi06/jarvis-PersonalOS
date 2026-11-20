import { NextResponse } from "next/server";
import { widgetAllowed } from "@/lib/widgetAuth";
import { buildWidgetData } from "@/lib/widgetData";

export const dynamic = "force-dynamic";

// Dati per i widget del telefono (Scriptable, vedi /api/widget/script).
// I soldi si vedono solo con ?money=1, perché un widget sulla schermata
// Home lo può vedere chiunque.
export async function GET(request) {
  if (!widgetAllowed(request)) return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  try {
    const money = new URL(request.url).searchParams.get("money") === "1";
    const out = await buildWidgetData({ money });
    return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/widget fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
