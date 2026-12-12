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

test("abbonamenti in scadenza: restano visibili oltre le 36 ore, spariscono dopo la scadenza, niente doppio € e aprono Soldi", () => {
  const carte = avvisiAdesso({
    adesso, oggi, // 2026-12-04
    notifiche: [
      // creata 5 giorni fa (oltre 36h!) per scadenza tra 2 giorni: deve vedersi ancora
      { id: "s1", tipo: "abbonamento_scadenza", titolo: "Netflix", testo: "€ 15,99 · 06/12/2026", creata: "2026-11-29T08:00:00.000Z" },
      // vecchio formato con € e |: non deve mai stampare "€ €"
      { id: "s2", tipo: "abbonamento_scadenza", titolo: "Spotify", testo: "€ 9,99|2026-12-05", creata: "2026-11-30T08:00:00.000Z" },
      // scadenza già passata (ieri): non deve comparire
      { id: "s3", tipo: "abbonamento_scadenza", titolo: "Passato", testo: "€ 5,00 · 03/12/2026", creata: "2026-12-03T08:00:00.000Z" },
    ],
  });
  assert.equal(carte.length, 2);
  // ordinati dal più vicino (domani prima di tra 2 giorni)
  assert.equal(carte[0].titolo, "Spotify");
  assert.equal(carte[0].dettaglio, "domani · € 9,99");
  assert.equal(carte[0].schermata, "finanze");
  assert.equal(carte[0].notifica, undefined);

  assert.equal(carte[1].titolo, "Netflix");
  assert.equal(carte[1].dettaglio, "tra 2 giorni · € 15,99");
  assert.equal(carte[1].schermata, "finanze");
  assert.equal(carte[1].notifica, undefined);
});

test("cambi prezzo abbonamenti: visibili per 30 giorni veri, senza pipe nel testo, e aprono Soldi", () => {
  const carte = avvisiAdesso({
    adesso, oggi, // 2026-12-04
    notifiche: [
      // 15 giorni fa -> deve vedersi (prima spariva dopo 36 ore!)
      { id: "p1", tipo: "abbonamento_cambio_prezzo", titolo: "Disney+", testo: "15,99 → 17,99 € (+12,5%) · dal 19/11/2026", creata: "2026-11-19T08:00:00.000Z" },
      // vecchio formato con pipe -> ripulito senza |
      { id: "p2", tipo: "abbonamento_cambio_prezzo", titolo: "Spotify", testo: "12,99 → 9,99 € (📉 23,10%)|2026-11-25", creata: "2026-11-25T08:00:00.000Z" },
      // 35 giorni fa -> troppo vecchio, non deve comparire
      { id: "p3", tipo: "abbonamento_cambio_prezzo", titolo: "Vecchio", testo: "10,00 → 12,00 € (+20,0%) · dal 30/10/2026", creata: "2026-10-30T08:00:00.000Z" },
    ],
  });
  assert.equal(carte.length, 2);
  assert.equal(carte[0].titolo, "Disney+");
  assert.equal(carte[0].icona, "📈");
  assert.equal(carte[0].dettaglio, "15,99 → 17,99 € (+12,5%) · dal 19/11/2026");
  assert.equal(carte[0].schermata, "finanze");
  assert.equal(carte[0].notifica, undefined);

  assert.equal(carte[1].titolo, "Spotify");
  assert.equal(carte[1].icona, "📉");
  assert.ok(!carte[1].dettaglio.includes("|"), "nessuna barra | nel dettaglio");
  assert.equal(carte[1].schermata, "finanze");
  assert.equal(carte[1].notifica, undefined);
});
