import { test } from "node:test";
import assert from "node:assert/strict";
import { detectSubscriptions, addMonths, addYears, addWeeks, gteDate } from "../lib/subscriptions.js";

// --- Helper per costruire spese di test ---
function spesa(desc, amount, date) {
  return { description: desc, amount, createdAt: date };
}

// --- Test addMonths (gestione fine mese) ---
test("addMonths: 31 gennaio + 1 mese = 28 febbraio (non bisestile)", () => {
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
});

test("addMonths: 31 gennaio + 1 mese = 29 febbraio (bisestile)", () => {
  assert.equal(addMonths("2024-01-31", 1), "2024-02-29");
});

test("addMonths: 30 aprile + 1 mese = 30 maggio (il 30 esiste in maggio)", () => {
  assert.equal(addMonths("2026-04-30", 1), "2026-05-30");
});

test("addMonths: 15 marzo + 3 mesi = 15 giugno", () => {
  assert.equal(addMonths("2026-03-15", 3), "2026-06-15");
});

test("addMonths: dicembre + 1 mese = gennaio anno dopo", () => {
  assert.equal(addMonths("2026-12-10", 1), "2027-01-10");
});

// --- Test addYears (29 febbraio) ---
test("addYears: 29 febbraio 2024 + 1 anno = 28 febbraio 2025 (non bisestile)", () => {
  assert.equal(addYears("2024-02-29", 1), "2025-02-28");
});

test("addYears: 29 febbraio 2024 + 4 anni = 29 febbraio 2028 (bisestile)", () => {
  assert.equal(addYears("2024-02-29", 4), "2028-02-29");
});

test("addYears: 15 marzo + 1 anno = 15 marzo anno dopo", () => {
  assert.equal(addYears("2026-03-15", 1), "2027-03-15");
});

// --- Test addWeeks ---
test("addWeeks: 1 dicembre + 1 settimana = 8 dicembre", () => {
  assert.equal(addWeeks("2026-12-01", 1), "2026-12-08");
});

test("addWeeks: fine anno + 1 settimana = anno dopo", () => {
  assert.equal(addWeeks("2026-12-28", 1), "2027-01-04");
});

// --- Test gteDate ---
test("gteDate: stessa data = true", () => {
  assert.equal(gteDate("2026-12-01", "2026-12-01"), true);
});

test("gteDate: data futura >= oggi = true", () => {
  assert.equal(gteDate("2026-12-10", "2026-12-01"), true);
});

test("gteDate: data passata >= oggi = false", () => {
  assert.equal(gteDate("2026-11-30", "2026-12-01"), false);
});

// --- Test detectSubscriptions: casi principali ---
const OGGI = "2026-12-09"; // mercoledì 9 dicembre 2026

test("detectSubscriptions: settimanale (palestra ogni venerdì)", () => {
  const expenses = [
    spesa("Palestra", 20, "2026-11-20T10:00:00Z"),
    spesa("Palestra", 20, "2026-11-27T10:00:00Z"),
    spesa("Palestra", 20, "2026-12-04T10:00:00Z"),
  ];
  const r = detectSubscriptions(expenses, OGGI);
  assert.equal(r.subscriptions.length, 1);
  const s = r.subscriptions[0];
  assert.equal(s.period, "settimanale");
  // Ultimo 4 dic (ven) -> prossimo 11 dic (ven)
  assert.equal(s.nextDate, "2026-12-11");
});

test("detectSubscriptions: mensile (Netflix 1° del mese)", () => {
  const expenses = [
    spesa("Netflix", 15.99, "2026-11-01T10:00:00Z"),
    spesa("Netflix", 15.99, "2026-12-01T10:00:00Z"),
  ];
  const r = detectSubscriptions(expenses, OGGI);
  assert.equal(r.subscriptions.length, 1);
  const s = r.subscriptions[0];
  assert.equal(s.period, "mensile");
  // Ultimo 1 dic -> prossimo 1 gen 2027
  assert.equal(s.nextDate, "2027-01-01");
});

test("detectSubscriptions: mensile con 31 gennaio (fine mese)", () => {
  const expenses = [
    spesa("Abbonamento", 30, "2026-01-31T10:00:00Z"),
    spesa("Abbonamento", 30, "2026-02-28T10:00:00Z"),
    spesa("Abbonamento", 30, "2026-03-31T10:00:00Z"),
  ];
  const r = detectSubscriptions(expenses, "2026-04-15");
  assert.equal(r.subscriptions.length, 1);
  const s = r.subscriptions[0];
  assert.equal(s.period, "mensile");
  // Ultimo 31 mar -> prossimo 30 apr (aprile ha 30 giorni)
  assert.equal(s.nextDate, "2026-04-30");
});

test("detectSubscriptions: annuale (Prime a gennaio)", () => {
  const expenses = [
    spesa("Amazon Prime", 49.99, "2025-01-15T10:00:00Z"),
    spesa("Amazon Prime", 49.99, "2026-01-15T10:00:00Z"),
  ];
  const r = detectSubscriptions(expenses, OGGI);
  assert.equal(r.subscriptions.length, 1);
  const s = r.subscriptions[0];
  assert.equal(s.period, "annuale");
  // Ultimo 15 gen 2026 -> prossimo 15 gen 2027 (oggi è 9 dic 2026)
  assert.equal(s.nextDate, "2027-01-15");
});

