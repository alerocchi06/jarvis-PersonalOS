import { APP, haFunzione } from "@/lib/app";

// Le entrate di denaro ("ho ricevuto 200 euro di pensione") le distingue solo chi le ha attive (lib/app.js): altrove ogni
// cifra in finanze è una spesa, come sempre.
const REGOLA_ENTRATE = haFunzione("entrate") ? "Regola su \"finanze\" — il campo tipoFinanza: scrivi \"entrata\" quando la frase parla di soldi ricevuti dall'utente, non spesi (es. \"ho ricevuto 200 euro di pensione\", \"mi hanno dato 50 euro\", \"ho incassato 30 euro\", \"è arrivato lo stipendio, 1200 euro\", \"mi hanno regalato 20 euro in contanti\") — non legati a una persona specifica a cui si deve o si è dovuti qualcosa (quello è \"debiti\", non \"finanze\"). Altrimenti, ed è il caso quasi sempre, \"uscita\".\n" : "";
const CAMPO_ENTRATE = haFunzione("entrate") ? "\"tipoFinanza\": \"entrata\" | \"uscita\" — valorizzalo solo quando destinazione è \"finanze\", altrimenti \"uscita\", " : "";
import Anthropic from "@anthropic-ai/sdk";
import { getTimezone } from "@/lib/date";
import { classifyWithRules, extractAmount } from "@/lib/classifyRules";
import { readRecentClassificationCorrections, readRecentFieldCorrections, readDizionario } from "@/lib/store";
import { vociDalleNote, vociNellaFrase, bloccoDizionario } from "@/lib/dizionario";
import { MODELLO_HAIKU, senzaPensiero } from "./modelliClaude.js";

export { extractAmount };

// Le nove destinazioni della cattura — Parte 4 (più "debiti" e "calendario",
// aggiunte oltre alla guida originale). Questo è l'unico posto dove sono
// elencate: chiunque le validi importa questo array, non le riscrive.
export const DESTINATIONS = [
  "task",
  "persone",
  "finanze",
  "nutrizione",
  "salute",
  "obiettivi",
  "memoria",
  "debiti",
  "calendario",
];

const URGENCIES = ["oggi", "settimana", "più avanti", "idea"];
const MOVEMENT_TYPES = ["debito", "credito"];

// Sonnet impiegava quasi 3 secondi anche a chiamata "calda" per un
// compito che non ha bisogno di quel ragionamento — uno schema JSON
// fisso, nove destinazioni note, poche righe di testo in ingresso.
// Haiku è pensato apposta per compiti così: strutturati, veloci,
// senza bisogno di prosa o giudizio complesso.
const DEFAULT_MODEL = MODELLO_HAIKU;

