import Anthropic from "@anthropic-ai/sdk";
import { readState, readDailyLogs, readDebts, recordApiCall } from "@/lib/store";
import { estimateCost } from "@/lib/apiCost";
import { getDateKey, getTodayKey, formatLocal } from "@/lib/date";
import { WEEKDAY_LABELS, weekdayKeyFromDateKey } from "@/lib/dietPlan";
import { APP } from "./app.js";
import { appuntamentiDaOggi, profiloPerDomanda } from "./vistaModello.js";
import { MODELLO_SONNET, senzaPensiero } from "./modelliClaude.js";

const DEFAULT_MODEL = MODELLO_SONNET;

// Percorso Locale: passi tutto (Parte 6). Con poche centinaia di voci è più
// semplice — e spesso migliore — che passare al modello l'intero contesto
// piuttosto che dieci frammenti scelti da un algoritmo che non sa cosa
// stai chiedendo davvero.
async function buildContext(domanda) {
  const today = new Date();
  const from = new Date(today);
  from.setDate(from.getDate() - 30);
  const [state, debiti, logs] = await Promise.all([
    readState({ recall: true }),
    readDebts(),
    readDailyLogs(getDateKey(from), getDateKey(today)),
  ]);

  // "Oggi" per esteso e un'ora prima di tutto: senza, a "quanti task ho
  // oggi?" il modello rispondeva "nel contesto non c'è la data di oggi"
  // (successo davvero). I task sono già solo quelli aperti, ma lo si
  // dice a chiare lettere — non lo deduceva dal nome della chiave.
  const todayKey = getTodayKey();
  // L'istante esatto NON sta qui: cambia a ogni chiamata e rompe la cache
  // del contesto (vedi streamAnswer) — viaggia accanto alla domanda.
  return {
    oggi: { data: todayKey, giorno_settimana: WEEKDAY_LABELS[weekdayKeyFromDateKey(todayKey)] },
    profilo: profiloPerDomanda(state.profile, domanda),
    obiettivi_di_risparmio: state.goals,
    task_aperti_cioe_non_completati: state.tasks
      .filter((t) => !t.completedAt)
      .map((t) => ({ titolo: t.title, nota: t.note, fascia: t.fascia, periodo: t.periodo, persona: t.persona, tag: t.tags, creato: t.createdAt })),
    task_completati_ultimi_30gg: state.tasks
      .filter((t) => t.completedAt && t.completedAt >= from.toISOString())
      .map((t) => ({ titolo: t.title, persona: t.persona, completato: t.completedAt })),
    // orari già di Roma: passati in UTC il modello li ripeteva così com'erano, un'ora o due sbagliati
    appuntamenti_da_oggi_in_poi_ora_di_roma: appuntamentiDaOggi(state.appointments, todayKey),
    debiti_e_crediti: debiti,
    spese_recenti: (state.expenses || []).slice(-100),
    catture_recenti: state.captures.slice(-80).map((c) => ({
      testo: c.testo,
      destinazione: c.destinazione,
      data: c.createdAt,
    })),
    memoria: state.memory.slice(-300).map((m) => ({ testo: m.text, fonte: m.source, data: m.createdAt })),
    log_giornalieri_ultimi_30gg: logs,
  };
}

const SYSTEM_PROMPT = `Sei l'assistente di memoria di ${APP.nome}, un sistema personale in italiano.
Ricevi un contesto JSON con tutto quello che il sistema sa dell'utente — profilo, obiettivi, task, catture, memoria, log giornalieri — e una domanda.

Rispondi in italiano, in modo diretto. Per ogni affermazione che fai, cita da quale parte del contesto arriva (per esempio: "secondo una cattura del 12 agosto...", "dal tuo obiettivo del mese..."). Se il contesto non contiene un dato che ti serve per rispondere, dillo esplicitamente — non inventare mai un'informazione che non c'è.
La data e l'ora di oggi sono nel campo "oggi": usale per "oggi", "domani", "questa settimana", "questo mese", senza chiederle.
Testo semplice, senza markdown (niente asterischi, niente cancelletti, niente tabelle): la risposta viene mostrata così com'è, in una barra dell'app o in un messaggio Telegram.`;

// Risponde a una domanda passando tutto il contesto (Parte 6), un pezzo di
// testo alla volta man mano che il modello lo scrive. Con tutto il contesto
// in ingresso e fino a 1500 token in uscita la risposta completa può
// metterci parecchi secondi: aspettarla tutta prima di mostrare qualcosa
// lascia lo schermo fermo per l'intera attesa.
export async function* streamAnswer(question) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    yield "Non riesco a rispondere: manca ANTHROPIC_API_KEY in .env.local.";
    return;
  }

  const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
  const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;

  // buildContext() legge da Supabase (readState, readDailyLogs, readDebts):
  // un intoppo transitorio del database lì dentro va nello stesso catch
  // della chiamata al modello, non lasciato scoppiare senza gestione fuori
  // da questa funzione.
  let sent = false;
  try {
    const context = await buildContext(question);
    const stream = await client.messages.create({
      model,
      max_tokens: 1500,
      ...senzaPensiero(model),
      system: SYSTEM_PROMPT,
      stream: true,
      // Il contesto (decine di migliaia di token) è un blocco a sé marcato
      // per la cache: domande ravvicinate lo rileggono a una frazione del
      // costo. Quello che cambia a ogni chiamata (ora esatta, domanda) sta
      // dopo, nel blocco non in cache.
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: `Contesto:\n${JSON.stringify(context)}`, cache_control: { type: "ephemeral" } },
            { type: "text", text: `Adesso (ora di Roma): ${formatLocal(new Date().toISOString())}\n\nDomanda: ${question}` },
          ],
        },
      ],
    });

    const usage = {};
    for await (const event of stream) {
      if (event.type === "message_start") {
        const u = event.message?.usage || {};
        usage.inputTokens = u.input_tokens || 0;
        usage.cacheReadTokens = u.cache_read_input_tokens || 0;
        usage.cacheWriteTokens = u.cache_creation_input_tokens || 0;
        usage.outputTokens = u.output_tokens || 0;
      } else if (event.type === "message_delta" && event.usage?.output_tokens != null) {
        usage.outputTokens = event.usage.output_tokens;
      }
      if (event.type === "content_block_delta" && event.delta?.type === "text_delta") {
        const text = event.delta.text;
        if (!text) continue;
        sent = true;
        yield text;
      }
    }

    // Stesso registro dell'agente (kind diverso): così si vede, nei fatti, quale
    // dei due modi costa meno. Scrittura silenziosa, mai un errore per l'utente.
    recordApiCall({ kind: "domanda", inputTokens: usage.inputTokens || 0, outputTokens: usage.outputTokens || 0, costUsd: estimateCost(usage) }).catch(() => {});

    if (!sent) yield "Il modello non ha restituito una risposta.";
  } catch (error) {
    // Il messaggio d'errore vero (chiavi, config, dettagli di rete) non
    // deve arrivare all'utente come se fosse la risposta di Jarvis — ma
    // deve comunque finire da qualche parte, altrimenti diagnosticare un
    // fallimento reale significa indovinare alla cieca.
    console.error("streamAnswer fallita:", error);
    // A metà risposta la frase d'errore si attaccherebbe in coda a un testo
    // che sembra ancora valido: meglio che la interrompa in modo visibile.
    yield sent
      ? "\n\n— interrotto: qualcosa è andato storto, riprova."
      : "Non sono riuscito a rispondere — riprova tra poco.";
  }
}
