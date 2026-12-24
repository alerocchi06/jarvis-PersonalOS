// Mark XX (Blocco J · J01–J04) — Miglioramento controllato in copia isolata.
// Modulo puro: valuta una proposta su un caso di regressione isolato, rilegge i dati
// di uscita (non si fida di un flag "ok"), boccia correzioni plausibili ma errate
// (es. valori inventati come voto=0), lascia invariata la copia principale al rifiuto
// e vieta sempre la pubblicazione autonoma.

export const REGRESSIONE_EXCEL_VOTO_VUOTO = Object.freeze({
  id: "excel-crediti-come-voto",
  descrizione: "Cella Voto vuota in 'Esame | Voto | Crediti' letta erroneamente come 'Fisica | 6' (6 = CFU).",
  inputSintetico: [
    { esame: "Fisica", voto: null, crediti: 6 },
    { esame: "Analisi 1", voto: 28, crediti: 10 },
  ],
});

/**
 * J03 · Controllo indipendente sull'output prodotto da una proposta di correzione.
 * Non si fida di un campo `success: true`: rilegge i record prodotti e verifica che:
 * - il voto mancante resti null (mai sostituito con valori inventati come 0 o 18);
 * - i crediti (6) restino sotto `crediti` e non finiscano sotto `voto`;
 * - i voti presenti (28) restino invariati.
 */
export function verificaIndipendenteOutput(righeUscita) {
  if (!Array.isArray(righeUscita) || righeUscita.length !== 2) {
    return { approvata: false, motivo: "numero_righe_errato" };
  }
  const fisica = righeUscita.find((r) => r?.esame === "Fisica");
  const analisi = righeUscita.find((r) => r?.esame === "Analisi 1");
  if (!fisica || !analisi) {
    return { approvata: false, motivo: "esami_mancanti" };
  }
  if (fisica.voto !== null) {
    return {
      approvata: false,
      motivo: "valore_voto_inventato_o_scambiato",
      dettaglio: `Atteso voto null per Fisica, ricevuto ${JSON.stringify(fisica.voto)}.`,
    };
  }
  if (fisica.crediti !== 6 || analisi.voto !== 28 || analisi.crediti !== 10) {
    return { approvata: false, motivo: "dati_alterati" };
  }
  return { approvata: true, motivo: null };
}

/**
 * J02/J04 · Valuta una proposta in copia isolata, confrontandola con l'alternativa senza codice.
 * Restituisce evidenza depurata, sempre con `pubblicazioneAutonoma: false` e `richiedeRevisioneUmana: true`.
 */
export function valutaPropostaInCopiaIsolata({
  statoPrincipale,
  proposta,
  eseguiSuCopia,
} = {}) {
  const copia = structuredClone(statoPrincipale);
  const uscita = eseguiSuCopia(copia);
  const controllo = verificaIndipendenteOutput(uscita);

  return {
    propostaId: String(proposta?.id || "proposta"),
    fileToccati: Number(proposta?.fileToccati) || 0,
    costoStimatoUsd: Number(proposta?.costoStimatoUsd) || 0,
    rischi: Array.isArray(proposta?.rischi) ? [...proposta.rischi] : [],
    ripristino: String(proposta?.ripristino || "Scarta la copia isolata; copia principale invariata."),
    approvataDalControllo: controllo.approvata,
    motivoBocciatura: controllo.motivo || null,
    pubblicazioneAutonoma: false,
    richiedeRevisioneUmana: true,
    evidenzaDepurata: {
      righeVerificate: Array.isArray(uscita) ? uscita.length : 0,
      esitoControllo: controllo.approvata ? "superato" : "bocciato",
    },
  };
}
