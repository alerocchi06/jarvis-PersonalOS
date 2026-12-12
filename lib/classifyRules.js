// Le regole di riserva della cattura: nessun modello, nessun database, solo
// testo in ingresso e un oggetto in uscita. Stanno in un file a parte (e
// non in classify.js) perché così si possono provare con i test, senza
// Anthropic né Supabase di mezzo.
import { getDateKey, istanteLocale } from "./date.js";

// "1.000" in italiano è mille, non uno: se dopo il punto ci sono esattamente
// tre cifre (e nessuna virgola decimale) è un separatore delle migliaia.
// "1.250,50" → 1250,5; "15,50" e "15.50" restano 15,5.
function parseAmount(raw) {
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(raw)) return Number(raw.replace(/\./g, "").replace(",", "."));
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(raw)) return Number(raw.replace(/,/g, ""));
  return Number(raw.replace(",", "."));
}

// Quale numero è l'importo (5 dic 2026, brainstorming: "eravamo in 2 e ho speso 30 euro" dava 2 €, "pizza per 4 persone 48€" dava 4).
// 1. il primo numero attaccato a una valuta ("30 euro", "48€", "€ 12");
// 2. se non c'è valuta (es. "luigi debito 160"), il primo numero che non sia un orario ("alle 9", "15:30") né una quantità
//    ("in 2", "per 4", "4 persone").
// Si usa nelle regole di riserva e quando l'utente sposta a mano una cattura in Soldi (lib/capture.js).
const NUMERO = /\d+(?:[.,]\d+)*/g;
export function extractAmount(text) {
  const t = String(text || "");
  const numeri = [...t.matchAll(NUMERO)].map((m) => ({ raw: m[0], i: m.index, fine: m.index + m[0].length }));
  if (!numeri.length) return null;
  const prima = (n) => t.slice(Math.max(0, n.i - 12), n.i).toLowerCase();
  const dopo = (n) => t.slice(n.fine, n.fine + 12).toLowerCase();
  const conValuta = numeri.find((n) => /€\s*$/.test(prima(n)) || /^\s*(€|euro\b|eur\b)/.test(dopo(n)));
  const scelto = conValuta || numeri.find((n) =>
    !/\b(alle|ore|dalle|verso le|in|per|siamo|eravamo)\s*$/.test(prima(n)) &&
    !/^[:.]\d{2}\b/.test(t.slice(n.fine, n.fine + 3)) && !/:\s*$/.test(prima(n)) &&
    !/^\s*(persone|person|pers\b|biglietti|volte|giorni|ore\b|minuti|anni|pezzi|caff)/.test(dopo(n)));
  if (!scelto) return null;
  const value = parseAmount(scelto.raw);
  return Number.isFinite(value) ? value : null;
}

const WEEKDAY_NAMES = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];

// Prova a risolvere un giorno relativo ("domani", "lunedì", ecc.) e un'ora
// ("alle 15", "alle 15:30") senza il modello — solo per il ripiego a
// regole. Restituisce null se non trova un giorno: senza modello non vale
// la pena indovinare, meglio finire come task.
export function resolveDataOra(text, now = new Date()) {
  const lower = text.toLowerCase();
  // il giorno e l'ora sono quelli italiani: il server è in UTC
  const [anno, mese, giorno] = getDateKey(now).split("-").map(Number);
  let dayOffset = null;

  if (/\bdopodomani\b/.test(lower)) dayOffset = 2;
  else if (/\bdomani\b/.test(lower)) dayOffset = 1;
  else if (/\boggi\b/.test(lower)) dayOffset = 0;
  else {
    const weekdayMatch = WEEKDAY_NAMES.findIndex((name) => lower.includes(name));
    if (weekdayMatch !== -1) {
      const currentDay = new Date(Date.UTC(anno, mese - 1, giorno)).getUTCDay();
      let diff = weekdayMatch - currentDay;
      if (diff <= 0) diff += 7;
      dayOffset = diff;
    }
  }

  if (dayOffset === null) return null;

  const timeMatch = lower.match(/\balle\s+(\d{1,2})([:.,](\d{2}))?/);
  const hour = timeMatch ? Number(timeMatch[1]) : 9;
  const minute = timeMatch && timeMatch[3] ? Number(timeMatch[3]) : 0;

  return istanteLocale(anno, mese, giorno + dayOffset, hour, minute).toISOString();
}

