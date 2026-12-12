// Due scelte della cattura (lib/capture.js), qui per poterle provare senza modello né database.
import { getDateKey } from "./date.js";

// Quali appuntamenti toglierebbe "cancella il dentista (di domani)": prima i prossimi in ordine di tempo, poi i passati
// dal più recente. Prima si prendeva il più VECCHIO: con un dentista di ottobre e uno di dicembre spariva quello di ottobre.
export function appuntamentiDaTogliere(appuntamenti, { giorno = null, paroleChiave = null } = {}, adesso = new Date()) {
  const parole = String(paroleChiave || "").toLowerCase().split(/[^a-zàèéìòù0-9]+/i).filter(Boolean);
  const utili = parole.filter((p) => p.length > 3); // "il", "di", "del" starebbero in qualunque titolo
  const cercate = utili.length ? utili : parole;
  const trovati = (appuntamenti || []).filter((a) => {
    if (giorno && getDateKey(new Date(a.start)) !== giorno) return false;
    if (cercate.length && !cercate.some((p) => String(a.title || "").toLowerCase().includes(p))) return false;
    return true;
  });
  const limite = adesso.getTime() - 3 * 3600 * 1000; // quello di un'ora fa conta ancora come "il prossimo"
  const t = (a) => new Date(a.start).getTime();
  const futuri = trovati.filter((a) => t(a) >= limite).sort((a, b) => t(a) - t(b));
  const passati = trovati.filter((a) => t(a) < limite).sort((a, b) => t(b) - t(a));
  return [...futuri, ...passati];
}

// Dove si può davvero scrivere: un debito senza persona/importo/verso e un appuntamento senza data non creavano
// NIENTE, ma la conferma diceva "salvato". Diventano un task, che si vede.
export function destinazioneSicura({ destinazione, persona, importo, tipoMovimento, dataOra }) {
  if (destinazione === "calendario" && !dataOra) return "task";
  if (destinazione === "debiti" && !(persona && importo != null && tipoMovimento)) return "task";
  return destinazione;
}
