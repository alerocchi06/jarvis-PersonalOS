import { NextResponse, after } from "next/server";
import { runCapture } from "@/lib/capture";
import { DESTINATIONS } from "@/lib/classify";
import { rememberCapture } from "@/lib/honcho";
import { recordLoginFailure, countRecentLoginFailures } from "@/lib/store";

// Due freni (dic 2026, controllo di sicurezza). La chiave della Scorciatoia (x-api-secret, proxy.js) vive in un'app di terzi sul
// telefono: se finisse in mani sbagliate, ogni cattura costa una classificazione su Anthropic. Con la chiave, al massimo
// API_MAX catture ogni 15 minuti (nessuno ne detta 40 in un quarto d'ora); dall'app, nessun limite. E un testo enorme non si
// manda al modello: TESTO_MAX caratteri bastano per qualsiasi cattura vera.
// Se il database del contatore non risponde il freno resta aperto (conteggio 0): scelto apposta, un guasto non deve bloccare la
// Scorciatoia; la difesa vera resta la chiave.
const API_MAX = 40;
const TESTO_MAX = 8000;

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";

  if (!text) {
    return NextResponse.json({ error: "testo mancante" }, { status: 400 });
  }
  if (text.length > TESTO_MAX) {
    return NextResponse.json({ error: `testo troppo lungo (massimo ${TESTO_MAX} caratteri)` }, { status: 413 });
  }
  if (request.headers.get("x-api-secret")) {
    await recordLoginFailure("cattura-api");
    if ((await countRecentLoginFailures("cattura-api")) > API_MAX) {
      return NextResponse.json({ error: "troppe catture di fila — riprova tra un quarto d'ora" }, { status: 429 });
    }
  }
  // Una destinazione scelta dal chiamante (per es. "memoria" dal pulsante "Sì, ricordalo"), ma solo una delle nove fisse.
  const forzata = typeof body?.destinazione === "string" && DESTINATIONS.includes(body.destinazione) ? body.destinazione : null;

  try {
    const { destinazione, titolo, urgenza, via, azione, trovato, dataOra, ambiguo, opzioni, destinatario, oggetto, corpo, recordId, richiedeDocumento, richiedePrenotazione, origineVolo, destinazioneVolo, viaggioDestinazione, viaggioFine, locale, numeroPersone, sicurezza, alternativa } =
      await runCapture(text, forzata);
    // Dopo la risposta, non prima: la memoria a lungo termine non deve mai
    // aggiungere latenza a una cattura vera. destinazione+titolo bastano
    // come "cosa ha fatto Jarvis", niente serve di più dettagliato qui.
    after(() => rememberCapture(text, destinazione !== "email" && azione !== "elimina" ? `Salvato in ${destinazione}${titolo ? `: ${titolo}` : ""}.` : null));
    return NextResponse.json({ destinazione, titolo, urgenza, via, azione, trovato, dataOra, ambiguo, opzioni, destinatario, oggetto, corpo, recordId, richiedeDocumento, richiedePrenotazione, origineVolo, destinazioneVolo, viaggioDestinazione, viaggioFine, locale, numeroPersone, sicurezza, alternativa });
  } catch (error) {
    // classify() gestisce già i suoi errori (fallback a regole); questo
    // catch è per quello che viene dopo — tipicamente una scrittura su
    // Supabase fallita — così la cattura fallisce con un errore leggibile
    // invece di un 500 con dentro lo stack trace del server.
    console.error("cattura fallita:", error);
    return NextResponse.json({ error: "non sono riuscito a salvare la cattura" }, { status: 500 });
  }
}
