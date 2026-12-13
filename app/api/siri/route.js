import { NextResponse } from "next/server";
import { timingSafeEqual } from "@/lib/auth";
import { runCapture } from "@/lib/capture";
import { streamAgentAnswer, pickAgent } from "@/lib/agent";
import { readWeekReview, formatWeekReview } from "@/lib/weekReview";
import { recordLoginFailure, countRecentLoginFailures } from "@/lib/store";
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
const IMMAGINE_MAX = 5 * 1024 * 1024;   // il tetto di Anthropic per un'immagine
const TIPI_IMMAGINE = ["image/jpeg", "image/png", "image/webp", "image/gif"];

const parla = (testo, status = 200) => new NextResponse(testo, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

function autorizzato(request) {
  const atteso = process.env.SIRI_TOKEN;
  if (!atteso) return false;
  const dato = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  return dato.length > 0 && timingSafeEqual(dato, atteso);
}

async function leggiRichiesta(request) {
  const tipo = request.headers.get("content-type") || "";
  // l'immagine come corpo intero (Comando rapido con corpo «File»: il modo più semplice e sicuro di mandarla)
  if (tipo.startsWith("image/")) {
    const dati = await request.arrayBuffer();
    const file = dati.byteLength ? new Blob([dati], { type: tipo.split(";")[0].trim() }) : null;
    return { testo: "", modo: "", file, campi: `${tipo.split(";")[0]} [${dati.byteLength}B]` };
  }
  if (tipo.includes("multipart/form-data") || tipo.includes("application/x-www-form-urlencoded")) {
    const f = await request.formData();
    // il primo file del modulo, qualunque sia il nome del campo (di solito "immagine")
    const file = [f.get("immagine"), ...f.values()].find((v) => v && typeof v === "object" && v.size > 0) || null;
    const campi = [...f.entries()].map(([k, v]) => `${k}:${typeof v === "object" ? `file ${v.type || "?"} ${v.size}B` : `testo ${String(v).length}`}`).join(", ");
    return { testo: String(f.get("testo") || ""), modo: String(f.get("modo") || ""), file, campi: `${tipo.split(";")[0]} [${campi}]` };
  }
  const body = await request.json().catch(() => null);
  return { testo: typeof body?.testo === "string" ? body.testo : "", modo: typeof body?.modo === "string" ? body.modo : "", file: null, campi: `${tipo.split(";")[0]} [${body && typeof body === "object" ? Object.keys(body).join(", ") : "vuoto"}]` };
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
  try { richiesta = await leggiRichiesta(request); } catch { return parla("Non ho capito la richiesta.", 400); }
  const testo = richiesta.testo.trim();
  if (testo.length > TESTO_MAX) return parla("È troppo lungo per Siri: scrivilo nell'app.", 413);

  try {
    if (richiesta.file) {
      const { file } = richiesta;
      if (!TIPI_IMMAGINE.includes(file.type)) return parla("Questa immagine non la so leggere: nel comando aggiungi «Converti immagine» in JPEG.", 415);
      if (file.size > IMMAGINE_MAX) return parla("L'immagine è troppo grande: nel comando aggiungi «Ridimensiona immagine».", 413);
      const base64Image = Buffer.from(await file.arrayBuffer()).toString("base64");
      if (eDomandaSuScreenshot(richiesta.modo, testo)) {
        const risposta = await rispondiSuScreenshot({ base64Image, mediaType: file.type, domanda: testo });
        if (!risposta) return parla("Non sono riuscito a leggere lo screenshot, riprova.", 502);
        return parla(risposta);
      }
      const letto = await leggiScreenshot({ base64Image, mediaType: file.type, nota: testo });
      if (!letto) return parla("Non sono riuscito a leggere lo screenshot, riprova.", 502);
      if (letto.tipo === "scontrino") return parla("Sembra uno scontrino: le spese da foto le registri dall'app, in Soldi, con la fotocamera.");
      if (!letto.frasi.length) return parla("Non ho trovato niente da segnare in questa immagine.");
      const conferme = [];
      for (const frase of letto.frasi) conferme.push(await cattura(frase));
      return parla(conferme.join(" "));
    }
    if (!testo) {
      // solo la forma della richiesta (nomi dei campi, tipi, grandezze), mai il contenuto: serve a capire un Comando rapido rotto
      console.warn("siri: richiesta senza testo né immagine:", richiesta.campi);
      return parla("Non ho sentito niente, riprova.", 400);
    }
    const domanda = richiesta.modo === "domanda" || (richiesta.modo !== "cattura" && sembraDomandaParlata(testo));
    return parla(domanda ? await rispondi(testo) : await cattura(testo));
  } catch (error) {
    console.error("siri:", error);
    return parla("Qualcosa è andato storto, riprova tra poco.", 500);
  }
}
