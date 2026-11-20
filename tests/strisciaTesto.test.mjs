import { test } from "node:test";
import assert from "node:assert/strict";
import { testoStriscia } from "../lib/strisciaTesto.js";

test("una striscia di almeno 3 giorni si mostra com'è, con il record se è più alto", () => {
  assert.deepEqual(testoStriscia({ striscia: 5, record: 11, settimana: 6 }), { testo: "Striscia di 5 giorni", record: "record 11" });
  assert.deepEqual(testoStriscia({ striscia: 11, record: 11, settimana: 7 }), { testo: "Striscia di 11 giorni", record: null });
});

test("una striscia corta dopo un record alto non scoraggia: si mostra la costanza della settimana", () => {
  assert.deepEqual(testoStriscia({ striscia: 1, record: 11, settimana: 5 }), { testo: "5 giorni su 7 questa settimana", record: "record 11" });
  assert.deepEqual(testoStriscia({ striscia: 0, record: 3, settimana: 1 }), { testo: "1 giorno su 7 questa settimana", record: null }, "un record basso non si ripete");
});

test("senza dati della settimana resta la striscia di prima; senza niente non c'è testo", () => {
  assert.deepEqual(testoStriscia({ striscia: 1, record: 11 }), { testo: "Striscia di 1 giorno", record: "record 11" });
  assert.deepEqual(testoStriscia({ striscia: 2, record: 2, settimana: 0 }), { testo: "Striscia di 2 giorni", record: null });
  assert.equal(testoStriscia({ striscia: 0, record: 0, settimana: 0 }), null);
  assert.equal(testoStriscia(), null);
});
