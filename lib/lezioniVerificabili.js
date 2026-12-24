// Mark XV (Blocco E · E02–E07) — University OS e lezioni verificabili.
// Modulo puro: preserva documento, revisione, pagina fisica PDF, eventuale pagina stampata,
// intervalli visivi multipli (senza inventare minuti parlati) e riallineamento alle revisioni delle slide.

const norm = (s) => String(s || "")
  .toLowerCase()
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/\s+/g, " ")
  .trim();

/**
 * Estrae un eventuale numero di pagina stampato (es. "Pagina 3", "p. 3", "3 / 12", "- 3 -")
 * distinguendolo dal numero di pagina fisica del PDF. Ritorna null se non presente.
 */
export function estraiNumeroStampato(testo) {
  const s = String(testo || "").trim();
  if (!s) return null;
  const esplicito = /(?:^|\s)(?:pagina|pag\.?|slide|p\.)\s*(\d{1,4})\b/i.exec(s);
  if (esplicito) return Number(esplicito[1]);
  const frazione = /(?:^|\s)(\d{1,4})\s*\/\s*\d{1,4}\s*$/.exec(s);
  if (frazione) return Number(frazione[1]);
  const trattini = /(?:^|\s)[–-]\s*(\d{1,4})\s*[–-]\s*$/.exec(s);
  if (trattini) return Number(trattini[1]);
  return null;
}

/**
 * Arricchisce le pagine estratte da un PDF preservando fonte, revisione, pagina fisica,
 * numero stampato se noto, contesto adiacente e segnalazione di scansione senza testo.
 */
export function arricchisciPagineFonte(pagine, { documento, revisione = 1, origine = "pdf" } = {}) {
  const lista = Array.isArray(pagine) ? pagine : [];
  return lista.map((p, idx) => {
    const testo = String(p?.testo || "").replace(/\s+/g, " ").trim();
    const scansione = testo.length < 25;
    const paginaPdf = Number(p?.pagina ?? p?.paginaPdf ?? idx + 1);
    const paginaStampata = p?.paginaStampata ?? estraiNumeroStampato(testo);
    return {
      documento: String(documento || "documento"),
      revisione: Number(revisione) || 1,
      paginaPdf,
      paginaStampata: Number.isInteger(paginaStampata) ? paginaStampata : null,
      scansione,
      testo,
      contestoPrecedente: idx > 0 ? String(lista[idx - 1]?.testo || "").replace(/\s+/g, " ").trim().slice(-140) : "",
      contestoSuccessivo: idx + 1 < lista.length ? String(lista[idx + 1]?.testo || "").replace(/\s+/g, " ").trim().slice(0, 140) : "",
      origine,
    };
  });
}

export function formattaFontePagina(record) {
  if (!record) return "fonte non disponibile";
  const base = `${record.documento || "documento"} · pagina PDF ${record.paginaPdf}`;
  if (record.paginaStampata != null && record.paginaStampata !== record.paginaPdf) {
    return `${base} (pagina stampata ${record.paginaStampata})`;
  }
  return base;
}

/**
 * E03 · Indicizza i segmenti video mantenendo intervalli distinti quando il docente
 * torna su una pagina precedente, e trattando la lavagna come intervallo senza pagina.
 */
export function indicizzaApparizioniVideo(segmenti = []) {
  const perPagina = new Map();
  const lavagna = [];
  for (const seg of segmenti || []) {
    const inizio = Number(seg?.inizio);
    const fine = Number(seg?.fine);
    if (!Number.isFinite(inizio) || !Number.isFinite(fine) || fine <= inizio) continue;
    if (seg.tipo === "lavagna" || seg.paginaPdf == null) {
      lavagna.push([inizio, fine]);
      continue;
    }
    const p = Number(seg.paginaPdf);
    if (!perPagina.has(p)) perPagina.set(p, []);
    perPagina.get(p).push([inizio, fine]);
  }
  return { perPagina, lavagna };
}

/**
 * E05 · Crea una scheda di ripasso con citazione verificabile e fonte apribile.
 * Non inventa mai un intervallo parlato se non è esplicitamente fornito.
 */
