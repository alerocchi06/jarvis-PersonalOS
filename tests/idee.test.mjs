import { test } from "node:test";
import assert from "node:assert/strict";
import { searchEverywhere, tokens } from "../lib/searchAll.js";
import { habitWeekdayPatterns } from "../lib/habitPatterns.js";
import { buildDayBriefing } from "../lib/briefing.js";

const state = {
  memory: [{ text: "La bolletta della luce scade a fine mese", createdAt: "2026-10-01T10:00:00Z" }, { text: "Idea: viaggio a Lisbona in primavera", createdAt: "2026-09-01T10:00:00Z" }],
  tasks: [{ title: "Pagare bollette", note: "conto corrente", createdAt: "2026-10-20T10:00:00Z" }, { title: "Chiamare Marco", createdAt: "2026-10-21T10:00:00Z", completedAt: "2026-10-22T10:00:00Z" }],
  captures: [{ testo: "ho speso 80 euro di bolletta gas", createdAt: "2026-10-15T10:00:00Z" }],
  people: [{ name: "Marco Rossi" }],
  expenses: [{ description: "Caffè", amount: 1.2, createdAt: "2026-11-05T08:00:00Z" }],
  appointments: [{ title: "Dentista", start: "2026-11-10T09:00:00Z" }],
};

test("la ricerca trova ovunque, senza accenti né maiuscole, anche i plurali", () => {
  const r = searchEverywhere(state, "bollette");
  assert.deepEqual(r.map((x) => x.tipo).sort(), ["cattura", "memoria", "task"]);
  assert.equal(searchEverywhere(state, "caffe")[0].tipo, "spesa");
  assert.equal(searchEverywhere(state, "LISBONA")[0].tipo, "memoria");
  assert.equal(searchEverywhere(state, "marco").length, 2);
  assert.ok(searchEverywhere(state, "marco").some((x) => x.tipo === "task completato"));
});

test("chi contiene tutte le parole viene prima, poi il più recente", () => {
  const r = searchEverywhere(state, "bolletta luce");
  assert.equal(r[0].tipo, "memoria");
  assert.equal(r[0].tutte_le_parole, true);
  assert.equal(r.at(-1).tutte_le_parole, false);
});

test("ricerche vuote o senza risultati non scoppiano", () => {
  assert.deepEqual(searchEverywhere(state, ""), []);
  assert.deepEqual(searchEverywhere(state, "il la di"), []);
  assert.deepEqual(searchEverywhere(state, "xyzzy"), []);
  assert.deepEqual(searchEverywhere({}, "bolletta"), []);
  assert.deepEqual(tokens("Dov'è la Bolletta?"), ["dov", "bolletta"]);
});

test("il coach delle abitudini trova il giorno in cui salti di più", () => {
  const habits = [{ id: "palestra", name: "Palestra", type: "check" }, { id: "acqua", name: "Acqua", type: "counter", goal: 8 }];
  const logs = {};
  // 6 settimane: palestra fatta lun-ven tranne il giovedì mai; acqua sempre 8 il lunedì, mai gli altri giorni
  for (let d = 0; d < 42; d++) {
    const date = new Date(Date.UTC(2026, 8, 1 + d, 12));
    const key = date.toISOString().slice(0, 10);
    const wd = date.getUTCDay();
    logs[key] = { habits: { palestra: wd >= 1 && wd <= 5 && wd !== 4, acqua: wd === 1 ? 8 : 2 } };
  }
  const [pal, acq] = habitWeekdayPatterns(habits, logs);
  assert.equal(pal.giorno_peggiore === "giovedì" || pal.giorno_peggiore === "sabato" || pal.giorno_peggiore === "domenica", true);
  assert.equal(pal.per_giorno.find((x) => x.giorno === "giovedì").percentuale, 0);
  assert.equal(pal.per_giorno.find((x) => x.giorno === "lunedì").percentuale, 100);
  assert.equal(acq.giorno_migliore, "lunedì");
  assert.equal(acq.percentuale_totale, Math.round((6 / 42) * 100));
  assert.equal(pal.giorni_osservati, 42);
});

