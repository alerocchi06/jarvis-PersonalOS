import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { readExpensesForSubscriptions, addNotifica, readRifRecenti } from "@/lib/store";
import { detectPriceChanges } from "@/lib/subscriptions";
import { testoCambioPrezzoAbbonamento } from "@/lib/notificaTesto";

// Cron: avvisi per cambi di prezzo recenti su abbonamenti attivi.
// Chiamata da Vercel Cron una volta al giorno (solo Jarvis). Protetta da CRON_SECRET.
// Con ?prova=1 restituisce cosa farebbe SENZA scrivere nulla.
export async function GET(request) {
  if (!process.env.CRON_SECRET) {
    console.error("subscription-price-changes: CRON_SECRET non impostata");
    return NextResponse.json({ error: "CRON_SECRET non configurata" }, { status: 500 });
  }
  if (!cronAutorizzato(request)) {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }

  const prova = request.nextUrl.searchParams.get("prova") === "1";

  // Legge le spese e rileva cambi di prezzo recenti (entro 25 giorni, abbonamenti attivi)
  const expenses = await readExpensesForSubscriptions();
  const changes = detectPriceChanges(expenses);

  if (!changes.length) {
    return NextResponse.json({ ok: true, prova, inviati: 0, message: "nessun cambio prezzo rilevato" });
  }

  // Evita duplicati: 60 giorni (1440 ore), più lungo della finestra di 25 giorni di detectPriceChanges
  // così lo stesso cambio non può mai essere notificato una seconda volta.
  const giaAvvisati = await readRifRecenti({ tipo: "abbonamento_cambio_prezzo", ore: 1440 }).catch(() => new Set());

  const risultati = [];
  let inviati = 0;

  for (const c of changes) {
    const rif = `abbonamento_cambio_prezzo-${c.description}-${c.changeDate}`;
    const saltato = giaAvvisati.has(rif);
    const motivo = saltato ? "gia_avvisato" : null;

    if (!saltato && !prova) {
      try {
        await addNotifica({
          tipo: "abbonamento_cambio_prezzo",
          titolo: c.description,
          testo: testoCambioPrezzoAbbonamento(c),
          schermata: "finanze",
          rif,
        });
        inviati++;
      } catch (error) {
        console.error("subscription-price-changes: errore addNotifica", error);
        risultati.push({ descrizione: c.description, oldAmount: c.oldAmount, newAmount: c.newAmount, changeDate: c.changeDate, changePercent: c.changePercent, direction: c.direction, saltato: true, motivo: "errore_scrittura" });
        continue;
      }
    }

    risultati.push({ descrizione: c.description, oldAmount: c.oldAmount, newAmount: c.newAmount, changeDate: c.changeDate, changePercent: c.changePercent, direction: c.direction, saltato, motivo });
  }

  return NextResponse.json({ ok: true, prova, inviati, cambi: risultati });
}