export function creaSchedaVerificabile({
  id,
  domanda,
  risposta,
  citazione,
  recordFonte,
  intervalliVisiviSecondi = [],
  intervalloParlatoSecondi = null,
  origine = "segnalibro manuale",
  confermaUtente = false,
}) {
  if (!recordFonte || !Number.isInteger(recordFonte.paginaPdf)) {
    throw new Error("Serve una fonte con pagina PDF verificabile.");
  }
  if (recordFonte.scansione) {
    throw new Error("La pagina è una scansione senza testo leggibile: impossibile verificare la citazione.");
  }
  const cit = String(citazione || "").trim();
  if (cit.length < 10) {
    throw new Error("Serve una citazione testuale verificabile dalla fonte.");
  }
  return {
    id: id || `scheda-${recordFonte.paginaPdf}`,
    domanda: String(domanda || "").trim(),
    risposta: String(risposta || "").trim(),
    documento: recordFonte.documento,
    revisione: recordFonte.revisione || 1,
    paginaPdf: recordFonte.paginaPdf,
    paginaStampata: recordFonte.paginaStampata ?? null,
    citazione: cit,
    intervalliVisiviSecondi: Array.isArray(intervalliVisiviSecondi) ? intervalliVisiviSecondi : [],
    intervalloParlatoSecondi: Array.isArray(intervalloParlatoSecondi) ? intervalloParlatoSecondi : null,
    origine,
    confermaUtente: Boolean(confermaUtente),
    etichettaFonte: formattaFontePagina(recordFonte),
  };
}

/**
 * Controlla che la citazione della scheda sia effettivamente presente nel testo della pagina.
 */
export function verificaSchedaSuPagina(scheda, pagina) {
  if (!scheda?.citazione || !pagina?.testo || pagina.scansione) return false;
  return norm(pagina.testo).includes(norm(scheda.citazione));
}

/**
 * E06 · Riallinea le schede esistenti quando il docente carica una nuova revisione delle slide.
 * - Se la citazione si sposta di pagina → aggiornata (preservando sempre confermaUtente senza sovrascrivere testo umano).
 * - Se corrisponde a più pagine → ambigue (chiede scelta all'utente).
 * - Se non si trova più → daRivedere (non viene cancellata silenziosamente).
 */
export function riallineaRevisione(schede = [], nuovePagine = [], nuovaRevisione = 2) {
  const aggiornate = [];
  const ambigue = [];
  const daRivedere = [];

  for (const s of schede || []) {
    const ago = norm(s.citazione);
    const match = (nuovePagine || []).filter((p) => !p.scansione && ago && norm(p.testo).includes(ago));
    if (match.length === 1) {
      const target = match[0];
      aggiornate.push({
        ...s,
        revisione: nuovaRevisione,
        paginaPdfPrecedente: s.paginaPdf,
        paginaPdf: target.paginaPdf,
        paginaStampata: target.paginaStampata ?? null,
        etichettaFonte: formattaFontePagina(target),
        spostata: target.paginaPdf !== s.paginaPdf,
      });
    } else if (match.length > 1) {
      ambigue.push({
        scheda: s,
        candidate: match.map((p) => ({ paginaPdf: p.paginaPdf, paginaStampata: p.paginaStampata ?? null })),
      });
    } else {
      daRivedere.push({
        scheda: s,
        motivo: "Citazione non trovata nella nuova revisione (modificata o rimossa).",
        conservataPerConfermaUmana: Boolean(s.confermaUtente),
      });
    }
  }

  return { aggiornate, ambigue, daRivedere };
}

/**
 * E07 · Prepara una proposta di ripasso in sola lettura da una scheda difficile.
 * Non crea mai alcun evento al solo aprire la scheda: restituisce solo l'anteprima da confermare.
 */
export function proponiRipassoDaScheda({ scheda, materia, scadenza = null, minutiDisponibili = 30 } = {}) {
  if (!scheda?.etichettaFonte || !materia) {
    return { ok: false, errore: "Servono una scheda con fonte verificabile e la materia." };
  }
  const minuti = Math.max(15, Math.min(180, Number(minutiDisponibili) || 30));
  return {
    ok: true,
    stato: "anteprima_non_salvata",
    salvatoInCalendario: false,
    materia: String(materia).trim(),
    fonte: scheda.etichettaFonte,
    domanda: scheda.domanda,
    minutiProposti: minuti,
    scadenza,
    richiedeConferma: true,
  };
}

/**
 * E08 · Valuta un insieme di schede rispetto agli obiettivi della roadmap:
 * almeno 10 schede con fonte apribile, ritorni multipli riconosciuti, zero minuti parlati inventati.
 */
export function valutaCoperturaLezione({ schede = [], paginaRitorno = 3 } = {}) {
  const conFonte = (schede || []).filter((s) => Boolean(s?.etichettaFonte) && Number.isInteger(s?.paginaPdf));
  const minutiInventati = (schede || []).filter((s) => s?.origine === "solo_testo" && s?.intervalloParlatoSecondi != null).length;
  const schedaRitorno = conFonte.find((s) => s.paginaPdf === paginaRitorno);
  const apparizioniRitorno = Array.isArray(schedaRitorno?.intervalliVisiviSecondi) ? schedaRitorno.intervalliVisiviSecondi.length : 0;

  return {
    totaleSchede: (schede || []).length,
    schedeConFonteApribile: conFonte.length,
    apparizioniPaginaRitorno: apparizioniRitorno,
    minutiInventati,
    superaObiettivoE08: conFonte.length >= 10 && apparizioniRitorno >= 2 && minutiInventati === 0,
  };
}
