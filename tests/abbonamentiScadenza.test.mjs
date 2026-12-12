import { test } from "node:test";
import assert from "node:assert/strict";
import { abbonamentiInScadenza, abbonamentiDaAvvisare } from "../lib/abbonamentiScadenza.js";

function spesa(desc, amount, date) {
  return { description: desc, amount, createdAt: date };
}

const OGGI = "2026-12-10";

test("abbonamentiInScadenza: lista vuota se nessuna spesa", () => {
  const r = abbonamentiInScadenza([], 7, OGGI);
  assert.deepEqual(r, []);
});

test("abbonamentiInScadenza: ESCLUDE abbonamento oggi (days=0) — avvisa solo da domani", () => {
  // Mensile: 10 nov, 10 dic -> nextDate 10 dic (oggi) -> NON incluso (serve preavviso)
  const expenses = [
    spesa("Netflix", 15.99, "2026-11-10T10:00:00Z"),
    spesa("Netflix", 15.99, "2026-12-10T10:00:00Z"),
  ];
  const r = abbonamentiInScadenza(expenses, 7, OGGI);
  assert.equal(r.length, 0);
});

test("abbonamentiInScadenza: rileva abbonamento domani (days=1)", () => {
  // Mensile: 11 nov, 11 dic -> nextDate 11 dic (domani)
  const expenses = [
    spesa("Spotify", 9.99, "2026-11-11T10:00:00Z"),
    spesa("Spotify", 9.99, "2026-12-11T10:00:00Z"),
  ];
  const r = abbonamentiInScadenza(expenses, 7, OGGI);
  assert.equal(r.length, 1);
  assert.equal(r[0].days, 1);
  assert.equal(r[0].when, "domani");
  assert.equal(r[0].nextDate, "2026-12-11");
});

test("abbonamentiInScadenza: rileva abbonamento tra 3 giorni (days=3)", () => {
  // Mensile: 13 nov, 13 dic -> nextDate 13 dic (tra 3 giorni)
  const expenses = [
    spesa("Palestra", 20, "2026-11-13T10:00:00Z"),
    spesa("Palestra", 20, "2026-12-13T10:00:00Z"),
  ];
  const r = abbonamentiInScadenza(expenses, 7, OGGI);
  assert.equal(r.length, 1);
  assert.equal(r[0].days, 3);
  assert.equal(r[0].when, "tra 3 giorni");
  assert.equal(r[0].nextDate, "2026-12-13");
});

test("abbonamentiInScadenza: ESCLUDE abbonamento a 8 giorni (fuori range)", () => {
  // Mensile: 18 nov, 18 dic -> nextDate 18 dic (8 giorni)
  const expenses = [
    spesa("Prime", 49.99, "2026-11-18T10:00:00Z"),
    spesa("Prime", 49.99, "2026-12-18T10:00:00Z"),
  ];
  const r = abbonamentiInScadenza(expenses, 7, OGGI);
  assert.equal(r.length, 0);
});

test("abbonamentiInScadenza: ESCLUDE abbonamento con nextDate nel passato (days < 0)", () => {
  // Mensile: 1 dic, 1 dic? No, deve essere 1 nov e 1 dic -> nextDate 1 gen (futuro)
  // Per nextDate nel passato: 1 nov, 1 ott? No, quello è mensile regolare.
  // nextDate nel passato = ultima spesa > oggi, ma nextDate calcolato < oggi
  // Es: spese 1 ott, 1 nov -> nextDate 1 dic (passato se oggi è 10 dic)
  const expenses = [
    spesa("Vecchio", 10, "2026-10-01T10:00:00Z"),
    spesa("Vecchio", 10, "2026-11-01T10:00:00Z"),
  ];
  const r = abbonamentiInScadenza(expenses, 7, OGGI);
  assert.equal(r.length, 0);
});

test("abbonamentiInScadenza: parametro giorni personalizzato (es. 3)", () => {
  const expenses = [
    spesa("A", 10, "2026-11-10T10:00:00Z"),
    spesa("A", 10, "2026-12-10T10:00:00Z"),
    spesa("B", 20, "2026-11-11T10:00:00Z"),
    spesa("B", 20, "2026-12-11T10:00:00Z"),
    spesa("C", 30, "2026-11-13T10:00:00Z"),
    spesa("C", 30, "2026-12-13T10:00:00Z"),
  ];
  const r3 = abbonamentiInScadenza(expenses, 3, OGGI);
  assert.equal(r3.length, 2); // B (1gg) e C (3gg) — A è oggi, escluso
  const r1 = abbonamentiInScadenza(expenses, 1, OGGI);
  assert.equal(r1.length, 1); // solo B (1gg)
  const r0 = abbonamentiInScadenza(expenses, 0, OGGI);
  assert.equal(r0.length, 0); // oggi escluso
});

test("abbonamentiInScadenza: usa getTodayKey() se oggi omesso", () => {
  const expenses = [
    spesa("Netflix", 15.99, "2026-11-10T10:00:00Z"),
    spesa("Netflix", 15.99, "2026-12-10T10:00:00Z"),
  ];
  const r = abbonamentiInScadenza(expenses, 7);
  assert.ok(Array.isArray(r));
});