test("detectSubscriptions: annuale bisestile (29 febbraio)", () => {
  const expenses = [
    spesa("Servizio", 100, "2024-02-29T10:00:00Z"),
    spesa("Servizio", 100, "2025-02-28T10:00:00Z"), // 2025 non bisestile -> 28 feb
  ];
  const r = detectSubscriptions(expenses, "2026-01-01");
  assert.equal(r.subscriptions.length, 1);
  const s = r.subscriptions[0];
  assert.equal(s.period, "annuale");
  // Ultimo 28 feb 2025 -> prossimo 28 feb 2026
  assert.equal(s.nextDate, "2026-02-28");
});

test("detectSubscriptions: se salta un mese NON lo rileva come mensile (gap troppo grande)", () => {
  // Ott, nov, gen (dic saltato) -> gap 31 e 61 giorni, media 46 > 36 (tolleranza mensile)
  const expenses = [
    spesa("Netflix", 15.99, "2026-10-01T10:00:00Z"),
    spesa("Netflix", 15.99, "2026-11-01T10:00:00Z"),
    spesa("Netflix", 15.99, "2027-01-01T10:00:00Z"),
  ];
  const r = detectSubscriptions(expenses, "2027-01-15");
  // Corretto: NON rileva perché il pattern è rotto
  assert.equal(r.subscriptions.length, 0);
});

test("detectSubscriptions: mensile regolare -> nextDate corretto anche se oggi è prima dell'addebito", () => {
  // Netflix 1 nov, 1 dic, oggi = 15 nov (prima del 1 dic)
  const expenses = [
    spesa("Netflix", 15.99, "2026-11-01T10:00:00Z"),
    spesa("Netflix", 15.99, "2026-12-01T10:00:00Z"),
  ];
  const r = detectSubscriptions(expenses, "2026-11-15");
  assert.equal(r.subscriptions.length, 1);
  const s = r.subscriptions[0];
  assert.equal(s.nextDate, "2026-12-01"); // prossimo è 1 dic (futuro rispetto a 15 nov)
});

test("detectSubscriptions: abbonamento saltato più mesi (3 mesi indietro)", () => {
  // Pagato set, oggi = 15 dic (manca ott, nov, dic)
  const expenses = [
    spesa("Spotify", 9.99, "2026-09-01T10:00:00Z"),
    spesa("Spotify", 9.99, "2026-10-01T10:00:00Z"),
  ];
  const r = detectSubscriptions(expenses, "2026-12-15");
  assert.equal(r.subscriptions.length, 1);
  const s = r.subscriptions[0];
  assert.equal(s.period, "mensile");
  // Ultimo 1 ott -> cicli: 1 nov (passato), 1 dic (passato), 1 gen 2027 (futuro)
  assert.equal(s.nextDate, "2027-01-01");
});

test("detectSubscriptions: non rileva se una sola occorrenza", () => {
  const expenses = [spesa("Netflix", 15.99, "2026-12-01T10:00:00Z")];
  const r = detectSubscriptions(expenses, OGGI);
  assert.equal(r.subscriptions.length, 0);
});

test("detectSubscriptions: non rileva se importi diversi", () => {
  const expenses = [
    spesa("Netflix", 15.99, "2026-11-01T10:00:00Z"),
    spesa("Netflix", 19.99, "2026-12-01T10:00:00Z"), // importo diverso > 10%
  ];
  const r = detectSubscriptions(expenses, OGGI);
  assert.equal(r.subscriptions.length, 0);
});

test("detectSubscriptions: più abbonamenti, ordinati per monthlyEquivalent decrescente", () => {
  const expenses = [
    spesa("Netflix", 15.99, "2026-11-01T10:00:00Z"),
    spesa("Netflix", 15.99, "2026-12-01T10:00:00Z"),
    spesa("Spotify", 9.99, "2026-11-15T10:00:00Z"),
    spesa("Spotify", 9.99, "2026-12-15T10:00:00Z"),
  ];
  const r = detectSubscriptions(expenses, OGGI);
  assert.equal(r.subscriptions.length, 2);
  // Netflix (15.99/mese) prima di Spotify (9.99/mese)
  assert.equal(r.subscriptions[0].description, "Netflix");
  assert.equal(r.subscriptions[1].description, "Spotify");
});

// Chiama detectSubscriptions SENZA il parametro oggi (come fa librerie.test.mjs):
// non deve bloccarsi (tetto MAX_CICLI) e deve restituire un risultato valido.
// Timeout 5 secondi: se il ciclo while non ha il tetto, questo test non finirebbe mai.
test("detectSubscriptions: senza parametro oggi non si blocca e restituisce risultato", { timeout: 5000 }, () => {
  const expenses = [
    spesa("Netflix", 15.99, "2026-11-01T10:00:00Z"),
    spesa("Netflix", 15.99, "2026-12-01T10:00:00Z"),
  ];
  const r = detectSubscriptions(expenses); // niente secondo parametro
  assert.equal(r.subscriptions.length, 1);
  assert.equal(r.subscriptions[0].period, "mensile");
  assert.ok(typeof r.subscriptions[0].nextDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.subscriptions[0].nextDate));
});