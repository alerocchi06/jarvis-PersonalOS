// Mark XVII (Blocco G · G01–G04) — Strumenti personali in sola lettura.
// Modulo puro: whitelist di componenti consentiti, gestione fonti mancanti/revocate
// (nascondendo i dati vecchi), procedura a 3 passi con blocco su cambio contesto e versionamento.

export const COMPONENTI_CONSENTITI = Object.freeze([
  "prossime_lezioni",
  "ripassi_aperti",
  "agenda_oggi",
  "task_aperti",
  "laboratorio_pendolo",
]);

/**
 * G01/G02 · Costruisce un pannello dichiarativo da componenti consentiti in sola lettura.
 * Se una fonte è mancante o revocata, nasconde sempre il dato precedente e indica come ripristinarla.
 */
export function componiPannelloPersonale({
  id = "pannello-1",
  titolo = "Pannello personale",
  blocchi = [],
  statoFonti = {},
} = {}) {
  const rifiutati = [];
  const validi = [];

  for (const b of blocchi || []) {
    const tipo = String(b?.tipo || "").trim();
    if (!COMPONENTI_CONSENTITI.includes(tipo)) {
      rifiutati.push({ tipo, motivo: "componente_non_consentito" });
      continue;
    }
    if (b?.scrittura === true) {
      rifiutati.push({ tipo, motivo: "scrittura_vietata_in_sola_lettura" });
      continue;
    }
    const fonte = String(b?.origine || tipo);
    const infoFonte = statoFonti[fonte] || { stato: "ok", aggiornato: null };
    const disponibile = infoFonte.stato === "ok";
    validi.push({
      tipo,
      titolo: String(b?.titolo || tipo),
      origine: fonte,
      aggiornamento: disponibile ? (infoFonte.aggiornato || null) : null,
      permessi: "sola_lettura",
      statoFonte: infoFonte.stato || "mancante",
      // G02: se la fonte manca o è revocata, nasconde il dato precedente
      dati: disponibile ? (b?.dati ?? []) : null,
      avvisoRipristino: disponibile
        ? null
        : infoFonte.stato === "revocata"
          ? `Permesso revocato per «${fonte}»: riattivalo in Impostazioni → Collegamenti per rivedere i dati.`
          : `Fonte «${fonte}» non disponibile: controlla il collegamento e riprova.`,
    });
  }

  return { id, titolo, solaLettura: true, blocchi: validi, rifiutati };
}

/**
 * G03 · Verifica l'avanzamento di una procedura in 3 passi (selezione → anteprima → conferma).
 * Si ferma immediatamente se cambia finestra, destinazione o profilo.
 */
export function eseguiPassoProcedura(definizione, contestoAttuale, passoIndex) {
  if (!definizione?.contestoAtteso || !Array.isArray(definizione.passi)) {
    return { ok: false, motivo: "procedura_non_valida" };
  }
  const atteso = definizione.contestoAtteso;
  if (
    contestoAttuale?.finestra !== atteso.finestra ||
    contestoAttuale?.destinazione !== atteso.destinazione ||
    contestoAttuale?.profilo !== atteso.profilo
  ) {
    return {
      ok: false,
      fermato: true,
      motivo: "cambio_contesto",
      errore: "Procedura fermata: finestra, destinazione o profilo sono cambiati.",
    };
  }
  const passo = definizione.passi[passoIndex];
  if (!passo) return { ok: false, motivo: "passo_non_trovato" };
  return {
    ok: true,
    fermato: false,
    passo: passo.id,
    richiedeConferma: passo.id === "conferma",
  };
}

/**
 * G04 · Cronologia versioni di un pannello con ritorno alla versione precedente.
 */
export function creaArchivioVersioniPannello(iniziale) {
  const storia = [structuredClone(iniziale)];
  return {
    corrente: () => structuredClone(storia[storia.length - 1]),
    versioni: () => storia.length,
    salva(nuovo) {
      storia.push(structuredClone(nuovo));
      return storia.length;
    },
    tornaAllaPrecedente() {
      if (storia.length <= 1) return false;
      storia.pop();
      return true;
    },
  };
}