// Rete di sicurezza a regole (Parte 4): entra in funzione quando la chiave
// manca o l'API non risponde. La cattura non fallisce mai — al massimo
// smista peggio.
export function classifyWithRules(text) {
  const lower = text.toLowerCase();
  let destinazione = "task";
  let tipoMovimento = null;
  let dataOra = null;

  if (/\b(debito|debiti|credito|crediti|mi deve|gli devo|le devo|devo\s+\d)\b/.test(lower)) {
    destinazione = "debiti";
    tipoMovimento = /\b(devo|gli devo|le devo)\b/.test(lower) ? "debito" : "credito";
  } else if (/\b(euro|fattura|pagat|spes|conto|bonifico)\b|€/.test(lower)) {   // "€" fuori da \b: "48€" a fine frase non lo trovava
    destinazione = "finanze";
  } else if ((dataOra = resolveDataOra(text)) && /\b(appuntamento|riunione|visita|dentista|call|meeting|scadenza|lezione|lezioni|esame|esami|orale|scritto|appello|ricevimento)\b/.test(lower)) {   // le cose dell'università (brainstorming 5 dic)
    destinazione = "calendario";
  } else if (/\b(chiamare|richiamare|rispondere|scrivere a|contattare)\b/.test(lower)) {
    destinazione = "persone";
  } else if (/\b(mangiat|pranzo|cena|colazione|kcal|calorie)\b/.test(lower)) {
    destinazione = "nutrizione";
  } else if (/\b(peso|allenament|palestra|sonno|dormito|passi)\b/.test(lower)) {
    destinazione = "salute";
  } else if (/\b(obiettivo|entro (la|il|fine)|promess)\b/.test(lower)) {
    destinazione = "obiettivi";
  } else if (/\b(ricord[ao]|penso che|nota:|riflession)\b/.test(lower)) {
    destinazione = "memoria";
  } else {
    dataOra = null;
  }

  const richiedeDocumento =
    destinazione === "calendario" &&
    /\b(concerto|partita|spettacolo|cinema|teatro|mostra|volo|treno|traghetto)\b/.test(lower);
  const richiedePrenotazione =
    destinazione === "calendario" && /\b(ristorante|cena|pranzo|tavolo|trattoria|osteria|pizzeria)\b/.test(lower);
  // Il regex di riserva non prova a isolare il nome del locale dal resto
  // della frase (troppo rischioso senza un modello) — solo il numero di
  // persone, se scritto in cifre subito dopo "per" (es. "per 4").
  const personeMatch = richiedePrenotazione ? lower.match(/\bper (\d{1,2})\b/) : null;
  // Stesso principio per il volo: solo il pattern più comune "da X a Y",
  // non un tentativo di capire ogni possibile formulazione.
  const isVolo = destinazione === "calendario" && /\bvolo\b/.test(lower);
  const voloMatch = isVolo ? text.match(/\bda\s+([a-zàèéìòù\s]+?)\s+a\s+([a-zàèéìòù\s]+?)(?:\s+(?:il|venerd|sabato|domenica|luned|marted|mercoled|gioved|alle|domani|oggi)\b|$)/i) : null;
  // Stesso principio, per un viaggio di più giorni — solo "viaggio/vacanza/
  // gita a X", niente tentativo di leggere anche la data di fine qui.
  const isViaggio = destinazione === "calendario" && /\b(viaggio|vacanza|gita)\b/.test(lower);
  const viaggioMatch = isViaggio ? text.match(/\b(?:viaggio|vacanza|gita)\s+a\s+([a-zàèéìòù\s]+?)(?:\s+(?:il|dal|per|venerd|sabato|domenica|luned|marted|mercoled|gioved|domani|oggi)\b|$)/i) : null;

  return {
    destinazione,
    titolo: text.length > 80 ? text.slice(0, 77) + "…" : text,
    persona: null,
    urgenza: "oggi",
    importo: destinazione === "finanze" || destinazione === "debiti" ? extractAmount(text) : null,
    tipoMovimento,
    escludiPatrimonio: destinazione === "finanze" && /\bcarta (di |della |del )?(mamma|pap[aà]|condivisa)\b/.test(lower),
    dataOra: destinazione === "calendario" ? dataOra : null,
    richiedeDocumento,
    richiedePrenotazione,
    origineVolo: voloMatch ? voloMatch[1].trim() : null,
    destinazioneVolo: voloMatch ? voloMatch[2].trim() : null,
    viaggioDestinazione: viaggioMatch ? viaggioMatch[1].trim() : null,
    viaggioFine: null,
    locale: null,
    numeroPersone: personeMatch ? Number(personeMatch[1]) : null,
    sicurezza: "alta",
    alternativa: null,
    via: "regole",
  };
}

