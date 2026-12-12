// Le missioni: un Piano confermato (vedi lib/piano.js) non sparisce nei task sparsi, ma resta
// come una MISSIONE: un obiettivo con i suoi passi (task veri) e un avanzamento che si calcola
// guardando quali task sono stati completati. Si salvano in profile.university.missioni (lo
// stesso jsonb dell'Università: nessuna migrazione). Qui solo la parte pura.
import { getDateKey } from "./date.js";

export const MAX_MISSIONI = 20;

export function nuovaMissione({ titolo, passi, now = new Date(), id = null }) {
  const lista = (passi || []).filter((p) => p && typeof p.frase === "string" && p.frase.trim()).map((p) => ({ frase: p.frase.trim().slice(0, 200), taskId: typeof p.taskId === "string" ? p.taskId : null }));
  const t = typeof titolo === "string" ? titolo.trim().slice(0, 80) : "";
  if (!t || lista.length === 0) return null;
  return { id: id || `m-${now.getTime().toString(36)}`, titolo: t, creata: getDateKey(now), passi: lista };
}

export function aggiungiMissione(lista, missione) {
  const base = Array.isArray(lista) ? lista : [];
  return missione ? [missione, ...base].slice(0, MAX_MISSIONI) : base;
}

export function togliMissione(lista, id) {
  return (Array.isArray(lista) ? lista : []).filter((m) => m?.id !== id);
}

// `tasks`: i task veri (con id e completedAt). Un passo il cui task non c'è più (cancellato) non conta.
export function progresso(missione, tasks = []) {
  const perId = new Map((tasks || []).map((t) => [t.id, t]));
  const passi = missione.passi.map((p) => {
    const t = p.taskId ? perId.get(p.taskId) : null;
    // un passo che non è diventato un task (es. è finito in calendario) non si può spuntare: non fa parte dell'avanzamento
    const stato = !p.taskId ? "sparito" : !t ? "sparito" : t.completedAt ? "fatto" : "aperto";
    return { frase: p.frase, stato };
  });
  const validi = passi.filter((p) => p.stato !== "sparito");
  const fatti = validi.filter((p) => p.stato === "fatto").length;
  const prossimo = passi.find((p) => p.stato === "aperto") || null;
  return { id: missione.id, titolo: missione.titolo, creata: missione.creata, totale: validi.length, fatti, percentuale: validi.length ? Math.round((fatti / validi.length) * 100) : 0, finita: validi.length > 0 && fatti === validi.length, prossimo: prossimo?.frase || null, passi };
}

// Una riga per ogni missione, per l'agente e per la lettura a voce: "Sessione d'esami: 3 passi su 7 (43%); adesso: …"
export function riassunto(p) {
  return `${p.titolo}: ${p.fatti} ${p.fatti === 1 ? "passo" : "passi"} su ${p.totale} (${p.percentuale}%)${p.finita ? " — finita" : p.prossimo ? `; adesso: ${p.prossimo}` : ""}`;
}
