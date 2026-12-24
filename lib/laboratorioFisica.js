// Mark XVI (Blocco F · F01–F03, F05) — Dalla formula al laboratorio:
// scheda del pendolo semplice, conversione e controllo dimensionale delle unità,
// distinzione tra valore calcolato e valore misurato con incertezza esplicita.
// Modulo puro: zero rete, zero dipendenze esterne.

export const GRAVITA_STANDARD = 9.81; // m/s²

export const SCHEDA_PENDOLO = Object.freeze({
  id: "pendolo-semplice",
  titolo: "Pendolo semplice (piccole oscillazioni)",
  formula: "T = 2π √(L / g)",
  ipotesi: [
    "Piccole oscillazioni (angolo iniziale < 15°).",
    "Filo inestensibile e di massa trascurabile.",
    "Assenza di attrito dell'aria.",
  ],
  grandezze: {
    L: { nome: "Lunghezza", unitaBase: "m" },
    g: { nome: "Accelerazione di gravità", unitaBase: "m/s²", default: GRAVITA_STANDARD },
    T: { nome: "Periodo", unitaBase: "s" },
  },
});

const FATTORI_LUNGHEZZA = Object.freeze({
  mm: 0.001,
  cm: 0.01,
  dm: 0.1,
  m: 1,
  km: 1000,
});

/**
 * F03 · Converte una lunghezza in metri con controllo dimensionale rigoroso.
 * Rifiuta valori negativi/zero, unità mancanti o incompatibili (es. secondi, kg).
 */
export function convertiLunghezzaInMetri(valore, unita) {
  const num = Number(valore);
  if (!Number.isFinite(num)) {
    return { ok: false, motivo: "valore_non_valido", errore: "Inserisci un numero valido per la lunghezza." };
  }
  if (num <= 0) {
    return { ok: false, motivo: "lunghezza_non_positiva", errore: "La lunghezza del pendolo deve essere maggiore di zero." };
  }
  const u = String(unita || "").trim().toLowerCase();
  if (!u) {
    return { ok: false, motivo: "unita_mancante", errore: "Manca l'unità di misura della lunghezza: specifica m, cm o mm." };
  }
  if (!Object.hasOwn(FATTORI_LUNGHEZZA, u)) {
    return {
      ok: false,
      motivo: "unita_incompatibile",
      errore: `Unità «${unita}» incompatibile con una lunghezza: usa mm, cm, dm, m o km.`,
    };
  }
  return {
    ok: true,
    metri: Number((num * FATTORI_LUNGHEZZA[u]).toPrecision(12)),
    unitaOriginale: u,
    valoreOriginale: num,
  };
}

/**
 * F02 · Calcola il periodo teorico T = 2π√(L/g) distinguendo esplicitamente il tipo "calcolato".
 */
export function calcolaPeriodoPendolo({ lunghezza, unita = "m", gravita = GRAVITA_STANDARD, fonte = null } = {}) {
  const conv = convertiLunghezzaInMetri(lunghezza, unita);
  if (!conv.ok) return conv;

  const g = Number(gravita);
  if (!Number.isFinite(g) || g <= 0) {
    return { ok: false, motivo: "gravita_non_valida", errore: "La gravità g deve essere un numero positivo in m/s²." };
  }

  const periodoSecondi = 2 * Math.PI * Math.sqrt(conv.metri / g);
  return {
    ok: true,
    tipo: "calcolato",
    lunghezzaMetri: conv.metri,
    gravita: g,
    periodoSecondi: Math.round(periodoSecondi * 1000) / 1000,
    unita: "s",
    formula: SCHEDA_PENDOLO.formula,
    ipotesi: SCHEDA_PENDOLO.ipotesi,
    fonte: fonte || null,
  };
}

/**
 * F05 · Ricava il periodo misurato da N oscillazioni complete in un video,
 * esponendo l'incertezza di marcatura senza forzare l'accordo con la previsione teorica.
 */
export function calcolaPeriodoDaOscillazioni({
  tempoSecondi,
  cicli,
  erroreMarcaturaSecondi = 0.05,
  periodoTeoricoSecondi = null,
} = {}) {
  const t = Number(tempoSecondi);
  const n = Number(cicli);
  const err = Number(erroreMarcaturaSecondi);
  if (!Number.isFinite(t) || t <= 0) {
    return { ok: false, errore: "Il tempo misurato deve essere positivo (in secondi)." };
  }
  if (!Number.isInteger(n) || n < 1) {
    return { ok: false, errore: "Serve un numero intero positivo di oscillazioni complete." };
  }
  if (!Number.isFinite(err) || err < 0) {
    return { ok: false, errore: "L'errore di marcatura deve essere maggiore o uguale a zero." };
  }
  const periodoMisurato = t / n;
  // Due marcature (inizio e fine) → errore massimo 2 * err diviso N cicli
  const incertezza = (2 * err) / n;
  const scarto = Number.isFinite(periodoTeoricoSecondi) ? Math.abs(periodoMisurato - periodoTeoricoSecondi) : null;
  return {
    ok: true,
    tipo: "misurato",
    cicli: n,
    periodoSecondi: Math.round(periodoMisurato * 1000) / 1000,
    incertezzaSecondi: Math.round(incertezza * 1000) / 1000,
    scartoDaTeoricoSecondi: scarto != null ? Math.round(scarto * 1000) / 1000 : null,
    compatibileConTeorico: scarto != null ? scarto <= incertezza : null,
  };
}

