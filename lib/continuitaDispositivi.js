// Mark XVIII (Blocco H · H01–H05) — Continuità tra dispositivi, segnalibri offline,
// idempotenza delle azioni e telecomando temporaneo via codice QR con revoca immediata.
// Modulo puro: zero rete, zero DB.

/**
 * H01 · Crea un segnalibro di lezione contenente solo riferimenti autorizzati (mai l'intero file).
 */
export function creaSegnalibroLezione({
  actionId,
  documentoId,
  paginaPdf,
  nota = "",
  versioneBase = 1,
  dispositivo = "mac",
} = {}) {
  if (!actionId || !documentoId || !Number.isInteger(paginaPdf) || paginaPdf < 1) {
    throw new Error("Servono actionId, documentoId e paginaPdf valida.");
  }
  return {
    actionId: String(actionId),
    documentoId: String(documentoId),
    paginaPdf,
    nota: String(nota || "").trim().slice(0, 300),
    versioneBase: Number(versioneBase) || 1,
    dispositivo: String(dispositivo || "sconosciuto"),
    stato: "sincronizzato",
  };
}

/**
 * H02 · Unisce due modifiche offline (es. telefono + Mac) a partire dalla stessa versione base.
 * - Campi compatibili (es. Mac cambia pagina, telefono cambia nota) → uniti automaticamente.
 * - Stesso campo cambiato diversamente → stato "conflitto" con entrambe le versioni leggibili.
 */
export function riconciliaSegnalibri(base, locale, remoto) {
  const paginaLocaleCambiata = locale.paginaPdf !== base.paginaPdf;
  const paginaRemotaCambiata = remoto.paginaPdf !== base.paginaPdf;
  const notaLocaleCambiata = locale.nota !== base.nota;
  const notaRemotaCambiata = remoto.nota !== base.nota;

  const conflittoPagina = paginaLocaleCambiata && paginaRemotaCambiata && locale.paginaPdf !== remoto.paginaPdf;
  const conflittoNota = notaLocaleCambiata && notaRemotaCambiata && locale.nota !== remoto.nota;

  if (conflittoPagina || conflittoNota) {
    return {
      stato: "conflitto",
      campiInConflitto: [
        ...(conflittoPagina ? ["paginaPdf"] : []),
        ...(conflittoNota ? ["nota"] : []),
      ],
      versioneLocale: { dispositivo: locale.dispositivo, paginaPdf: locale.paginaPdf, nota: locale.nota },
      versioneRemota: { dispositivo: remoto.dispositivo, paginaPdf: remoto.paginaPdf, nota: remoto.nota },
      puoConservareEntrambe: true,
    };
  }

  return {
    stato: "unito",
    segnalibro: {
      ...base,
      paginaPdf: paginaRemotaCambiata ? remoto.paginaPdf : locale.paginaPdf,
      nota: notaRemotaCambiata ? remoto.nota : locale.nota,
      versioneBase: Math.max(base.versioneBase || 1, locale.versioneBase || 1, remoto.versioneBase || 1) + 1,
      stato: "sincronizzato",
    },
  };
}

/**
 * H03 · Registro idempotente delle azioni consegnate più volte dopo disconnessione o riavvio.
 */
export function creaRegistroIdempotente() {
  const esiti = new Map();
  return {
    esegui(actionId, fn) {
      const key = String(actionId || "").trim();
      if (!key) throw new Error("actionId mancante");
      if (esiti.has(key)) return { duplicato: true, esito: esiti.get(key) };
      const esito = fn();
      esiti.set(key, esito);
      return { duplicato: false, esito };
    },
    size: () => esiti.size,
  };
}

/**
 * H04 · Sessione temporanea di telecomando via codice QR (solo azioni "pagina" e "segnalibro").
 */
const AZIONI_QR_CONSENTITE = new Set(["pagina", "segnalibro"]);

export function creaSessioneTelecomandoQR({ codice, ttlMs = 15 * 60 * 1000, now = Date.now() } = {}) {
  const scadeA = now + ttlMs;
  let revocata = false;
  return {
    codice,
    scadeA,
    revoca() { revocata = true; },
    autorizza({ codiceInviato, azione, now: adesso = Date.now() }) {
      if (revocata) return { ok: false, motivo: "sessione_revocata" };
      if (adesso > scadeA) return { ok: false, motivo: "codice_scaduto" };
      if (codiceInviato !== codice) return { ok: false, motivo: "codice_non_valido" };
      if (!AZIONI_QR_CONSENTITE.has(azione)) return { ok: false, motivo: "azione_non_consentita" };
      return { ok: true };
    },
  };
}
