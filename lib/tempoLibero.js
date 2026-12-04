// "Quando sono libero?" (dic 2026, dal giro di idee simili a Instinct: un assistente che sa trovarti il tempo). I modelli sbagliano
// spesso a fare i conti con gli orari: qui il conto è fatto in codice, puro e provato (tests/tempoLibero.test.mjs), e l'agente
// riceve già i buchi liberi giorno per giorno. Lo usa lo strumento "tempo_libero" (lib/agentTools.js). Nessuna AI, nessuna rete.
import { isoDaRoma } from "./importaPiano.js";

const piuGiorni = (key, n) => new Date(Date.parse(`${key}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const oraRoma = (ms) => new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(ms));
const GIORNO = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", weekday: "long", day: "numeric", month: "long" });

// Eventi "da guardare", non impegni: le sessioni di F1 e MotoGP e gli eventi di un calendario sportivo in abbonamento. Non tolgono
// tempo libero (trovato nella prova dal vivo: le prove di F1 "occupavano" il sabato); l'agente li vede a parte. Le partite NON
// sono escluse per titolo: allo stadio per la Inter, o a calcetto, ci vai davvero.
const CALENDARIO_SPORT = /\b(f1|formula ?1|motogp|sport|calcio|serie a|champions)\b/i;
const SESSIONE_MOTORI = /^(f1|motogp)\b|gran premio|grand prix|\b(fp[123]|prove libere|qualifiche|sprint)\b/i;
export const daGuardare = (e) => CALENDARIO_SPORT.test(e?.calendar || "") || SESSIONE_MOTORI.test(e?.title || "");

/**
 * I buchi liberi fra `dalle` e `alle` (ora di Roma) per `giorni` giorni a partire da `da`, lunghi almeno `minimoMin` minuti.
 * `eventi`: [{ start, end?, allDay? }] (ISO). Gli eventi di tutto il giorno non occupano (un compleanno non riempie la giornata);
 * senza fine un evento dura un'ora. `adesso` (ms): nel giorno di oggi il tempo già passato non è libero.
 * Torna [{ data, giorno, liberi: [{ dalle, alle, minuti }], minutiLiberi }].
 */
export function buchiLiberi({ eventi = [], da, giorni = 7, dalle = "08:00", alle = "22:00", minimoMin = 60, adesso = null }) {
  const occupati = eventi
    .filter((e) => e?.start && !e.allDay)
    .map((e) => { const s = Date.parse(e.start); const f = e.end ? Date.parse(e.end) : s + 3600000; return [s, Math.max(s, f)]; })
    .filter(([s, f]) => Number.isFinite(s) && Number.isFinite(f) && f - s < 20 * 3600000)   // un evento di quasi un giorno vale "tutto il giorno"
    .sort((a, b) => a[0] - b[0]);
  const out = [];
  for (let i = 0; i < Math.max(1, Math.min(31, giorni)); i++) {
    const data = piuGiorni(da, i);
    let inizio = Date.parse(isoDaRoma(data, dalle));
    const fine = Date.parse(isoDaRoma(data, alle));
    if (adesso != null) inizio = Math.max(inizio, Math.ceil(adesso / 900000) * 900000);   // da adesso, al quarto d'ora
    const liberi = [];
    let cursore = inizio;
    for (const [s, f] of occupati) {
      if (f <= cursore || s >= fine) continue;
      if (s - cursore >= minimoMin * 60000) liberi.push([cursore, s]);
      cursore = Math.max(cursore, f);
      if (cursore >= fine) break;
    }
    if (fine - cursore >= minimoMin * 60000) liberi.push([cursore, fine]);
    const righe = liberi.map(([s, f]) => ({ dalle: oraRoma(s), alle: oraRoma(f), minuti: Math.round((f - s) / 60000) }));
    out.push({ data, giorno: GIORNO.format(new Date(`${data}T12:00:00Z`)), liberi: righe, minutiLiberi: righe.reduce((t, r) => t + r.minuti, 0) });
  }
  return out;
}