/**
 * F04 · Calibra un grafico da immagine usando due punti di riferimento per asse (X e Y).
 * Segnala assi logaritmici o tagliati (origine diversa da 0) ed espone l'incertezza di lettura in pixel.
 */
export function calibraGraficoDuePunti({
  asseX,
  asseY,
  puntiPixel = [],
  scalaX = "lineare",
  scalaY = "lineare",
  incertezzaPixel = 1,
} = {}) {
  const validaAsse = (a, nome) => {
    if (!a || !Number.isFinite(a.px1) || !Number.isFinite(a.px2) || !Number.isFinite(a.val1) || !Number.isFinite(a.val2)) {
      return `Riferimenti incompleti sull'asse ${nome}.`;
    }
    if (a.px1 === a.px2 || a.val1 === a.val2) {
      return `I due riferimenti sull'asse ${nome} devono essere distinti.`;
    }
    return null;
  };
  const errX = validaAsse(asseX, "X");
  if (errX) return { ok: false, errore: errX };
  const errY = validaAsse(asseY, "Y");
  if (errY) return { ok: false, errore: errY };

  const avvisi = [];
  if (scalaX === "log" || scalaY === "log") {
    avvisi.push("Scala logaritmica rilevata: conferma che i riferimenti siano espressi sui valori reali positivi.");
  }
  if (Math.min(asseX.val1, asseX.val2) > 0 || Math.min(asseY.val1, asseY.val2) > 0) {
    avvisi.push("Asse tagliato (non parte da zero): verifica l'origine prima di confrontare proporzioni visive.");
  }

  const mappa = (px, a, scala) => {
    const frazione = (px - a.px1) / (a.px2 - a.px1);
    if (scala === "log") {
      if (a.val1 <= 0 || a.val2 <= 0) throw new Error("Un asse logaritmico richiede valori positivi.");
      return Math.pow(10, Math.log10(a.val1) + frazione * (Math.log10(a.val2) - Math.log10(a.val1)));
    }
    return a.val1 + frazione * (a.val2 - a.val1);
  };

  try {
    const stepX = Math.abs((asseX.val2 - asseX.val1) / (asseX.px2 - asseX.px1)) * Math.max(0, incertezzaPixel);
    const stepY = Math.abs((asseY.val2 - asseY.val1) / (asseY.px2 - asseY.px1)) * Math.max(0, incertezzaPixel);
    const punti = (puntiPixel || []).map((p) => ({
      x: Number(mappa(p.px, asseX, scalaX).toPrecision(6)),
      y: Number(mappa(p.py, asseY, scalaY).toPrecision(6)),
      incertezzaX: Number(stepX.toPrecision(3)),
      incertezzaY: Number(stepY.toPrecision(3)),
    }));
    return { ok: true, scalaX, scalaY, avvisi, punti };
  } catch (e) {
    return { ok: false, errore: e.message };
  }
}

/**
 * F07 · Esporta e rilegge un resoconto di laboratorio completo (parametri, unità, ipotesi, risultati).
 */
export function esportaResocontoLaboratorio({ esperimenti = [], note = "", fonte = null } = {}) {
  return JSON.stringify({
    versione: 1,
    scheda: SCHEDA_PENDOLO.id,
    formula: SCHEDA_PENDOLO.formula,
    ipotesi: SCHEDA_PENDOLO.ipotesi,
    fonte: fonte || null,
    note: String(note || ""),
    esperimenti: (esperimenti || []).map((e) => ({ ...e })),
  }, null, 2);
}

export function importaResocontoLaboratorio(jsonText) {
  try {
    const data = JSON.parse(String(jsonText || ""));
    if (!data || data.versione !== 1 || !Array.isArray(data.esperimenti)) {
      return { ok: false, errore: "Resoconto di laboratorio non valido." };
    }
    return { ok: true, resoconto: data };
  } catch {
    return { ok: false, errore: "JSON del resoconto danneggiato." };
  }
}
