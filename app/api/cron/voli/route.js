import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { processaVoliProgrammati } from "@/lib/voliRicerca";
import { processaPromemoriaScaduti } from "@/lib/promemoriaServer";

export const maxDuration = 60;

// Controllo periodico dei voli (chiamato da Supabase pg_cron ogni 15 minuti, vedi supabase/cron_voli.sql):
//  1) Se mancano info (terminal/regola) e il Mac non si è ancora acceso entro 24h dalla partenza
//     (o 2h prima dell'apertura del check-in), attiva il paracadute di ricerca web lato server.
//  2) Appena apre il check-in della compagnia, manda notifica + WhatsApp una sola volta per volo.
// Con ?prova=1 simula tutto senza scrivere nel database, senza chiamare AI e senza mandare messaggi.
export async function GET(request) { return giro(request); }
export async function POST(request) { return giro(request); }

async function giro(request) {
  const segreti = [process.env.RICERCHE_CRON_SECRET, process.env.CRON_SECRET].filter(Boolean);
  if (segreti.length === 0) return NextResponse.json({ error: "nessun segreto configurato" }, { status: 500 });
  if (!cronAutorizzato(request, ["RICERCHE_CRON_SECRET", "CRON_SECRET"])) {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }
  const prova = new URL(request.url).searchParams.get("prova") === "1";
  try {
    const [r, prom] = await Promise.all([
      processaVoliProgrammati({ prova }),
      processaPromemoriaScaduti({ prova }).catch((e) => ({ promemoriaErrore: e?.message || "errore" })),
    ]);
    return NextResponse.json({ ok: true, ...(prova ? { prova: true } : {}), ...r, ...prom });
  } catch (error) {
    console.error("cron voli fallito:", error?.message || error);
    return NextResponse.json({ error: "controllo voli non riuscito" }, { status: 500 });
  }
}
