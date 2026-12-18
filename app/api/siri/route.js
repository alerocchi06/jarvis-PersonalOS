import { NextResponse } from "next/server";
import { timingSafeEqual } from "@/lib/auth";
import { runCapture, catturaDaFoto } from "@/lib/capture";
import { streamAgentAnswer, pickAgent } from "@/lib/agent";
import { readWeekReview, formatWeekReview } from "@/lib/weekReview";
import { leggiComando, preparaFoto, salvaFoto } from "@/lib/fotoComando";
import { addAppointmentDocument, recordLoginFailure, countRecentLoginFailures } from "@/lib/store";
import { sembraDomandaParlata, chiedeLaSettimana, perLaVoce, confermaParlata, eDomandaSuScreenshot } from "@/lib/siri";
import { leggiScreenshot, rispondiSuScreenshot } from "@/lib/siriScreenshot";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// "Ehi Siri, Jarvis" (5 dic 2026, lib/siri.js). La chiama il Comando rapido dell'iPhone (Siri, Tasto Azione, AirPods, Apple Watch,
// menu Condividi) e risponde in TESTO SEMPLICE: il comando fa "Ottieni contenuto URL" e poi "Pronuncia testo", niente da scegliere.
//   POST /api/siri   Authorization: Bearer <SIRI_TOKEN>
//   corpo JSON {"testo": "...", "modo": "domanda"|"cattura"}; per uno screenshot l'immagine come corpo intero (Content-Type image/…)
//   oppure un modulo con il file "immagine"
// Chiave sua (SIRI_TOKEN), non quella di Raycast (x-api-secret): questa può anche LEGGERE i tuoi dati per rispondere, quindi vive
// separata e si può cambiare da sola. Senza SIRI_TOKEN resta chiusa (come /api/mcp). Il proxy la lascia passare senza cookie.
// Freno: al massimo LIMITE richieste ogni 15 minuti (nessuno parla a Siri 60 volte in un quarto d'ora).

const LIMITE = 60;
const TESTO_MAX = 2000;
const parla = (testo, status = 200) => new NextResponse(testo, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

function autorizzato(request) {
  const atteso = process.env.SIRI_TOKEN;
  if (!atteso) return false;
  const dato = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  return dato.length > 0 && timingSafeEqual(dato, atteso);
}

async function rispondi(domanda) {
  if (chiedeLaSettimana(domanda)) return perLaVoce(formatWeekReview(await readWeekReview()), 600);
  const agente = pickAgent(domanda);
  let risposta = "";
  // Detta a voce: l'agente lo sa e risponde corto (le stesse regole e la stessa scelta gratis/Claude della barra di cattura).
  const context = "La domanda arriva da Siri e la risposta sarà letta ad alta voce: rispondi in 2 o 3 frasi, senza elenchi né simboli.\n\n";
  for await (const pezzo of streamAgentAnswer(domanda, { agentId: agente.id, context })) risposta += pezzo;
  return perLaVoce(risposta) || "Non ho una risposta.";
}

async function cattura(testo) {
  const r = await runCapture(testo);
  return confermaParlata(r, process.env.USER_TIMEZONE || "Europe/Rome");
}

export async function POST(request) {
  if (!autorizzato(request)) return parla("Chiave di Jarvis mancante o sbagliata.", 401);
  await recordLoginFailure("siri");
  if ((await countRecentLoginFailures("siri")) > LIMITE) return parla("Troppe richieste di fila, riprova tra un quarto d'ora.", 429);

  let richiesta;
  try { richiesta = await leggiComando(request); } catch { return parla("Non ho capito la richiesta.", 400); }
  const testo = richiesta.testo.trim();
  if (testo.length > TESTO_MAX) return parla("È troppo lungo per Siri: scrivilo nell'app.", 413);

  try {
    if (richiesta.file) {
      const foto = await preparaFoto(richiesta.file);
      if (foto.status) return parla(foto.messaggio, foto.status);
      if (eDomandaSuScreenshot(richiesta.modo, testo)) {
        const risposta = await rispondiSuScreenshot({ ...foto, domanda: testo });
        if (!risposta) return parla("Non sono riuscito a leggere lo screenshot, riprova.", 502);
        return parla(risposta);
      }
      const esito = await salvaFoto(foto, {
        leggi: leggiScreenshot, cattura: catturaDaFoto, allega: addAppointmentDocument,
        nota: testo, tz: process.env.USER_TIMEZONE || "Europe/Rome",
      });
      return parla(esito.messaggio, esito.status);
    }
    if (!testo) return parla("Non ho ricevuto testo o immagini.", 400);
    const domanda = richiesta.modo === "domanda" || (richiesta.modo !== "cattura" && sembraDomandaParlata(testo));
    return parla(domanda ? await rispondi(testo) : await cattura(testo));
  } catch (error) {
    console.error("siri:", error);
    return parla("Qualcosa è andato storto, riprova tra poco.", 500);
  }
}
