// Cosa vede l'AI dei tuoi dati (7 dic 2026). Tre errori trovati leggendo il codice: lo strumento "memoria" dava le note più VECCHIE
// (la lista arriva dalla più recente e se ne prendeva la coda), la barra delle domande passava gli orari degli impegni in UTC (un'ora
// o due indietro) e il tetto ai task completati poteva tagliare proprio gli ultimi. Pure: provate in tests/vistaModello.test.mjs.
import { formatLocal, getDateKey } from "./date.js";

const piatto = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Le note dalla più recente (come arrivano da readMemory). Con "cerca" restano quelle che contengono tutte le parole, in qualsiasi ordine. */
export function noteTrovate(note, { cerca, limite } = {}) {
  const parole = piatto(cerca).split(/[^a-z0-9]+/).filter(Boolean);
  const trovate = parole.length ? note.filter((m) => { const t = piatto(m.text); return parole.every((p) => t.includes(p)); }) : note;
  const quante = Math.max(1, Math.min(Math.floor(Number(limite)) || 30, 100));
  return trovate.slice(0, quante);
}

/** Gli impegni dal giorno "oggi" (di Roma) in poi, in ordine, con gli orari già nel fuso dell'utente. */
export function appuntamentiDaOggi(appuntamenti, oggi) {
  return (appuntamenti || [])
    .filter((a) => a?.start && !Number.isNaN(Date.parse(a.start)) && getDateKey(new Date(a.start)) >= oggi)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .map((a) => ({ titolo: a.title, inizio: formatLocal(a.start), fine: a.end ? formatLocal(a.end) : null, giorno: getDateKey(new Date(a.start)) }));
}

// Quello che nella domanda "di riserva" (senza strumenti) non serve mai, e quello che serve solo se la domanda lo tocca.
const MAI = ["phone", "email", "googleConnectedEmail", "expenseRules", "automationRules"];
const SE_SERVE = [["dietPlan", /diet|mang|pranz|cena|colazion|pasto|cibo/i], ["shoppingList", /spesa|lista|compr/i], ["savedRecipes", /ricett|cucin|mang/i]];

/** Il profilo ridotto a quello che può servire per rispondere a "domanda". */
export function profiloPerDomanda(profilo, domanda) {
  const p = { ...(profilo || {}) };
  for (const k of MAI) delete p[k];
  for (const [k, serve] of SE_SERVE) if (!serve.test(domanda || "")) delete p[k];
  if (p.university) {
    const { schedule, scheduleFrom, scheduleTo, exams, studyPlan } = p.university;
    p.university = Object.fromEntries(Object.entries({ schedule, scheduleFrom, scheduleTo, exams, studyPlan: /studi|esame|ripass|piano/i.test(domanda || "") ? studyPlan : undefined }).filter(([, v]) => v !== undefined));
  }
  return p;
}

/** I task chiusi da "dalISO" in poi, dal più recente, al massimo "quanti". */
export function completatiDal(tasks, dalISO, quanti = 100) {
  const da = Date.parse(dalISO);
  return (tasks || [])
    .filter((t) => t.completedAt && Date.parse(t.completedAt) >= da)
    .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
    .slice(0, quanti);
}
