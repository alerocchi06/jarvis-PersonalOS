// Ricerca web pubblica controllata per gli strumenti degli agenti (dic 2026).
// Quando a Jarvis manca un dato pubblico (es. il numero di telefono di un circuito o
// l'orario di un ufficio di cui conosce nome/indirizzo), l'agente può cercarlo online
// passando di qui: blocco privacy (decidiDestinazione + contieneDocumentoPersonale),
// rispetto di LOCAL_LLM_PRIVATE=1 e riserva automatica tra servizi gratuiti.
import { decidiDestinazione } from "./politicaDestinazione.js";
import { contieneDocumentoPersonale, eseguiRicercaWebConRiserva } from "./tavilySearch.js";

export async function cercaWebPubblica(rawQuery, { servizi = [], env = process.env } = {}) {
  const query = String(rawQuery || "").replace(/\s+/g, " ").trim().slice(0, 240);
  if (query.length < 3) {
    return { ok: false, bloccata: false, motivo: "query_vuota", testo: "Serve una ricerca più specifica (es. nome e città del posto)." };
  }

  const soloLocale = env?.LOCAL_LLM_PRIVATE === "1";
  const decisione = decidiDestinazione({
    destinazione: "tavily",
    testo: query,
    soloLocale,
  });
  if (!decisione.consentito || contieneDocumentoPersonale(query)) {
    const motivo = !decisione.consentito ? decisione.motivo : "documento_personale";
    return {
      ok: false,
      bloccata: true,
      motivo,
      testo: soloLocale
        ? "Ricerca online disattivata in modalità solo locale."
        : "Ricerca online bloccata per privacy: nella query vanno solo dati pubblici (nome del posto, indirizzo pubblico, artista o evento), mai dati personali o sensibili.",
    };
  }

  if (!Array.isArray(servizi) || servizi.length === 0) {
    return { ok: false, bloccata: false, motivo: "nessun_servizio", testo: "Nessun servizio di ricerca web configurato al momento." };
  }

  const esito = await eseguiRicercaWebConRiserva({
    query,
    servizi,
    maxTentativi: Math.min(2, Math.max(1, servizi.length)),
    maxRisultati: 1,
  });

  if (!esito.ok) {
    return {
      ok: false,
      bloccata: false,
      motivo: esito.motivo || "nessun_risultato",
      tentativi: esito.tentativi,
      testo: "Non ho trovato risultati affidabili online per questa ricerca.",
    };
  }

  return {
    ok: true,
    bloccata: false,
    provider: esito.provider,
    tentativi: esito.tentativi,
    urls: esito.urls || [],
    usage: esito.usage || {},
    searches: esito.searches || 1,
    testo: esito.text,
  };
}
