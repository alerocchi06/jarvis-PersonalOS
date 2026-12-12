import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { readExpensesForSubscriptions, addNotifica, readRifRecenti } from "@/lib/store";
import { abbonamentiInScadenza, abbonamentiDaAvvisare } from "@/lib/abbonamentiScadenza";
import { testoScadenzaAbbonamento } from "@/lib/notificaTesto";

// Cron: avvisi per addebiti abbonamenti in arrivo (1-7 giorni, escluso oggi).
// Chiamata da Vercel Cron una volta al giorno. Protetta da CRON_SECRET.
// Con ?prova=1 restituisce cosa farebbe SENZA scrivere nulla.
export async function GET(request) {
  if (!process.env.CRON_SECRET) {
    console.error("subscription-reminders: CRON_SECRET non impostata");
    return NextResponse.json({ error: "CRON_SECRET non configurata" }, { status: 500 });
  }
  if (!cronAutorizzato(request)) {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }

  const prova = request.nextUrl.searchParams.get("prova") === "1";

  // Legge le spese e calcola abbonamenti in scadenza (logica pura in lib/abbonamentiScadenza.js)
  const expenses = await readExpensesForSubscriptions();
  const inScadenza = abbonamentiInScadenza(expenses, 7); // usa getTodayKey() internamente

  if (!inScadenza.length) {
    return NextResponse.json({ ok: true, inviati: 0, message: "nessun abbonamento rilevato" });
  }

  // Evita duplicati: legge i rif già avvisati negli ultimi 10 giorni (240 ore)
  // Copre tutto il periodo "in arrivo" (0-7 giorni = 8 giorni) + margine 2 giorni
  const giaAvvisati = await readRifRecenti({ tipo: "abbonamento_scadenza", ore: 240 }).catch(() => new Set());

  // Filtra via quelli già avvisati (logica pura)
  const daAvvisare = abbonamentiDaAvvisare(inScadenza, giaAvvisati);

  const risultati = [];
  let inviati = 0;

  for (const a of inScadenza) {
    const saltato = !daAvvisare.some((x) => x.rif === a.rif);
    const motivo = saltato ? "gia_avvisato" : null;

    if (!saltato && !prova) {
      try {
        await addNotifica({
          tipo: "abbonamento_scadenza",
          titolo: a.descrizione,
          testo: testoScadenzaAbbonamento({ importo: a.importo, nextDate: a.nextDate }),
          schermata: "finanze",
          rif: a.rif,
        });
        inviati++;
      } catch (error) {
        console.error("subscription-reminders: errore addNotifica", error);
        risultati.push({ descrizione: a.descrizione, nextDate: a.nextDate, importo: a.importo, when: a.when, saltato: true, motivo: "errore_scrittura" });
        continue;
      }
    }

    risultati.push({ descrizione: a.descrizione, nextDate: a.nextDate, importo: a.importo, when: a.when, saltato, motivo });
  }

  return NextResponse.json({ ok: true, prova, inviati, abbonamenti: risultati });
}