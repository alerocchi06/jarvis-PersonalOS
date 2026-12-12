import { test } from "node:test";
import assert from "node:assert/strict";
import { detectPriceChanges } from "../lib/subscriptions.js";

function spesa(desc, amount, date) {
  return { description: desc, amount, createdAt: date };
}

const OGGI = "2026-12-10";

test("detectPriceChanges: rileva aumento già dal PRIMO addebito col nuovo prezzo", () => {
  // 2 rate a 15.99, poi 1 sola rata a 17.99 (aumento ~12.5%) — deve avvisare subito
  const expenses = [
    spesa("Netflix", 15.99, "2026-10-10T10:00:00Z"),
    spesa("Netflix", 15.99, "2026-11-10T10:00:00Z"),
    spesa("Netflix", 17.99, "2026-12-10T10:00:00Z"),
  ];
  const changes = detectPriceChanges(expenses, OGGI);
  assert.equal(changes.length, 1);
  const c = changes[0];
  assert.equal(c.description, "Netflix");
  assert.equal(c.oldAmount, 15.99);
  assert.equal(c.newAmount, 17.99);
  assert.equal(c.direction, "aumento");
  assert.ok(c.changePercent > 12 && c.changePercent < 13);
  assert.equal(c.changeDate, "2026-12-10");
  assert.equal(c.period, "mensile");
  assert.equal(c.nextDate, "2026-12-10");
});

test("detectPriceChanges: rileva diminuzione prezzo (Spotify 12.99 -> 9.99)", () => {
  const expenses = [
    spesa("Spotify", 12.99, "2026-09-05T10:00:00Z"),
    spesa("Spotify", 12.99, "2026-10-05T10:00:00Z"),
    spesa("Spotify", 12.99, "2026-11-05T10:00:00Z"),
    spesa("Spotify", 9.99, "2026-12-05T10:00:00Z"),
  ];
  const changes = detectPriceChanges(expenses, OGGI);
  assert.equal(changes.length, 1);
  const c = changes[0];
  assert.equal(c.oldAmount, 12.99);
  assert.equal(c.newAmount, 9.99);
  assert.equal(c.direction, "diminuzione");
  assert.equal(c.changeDate, "2026-12-05");
  assert.ok(c.changePercent > 20 && c.changePercent < 25);
});

test("detectPriceChanges: con due cambi nel tempo prende il più RECENTE", () => {
  // 10 -> 12 mesi fa, poi 12 -> 15 il 1° dicembre (recente)
  const expenses = [
    spesa("Cloud", 10, "2026-08-01T10:00:00Z"),
    spesa("Cloud", 10, "2026-09-01T10:00:00Z"),
    spesa("Cloud", 12, "2026-10-01T10:00:00Z"),
    spesa("Cloud", 12, "2026-11-01T10:00:00Z"),
    spesa("Cloud", 15, "2026-12-01T10:00:00Z"),
  ];
  const changes = detectPriceChanges(expenses, OGGI);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].oldAmount, 12);
  assert.equal(changes[0].newAmount, 15);
  assert.equal(changes[0].changeDate, "2026-12-01");
});

test("detectPriceChanges: IGNORA un cambio vecchio (> 25 giorni fa)", () => {
  // Cambio avvenuto il 10 ottobre (61 giorni prima di OGGI) -> non deve ri-avvisare
  const expenses = [
    spesa("Netflix", 15.99, "2026-08-10T10:00:00Z"),
    spesa("Netflix", 15.99, "2026-09-10T10:00:00Z"),
    spesa("Netflix", 17.99, "2026-10-10T10:00:00Z"),
    spesa("Netflix", 17.99, "2026-11-10T10:00:00Z"),
    spesa("Netflix", 17.99, "2026-12-10T10:00:00Z"),
  ];
  const changes = detectPriceChanges(expenses, OGGI);
  assert.equal(changes.length, 0);
});

test("detectPriceChanges: IGNORA abbonamenti ormai disdetti/inattivi", () => {
  // Ultimo addebito 4 mesi fa (anche con 2 rate al nuovo prezzo): non va avvisato
  const expenses = [
    spesa("Vecchio", 10, "2026-05-01T10:00:00Z"),
    spesa("Vecchio", 10, "2026-06-01T10:00:00Z"),
    spesa("Vecchio", 15, "2026-07-01T10:00:00Z"),
    spesa("Vecchio", 15, "2026-08-01T10:00:00Z"),
  ];
  assert.equal(detectPriceChanges(expenses, OGGI).length, 0);
  assert.equal(detectPriceChanges(expenses, OGGI, { maxAgeDays: null }).length, 0);
});

