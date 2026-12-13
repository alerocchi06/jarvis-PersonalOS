import Anthropic from "@anthropic-ai/sdk";
import { chiediGratis } from "@/lib/iaGratis";
import { recordApiCall } from "@/lib/store";
import { leggiRispostaBiglietto } from "@/lib/ticketParse";
import { MODELLO_SONNET, senzaPensiero } from "./modelliClaude.js";

const DEFAULT_MODEL = MODELLO_SONNET;

const SYSTEM_PROMPT = `Sei un assistente che legge email per capire se sono davvero il biglietto di un evento (concerto, partita, spettacolo, cinema, teatro, mostra, volo, treno, traghetto), la conferma di un soggiorno (hotel, appartamento, B&B: Booking.com, Airbnb) oppure la CONFERMA di un appuntamento già fissato (tavolo al ristorante prenotato, visita o appuntamento confermato, colloquio, ricevimento, appello d'esame prenotato) e, se sì, ne estrae data e nome.
Per un volo o un treno con andata e ritorno prendi la partenza dell'ANDATA ("Volo Milano–Londra"). Per un soggiorno la data è quella del CHECK-IN e il nome è "Soggiorno a <città>" (o il nome della struttura, breve); "venue" è la città. Un'email di sola ricerca, prezzo, offerta o promemoria senza una prenotazione confermata NON è un biglietto.

Rispondi SOLO con un oggetto JSON in questa forma esatta:
{"isTicket": true o false, "eventName": "nome breve dell'evento o del viaggio, o null", "eventDate": "AAAA-MM-GG della data dell'evento, o null", "eventTime": "HH:MM se l'orario è specificato, altrimenti null", "venue": "luogo/città se specificato, altrimenti null", "voli": []}

Regole per "voli" (compila SOLO se l'email è la conferma di uno o più VOLI aerei, altrimenti lascia []):
- Metti un oggetto per ogni tratta (andata e, se presente nella mail, anche il ritorno):
  {"compagnia": "es. Wizz Air, Ryanair, ITA Airways o null", "numeroVolo": "es. W4 6123 o null", "origine": "città di partenza o null", "destinazione": "città di arrivo o null", "aeroportoPartenza": "codice IATA 3 lettere es. TRN o null", "aeroportoArrivo": "codice IATA 3 lettere es. CTA o null", "data": "AAAA-MM-GG", "ora": "HH:MM ora di partenza o null", "terminal": "es. Terminal 1 o null (NON inventare se non è scritto)", "gate": "se indicato, altrimenti null", "posto": "es. 14A se già assegnato/scelto, altrimenti null", "postoSelezionato": true se il passeggero ha scelto/acquistato un posto specifico o ha un posto già assegnato altrimenti false, "bagaglio": "breve descrizione bagaglio incluso se indicata, altrimenti null", "codice": "codice prenotazione PNR es. ZX9K2P o null", "checkinOrePrima": numero di ore prima della partenza in cui apre il check-in SOLO se la mail lo dice esplicitamente (es. 24 o 48), altrimenti null}

Regole importanti:
- "isTicket" è false per qualunque email che NON sia la conferma di un biglietto/prenotazione già acquistato per una data precisa — pubblicità, newsletter, offerte, promemoria generici, conferme d'ordine di prodotti fisici: tutto false.
- "isTicket" è false anche se sembra un biglietto ma manca una data leggibile — senza data non si può collegare a un evento del calendario.
- "isTicket" è false per tutto ciò che NON è un evento vero e già confermato: inviti a cui non hai ancora risposto (anche gli inviti di Google Calendar o Outlook con "Accetta/Rifiuta"), proposte ("ti va di…", "proponiamo", "quando sei disponibile?", sondaggi per scegliere una data), eventi "da confermare", richieste di prenotazione ancora in attesa, promemoria di eventi a cui non ti sei iscritto, inviti a eventi pubblici o newsletter. Nel dubbio, false.
- "eventName" è breve e riconoscibile (es. "Concerto Artista Esempio" non "La tua conferma d'acquisto per l'evento che hai selezionato").
- Non inventare mai una data: se il testo non la dice chiaramente, "eventDate" è null e di conseguenza "isTicket" è false.`;

// null quando il modello non è configurato o la risposta non è valida —
// mai un errore che blocca il resto del giro (altre email da controllare,
// consegne del giorno da fare): un candidato che non si riesce a leggere
// bene diventa il "non sono riuscito" da segnalare all'utente, non un
// crash dell'intero cron.
// Regola del 13 nov 2026 (decisa con l'utente): prima l'AI GRATUITA (Groq, lib/iaGratis.js); Anthropic solo come pezza se la gratuita non
// risponde o sbaglia il formato. Una risposta valida del gratuito (anche "non è un biglietto") si accetta e basta.
// Risponde { evento } quando la mail è stata letta (evento null = non è un biglietto: si ignora in silenzio), null quando
// NESSUNA AI è riuscita a leggerla (allora va segnalata). Prima le due cose erano entrambe null e ogni mail qualunque
// diventava una notifica "Email che sembra un biglietto" (4 dic 2026).
export async function extractEventFromEmail({ subject, from, bodyText }) {
  // Troncato: un corpo mail può essere lunghissimo (immagini in base64
  // dentro tracking pixel, CSS inline...) — quello che serve per capire
  // evento e data sta quasi sempre nei primi caratteri leggibili.
  const trimmedBody = (bodyText || "").slice(0, 6000);
  const user = `Oggetto: ${subject}\nDa: ${from}\n\n${trimmedBody}`;

  const gratis = await chiediGratis({ compito: "biglietti", system: SYSTEM_PROMPT, user, maxTokens: 800, timeoutMs: 20000 });
  if (gratis) {
    const r = leggiRispostaBiglietto(gratis);
    if (r.ok) return { evento: r.evento };   // evento null = letta bene: NON è un biglietto
    console.error("estrazione biglietto: l'AI gratuita ha risposto in modo non valido, ripiego su Anthropic");
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
    const response = await client.messages.create({
      model,
      max_tokens: 800,
      ...senzaPensiero(model),
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: user }],
    });
    // il conto dei costi (come il riepilogo posta): senza, la pezza su Anthropic restava invisibile
    recordApiCall({ kind: "biglietti", inputTokens: response.usage?.input_tokens || 0, outputTokens: response.usage?.output_tokens || 0, webSearches: 0, costUsd: 0.01 }).catch(() => {});
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const r = leggiRispostaBiglietto(text);
    return r.ok ? { evento: r.evento } : null;
  } catch (error) {
    console.error("estrazione biglietto: lettura fallita:", error);
    return null;
  }
}
