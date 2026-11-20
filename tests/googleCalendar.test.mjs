import { test } from "node:test";
import assert from "node:assert/strict";

// googleCalendar.js importa moduli dell'app con l'alias "@/": qui si prova solo la parte pura (corpoEvento) ricopiando
// la funzione dal sorgente, così il test non dipende da nulla che richieda rete o database.
import { readFileSync } from "node:fs";
const sorgente = readFileSync(new URL("../lib/googleCalendar.js", import.meta.url), "utf8");
const inizio = sorgente.indexOf("export function corpoEvento");
const fine = sorgente.indexOf("// Ritorna { ok: true, id }");
const corpoEvento = new Function(`${sorgente.slice(inizio, fine).replace("export function", "function")}; return corpoEvento;`)();

test("il corpo dell'evento: titolo, inizio e fine in ISO; un'ora di default", () => {
  const e = corpoEvento({ title: "  Dentista ", start: "2026-12-01T09:00:00.000Z" });
  assert.equal(e.summary, "Dentista");
  assert.equal(e.start.dateTime, "2026-12-01T09:00:00.000Z");
  assert.equal(e.end.dateTime, "2026-12-01T10:00:00.000Z");
  assert.equal(e.description, "Creato da Jarvis");
});

test("con una fine valida si usa; una fine prima dell'inizio torna a un'ora; titolo vuoto ha un nome", () => {
  const ok = corpoEvento({ title: "Cena", start: "2026-12-01T19:00:00.000Z", end: "2026-12-01T21:30:00.000Z" });
  assert.equal(ok.end.dateTime, "2026-12-01T21:30:00.000Z");
  const storta = corpoEvento({ title: "Cena", start: "2026-12-01T19:00:00.000Z", end: "2026-12-01T18:00:00.000Z" });
  assert.equal(storta.end.dateTime, "2026-12-01T20:00:00.000Z");
  assert.equal(corpoEvento({ title: "", start: "2026-12-01T19:00:00.000Z" }).summary, "Appuntamento");
});
