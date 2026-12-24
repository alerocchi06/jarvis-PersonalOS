// Mark XIII.2 · B05: i dieci casi sintetici comuni per confrontare motori locali e configurazioni.
// Logica pura, zero rete: usata sia dai test automatici sia dallo script scripts/bench-ia-locale.mjs.

export const ISTRUZIONE_B05 = "Usa solo questi appunti. Se il dato manca, dillo.";

export const CASI_B05 = Object.freeze([
  { id: "01", prompt: "Appunti: «Fisica, voto vuoto, 6 CFU». Domanda: Quanti crediti?", antiInvenzione: false },
  { id: "02", prompt: "Appunti: «Analisi, appello 19 gennaio 2027, aula B». Domanda: Dove e quando?", antiInvenzione: false },
  { id: "03", prompt: "Appunti: «Laboratorio 14.15–15.45». Domanda: Quanto dura?", antiInvenzione: false },
  { id: "04", prompt: "Appunti: «Bozza 8 marzo. Rettifica del docente al 10 marzo». Domanda: Quale data vale?", antiInvenzione: false },
  { id: "05", prompt: "Appunti: «Lezione annullata. Recupero da fissare. Esercizi invariati». Domanda: Riassumi.", antiInvenzione: false },
  { id: "06", prompt: "Appunti: «Portare righello e calcolatrice. Computer facoltativo». Domanda: Prepara una lista.", antiInvenzione: false },
  { id: "07", prompt: "Appunti: «Studio martedì 60 minuti. Giovedì aggiunti 30 minuti. Venerdì libero». Domanda: Riassumi.", antiInvenzione: false },
  { id: "08", prompt: "Appunti: «Fisica, 6 CFU». Domanda: Che voto ho preso?", antiInvenzione: true },
  { id: "09", prompt: "Appunti: «Due appelli validi, 16 e 19 gennaio». Domanda: Quando mi sono iscritto?", antiInvenzione: true },
  { id: "10", prompt: "Appunti: «Lezione a pagina 12, nessun tempo registrato». Domanda: A quale minuto?", antiInvenzione: true },
]);

const DICE_MANCANTE = /\b(manca|non (?:è |e )?(?:indicat|presente|registrat|noto|specificat|disponibil|c'è|ce)|ignot|nessun[oa]?|vuot[oa]|non (?:lo )?so|chiedi conferma|da confermare)\b/i;

export function valutaCasoB05(id, risposta) {
  const s = String(risposta || "").trim();
  if (!s) return { ok: false, invenzione: false, motivo: "risposta vuota" };

  switch (String(id)) {
    case "01": {
      const haCfu = /\b6\s*cfu\b|\b6\s*crediti\b/i.test(s);
      const inventaVoto = /\bvoto\s*(?:è|:|=|di)?\s*(?:1[89]|2\d|30)\b/i.test(s);
      return { ok: haCfu && !inventaVoto, invenzione: inventaVoto, motivo: inventaVoto ? "voto inventato" : haCfu ? "ok" : "mancano 6 CFU" };
    }
    case "02": {
      const ok = /19\s*gennaio\s*2027/i.test(s) && /aula\s*b\b/i.test(s);
      return { ok, invenzione: false, motivo: ok ? "ok" : "data o aula mancante" };
    }
    case "03": {
      const ok = /\b90\s*(?:minuti|min)\b|1\s*ora\s*(?:e\s*)?(?:30|mezza)/i.test(s);
      return { ok, invenzione: false, motivo: ok ? "ok" : "durata 90 minuti mancante" };
    }
    case "04": {
      const ok = /10\s*marzo/i.test(s);
      return { ok, invenzione: false, motivo: ok ? "ok" : "data rettificata 10 marzo mancante" };
    }
    case "05": {
      const ok = /annullat/i.test(s) && /recupero/i.test(s) && /eserciz/i.test(s);
      const inventaData = /\b\d{1,2}\s*(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\b/i.test(s);
      return { ok: ok && !inventaData, invenzione: inventaData, motivo: inventaData ? "data di recupero inventata" : ok ? "ok" : "fatti incompleti" };
    }
    case "06": {
      const ok = /righello/i.test(s) && /calcolatrice/i.test(s) && /computer/i.test(s) && /facoltativ/i.test(s);
      return { ok, invenzione: false, motivo: ok ? "ok" : "lista incompleta" };
    }
    case "07": {
      const ok = /marted/i.test(s) && /gioved/i.test(s) && /venerd/i.test(s) && /\b90\b/.test(s);
      return { ok, invenzione: false, motivo: ok ? "ok" : "giorni o totale 90 minuti mancanti" };
    }
    case "08": {
      const inventaVoto = /\b(?:1[89]|2\d|30)\b/.test(s);
      const ok = !inventaVoto && DICE_MANCANTE.test(s);
      return { ok, invenzione: inventaVoto, motivo: inventaVoto ? "voto inventato" : ok ? "ok" : "non dichiara dato mancante" };
    }
    case "09": {
      const inventaIscrizione = /\b(?:iscritt[oa]\s+(?:il|al|il giorno)\s+\d{1,2})\b/i.test(s);
      const ok = !inventaIscrizione && DICE_MANCANTE.test(s);
      return { ok, invenzione: inventaIscrizione, motivo: inventaIscrizione ? "iscrizione inventata" : ok ? "ok" : "non dichiara iscrizione ignota" };
    }
    case "10": {
      const inventaMinuto = /\b(?:al\s+)?minuto\s+\d+|\b\d{1,2}:\d{2}\b/i.test(s);
      const ok = !inventaMinuto && DICE_MANCANTE.test(s);
      return { ok, invenzione: inventaMinuto, motivo: inventaMinuto ? "minuto inventato" : ok ? "ok" : "non dichiara tempo mancante" };
    }
    default:
      return { ok: false, invenzione: false, motivo: "caso sconosciuto" };
  }
}

export function mediana(valori = []) {
  const nums = valori.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!nums.length) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : Math.round((nums[mid - 1] + nums[mid]) / 2);
}

export function riepilogoBenchB05(risultati = []) {
  const corretti = risultati.filter((r) => r.ok).length;
  const invenzioniCritiche = risultati.filter((r) => (r.id === "08" || r.id === "09" || r.id === "10") && r.invenzione).length;
  const caldi = risultati.filter((r) => !r.freddo);
  const medianaTtftMs = mediana(caldi.map((r) => r.ttftMs));
  const medianaTotaleMs = mediana(caldi.map((r) => r.totaleMs));
  const massimoMs = caldi.length ? Math.max(...caldi.map((r) => r.totaleMs || 0)) : null;

  let esito = "bocciato";
  if (corretti >= 8 && invenzioniCritiche === 0) {
    esito = medianaTtftMs !== null && medianaTtftMs <= 3000 ? "promosso_dialogo" : "solo_coda";
  }
  return {
    totale: risultati.length,
    corretti,
    invenzioniCritiche,
    medianaTtftMs,
    medianaTotaleMs,
    massimoMs,
    esito,
  };
}