test("detectPriceChanges: settimanale con due rate nuove ancora dentro la finestra recente", () => {
  // 5 -> 6 il 1° dicembre (9 giorni fa) + seconda rata l'8 dicembre
  const expenses = [
    spesa("Rivista", 5, "2026-11-17T10:00:00Z"),
    spesa("Rivista", 5, "2026-11-24T10:00:00Z"),
    spesa("Rivista", 6, "2026-12-01T10:00:00Z"),
    spesa("Rivista", 6, "2026-12-08T10:00:00Z"),
  ];
  const changes = detectPriceChanges(expenses, OGGI);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].period, "settimanale");
  assert.equal(changes[0].oldAmount, 5);
  assert.equal(changes[0].newAmount, 6);
  assert.equal(changes[0].changeDate, "2026-12-01");
});

test("detectPriceChanges: rileva cambio su abbonamento annuale già al primo rinnovo", () => {
  // 2 anni a 99.99, poi rinnovo del 1° dicembre 2026 a 149.99
  const expenses = [
    spesa("Prime", 99.99, "2024-12-01T10:00:00Z"),
    spesa("Prime", 99.99, "2025-12-01T10:00:00Z"),
    spesa("Prime", 149.99, "2026-12-01T10:00:00Z"),
  ];
  const changes = detectPriceChanges(expenses, OGGI);
  assert.equal(changes.length, 1);
  const c = changes[0];
  assert.equal(c.period, "annuale");
  assert.equal(c.oldAmount, 99.99);
  assert.equal(c.newAmount, 149.99);
  assert.equal(c.direction, "aumento");
  assert.equal(c.changeDate, "2026-12-01");
});

test("detectPriceChanges: NON rileva se importi fluttuano o c'è un solo picco isolato", () => {
  const variabili = [
    spesa("Servizio", 10, "2026-08-01T10:00:00Z"),
    spesa("Servizio", 12, "2026-09-01T10:00:00Z"),
    spesa("Servizio", 11, "2026-10-01T10:00:00Z"),
    spesa("Servizio", 13, "2026-11-01T10:00:00Z"),
    spesa("Servizio", 10, "2026-12-01T10:00:00Z"),
  ];
  assert.equal(detectPriceChanges(variabili, OGGI).length, 0);

  const piccoIsolato = [
    spesa("Servizio2", 15.99, "2026-09-01T10:00:00Z"),
    spesa("Servizio2", 15.99, "2026-10-01T10:00:00Z"),
    spesa("Servizio2", 25.0, "2026-11-01T10:00:00Z"),
    spesa("Servizio2", 15.99, "2026-12-01T10:00:00Z"),
  ];
  assert.equal(detectPriceChanges(piccoIsolato, OGGI).length, 0);
});

test("detectPriceChanges: NON rileva se cambio troppo piccolo (< 8%) o meno di 3 rate", () => {
  const piccolo = [
    spesa("Test", 15.99, "2026-10-10T10:00:00Z"),
    spesa("Test", 15.99, "2026-11-10T10:00:00Z"),
    spesa("Test", 16.99, "2026-12-10T10:00:00Z"),
  ];
  assert.equal(detectPriceChanges(piccolo, OGGI).length, 0);

  const dueRate = [
    spesa("Test2", 15.99, "2026-11-10T10:00:00Z"),
    spesa("Test2", 17.99, "2026-12-10T10:00:00Z"),
  ];
  assert.equal(detectPriceChanges(dueRate, OGGI).length, 0);
});

test("detectPriceChanges: casi limite (lista vuota, input null, importi zero o date mancanti)", () => {
  assert.deepEqual(detectPriceChanges([], OGGI), []);
  assert.deepEqual(detectPriceChanges(null, OGGI), []);
  assert.deepEqual(detectPriceChanges(undefined, OGGI), []);

  const strani = [
    spesa("Zero", 0, "2026-10-01T10:00:00Z"),
    spesa("Zero", 0, "2026-11-01T10:00:00Z"),
    spesa("Zero", 10, "2026-12-01T10:00:00Z"),
    { description: "SenzaData", amount: 15 },
    { description: "SenzaData", amount: 15, createdAt: null },
    { description: "SenzaData", amount: 20, createdAt: "2026-12-01T10:00:00Z" },
  ];
  assert.deepEqual(detectPriceChanges(strani, OGGI), []);
});

test("detectPriceChanges: usa getTodayKey() se oggi omesso", () => {
  const changes = detectPriceChanges([]);
  assert.deepEqual(changes, []);
});