// Il modello non ha idea di che giorno sia oggi finché non glielo si dice:
// senza questo, "domani alle 15" non si può risolvere in una data vera.
function contextBlock() {
  const now = new Date();
  const timeZone = getTimezone();
  const formatted = new Intl.DateTimeFormat("it-IT", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(now);
  return `Informazione di contesto: in questo momento è ${formatted} (fuso orario ${timeZone}). Usa questo come riferimento per capire espressioni relative come "domani", "dopodomani", "lunedì prossimo", "tra un'ora", "stasera".`;
}

// Errori già corretti a mano dall'utente (app/api/capture/move), riletti
// come esempi di cosa NON ripetere — "Jarvis impara dalle correzioni":
// senza questo, la stessa frase (o una molto simile) sbagliava di nuovo
// ogni volta, perché il prompt statico non sapeva nulla di quello che era
// già successo. Non un elenco esaustivo di regole, solo casi concreti già
// visti — il modello generalizza da lì, come da un esempio fatto a voce.
function correctionsBlock(corrections) {
  if (!corrections || corrections.length === 0) return "";
  const lines = corrections
    .map((c) => `- "${c.text}" → non è "${c.wrong}", è "${c.correct}"`)
    .join("\n");
  return `\n\nIn passato hai classificato male frasi come queste, corrette a mano dall'utente — non ripetere lo stesso errore su frasi simili (la destinazione giusta conta più della somiglianza letterale con l'esempio):\n${lines}`;
}

// Stessa idea di correctionsBlock, ma per un valore estratto male dentro
// la destinazione giusta (item 5, "impara dalle correzioni" esteso ai
// campi) — per ora solo l'importo, corretto a mano su una spesa entro
// pochi minuti dalla cattura.
function fieldCorrectionsBlock(fieldCorrections) {
  if (!fieldCorrections || fieldCorrections.length === 0) return "";
  const lines = fieldCorrections
    .map((c) => `- "${c.text}" → l'importo non è ${c.wrong}, è ${c.correct}`)
    .join("\n");
  return `\n\nIn passato hai letto male l'importo in frasi come queste, corrette a mano — occhio a virgole, cifre isolate lette come importo per errore, o numeri che si riferiscono ad altro (una quantità, un orario):\n${lines}`;
}

function systemPrompt(corrections, fieldCorrections, dizionario = []) {
  return `Sei il classificatore di ${APP.nome}, un sistema di produttività personale in italiano.
Ricevi una frase buttata lì da un utente e decidi dove va archiviata.

${contextBlock()}${correctionsBlock(corrections)}${fieldCorrectionsBlock(fieldCorrections)}

Le destinazioni possibili sono esattamente queste nove:
- task: cose da fare generiche, senza una casa più precisa
- persone: qualcosa che riguarda un rapporto con una persona specifica (richiamare, rispondere, un impegno preso) — ma non un debito o un credito in denaro, quello è "debiti"
- finanze: spese, entrate, pagamenti fatti — non legati a una persona a cui si deve o si è dovuti dei soldi
- debiti: la frase collega una persona a un debito o un credito in denaro — es. "Luigi debito 160", "Marco mi deve 50", "devo 30 euro a Giulia", "ho pagato la cena di Luca, 25 euro"
- nutrizione: pasti, cibo mangiato o da mangiare
- salute: misurazioni, sintomi, allenamento, sonno
- obiettivi: una promessa o un traguardo, non un'azione singola
- memoria: un pensiero, una riflessione, un'informazione da ricordare che non è nessuna delle precedenti
- calendario: un appuntamento o un impegno legato a un giorno e un'ora precisi — es. "domani alle 15 dentista", "riunione lunedì alle 10", "venerdì sera cena con Marco". Se manca un'ora o un giorno specifico, non è "calendario": è "task" (es. "devo prenotare il dentista" è task, "ho il dentista domani alle 15" è calendario).

Regola di priorità sull'importo: se la frase contiene una cifra in euro (es. "15 euro", "€15") E nomina una persona in relazione a quella cifra, è quasi sempre "debiti", non "finanze" — la spesa è secondaria, quello che conta è chi deve cosa a chi. Se la cifra non è legata a nessuna persona, è "finanze" (es. "gelato 15 euro" è finanze). "gelato 15 euro" non nomina nessuno, quindi resta finanze, non nutrizione: l'utente sta tracciando dove vanno i soldi. Lo stesso quando la frase dice di aver speso o pagato per del cibo ("ho speso 12 euro di pizza", "pagato 30 euro la cena"): è finanze, perché c'è una cifra spesa; è nutrizione solo se descrive cosa si è mangiato SENZA una cifra.

Regola su "finanze" — il campo escludiPatrimonio: scrivi true solo quando la frase dice esplicitamente che la spesa è stata pagata con una carta o un conto che non è i soldi dell'utente (es. "pagato con la carta di mamma", "carta di papà", "carta condivisa", "l'ha pagato mamma") — quei soldi non erano mai stati contati nel patrimonio dell'utente, quindi la spesa non deve sottrarli di nuovo. Altrimenti, ed è il caso quasi sempre, false.

${REGOLA_ENTRATE}
Regola su "debiti" — il campo tipoMovimento: scrivi "credito" se la persona nominata deve dei soldi all'utente (l'utente li riceverà), "debito" se è l'utente a dover pagare quella persona. Frasi come "[nome] debito [importo]" o "[nome] deve [importo]" o "[nome] mi deve [importo]" sono quasi sempre "credito" (quella persona è in debito CON l'utente, cioè l'utente ha un credito). Frasi come "devo [importo] a [nome]" o "gli devo [importo]" o "ho pagato [qualcosa] per [nome]" sono "debito" (l'utente deve pagare).

Regola su "calendario" — il campo dataOra: usa l'informazione di contesto sopra per calcolare la data e l'ora esatte di cui parla la frase, e scrivile in formato ISO 8601 con l'offset del fuso orario (es. "2026-08-30T15:00:00+02:00"). Se la frase non dà un'ora precisa ma solo un giorno (es. "domani ho il dentista" senza orario), usa le 09:00 di quel giorno. Se manca anche il giorno, non è "calendario".

Regola su "calendario" — il campo richiedeDocumento: true se l'evento è di un tipo che di solito richiede un biglietto o un documento da avere con sé (concerto, partita, spettacolo, cinema, teatro, mostra, volo, treno, traghetto). false per impegni che non ne hanno bisogno (dentista, riunione, cena, chiamata). Valorizzalo solo quando destinazione è "calendario", altrimenti false.

Regola su "calendario" — il campo richiedePrenotazione: true se l'evento è una cena, un pranzo o un altro impegno in un locale (ristorante, bar, un posto con un nome proprio) che di solito richiede di prenotare un tavolo in anticipo. false per impegni che non richiedono una prenotazione (dentista, riunione, chiamata, palestra). Valorizzalo solo quando destinazione è "calendario", altrimenti false.

Regola su "calendario" — i campi origineVolo e destinazioneVolo, solo quando l'evento è specificamente un volo (non treno, non traghetto): le due città o aeroporti, così come dette nella frase (es. da "volo da Roma a Milano venerdì" scrivi origineVolo: "Roma", destinazioneVolo: "Milano") — null entrambi se la frase non specifica una delle due città, o se l'evento non è un volo. Servono a precompilare una ricerca voli vera, non solo un promemoria testuale.

Regola su "calendario" — i campi viaggioDestinazione e viaggioFine, solo quando l'evento è un viaggio di più giorni in un posto (vacanza, gita, weekend fuori) — non un singolo volo né una singola prenotazione: "viaggioDestinazione" è la città o il posto di destinazione del viaggio; "viaggioFine" è la data di fine viaggio in ISO 8601 se la frase la specifica (es. "dal 10 al 14 ottobre a Barcellona" → viaggioFine il 14 ottobre dello stesso anno), altrimenti null. Null entrambi se la frase non descrive un viaggio di più giorni.

Regola su "calendario" — i campi locale e numeroPersone, solo quando richiedePrenotazione è true: "locale" è il nome proprio del ristorante/locale citato nella frase, da solo, non l'intera frase (es. da "cena da Nobu con Marco venerdì" scrivi "Nobu", non "cena da Nobu con Marco") — null se la frase non nomina un locale specifico (es. "prenotare un ristorante per venerdì"). "numeroPersone" è il numero di persone se la frase lo dice (es. "per 4", "siamo in 3", "io e Marco" → 2) — null se non specificato. Servono a precompilare una ricerca di prenotazione vera, non solo un promemoria testuale.

Regola su "sicurezza" e "alternativa": se la frase potrebbe ragionevolmente andare in una destinazione diversa da quella scelta (es. non è chiaro se è un task generico o riguarda una persona specifica, o se è una nota libera invece di un obiettivo), scrivi "sicurezza": "bassa" e indica in "alternativa" la seconda destinazione più plausibile, scelta esclusivamente tra: task, persone, finanze, nutrizione, obiettivi. Se sei ragionevolmente certo, scrivi "sicurezza": "alta" e "alternativa": null. Nella maggior parte dei casi la sicurezza è "alta" — usa "bassa" solo quando c'è un'ambiguità reale, non per prudenza generica.

Rispondi SOLO con un oggetto JSON, senza testo prima o dopo, con questa forma esatta:
{"destinazione": "una delle nove sopra", "titolo": "riformulazione breve della frase, in italiano", "persona": "nome della persona se pertinente, altrimenti null", "urgenza": "oggi" | "settimana" | "più avanti" | "idea", "importo": numero in euro se la frase parla di una spesa, un pagamento o un debito/credito con una cifra, altrimenti null, "tipoMovimento": "debito" | "credito" | null — valorizzalo solo quando destinazione è "debiti", "escludiPatrimonio": true o false — valorizzalo solo quando destinazione è "finanze", altrimenti false, ${CAMPO_ENTRATE}"dataOra": stringa ISO 8601 con fuso orario, o null — valorizzala solo quando destinazione è "calendario", "richiedeDocumento": true o false — valorizzalo solo quando destinazione è "calendario", altrimenti false, "richiedePrenotazione": true o false — valorizzalo solo quando destinazione è "calendario", altrimenti false, "origineVolo": città o aeroporto di partenza, o null — valorizzalo solo se l'evento è specificamente un volo, "destinazioneVolo": città o aeroporto di arrivo, o null — valorizzalo solo se l'evento è specificamente un volo, "viaggioDestinazione": città o posto del viaggio, o null — valorizzalo solo se l'evento è un viaggio di più giorni, "viaggioFine": stringa ISO 8601 della data di fine viaggio, o null — valorizzalo solo se l'evento è un viaggio di più giorni e la frase specifica quando finisce, "locale": nome del ristorante/locale, o null — valorizzalo solo quando richiedePrenotazione è true, "numeroPersone": numero di persone, o null — valorizzalo solo quando richiedePrenotazione è true, "sicurezza": "alta" | "bassa", "alternativa": una tra task/persone/finanze/nutrizione/obiettivi, o null}

Se l'urgenza non è chiara dal testo, usa "oggi". Non usare mai "in ritardo": non è un valore di ingresso valido.

Usa "idea" (solo con destinazione "task") quando la frase non è davvero un'azione con cui fare i conti, ma un pensiero per dopo, senza scadenza né pressione: un oggetto da valutare se comprare, un posto dove si vorrebbe andare, una cosa che si vorrebbe provare — non "devo fare X", ma "mi piacerebbe/potrei X". Esempi: "cuffie Sony nuove da guardare", "andare a Lisbona in primavera", "provare quel ristorante giapponese". Se invece è già una decisione presa con qualcosa da fare per davvero, resta "oggi"/"settimana"/"più avanti".${bloccoDizionario(dizionario)}`;   // il dizionario IN FONDO: deve poter correggere le regole generali sopra (5 dic 2026)
}

const ALTERNATIVE_DESTINATIONS = ["task", "persone", "finanze", "nutrizione", "obiettivi"];

// Estrae il primo blocco { ... } dalla risposta: il modello quasi sempre
// risponde solo in JSON, ma "quasi" non basta — Parte 8.
function extractJson(raw) {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
}

function validate(parsed) {
  if (!parsed || typeof parsed !== "object") return null;
  if (!DESTINATIONS.includes(parsed.destinazione)) return null;
  const urgenza = URGENCIES.includes(parsed.urgenza) ? parsed.urgenza : "oggi";
  // Number(null) è 0, non NaN — senza questo controllo esplicito "nessun
  // importo" e "importo zero" diventano la stessa cosa.
  const importo = parsed.importo === null || parsed.importo === undefined ? null : Number(parsed.importo);
  const tipoMovimento = MOVEMENT_TYPES.includes(parsed.tipoMovimento) ? parsed.tipoMovimento : null;
  const escludiPatrimonio = parsed.destinazione === "finanze" && parsed.escludiPatrimonio === true;
  const tipoFinanza = haFunzione("entrate") && parsed.destinazione === "finanze" && parsed.tipoFinanza === "entrata" ? "entrata" : "uscita";
  // dataOra valida solo se è una data vera — altrimenti niente appuntamento,
  // non una data a caso.
  const parsedDate = typeof parsed.dataOra === "string" ? new Date(parsed.dataOra) : null;
  const dataOra = parsedDate && Number.isFinite(parsedDate.getTime()) ? parsedDate.toISOString() : null;
  const richiedeDocumento = parsed.destinazione === "calendario" && parsed.richiedeDocumento === true;
  const richiedePrenotazione = parsed.destinazione === "calendario" && parsed.richiedePrenotazione === true;
  const isCalendario = parsed.destinazione === "calendario";
  const origineVolo = isCalendario && typeof parsed.origineVolo === "string" && parsed.origineVolo.trim() ? parsed.origineVolo.trim() : null;
  const destinazioneVolo = isCalendario && typeof parsed.destinazioneVolo === "string" && parsed.destinazioneVolo.trim() ? parsed.destinazioneVolo.trim() : null;
  const viaggioDestinazione = isCalendario && typeof parsed.viaggioDestinazione === "string" && parsed.viaggioDestinazione.trim() ? parsed.viaggioDestinazione.trim() : null;
  const viaggioFineDate = viaggioDestinazione && typeof parsed.viaggioFine === "string" ? new Date(parsed.viaggioFine) : null;
  const viaggioFine = viaggioFineDate && Number.isFinite(viaggioFineDate.getTime()) ? viaggioFineDate.toISOString() : null;
  const locale = richiedePrenotazione && typeof parsed.locale === "string" && parsed.locale.trim() ? parsed.locale.trim() : null;
  const numeroPersoneRaw = richiedePrenotazione ? Number(parsed.numeroPersone) : null;
  const numeroPersone = Number.isInteger(numeroPersoneRaw) && numeroPersoneRaw > 0 ? numeroPersoneRaw : null;
  const alternativa =
    ALTERNATIVE_DESTINATIONS.includes(parsed.alternativa) && parsed.alternativa !== parsed.destinazione
      ? parsed.alternativa
      : null;
  const sicurezza = parsed.sicurezza === "bassa" && alternativa ? "bassa" : "alta";
  return {
    destinazione: parsed.destinazione,
    titolo: typeof parsed.titolo === "string" && parsed.titolo.trim() ? parsed.titolo.trim() : null,
    persona: typeof parsed.persona === "string" && parsed.persona.trim() ? parsed.persona.trim() : null,
    urgenza,
    importo: Number.isFinite(importo) ? importo : null,
    tipoMovimento,
    escludiPatrimonio,
    tipoFinanza,
    dataOra,
    richiedeDocumento,
    richiedePrenotazione,
    origineVolo,
    destinazioneVolo,
    viaggioDestinazione,
    viaggioFine,
    locale,
    numeroPersone,
    sicurezza,
    alternativa: sicurezza === "bassa" ? alternativa : null,
  };
}

const DELETE_VERBS = /\b(elimina|elimino|cancella|cancello|rimuovi|rimuovo|togli|tolgo|annulla|annullo)\b/i;

// Riconosce una richiesta di eliminare un appuntamento già esistente —
// "elimina l'appuntamento dal medico del 15" — invece di crearne uno
// nuovo. È un controllo a parte da classify(): non riguarda dove
// archiviare una frase nuova, riguarda trovare e togliere qualcosa che
// c'è già. Il controllo veloce sul verbo evita di chiamare il modello per
// ogni cattura — solo quando compare un verbo di cancellazione si spende
// la chiamata per capire se parla davvero di un appuntamento.
export async function detectCalendarDeleteIntent(text) {
  if (!DELETE_VERBS.test(text)) return null;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null; // senza modello non si rischia di cancellare la cosa sbagliata

  const prompt = `Sei un rilevatore di intenzioni per ${APP.nome}, un sistema di produttività personale in italiano.

${contextBlock()}

Il testo dell'utente potrebbe chiedere di ELIMINARE un appuntamento già esistente dal calendario (non di crearne uno nuovo, non un'altra richiesta).

Rispondi SOLO con un oggetto JSON, senza testo prima o dopo, con questa forma esatta:
{"elimina": true o false, "giorno": "AAAA-MM-GG" oppure null, "paroleChiave": "poche parole distintive dell'appuntamento (es. \\"medico\\", \\"dentista\\")" oppure null}

"elimina" è true solo se il testo esprime chiaramente l'intenzione di cancellare/eliminare/rimuovere/togliere/annullare un appuntamento o impegno che esiste già. Usa l'informazione di contesto sopra per calcolare "giorno" da espressioni come "del 15", "di domani", "di lunedì" — se non c'è nessun riferimento a un giorno preciso, lascia null. "paroleChiave" sono le parole che descrivono di che appuntamento si tratta, senza il verbo di cancellazione né il riferimento al giorno — se il testo non le dà, lascia null.`;

  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
    const response = await client.messages.create({
      model,
      max_tokens: 200,
      ...senzaPensiero(model),
      system: prompt,
      messages: [{ role: "user", content: text }],
    });
    const textBlocks = response.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");
    const parsed = extractJson(textBlocks);
    if (!parsed || parsed.elimina !== true) return null;

    const giorno = typeof parsed.giorno === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.giorno) ? parsed.giorno : null;
    const paroleChiave = typeof parsed.paroleChiave === "string" && parsed.paroleChiave.trim() ? parsed.paroleChiave.trim() : null;
    if (!giorno && !paroleChiave) return null; // niente per cui cercare

    return { giorno, paroleChiave };
  } catch {
    return null;
  }
}