test("coach: pochi dati o nessun dato non inventano un giorno peggiore", () => {
  const [a] = habitWeekdayPatterns([{ id: "x", name: "X", type: "check" }], { "2026-11-02": { habits: { x: true } } });
  assert.equal(a.giorno_peggiore, null);
  const [b] = habitWeekdayPatterns([{ id: "x", name: "X", type: "check" }], {});
  assert.equal(b.percentuale_totale, null);
  assert.deepEqual(habitWeekdayPatterns([], { a: 1 }), []);
});

test("il briefing legge impegni, task e giornata, in italiano", () => {
  const now = new Date("2026-11-06T08:30:00Z"); // 09:30 a Roma
  const text = buildDayBriefing({
    now, name: "Mario",
    events: [{ title: "Dentista", start: "2026-11-06T14:00:00Z" }, { title: "Pranzo", start: "2026-11-07T11:00:00Z" }],
    tasks: [{ title: "Pagare la bolletta", fascia: "oggi" }, { title: "Scrivere a Anna", fascia: "in-ritardo" }, { title: "Altro", fascia: "settimana" }],
    summary: { habitsDone: 2, habitsTotal: 5, kcal: 800, spent: 12.5 },
  });
  assert.match(text, /^Buongiorno Mario\. Oggi è venerdì 6 novembre\./);
  assert.match(text, /Hai un impegno: Dentista alle 15:00\./);
  assert.match(text, /Hai 2 task da fare, uno è in ritardo: Pagare la bolletta; Scrivere a Anna\./);
  assert.match(text, /Finora oggi: 2 abitudini su 5, 800 calorie, 12,5 euro spesi\./);
});

test("briefing: giornata vuota e modalità silenziosa", () => {
  const now = new Date("2026-11-06T20:00:00Z");
  const t = buildDayBriefing({ now, events: [], tasks: [], summary: { habitsDone: 1, habitsTotal: 3, kcal: 500, spent: 9 }, hidePrivate: true });
  assert.match(t, /^Buonasera\./);
  assert.match(t, /Non hai impegni in calendario per oggi\./);
  assert.match(t, /Nessun task per oggi\./);
  assert.ok(!/calorie|euro|abitudini/.test(t), "la modalità silenziosa deve tacere soldi e salute");
});

test("la ricerca non trova una parola dentro un'altra (inter ≠ colazione)", () => {
  const st = { memory: [{ text: "Ho mangiato una mela a colazione", createdAt: "2026-11-01T00:00:00Z" }, { text: "Test di cancellazione", createdAt: "2026-11-02T00:00:00Z" }, { text: "La Inter gioca domenica", createdAt: "2026-11-03T00:00:00Z" }] };
  const r = searchEverywhere(st, "Inter");
  assert.equal(r.length, 1);
  assert.match(r[0].testo, /Inter gioca/);
  assert.equal(searchEverywhere({ memory: [{ text: "Le bollette della luce", createdAt: "x" }] }, "bolletta").length, 1);
});

test("il briefing a voce non contiene emoji", () => {
  const t = buildDayBriefing({ now: new Date("2026-11-06T08:00:00Z"), events: [{ title: "🏎 Gran Premio — Practice 1", start: "2026-11-06T15:30:00Z" }], tasks: [{ title: "📞 Chiamare Marco", fascia: "oggi" }] });
  assert.ok(!/\p{Extended_Pictographic}/u.test(t), t);
  assert.match(t, /Gran Premio — Practice 1 alle 16:30/);
  assert.match(t, /Chiamare Marco/);
});

test("il briefing dice anche che tempo fa, e quando pioverà", () => {
  const now = new Date("2026-11-06T08:00:00Z");
  assert.match(buildDayBriefing({ now, weather: { temp: 12, label: "coperto", rainHour: "18:00" } }), /Fuori ci sono 12 gradi, coperto, pioverà verso le 18\./);
  assert.match(buildDayBriefing({ now, weather: { temp: 20, label: "sereno", rainHour: null } }), /Fuori ci sono 20 gradi, sereno\./);
  assert.doesNotMatch(buildDayBriefing({ now, weather: null }), /Fuori/);
});
