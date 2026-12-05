import { test } from "node:test";
import assert from "node:assert/strict";
import { avvisiAdesso, arrivatiPerGiorno } from "../lib/avvisiAdesso.js";

const adesso = Date.parse("2026-12-04T09:20:00.000Z");   // 10:20 a Roma
const oggi = "2026-12-04";

test("le carte di Adesso, dalla più urgente", () => {
  const carte = avvisiAdesso({
    adesso, oggi,
    eventi: [
      { title: "Analisi1", start: "2026-12-04T10:00:00.000Z", end: "2026-12-04T11:30:00.000Z", location: "aula 5S" },
      { title: "Già finito", start: "2026-12-04T07:00:00.000Z", end: "2026-12-04T08:00:00.000Z" },
      { title: "Cena", start: "2026-12-04T19:00:00.000Z", end: "2026-12-04T21:00:00.000Z" },
      { id: "x", title: "Inter - Juve", start: "2026-12-04T19:45:00.000Z", documentsCount: 1 },
      { title: "Domani", start: "2026-12-05T10:00:00.000Z" },
    ],
    tasks: [{ title: "A", fascia: "in-ritardo" }, { title: "B", fascia: "oggi" }, { title: "C", fascia: "oggi", completedAt: "x" }],
    esami: [{ subject: "Fisica1", date: "2026-12-07", time: "09:00" }, { subject: "Lontano", date: "2027-01-20" }],
    notifiche: [
      { id: "1", tipo: "posta_urgente", titolo: "Banca: accesso", testo: "Nuovo accesso\naltro", creata: "2026-12-04T06:00:00.000Z" },
      { id: "2", tipo: "posta_urgente", titolo: "Vecchia", testo: "", creata: "2026-12-01T06:00:00.000Z" },
    ],
  });
  assert.deepEqual(carte.map((c) => c.titolo), [
    "tra 40 min: Analisi1", "Oggi: Inter - Juve", "Esame di Fisica1 tra 3 giorni", "Un task in ritardo", "Un task per oggi", "Banca: accesso",
  ]);
  assert.equal(carte[0].dettaglio, "alle 11:00 · aula 5S · poi altri 2 oggi");
  assert.equal(carte[5].dettaglio, "Nuovo accesso");
});

test("niente da dire: nessuna carta", () => {
  assert.deepEqual(avvisiAdesso({ adesso, oggi }), []);
});

test("gli arrivati per giorno, senza i riassunti vuoti", () => {
  const g = arrivatiPerGiorno([
    { id: "a", tipo: "posta", titolo: "Posta", testo: "Nessuna email importante oggi (9 arrivate)", creata: "2026-12-04T07:00:00.000Z" },
    { id: "b", tipo: "posta", titolo: "2 email importanti", testo: "...", creata: "2026-12-04T06:00:00.000Z" },
    { id: "c", tipo: "biglietto", titolo: "Una mail da controllare", testo: "...", creata: "2026-12-03T08:00:00.000Z" },
  ], oggi);
  assert.deepEqual(g.map((x) => [x.etichetta, x.voci.map((v) => v.id)]), [["Oggi", ["b"]], ["Ieri", ["c"]]]);
});

test("il prossimo impegno di F1 ha il titolo breve, come in Home", () => {
  const adesso = Date.parse("2026-12-05T08:00:00Z");
  const carte = avvisiAdesso({ adesso, oggi: "2026-12-05", eventi: [{ title: "🏎 FORMULA 1 ETIHAD AIRWAYS ABU DHABI GRAND PRIX 2026 - Practice 3", start: "2026-12-05T10:30:00Z", end: "2026-12-05T11:30:00Z" }] });
  assert.match(carte[0]?.titolo || "", /F1 Abu Dhabi · Practice 3$/);
});

test("un impegno iniziato ieri e ancora in corso è 'in corso'; un viaggio di più giorni no", () => {
  const adesso = Date.parse("2026-12-06T00:30:00Z");   // l'1:30 di notte a Roma
  const carte = avvisiAdesso({ adesso, oggi: "2026-12-06", eventi: [
    { title: "Festa di Marco", start: "2026-12-05T21:00:00Z", end: "2026-12-06T01:00:00Z" },
    { title: "Viaggio a Londra", start: "2026-12-04T08:00:00Z", end: "2026-12-07T20:00:00Z" },
  ] });
  assert.match(carte[0]?.titolo || "", /^In corso: Festa di Marco/);
  assert.equal(carte.filter((c) => c.id === "impegno").length, 1);
});
