// "Rimanda furbo" (dic 2026, idea 26 approvata dall'utente): quando rimandi un task, Jarvis propone il giorno meno pieno dei
// prossimi sette. I task non hanno una data (solo le fasce Oggi / Questa settimana / Più avanti / Pensieri), quindi il giorno
// scelto si scrive come ETICHETTA del task, "giorno:AAAA-MM-GG": niente colonne nuove nel database (niente migrazioni da
// lanciare a mano su tre database). Quel giorno il task torna da solo in "Oggi"; se passa e il task è ancora aperto, è "in
// ritardo" (fasciaEffettiva, usata dove si leggono i task: lib/storeParts/mirate.js e il riepilogo del mattino).
// Pura: oggi arriva da fuori. Provata in tests/rimanda.test.mjs.

import { isoDaRoma } from "./importaPiano.js";

export const PREFISSO = "giorno:";
const GIORNO = /^\d{4}-\d{2}-\d{2}$/;

const piuGiorni = (key, n) => new Date(Date.parse(`${key}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const giornoRoma = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(iso));

/** Il giorno a cui il task è stato rimandato, o null. */
export function giornoDi(task) {
  const tag = (task?.tags || []).find((t) => typeof t === "string" && t.startsWith(PREFISSO));
  const g = tag ? tag.slice(PREFISSO.length) : null;
  return g && GIORNO.test(g) ? g : null;
}

/** Le etichette con il nuovo giorno al posto di quello vecchio (null = togli il giorno). */
export function conGiorno(tags, giorno) {
  const resto = (tags || []).filter((t) => !(typeof t === "string" && t.startsWith(PREFISSO)));
  return giorno ? [...resto, `${PREFISSO}${giorno}`] : resto;
}

/** Le etichette da mostrare sulla carta: senza quella del giorno (ha un bollino suo). */
// nascoste anche quelle dei patti (lib/patti.js, "patto:15:Marco"): si vedono nel pannello del task, non come etichetta grezza
export const etichetteVisibili = (tags) => (tags || []).filter((t) => !(typeof t === "string" && (t.startsWith(PREFISSO) || t.startsWith("patto:"))));

/** La fascia vera di un task oggi: il giorno a cui era rimandato è arrivato → "oggi"; è passato e il task è aperto → "in-ritardo". */
export function fasciaEffettiva(task, oggi) {
  if (!task || task.completedAt) return task?.fascia;
  const g = giornoDi(task);
  if (!g || task.fascia === "idea") return task.fascia;
  if (g === oggi) return "oggi";
  if (g < oggi) return "in-ritardo";
  return task.fascia === "oggi" || task.fascia === "in-ritardo" ? (g <= piuGiorni(oggi, 6) ? "questa-settimana" : "più-avanti") : task.fascia;
}

/**
 * Le etichette dopo che un task è stato spostato A MANO in un'altra fascia: se il giorno a cui era rimandato lo riporterebbe
 * indietro (fasciaEffettiva vince sulla fascia salvata) il giorno si toglie. Altrimenti restano le stesse (stesso elenco).
 */
export function tagsDopoSpostamento(task, fascia, oggi) {
  return fasciaEffettiva({ ...task, fascia }, oggi) === fascia ? task.tags : conGiorno(task.tags, null);
}

/** La fascia da salvare quando si rimanda a `giorno`. */
export const fasciaPer = (giorno, oggi) => (giorno <= piuGiorni(oggi, 6) ? "questa-settimana" : "più-avanti");

/**
 * I prossimi `n` giorni (da domani) con quanto sono pieni: ore di impegni (gli eventi di tutto il giorno non contano: un
 * compleanno non riempie la giornata) e task già rimandati lì. `meno`: il giorno più libero (a parità, il primo).
 */
export function giorniProposti({ eventi = [], tasks = [], oggi, n = 7 }) {
  const giorni = Array.from({ length: n }, (_, i) => piuGiorni(oggi, i + 1));
  // Solo le ore che cadono DENTRO quel giorno: un evento di più giorni (un Gran Premio, un viaggio) contava per intero nel giorno in
  // cui inizia ("lunedì: 33,5 h", trovato nell'ambiente di prova). Un evento lungo quasi un giorno intero vale come "tutto il giorno".
  const conOrario = eventi.filter((e) => e?.start && !e.allDay && (Date.parse(e.end || e.start) - Date.parse(e.start)) < 20 * 3600000);
  const righe = giorni.map((data) => {
    const inizio = Date.parse(isoDaRoma(data, "00:00"));
    const fine = Date.parse(isoDaRoma(piuGiorni(data, 1), "00:00"));   // la mezzanotte dopo: nei giorni del cambio d'ora sono 23 o 25 ore
    const fineDi = (e) => (e.end ? Date.parse(e.end) : Date.parse(e.start) + 3600000);   // senza fine: un'ora, come altrove (5 dic 2026)
    const dentro = (e) => Math.max(0, Math.min(fineDi(e), fine) - Math.max(Date.parse(e.start), inizio));
    const delGiorno = conOrario.filter((e) => giornoRoma(e.start) === data || dentro(e) > 0);
    const ore = delGiorno.reduce((s, e) => s + dentro(e) / 3600000, 0);
    const task = tasks.filter((t) => !t.completedAt && giornoDi(t) === data).length;
    return { data, impegni: delGiorno.length, ore: Math.round(ore * 10) / 10, task, carico: ore + task * 0.5 };
  });
  const min = Math.min(...righe.map((r) => r.carico));
  const scelto = righe.find((r) => r.carico === min)?.data;
  return righe.map((r) => ({ ...r, meno: r.data === scelto }));
}
