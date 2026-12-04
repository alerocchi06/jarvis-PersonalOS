import { test } from "node:test";
import assert from "node:assert/strict";
import { testoBreve, rigaNotifica, schedaDi, TIPI_NOTIFICA } from "../lib/notificaTesto.js";

test("testoBreve: un testo corto resta com'è, uno lungo si taglia su una parola con i puntini", () => {
  assert.equal(testoBreve("Ricerca pronta"), "Ricerca pronta");
  const lungo = "Le migliori opzioni per una pizzeria a Milano vicino al Università con prezzi bassi e orari lunghi la sera";
  const r = testoBreve(lungo, 50);
  assert.ok(r.length <= 50, r);
  assert.ok(r.endsWith("…"));
  assert.ok(!/\s…$/.test(r));
  assert.ok(lungo.startsWith(r.slice(0, -1)));
});

test("testoBreve: a capo e spazi doppi diventano uno spazio; vuoto resta vuoto", () => {
  assert.equal(testoBreve("ciao\n\n  mondo"), "ciao mondo");
  assert.equal(testoBreve(null), "");
});

test("rigaNotifica: dice cosa è pronto, non il contenuto", () => {
  assert.equal(rigaNotifica("ricerca", { titolo: "Pizzerie a Milano" }), "Ricerca pronta: Pizzerie a Milano");
  assert.equal(rigaNotifica("incarico", { titolo: "Bozza per Marco" }), "Incarico: Bozza per Marco");
  assert.equal(rigaNotifica("posta_urgente", { titolo: "Poste: pagamento" }), "Mail urgente: Poste: pagamento");
  assert.equal(rigaNotifica("posta", { conteggio: 1 }), "1 mail importante");
  assert.equal(rigaNotifica("posta", { conteggio: 3 }), "3 mail importanti");
  assert.equal(rigaNotifica("posta", { conteggio: 0 }), "Nessuna mail importante");
});

test("le mail urgenti stanno nella scheda della posta", () => {
  assert.equal(schedaDi("posta_urgente"), "posta");
  assert.equal(schedaDi("ricerca"), "ricerca");
  assert.deepEqual(TIPI_NOTIFICA.map((t) => t.id), ["ricerca", "incarico", "posta", "esame", "sera"]);
  assert.equal(schedaDi("biglietto"), "posta", "i biglietti da controllare stanno con la posta");
});
