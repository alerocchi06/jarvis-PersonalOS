// I conti dietro i grafici della nuova struttura (5 dic 2026, tappa 3: Task, Cibo, Soldi). Puri, provati in tests/grafici.test.mjs.
// Niente modello, niente rete: solo i dati che le schermate hanno già.
import { getDateKey } from "./date.js";

const GIORNO = 86400000;
const INIZIALI = ["D", "L", "M", "M", "G", "V", "S"];

// gli ultimi n giorni fino a oggi compreso, come chiavi AAAA-MM-GG (dal più vecchio)
export function ultimiGiorni(oggi, n = 7) {
  const t = Date.parse(`${oggi}T12:00:00Z`);
  return Array.from({ length: n }, (_, i) => new Date(t - (n - 1 - i) * GIORNO).toISOString().slice(0, 10));
}

// l'iniziale del giorno della settimana (L, M, M, G, V, S, D)
export function iniziale(key) {
  return INIZIALI[new Date(`${key}T12:00:00Z`).getUTCDay()];
}

// un valore per giorno dalle righe di /api/health (o simili): null dove il giorno non c'è o il campo è vuoto
export function serieGiornaliera(righe, campo, oggi, n = 7) {
  const per = new Map((righe || []).map((r) => [r?.date, r]));
  return ultimiGiorni(oggi, n).map((k) => { const v = Number(per.get(k)?.[campo]); return Number.isFinite(v) && v > 0 ? v : null; });
}

// quanti task erano aperti alla fine di ogni giorno: creati entro quel giorno e non ancora chiusi quel giorno
export function apertiPerGiorno(tasks, oggi, n = 7, chiave = (iso) => getDateKey(new Date(iso))) {
  const tk = (tasks || []).filter((t) => t && t.createdAt).map((t) => ({ da: chiave(t.createdAt), chiuso: t.completedAt ? chiave(t.completedAt) : null }));
  return ultimiGiorni(oggi, n).map((k) => tk.filter((t) => t.da <= k && (!t.chiuso || t.chiuso > k)).length);
}

// le fette della ciambella: le `max` categorie più care e, se ne restano, una fetta "Altro" con la somma
export function fetteCiambella(categorie, max = 4) {
  const ok = (categorie || []).filter((c) => Number(c?.total) > 0).sort((a, b) => b.total - a.total);
  const fette = ok.slice(0, max).map((c) => ({ nome: c.category, valore: Math.round(c.total * 100) / 100 }));
  const resto = ok.slice(max).reduce((s, c) => s + c.total, 0);
  if (resto > 0) fette.push({ nome: "Altro", valore: Math.round(resto * 100) / 100 });
  return fette;
}
