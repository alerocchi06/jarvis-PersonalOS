// Il diario di un giorno — INVISIBILE: non c'è nessuna pagina né scheda, esiste solo se lo chiedi ("cosa facevo il 12 ottobre?").
// Gli agenti lo usano come strumento (sola lettura, vedi lib/agentTools.js "diario"): qui si mette in ordine quello che Jarvis
// già sapeva di quel giorno, senza inventare niente. Pura: i dati arrivano da fuori, già letti.
import { isHabitDone } from "./habits.js";
import { APP } from "./app.js";
import { testoOre } from "./formatoOre.js";

const eur = (v) => `€ ${Number(v).toLocaleString("it-IT", { maximumFractionDigits: 2 })}`;
const num = (v, d = 1) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });

// data: "YYYY-MM-DD"; log: il log giornaliero (meals, health, habits) o null; spese: [{ description, amount }] di quel giorno;
// tasks: [{ title }] chiusi quel giorno; abitudini: la definizione delle abitudini del profilo [{ id, name, type, goal... }].
export function compilaDiario({ data, log = null, spese = [], tasks = [], abitudini = [] } = {}) {
  const salute = log?.health || {};
  const sezioni = [];

  const pasti = log?.meals || [];
  if (pasti.length) {
    const kcal = pasti.reduce((s, m) => s + (m.calories || 0), 0);
    sezioni.push({ chiave: "pasti", titolo: "Pasti", righe: pasti.map((m) => `${m.name || m.description || "pasto"}${m.calories ? ` (${num(m.calories, 0)} kcal)` : ""}`), sintesi: `${pasti.length} ${pasti.length === 1 ? "pasto" : "pasti"}, circa ${num(kcal, 0)} kcal` });
  }

  spese = spese.filter((s) => s.kind !== "entrata");
  const conSomma = spese.filter((s) => s.amount != null);
  if (spese.length) {
    const tot = conSomma.reduce((s, x) => s + x.amount, 0);
    sezioni.push({ chiave: "spese", titolo: "Spese", righe: spese.map((s) => `${s.description}${s.amount != null ? `: ${eur(s.amount)}` : ""}`), sintesi: `${eur(tot)} in ${spese.length} ${spese.length === 1 ? "spesa" : "spese"}` });
  }

  if (tasks.length) sezioni.push({ chiave: "task", titolo: "Task chiusi", righe: tasks.map((t) => t.title), sintesi: `${tasks.length} ${tasks.length === 1 ? "task chiuso" : "task chiusi"}` });

  const fatte = abitudini.filter((h) => log?.habits && isHabitDone(h, log.habits[h.id]));
  if (abitudini.length && log?.habits) {
    sezioni.push({ chiave: "abitudini", titolo: "Abitudini", righe: fatte.map((h) => h.name || h.id), sintesi: `${fatte.length} su ${abitudini.length} fatte` });
  }

  const corpo = [];
  if (salute.weight) corpo.push(`peso ${num(salute.weight)} kg`);
  if (salute.steps) corpo.push(`${num(salute.steps, 0)} passi`);
  if (salute.sleepHours != null) corpo.push(`${testoOre(salute.sleepHours) || `${num(salute.sleepHours)} ore`} di sonno`);
  if (salute.restingHeartRate) corpo.push(`battito a riposo ${num(salute.restingHeartRate, 0)}`);
  if (salute.mood) corpo.push(`umore ${salute.mood} su 5`);
  const allenamenti = [
    ...(salute.workouts || []).map((w) => `${w.exercise} ${w.sets}×${w.reps}${w.weight ? ` a ${num(w.weight)} kg` : ""}`),
    ...(salute.watchWorkouts || []).map((w) => `${w.tipo} ${w.minuti} min`),
  ];
  if (corpo.length || allenamenti.length) sezioni.push({ chiave: "corpo", titolo: "Corpo", righe: [...corpo, ...(allenamenti.length ? [`allenamento: ${allenamenti.join(", ")}`] : [])], sintesi: corpo.concat(allenamenti.length ? ["ti sei allenato"] : []).join(", ") });

  const vuoto = sezioni.length === 0;
  const testo = vuoto
    ? `Per il ${data} ${APP.nome} non ha registrato niente (nessun pasto, spesa, task chiuso o dato di salute).`
    : `${data}: ${sezioni.map((s) => s.sintesi).join(" · ")}.`;
  return { data, vuoto, testo, sezioni };
}
