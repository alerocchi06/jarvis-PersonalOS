import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { giroOfferte } from "@/lib/offerteEsegui";

export const maxDuration = 30;

// Controlla le offerte che hai chiesto di aspettare: se ce n'è una aperta guarda il canale e, se trova QUELLA, manda un solo avviso.
// Chiamata dalla sveglia del database ogni 15 minuti (supabase/cron_offerte.sql) e una volta al giorno da Vercel come rete di sicurezza.
// Senza richieste aperte risponde subito e non scarica niente. Stessa protezione degli altri cron; ?prova=1 controlla solo il segreto.
export async function GET(request) { return giro(request); }
export async function POST(request) { return giro(request); }

async function giro(request) {
  const segreti = [process.env.RICERCHE_CRON_SECRET, process.env.CRON_SECRET].filter(Boolean);
  if (segreti.length === 0) return NextResponse.json({ error: "nessun segreto configurato" }, { status: 500 });
  if (!cronAutorizzato(request, ["RICERCHE_CRON_SECRET", "CRON_SECRET"])) return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  if (new URL(request.url).searchParams.get("prova") === "1") return NextResponse.json({ ok: true, prova: true });
  try {
    return NextResponse.json({ ok: true, ...(await giroOfferte()) });
  } catch (error) {
    console.error("cron offerte fallito:", error);
    return NextResponse.json({ error: "giro non riuscito" }, { status: 500 });
  }
}
