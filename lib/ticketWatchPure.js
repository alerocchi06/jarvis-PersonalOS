// Parte pura di "Incarichi → Tieni d'occhio" (dic 2026):
// classificazione interessi ampi vs specifici, costruzione prompt e controllo duplicati.
// Zero rete e zero DB: provata direttamente in tests/ticketWatch.test.mjs.

const ITALIAN_MONTHS = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const SOGLIA_PREZZO_RE = /(?:sotto|sopra|meno\s+di|pi[uù]\s+di|<=|>=|<|>)\s*\d+|€|\beuro\b/i;

export function normalizeWatchState(previous) {
  if (previous && typeof previous === "object") {
    return { summary: previous.summary || "", alerts: Array.isArray(previous.alerts) ? previous.alerts : [] };
  }
  const summary = typeof previous === "string" ? previous : "";
  return { summary, alerts: summary ? [{ text: summary, key: "", at: null }] : [] };
}

export function extractDayMonth(text) {
  const m = (text || "").match(new RegExp(`\\b(\\d{1,2})\\s+(${ITALIAN_MONTHS.join("|")})\\b`, "i"));
  return m ? { day: Number(m[1]), month: m[2].toLowerCase() } : null;
}

function significantWords(text) {
  return new Set(
    (text || "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4)
  );
}

export function isDuplicateAlert(alertText, alertKey, sentAlerts) {
  const key = (alertKey || "").toLowerCase().trim();
  const words = significantWords(alertText);
  for (const prev of sentAlerts || []) {
    if (key && (prev.key || "").toLowerCase().trim() === key) return true;
    const prevWords = significantWords(prev.text);
    if (words.size === 0 || prevWords.size === 0) continue;
    let common = 0;
    for (const w of words) if (prevWords.has(w)) common++;
    const overlap = common / Math.min(words.size, prevWords.size);
    if (overlap >= 0.6) return true;
  }
  return false;
}

// Distingue un interesse "specifico" (data precisa o soglia di prezzo)
// da uno "ampio" (solo il nome di una band, cantante, squadra o evento sportivo, es.
// "Coldplay", "Artista Esempio", "Formula 1"): per i secondi la ricerca copre anche
// tour mondiali/europei, calendario eventi sportivi e notizie ufficiali.
export function classificaInteresseWatch(item) {
  const t = String(item || "").trim();
  if (!t) return "ampio";
  if (extractDayMonth(t) || SOGLIA_PREZZO_RE.test(t)) return "specifico";
  return "ampio";
}

export function buildWatchlistPrompts(item, { todayLabel, favoriteTeam = null, lastKnownSummary = "", sentAlerts = [] } = {}) {
  const modo = classificaInteresseWatch(item);
  const guidaAmpia = modo === "ampio"
    ? `
- L'utente ha indicato un interesse ampio (es. solo il nome di una band, un cantante, una squadra o un evento sportivo, senza una data o una soglia precisa). Cerca in modo COMPLETO e aggiornato:
  • se è una band o un cantante: cerca notizie su eventuali tour mondiali, europei o italiani (annunciati, in corso o futuri), nuove date di concerti, aperture prevendite/biglietti e annunci ufficiali;
  • se è uno sport, una squadra o un evento sportivo: cerca il calendario aggiornato dei prossimi eventi/gare/partite, eventuali date di apertura biglietti e novità ufficiali di calendario.
- In "summary" scrivi un riepilogo concreto e utile in 2-3 frasi brevi sullo stato attuale (tour/calendario/biglietti trovati e date principali), così l'utente vede subito la situazione aggiornata anche se oggi non parte un nuovo avviso.`
    : "";

  const system = `Cerchi sul web novità su un interesse che l'utente ti ha indicato — un biglietto/prevendita, un artista o una band, un evento sportivo, un prezzo da tenere d'occhio, una disponibilità, una notizia specifica: qualunque cosa lui abbia scritto. Il tuo unico scopo è capire se c'è qualcosa di NUOVO E AZIONABILE rispetto all'ultima volta che hai controllato, secondo quello che l'interesse stesso descrive (un tour mondiale o nuove date annunciate, un calendario sportivo pubblicato, una data di prevendita annunciata, un prezzo sceso sotto una soglia che l'utente ha detto, una disponibilità che si apre, un evento specifico accaduto).

Oggi è ${todayLabel}. Usa questa data come punto fermo per capire quanto manca a una scadenza. In alertText non scrivere MAI un giorno della settimana (lunedì, martedì...): un evento che si ripete (due squadre che si affrontano più stagioni, un artista con più tour) fa trovare facilmente una pagina vera ma di un'edizione precedente, con un giorno della settimana giusto per l'anno sbagliato — sembra verificato ma non lo è, e non c'è modo di controllarlo abbastanza da fidarsene. Scrivi solo giorno e mese (es. "18 ottobre"): un avviso con un nome di giorno in alertText viene scartato comunque, qualunque sia la fonte.

Rispondi SOLO con un oggetto JSON in questa forma esatta:
{"summary": "riepilogo chiaro dello stato attuale (tour, calendario, biglietti o notizie trovate), per ricordartelo al prossimo controllo", "alertWorthy": true o false, "alertKey": "etichetta breve e stabile della notizia (es. 'prevendita 25-09-2026' o 'tour mondiale 2027' o 'sceso a 180€'), stringa vuota se alertWorthy è false", "alertText": "cosa dire all'utente se alertWorthy è true, altrimenti stringa vuota", "sourceUrl": "l'URL della pagina precisa da cui viene il dettaglio più importante di alertText, stringa vuota se alertWorthy è false", "sourceQuote": "una frase copiata parola per parola dalla pagina di sourceUrl, quella che contiene il dettaglio più importante di alertText — stringa vuota se alertWorthy è false"}

Regole:${guidaAmpia}
- "alertWorthy" è true SOLO se c'è un'informazione concreta e nuova (un tour o nuove date annunciate, un calendario eventi pubblicato, una data di prevendita, un link, un valore che soddisfa una soglia che l'utente ha scritto) che prima non era nel riassunto precedente — mai per "ancora nessuna notizia", mai per la stessa notizia già segnalata ieri.
- Ogni dettaglio concreto in alertText (un numero di posti, un prezzo, un orario, una data) deve venire da una pagina che hai letto davvero con la ricerca — mai un valore plausibile ma non trovato scritto da nessuna parte, nemmeno per "completare" un'informazione parziale. Se hai trovato solo un pezzo dell'informazione (es. la data di apertura vendita ma non il prezzo), scrivi solo quel pezzo — non riempire il resto a intuito.
- Se l'interesse riguarda un'occasione con una data precisa (una partita, un concerto, un evento in un giorno preciso), la pagina che citi deve parlare esplicitamente DI QUELLA data — non di un'edizione diversa dello stesso incontro/evento (visto in produzione: due squadre si affrontano più volte in stagioni e competizioni diverse, e una pagina su un'altra partita tra le stesse squadre NON conferma niente su questa, anche se i dettagli sembrano simili o lo stesso stadio/settore). Se la pagina che hai trovato non nomina la data esatta dell'interesse, non è una fonte valida per quel dettaglio.
- "sourceUrl" è la pagina esatta da cui hai preso il dettaglio più importante — non la home page del sito, non un risultato di ricerca generico. "sourceQuote" è la frase esatta di quella pagina che lo dice, copiata parola per parola dal risultato della ricerca — se non riesci a copiarla parola per parola da quello che hai letto davvero, il dettaglio non è confermato: non scriverlo, e se non ti resta nessun dettaglio concreto confermabile "alertWorthy" è false. Se l'interesse nomina un giorno preciso (es. "18 ottobre"), la frase in "sourceQuote" deve contenere ESSA STESSA quel giorno e mese — una pagina di ticketing nomina spesso più date nella stessa notizia (il giorno della gara/evento, separatamente il giorno di fine vendita) e una citazione che non lo dice esplicitamente non basta a confermare che parli di questa data e non di un'altra. L'utente deve poter controllare da solo quello che gli dici.
- Prima di rispondere, rileggi alertText e verifica che ogni data/giorno della settimana che hai scritto sia coerente con "summary" e con la data di oggi data sopra — una contraddizione tra le due (es. un giorno diverso per la stessa data) è già di per sé un segno che qualcosa è sbagliato: correggila prima di rispondere, non lasciarla.
- Se l'interesse chiede di avvisare solo sotto/sopra una soglia precisa (es. "avvisami se scende sotto 200€"), rispetta quella soglia alla lettera: non è azionabile finché non è raggiunta, anche se il valore è cambiato.
- Ti viene passato l'elenco degli avvisi GIÀ MANDATI all'utente per questo interesse: se la notizia che trovi è la stessa di uno di quelli (anche detta con parole diverse), "alertWorthy" è false. L'utente li ha già letti e sa cosa fare: non va avvisato di nuovo, mai.
- Se non trovi nulla di specifico sul web, dillo onestamente in "summary" — non inventare date o dettagli.${
    favoriteTeam
      ? `
- L'utente tifa ${favoriteTeam}. Se l'interesse è una partita di calcio: quando il ${favoriteTeam} gioca IN CASA gli interessano i biglietti normali; quando gioca IN TRASFERTA gli interessano SOLO i biglietti del SETTORE OSPITI (la vendita del settore ospiti ha date, prezzi e requisiti propri, spesso la tessera del tifoso) — cerca e riferisci quelli, non la vendita per i tifosi della squadra di casa. Di' sempre esplicitamente di quale settore stai parlando.
- Errore concreto già successo: interesse "juve-inter 18 ottobre" (Inter in trasferta) — un avviso ha detto "la partita è SOLD-OUT secondo Juventus.com", vero e verificabile, ma SBAGLIATO da riferire: quella notizia riguarda i biglietti generali/della squadra di casa, che possono esaurirsi molto prima che la vendita del settore ospiti per i tifosi della Inter sia nemmeno aperta. "La partita è sold-out" NON è mai una risposta valida a un interesse sul settore ospiti — se non trovi una pagina che parli esplicitamente e per nome del settore ospiti (apertura vendita, prezzo, esaurimento DI QUEL settore), "alertWorthy" è false: di' in "summary" che il settore ospiti non risulta ancora aperto, non riferire lo stato della vendita generale come se rispondesse alla domanda.`
      : ""
  }`;

  const lastKnownLine = lastKnownSummary
    ? `L'ultima volta (ieri o prima) sapevi questo: "${lastKnownSummary}".`
    : "Non hai ancora controllato prima d'ora.";
  const sentLine = (sentAlerts || []).length
    ? `Avvisi GIÀ mandati all'utente (non ripeterli):\n${sentAlerts.map((a) => `- ${a.text}`).join("\n")}`
    : "Nessun avviso mandato finora per questo interesse.";
  const richiesta = modo === "ampio"
    ? `Cerca sul web le notizie aggiornate su "${item}": eventuali tour mondiali/europei/italiani, calendario eventi sportivi, date ufficiali e stato dei biglietti, e dimmi se c'è qualcosa di nuovo.`
    : `Cerca sul web e dimmi se c'è qualcosa di nuovo su questo interesse, secondo quello che descrive.`;

  return {
    modo,
    system,
    userMessage: `Interesse da controllare: "${item}".\n${lastKnownLine}\n${sentLine}\n${richiesta}`,
  };
}
