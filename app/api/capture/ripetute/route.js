import { NextResponse } from "next/server";
import { readCattureRecenti } from "@/lib/store";
import { ripetute } from "@/lib/catturePronte";

// Le frasi che scrivi spesso (dic 2026, automazioni suggerite): la barra di cattura le propone come catture pronte.
// Nessuna AI: un conto sulle catture degli ultimi 60 giorni. Quelle già pronte le toglie il telefono (le sa solo lui).
export async function GET() {
  try {
    return NextResponse.json({ ripetute: ripetute(await readCattureRecenti(60), { max: 6 }) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/capture/ripetute fallita:", error?.message || error);
    return NextResponse.json({ ripetute: [] });
  }
}
