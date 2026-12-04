import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { ricercheAttive, avanzaRicerca } from "@/lib/ricercaApprofonditaEsegui";
import { scegliDaAvanzare } from "@/lib/ricercaApprofondita";

export const maxDuration = 60;

// Il "colpetto" che fa andare avanti le ricerche approfondite anche a pagina chiusa. Lo chiama il database (Supabase: pg_cron + pg_net,
// vedi supabase/cron_ricerche.sql) ogni minuto: il piano gratuito di Vercel non permette lavori programmati più frequenti di uno al
// giorno. NON avvia ricerche nuove: continua solo quelle che hai già avviato tu, un passo alla volta (la più vecchia per prima), finché
// c'è tempo (circa 45 secondi per chiamata). Senza ricerche in corso risponde subito e non costa niente. Stessa protezione degli altri
// cron: serve il segreto CRON_SECRET.
export async function GET(request) { return giro(request); }
export async function POST(request) { return giro(request); }

async function giro(request) {
  // Un segreto proprio di questa sveglia (RICERCHE_CRON_SECRET, messo nel Vault di Supabase): così, se un giorno dovesse uscire, vale solo
  // per questa rotta. Vale anche il CRON_SECRET di sempre (per chi chiama da altrove).
  const segreti = [process.env.RICERCHE_CRON_SECRET, process.env.CRON_SECRET].filter(Boolean);
  if (segreti.length === 0) return NextResponse.json({ error: "nessun segreto configurato" }, { status: 500 });
  if (!cronAutorizzato(request, ["RICERCHE_CRON_SECRET", "CRON_SECRET"])) return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  // ?prova=1: controlla solo che il segreto sia giusto, senza far avanzare niente (per verificare la sveglia senza costi).
  if (new URL(request.url).searchParams.get("prova") === "1") return NextResponse.json({ ok: true, prova: true });

  const inizio = Date.now();
  const fatti = [];
  try {
    while (Date.now() - inizio < 45_000 && fatti.length < 6) {
      const prossima = scegliDaAvanzare(await ricercheAttive());
      if (!prossima) break;
      const r = await avanzaRicerca(prossima.id);
      fatti.push({ id: prossima.id, stato: r.stato || (r.occupata ? "occupata" : "errore") });
      if (!r.stato) break;                // occupata o non trovata: non insistere in questo giro
    }
    return NextResponse.json({ ok: true, passi: fatti.length, dettagli: fatti });
  } catch (error) {
    console.error("cron ricerche fallito:", error);
    return NextResponse.json({ error: "giro non riuscito", passi: fatti.length }, { status: 500 });
  }
}
