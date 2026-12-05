// Dai gruppi muscolari di Lyfta (lib/lyfta.js, GRUPPI) alle parti del corpo da colorare nella mappa (components/MappaMuscoli.js,
// 5 dic 2026: "fai il corpo umano con i muscoli che si colorano come su Lyfta"). Pura: provata in tests/mappaMuscoli.test.mjs.
// Un gruppo largo si spalma su più parti (Schiena → trapezi, dorsali, lombari): ogni parte prende tutte le serie del gruppo,
// perché un esercizio "di schiena" le lavora insieme. Cardio e Corpo intero non hanno una parte: si contano a parte.

export const PARTI = ["collo", "trapezi", "spalle", "petto", "bicipiti", "tricipiti", "avambracci", "addome", "dorsali", "lombari", "glutei", "quadricipiti", "femorali", "polpacci"];

const DA_GRUPPO = {
  petto: ["petto"],
  spalle: ["spalle"],
  schiena: ["trapezi", "dorsali", "lombari"],
  braccia: ["bicipiti", "tricipiti"],
  bicipiti: ["bicipiti"],
  tricipiti: ["tricipiti"],
  avambracci: ["avambracci"],
  addome: ["addome"],
  cosce: ["quadricipiti", "femorali"],
  quadricipiti: ["quadricipiti"],
  femorali: ["femorali"],
  anche: ["glutei"],
  glutei: ["glutei"],
  polpacci: ["polpacci"],
  collo: ["collo"],
  // i nomi già "da Jarvis" (lib/forza.js) passano così come sono
  dorsali: ["dorsali"],
};

// distribuzione: [{ gruppo: "Petto", serie: 14 }, ...] (lib/palestraVista.js, distribuzioneMuscoli)
// → { parti: { petto: 14, ... }, senzaParte: 3 (serie di Cardio / Corpo intero / gruppi sconosciuti), max }
export function partiDaGruppi(distribuzione = []) {
  const parti = {};
  let senzaParte = 0;
  for (const d of distribuzione || []) {
    const n = Number(d?.serie) || 0;
    if (n <= 0) continue;
    const dove = DA_GRUPPO[String(d.gruppo || "").trim().toLowerCase()];
    if (!dove) { senzaParte += n; continue; }
    for (const p of dove) parti[p] = (parti[p] || 0) + n;
  }
  const max = Math.max(0, ...Object.values(parti));
  return { parti, senzaParte, max };
}

// quattro gradini di colore: 0 = non allenata, poi 1-4 secondo la quota sul muscolo più allenato
export function gradino(serie, max) {
  if (!serie || !max) return 0;
  const f = serie / max;
  return f > 0.75 ? 4 : f > 0.5 ? 3 : f > 0.25 ? 2 : 1;
}
