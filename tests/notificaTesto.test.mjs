import { test } from "node:test";
import assert from "node:assert/strict";
import { testoBreve, rigaNotifica, schedaDi, TIPI_NOTIFICA, formattaDataIt, testoScadenzaAbbonamento, testoCambioPrezzoAbbonamento } from "../lib/notificaTesto.js";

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
  assert.deepEqual(TIPI_NOTIFICA.map((t) => t.id), ["ricerca", "incarico", "posta", "esame", "sera", "abbonamento_scadenza", "abbonamento_cambio_prezzo"]);
  assert.equal(schedaDi("biglietto"), "posta", "i biglietti da controllare stanno con la posta");
  assert.equal(schedaDi("abbonamento_scadenza"), "abbonamento_scadenza", "addebiti abbonamenti hanno la loro scheda");
  assert.equal(schedaDi("abbonamento_cambio_prezzo"), "abbonamento_cambio_prezzo", "cambi prezzo hanno la loro scheda");
});

test("rigaNotifica: addebito abbonamento in arrivo", () => {
  assert.equal(rigaNotifica("abbonamento_scadenza", { titolo: "Netflix" }), "Addebito in arrivo: Netflix");
  assert.equal(rigaNotifica("abbonamento_scadenza", { titolo: "" }), "Addebito in arrivo");
});

test("rigaNotifica: cambio prezzo abbonamento", () => {
  assert.equal(rigaNotifica("abbonamento_cambio_prezzo", { titolo: "Netflix" }), "Prezzo cambiato: Netflix");
  assert.equal(rigaNotifica("abbonamento_cambio_prezzo", { titolo: "" }), "Prezzo abbonamento cambiato");
});

test("testi puliti per scadenze e cambi prezzo (niente barre |)", () => {
  assert.equal(formattaDataIt("2026-12-11"), "11/12/2026");
  assert.equal(testoScadenzaAbbonamento({ importo: 15.99, nextDate: "2026-12-11" }), "€ 15,99 · 11/12/2026");
  assert.equal(
    testoCambioPrezzoAbbonamento({ oldAmount: 15.99, newAmount: 17.99, changePercent: 12.5, direction: "aumento", changeDate: "2026-11-30" }),
    "15,99 → 17,99 € (+12,5%) · dal 30/11/2026",
  );
  assert.equal(
    testoCambioPrezzoAbbonamento({ oldAmount: 12.99, newAmount: 9.99, changePercent: 23.1, direction: "diminuzione", changeDate: "2026-12-05" }),
    "12,99 → 9,99 € (-23,1%) · dal 05/12/2026",
  );
});