test("abbonamentiInScadenza: lista vuota se spese non formano abbonamento", () => {
  const expenses = [
    spesa("Cena", 30, "2026-12-01T10:00:00Z"),
    spesa("Benzina", 50, "2026-12-05T10:00:00Z"),
  ];
  const r = abbonamentiInScadenza(expenses, 7, OGGI);
  assert.equal(r.length, 0);
});

test("abbonamentiInScadenza: importa corretto e nextDate corretto", () => {
  // Usa "domani" (days=1) perché "oggi" è escluso
  const expenses = [
    spesa("Spotify", 9.99, "2026-11-11T10:00:00Z"),
    spesa("Spotify", 9.99, "2026-12-11T10:00:00Z"),
  ];
  const r = abbonamentiInScadenza(expenses, 7, OGGI);
  assert.equal(r.length, 1);
  assert.equal(r[0].importo, 9.99);
  assert.equal(r[0].nextDate, "2026-12-11");
});

// --- Test abbonamentiDaAvvisare ---
const OGGI_TEST = "2026-12-10";

function inScadenzaMock(items) {
  // items: [{ descrizione, nextDate, days, rif }]
  return items.map((x) => ({ ...x, importo: 10, when: x.days === 0 ? "oggi" : x.days === 1 ? "domani" : `tra ${x.days} giorni` }));
}

test("abbonamentiDaAvvisare: lista vuota se input vuoto", () => {
  const r = abbonamentiDaAvvisare([], new Set());
  assert.deepEqual(r, []);
});

test("abbonamentiDaAvvisare: abbonamento MAI avvisato -> incluso", () => {
  const inScad = inScadenzaMock([{ descrizione: "Netflix", nextDate: "2026-12-10", days: 0, rif: "abbonamento-Netflix-2026-12-10" }]);
  const giaAvvisati = new Set();
  const r = abbonamentiDaAvvisare(inScad, giaAvvisati);
  assert.equal(r.length, 1);
  assert.equal(r[0].descrizione, "Netflix");
});

test("abbonamentiDaAvvisare: abbonamento GIÀ avvisato (rif in set) -> ESCLUSO", () => {
  const rif = "abbonamento-Netflix-2026-12-10";
  const inScad = inScadenzaMock([{ descrizione: "Netflix", nextDate: "2026-12-10", days: 0, rif }]);
  const giaAvvisati = new Set([rif]); // simulato: avvisato ieri o oggi
  const r = abbonamentiDaAvvisare(inScad, giaAvvisati);
  assert.equal(r.length, 0);
});

test("abbonamentiDaAvvisare: abbonamento avvisato 7 giorni fa (rif in set con finestra lunga) -> ESCLUSO", () => {
  const rif = "abbonamento-Spotify-2026-12-15";
  const inScad = inScadenzaMock([{ descrizione: "Spotify", nextDate: "2026-12-15", days: 5, rif }]);
  const giaAvvisati = new Set([rif]); // avvisato 7 giorni fa, ma rif uguale -> deve essere escluso
  const r = abbonamentiDaAvvisare(inScad, giaAvvisati);
  assert.equal(r.length, 0);
});

test("abbonamentiDaAvvisare: nextDate DIVERSA -> NON filtrato (rif diverso)", () => {
  const inScad = inScadenzaMock([
    { descrizione: "Netflix", nextDate: "2026-12-10", days: 0, rif: "abbonamento-Netflix-2026-12-10" },
    { descrizione: "Netflix", nextDate: "2027-01-10", days: 31, rif: "abbonamento-Netflix-2027-01-10" }, // prossimo ciclo
  ]);
  const giaAvvisati = new Set(["abbonamento-Netflix-2026-12-10"]); // avvisato solo il primo
  const r = abbonamentiDaAvvisare(inScad, giaAvvisati);
  assert.equal(r.length, 1);
  assert.equal(r[0].nextDate, "2027-01-10");
});

test("abbonamentiDaAvvisare: più abbonamenti, alcuni avvisati altri no", () => {
  const inScad = inScadenzaMock([
    { descrizione: "Netflix", nextDate: "2026-12-10", days: 0, rif: "abbonamento-Netflix-2026-12-10" },
    { descrizione: "Spotify", nextDate: "2026-12-11", days: 1, rif: "abbonamento-Spotify-2026-12-11" },
    { descrizione: "Palestra", nextDate: "2026-12-13", days: 3, rif: "abbonamento-Palestra-2026-12-13" },
  ]);
  const giaAvvisati = new Set(["abbonamento-Netflix-2026-12-10", "abbonamento-Palestra-2026-12-13"]);
  const r = abbonamentiDaAvvisare(inScad, giaAvvisati);
  assert.equal(r.length, 1);
  assert.equal(r[0].descrizione, "Spotify");
});

test("abbonamentiDaAvvisare: rif mancante nell'oggetto -> NON filtrato (sicurezza)", () => {
  const inScad = [{ descrizione: "Test", nextDate: "2026-12-10", days: 0, importo: 10, when: "oggi" }]; // senza rif
  const giaAvvisati = new Set(["qualcosa"]);
  const r = abbonamentiDaAvvisare(inScad, giaAvvisati);
  assert.equal(r.length, 1); // non filtra perché non c'è rif da confrontare
});