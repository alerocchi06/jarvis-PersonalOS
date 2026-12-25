import test from "node:test";
import assert from "node:assert/strict";
import {
  eRichiestaDisponibilita,
  eRichiestaDisponibilitaPura,
  giorniRichiestiDaTesto,
  calcolaDisponibilita,
  formattaDisponibilita,
} from "../lib/disponibilita.js";

test("eRichiestaDisponibilita riconosce frasi naturali e comando /libero", () => {
  assert.equal(eRichiestaDisponibilita("/libero"), true);
  assert.equal(eRichiestaDisponibilita("Quando sono libero questa settimana?"), true);
  assert.equal(eRichiestaDisponibilita("che buchi ho domani"), true);
  assert.equal(eRichiestaDisponibilita("disponibilità domani"), true);
  assert.equal(eRichiestaDisponibilita("ho speso 10 euro"), false);
  assert.equal(eRichiestaDisponibilitaPura("Quando sono libero questa settimana?"), true);
  assert.equal(eRichiestaDisponibilitaPura("Quando sono libero per pranzare con Marco?"), false);
  assert.equal(giorniRichiestiDaTesto("quando sono libero oggi"), 1);
  assert.equal(giorniRichiestiDaTesto("quando sono libero questa settimana"), 7);
});

test("calcolaDisponibilita sottrae impegni e non espone mai titoli privati", () => {
  const adessoMs = Date.parse("2026-12-26T08:00:00+01:00");
  const events = [
    { title: "Visita medica segreta", start: "2026-12-26T10:00:00+01:00", end: "2026-12-26T12:00:00+01:00" },
    { title: "Pranzo con Luca", start: "2026-12-26T13:00:00+01:00", end: "2026-12-26T15:00:00+01:00" },
    { title: "Festa tutto il giorno", start: "2026-12-27T00:00:00+01:00", allDay: true },
  ];
  const giorni = calcolaDisponibilita(events, { giorni: 2, oraInizio: 9, oraFine: 20, minDurataMin: 60, adessoMs });
  assert.equal(giorni.length, 2);
  // 26 dic: libero 09:00-10:00, 12:00-13:00, 15:00-20:00
  assert.deepEqual(giorni[0].fasce.map((f) => f.testo), ["09:00–10:00", "12:00–13:00", "15:00–20:00"]);
  // 27 dic: evento allDay non blocca, libero 09:00-20:00
  assert.deepEqual(giorni[1].fasce.map((f) => f.testo), ["09:00–20:00"]);

  const testo = formattaDisponibilita(giorni);
  assert.equal(testo.includes("Visita medica segreta"), false);
  assert.equal(testo.includes("Pranzo con Luca"), false);
  assert.ok(testo.includes("09:00–10:00"));
  assert.ok(testo.includes("15:00–20:00"));
});
