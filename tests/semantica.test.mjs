import { test } from "node:test";
import assert from "node:assert/strict";
import { impronta, elementiDaIndicizzare, daAggiornare, risultatiDaTrovati, SOGLIA_SIMILARITA } from "../lib/semantica.js";

const stato = {
  tasks: [{ id: "t1", title: "Chiamare l'odontoiatra", persona: "Marco", createdAt: "2026-11-01T10:00:00Z" }, { id: "t2", title: "Vecchio", completedAt: "2026-10-01T10:00:00Z" }],
  memory: [{ id: "m1", text: "Idea: libreria in salotto", createdAt: "2026-11-02T10:00:00Z" }, { id: "m2", text: "ok", createdAt: "2026-11-02T10:00:00Z" }],
  expenses: [{ id: "e1", description: "pizzeria", amount: 24, createdAt: "2026-11-03T10:00:00Z" }],
  appointments: [{ id: "a1", title: "Visita dentista", start: "2026-12-01T09:00:00Z" }],
};

test("l'impronta cambia se cambia il testo e resta uguale altrimenti", () => {
  assert.equal(impronta("ciao"), impronta("ciao"));
  assert.notEqual(impronta("ciao"), impronta("ciao!"));
});

test("elementi: task aperti, note, spese, appuntamenti; scarta i completati e i testi troppo corti", () => {
  const e = elementiDaIndicizzare(stato);
  assert.deepEqual(e.map((x) => x.ref).sort(), ["appuntamento:a1", "memoria:m1", "spesa:e1", "task:t1"]);
  const task = e.find((x) => x.ref === "task:t1");
  assert.equal(task.risultato.screen, "crm");
  assert.equal(task.risultato.taskId, "t1");
  assert.equal(e.find((x) => x.ref === "spesa:e1").risultato.subtitle, "€ 24");
});

test("cosa va ricalcolato: nuovi, cambiati; cosa togliere dall'indice", () => {
  const e = elementiDaIndicizzare(stato);
  const esistenti = [{ ref: "task:t1", hash: e.find((x) => x.ref === "task:t1").hash }, { ref: "memoria:m1", hash: "vecchio" }, { ref: "spesa:cancellata", hash: "x" }];
  const r = daAggiornare(e, esistenti);
  assert.deepEqual(r.daFare.map((x) => x.ref).sort(), ["appuntamento:a1", "memoria:m1", "spesa:e1"]);
  assert.deepEqual(r.daTogliere, ["spesa:cancellata"]);
  assert.equal(r.aggiornati, 1);
});

test("risultati: sopra soglia, ordinati per somiglianza, nel formato della ricerca di sempre", () => {
  const mappa = new Map(elementiDaIndicizzare(stato).map((x) => [x.ref, x]));
  const r = risultatiDaTrovati([{ ref: "memoria:m1", similarity: 0.45 }, { ref: "task:t1", similarity: 0.62 }, { ref: "spesa:e1", similarity: SOGLIA_SIMILARITA - 0.05 }, { ref: "task:sparito", similarity: 0.9 }], mappa);
  assert.deepEqual(r.map((x) => x.type), ["task", "memoria"]);
  assert.equal(r[0].somiglianza, 0.62);
  assert.equal(r[0].taskId, "t1");
});
