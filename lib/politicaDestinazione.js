// Regola condivisa (Mark XIII.1 · A03): decide chi può ricevere un contenuto
// PRIMA di allegare documenti, PRIMA dei tentativi successivi e PRIMA di registrare una risposta.
// Conserva sempre le regole più restrittive già esistenti (looksSensitive, eDatoPrivatoPerBotMac,
// eNomeFileSensibile, AGENTI_SOLO_ANTHROPIC, LOCAL_LLM_PRIVATE=1).
import { looksSensitive } from "./finanza.js";
import { eDatoPrivatoPerBotMac } from "./mausbotPonte.js";
import { eNomeFileSensibile } from "./macDocsSicuri.js";

export const DESTINAZIONI_NOTE = Object.freeze({
  locale:        { classe: "locale" },
  jarvis_server: { classe: "ibrido" },
  anthropic:     { classe: "privato_autorizzato" },
  groq:          { classe: "pubblico" },
  gemini:        { classe: "pubblico" },
  nvidia:        { classe: "pubblico" },
  openrouter:    { classe: "pubblico" },
  tavily:        { classe: "pubblico" },
  bot_mac:       { classe: "pubblico" },
});

const RE_DATO_IDENTIFICATIVO = /\b(?:[A-Z]{2}\d{2}[A-Z0-9]{11,30}|(?:\d{4}[\s-]?){3}\d{4}|[A-Z]{6}\d{2}[A-EHLMPRST]\d{2}[A-Z]\d{3}[A-Z])\b/i;

function allegatoESensibile(item) {
  if (!item) return false;
  if (typeof item === "string") return eNomeFileSensibile(item);
  if (item.privato === true) return true;
  return eNomeFileSensibile(item.percorso || item.nome || item.filename || item.file || "");
}

export function decidiDestinazione({
  destinazione,
  testo = "",
  allegati = [],
  allegatoPrivato = false,
  soloLocale = false,
  agente = null,
  agentiSoloAnthropic = [],
  consentiEccezionePosta = false,
} = {}) {
  const dest = String(destinazione || "").trim().toLowerCase();
  if (!dest || !Object.hasOwn(DESTINAZIONI_NOTE, dest)) {
    return {
      consentito: false,
      azione: "blocca",
      motivo: "destinazione_sconosciuta",
      classe: "sconosciuta",
      allegaDocumenti: false,
    };
  }

  const info = DESTINAZIONI_NOTE[dest];

  if (soloLocale) {
    if (dest !== "locale") {
      return {
        consentito: false,
        azione: "blocca",
        motivo: "solo_locale",
        classe: info.classe,
        allegaDocumenti: false,
      };
    }
    return {
      consentito: true,
      azione: "consenti",
      motivo: "locale_autorizzato",
      classe: info.classe,
      allegaDocumenti: true,
    };
  }

  const listaAllegati = Array.isArray(allegati) ? allegati : (allegati ? [allegati] : []);
  const haAllegatoPrivato = Boolean(allegatoPrivato) || listaAllegati.some(allegatoESensibile);
  const testoSensibile = !consentiEccezionePosta && (looksSensitive(testo) || eDatoPrivatoPerBotMac(testo) || RE_DATO_IDENTIFICATIVO.test(String(testo || "")));
  const agenteRiservato = Boolean(agente) && (agente.gratis === false || agentiSoloAnthropic.includes(agente.id));

  if (haAllegatoPrivato || testoSensibile || agenteRiservato) {
    if (info.classe === "pubblico") {
      return {
        consentito: false,
        azione: "blocca",
        motivo: haAllegatoPrivato ? "allegato_privato" : "dato_sensibile",
        classe: info.classe,
        allegaDocumenti: false,
      };
    }
    return {
      consentito: true,
      azione: "consenti",
      motivo: "destinazione_autorizzata",
      classe: info.classe,
      allegaDocumenti: !haAllegatoPrivato || dest === "locale" || dest === "anthropic",
    };
  }

  return {
    consentito: true,
    azione: "consenti",
    motivo: "pubblico_consentito",
    classe: info.classe,
    allegaDocumenti: true,
  };
}

export function filtraCatenaDestinazioni(catena = [], contesto = {}) {
  if (!Array.isArray(catena)) return [];
  return catena.filter((cfg) =>
    decidiDestinazione({ ...contesto, destinazione: cfg?.provider }).consentito
  );
}
