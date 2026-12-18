import { NextResponse } from "next/server";
import { runCapture, catturaDaFoto } from "@/lib/capture";
import { DESTINATIONS } from "@/lib/classify";
import { leggiComando, preparaFoto, salvaFoto } from "@/lib/fotoComando";
import { leggiScreenshot } from "@/lib/siriScreenshot";
import { addAppointmentDocument, recordLoginFailure, countRecentLoginFailures } from "@/lib/store";

export const maxDuration = 60;

// Due freni (dic 2026, controllo di sicurezza). La chiave della Scorciatoia (x-api-secret, proxy.js) vive in un'app di terzi sul
// telefono: se finisse in mani sbagliate, ogni cattura costa una classificazione su Anthropic. Con la chiave, al massimo
// API_MAX catture ogni 15 minuti (nessuno ne detta 40 in un quarto d'ora); dall'app, nessun limite. E un testo enorme non si
// manda al modello: TESTO_MAX caratteri bastano per qualsiasi cattura vera.
// Se il database del contatore non risponde il freno resta aperto (conteggio 0): scelto apposta, un guasto non deve bloccare la
// Scorciatoia; la difesa vera resta la chiave.
const API_MAX = 40;
const TESTO_MAX = 8000;

export async function POST(request) {
  let richiesta;
  try { richiesta = await leggiComando(request); }
  catch { return NextResponse.json({ error: "Invia una foto alla volta in JPEG." }, { status: 400 }); }
  const { body, testo: text, file } = richiesta;
  if (!file && !text) return NextResponse.json({ error: "testo o foto mancante" }, { status: 400 });
  if (text.length > TESTO_MAX) return NextResponse.json({ error: "testo troppo lungo" }, { status: 413 });
  if (request.headers.get("x-api-secret")) {
    await recordLoginFailure("cattura-api");
    if ((await countRecentLoginFailures("cattura-api")) > API_MAX) {
      return NextResponse.json({ error: "troppe catture di fila — riprova tra un quarto d'ora" }, { status: 429 });
    }
  }
  // Una destinazione scelta dal chiamante (per es. "memoria" dal pulsante "Sì, ricordalo"), ma solo una delle nove fisse.
  const forzata = typeof body?.destinazione === "string" && DESTINATIONS.includes(body.destinazione) ? body.destinazione : null;

  try {
    if (file) {
      const foto = await preparaFoto(file);
      if (foto.status) return NextResponse.json({ error: foto.messaggio }, { status: foto.status });
      const esito = await salvaFoto(foto, {
        leggi: leggiScreenshot, cattura: catturaDaFoto, allega: addAppointmentDocument,
        nota: text, tz: process.env.USER_TIMEZONE || "Europe/Rome",
      });
      return NextResponse.json({ ...esito, titolo: esito.messaggio }, { status: esito.status || 200 });
    }
    const { destinazione, titolo, urgenza, via, azione, trovato, dataOra, ambiguo, opzioni, destinatario, oggetto, corpo, recordId, richiedeDocumento, richiedePrenotazione, origineVolo, destinazioneVolo, viaggioDestinazione, viaggioFine, locale, numeroPersone, sicurezza, alternativa } =
      await runCapture(text, forzata);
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
