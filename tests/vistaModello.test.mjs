import { test } from "node:test";
import assert from "node:assert/strict";
import { noteTrovate, appuntamentiDaOggi, completatiDal } from "../lib/vistaModello.js";
import { totaliSpese } from "../lib/totaliSpese.js";

// readMemory dà le note dalla più recente: l'agente deve ricevere quelle, non le ultime della lista (le più vecchie).
const note = Array.from({ length: 50 }, (_, i) => ({ text: `nota ${50 - i}`, createdAt: new Date(Date.UTC(2026, 0, 50 - i)).toISOString() }));

test("note: senza ricerca arrivano le più recenti", () => {
  const r = noteTrovate(note, { limite: 3 });
  assert.deepEqual(r.map((m) => m.text), ["nota 50", "nota 49", "nota 48"]);
});

test("note: la ricerca ignora accenti e ordine delle parole", () => {
  const lista = [{ text: "Il caffè di Marco è senza zucchero" }, { text: "altro" }];
  assert.equal(noteTrovate(lista, { cerca: "marco caffe" }).length, 1);
  assert.equal(noteTrovate(lista, { cerca: "marco tè verde" }).length, 0);
});

test("note: limite fuori misura o non valido", () => {
  assert.equal(noteTrovate(note, { limite: 1000 }).length, 50);
  assert.equal(noteTrovate(note, { limite: -5 }).length, 1);
  assert.equal(noteTrovate(note, {}).length, 30);
});

test("appuntamenti: ora di Roma, e quello delle 00:30 di oggi c'è", () => {
  const lista = [
    { title: "Dentista", start: "2026-12-08T14:00:00+00:00", end: "2026-12-08T15:00:00+00:00" },
    { title: "Treno di notte", start: "2026-12-06T23:30:00+00:00", end: null },   // 00:30 del 7 a Roma
    { title: "Ieri", start: "2026-12-06T10:00:00+00:00" },
  ];
  const r = appuntamentiDaOggi(lista, "2026-12-07");
  assert.deepEqual(r.map((a) => a.titolo), ["Treno di notte", "Dentista"]);
  assert.match(r[1].inizio, /15:00/);
  assert.match(r[1].fine, /16:00/);
});

test("task completati: prima i più recenti, così il tetto taglia i vecchi", () => {
  const tasks = [
    { title: "vecchio", completedAt: "2026-12-01T10:00:00+00:00" },
    { title: "aperto", completedAt: null },
    { title: "nuovo", completedAt: "2026-12-06T10:00:00+00:00" },
  ];
  assert.deepEqual(completatiDal(tasks, "2026-11-01T00:00:00.000Z", 1).map((t) => t.title), ["nuovo"]);
});

test("totali: una spesa dopo mezzanotte (ora di Roma) è di oggi e di questo mese", () => {
  const spese = [
    { amount: 10, createdAt: "2026-11-30T23:30:00+00:00" },   // 1 dicembre 00:30 a Roma
    { amount: 5, createdAt: "2026-12-01T10:00:00+00:00" },
    { amount: 100, kind: "entrata", createdAt: "2026-12-01T10:00:00+00:00" },
    { amount: 7, createdAt: "2026-11-01T10:00:00+00:00" },
  ];
  const t = totaliSpese(spese, "2026-12-01", new Date("2026-12-01T12:00:00Z"));
  assert.equal(t.today, 15);
  assert.equal(t.month, 15);
  assert.equal(t.week, 15);
  assert.equal(t.lastMonthToDate, 7);
});

// Il messaggio "nessun prestito" passa dal filtro dell'AI gratuita: non deve sembrare un dato di soldi, o diventa "[contenuto riservato omesso]".
test("prestiti vuoti: il messaggio arriva anche all'agente gratuito", async () => {
  const { readFileSync } = await import("node:fs");
  const { looksSensitive } = await import("../lib/finanza.js");
  const riga = readFileSync(new URL("../lib/agentTools.js", import.meta.url), "utf8").match(/const NIENTE_IN_GIRO = "([^"]+)"/);
  assert.ok(riga, "manca la frase NIENTE_IN_GIRO");
  assert.equal(looksSensitive(riga[1]), false);
});

const PROFILO = { name: "x", city: "Milano", phone: "123", email: "a@b.it", dietPlan: { lun: [] }, shoppingList: ["pane"], savedRecipes: ["r"], expenseRules: [1], automationRules: [1], university: { schedule: [1], exams: [2], studyPlan: { da: "x" }, arredo: [3], missioni: [4] } };

test("profilo per la domanda di riserva: di base solo l'essenziale", async () => {
  const { profiloPerDomanda } = await import("../lib/vistaModello.js");
  const p = profiloPerDomanda(PROFILO, "come va?");
  for (const k of ["phone", "email", "dietPlan", "shoppingList", "savedRecipes", "expenseRules", "automationRules"]) assert.equal(k in p, false, k);
  assert.equal(p.city, "Milano");
  assert.deepEqual(p.university, { schedule: [1], exams: [2] });
});

test("profilo per la domanda di riserva: dieta, spesa e studio solo se servono", async () => {
  const { profiloPerDomanda } = await import("../lib/vistaModello.js");
  assert.ok(profiloPerDomanda(PROFILO, "cosa mangio a cena?").dietPlan);
  assert.ok(profiloPerDomanda(PROFILO, "cosa c'è nella lista della spesa?").shoppingList);
  assert.ok(profiloPerDomanda(PROFILO, "cosa devo studiare oggi?").university.studyPlan);
});