const EMAIL_VERBS = /\b(manda|mandami|invia|scrivi|scrivimi)\b/i;
const EMAIL_WORD = /\b(mail|email|e-mail)\b/i;

// Riconosce una richiesta di scrivere e mandare un'email — "manda una
// mail a mario@esempio.com dicendo che..." — invece di una cattura
// normale. Come detectCalendarDeleteIntent: un controllo veloce prima di
// spendere una chiamata al modello, e solo per capire CHI e COSA, mai per
// mandarla da sé — l'invio vero passa sempre da una conferma esplicita
// (sendEmail in lib/mailer.js).
export async function detectEmailIntent(text) {
  if (!EMAIL_VERBS.test(text) || !EMAIL_WORD.test(text)) return null;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;

  const prompt = `Sei un rilevatore di intenzioni per ${APP.nome}, un sistema di produttività personale in italiano.

Il testo dell'utente potrebbe chiedere di scrivere e mandare un'email a qualcuno.

Rispondi SOLO con un oggetto JSON, senza testo prima o dopo, con questa forma esatta:
{"emailRichiesta": true o false, "destinatario": "indirizzo email del destinatario" oppure null, "argomento": "di cosa deve parlare l'email, con le sue parole" oppure null}

"emailRichiesta" è true solo se il testo esprime chiaramente l'intenzione di scrivere e mandare un'email (non se parla solo di leggere o controllare la posta). "destinatario" è un indirizzo email vero e proprio (contiene una @) — se il testo dà solo un nome senza indirizzo, lascia null. "argomento" riassume cosa deve dire l'email, prendendo il contenuto dal testo dell'utente.`;

  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
    const response = await client.messages.create({
      model,
      max_tokens: 250,
      ...senzaPensiero(model),
      system: prompt,
      messages: [{ role: "user", content: text }],
    });
    const textBlocks = response.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");
    const parsed = extractJson(textBlocks);
    if (!parsed || parsed.emailRichiesta !== true) return null;

    const destinatario =
      typeof parsed.destinatario === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parsed.destinatario.trim())
        ? parsed.destinatario.trim()
        : null;
    const argomento = typeof parsed.argomento === "string" && parsed.argomento.trim() ? parsed.argomento.trim() : null;
    if (!destinatario || !argomento) return null; // senza destinatario vero non c'è a chi mandarla

    return { destinatario, argomento };
  } catch {
    return null;
  }
}

// Classifica un testo. Non lancia mai: in caso di problemi ripiega sulle
// regole, così la cattura non si blocca mai (Parte 4).
export async function classify(text) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return classifyWithRules(text);
  }

  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
    // Mai per un errore di lettura: una classificazione senza esempi di
    // correzioni pregresse resta comunque buona, non vale far fallire
    // l'intera cattura per questo.
    const [corrections, fieldCorrections, dizionario] = await Promise.all([
      readRecentClassificationCorrections().catch(() => []),
      readRecentFieldCorrections("importo").catch(() => []),
      readDizionario().then((note) => vociNellaFrase(vociDalleNote(note), text)).catch(() => []),   // il dizionario personale: solo le parole che compaiono nella frase (lib/dizionario.js)
    ]);

    const response = await client.messages.create({
      model,
      max_tokens: 300,
      ...senzaPensiero(model),
      system: systemPrompt(corrections, fieldCorrections, dizionario),
      messages: [{ role: "user", content: text }],
    });

    const textBlocks = response.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");

    const parsed = validate(extractJson(textBlocks));
    if (!parsed) {
      return classifyWithRules(text);
    }

    return { ...parsed, via: "modello" };
  } catch {
    return classifyWithRules(text);
  }
}
