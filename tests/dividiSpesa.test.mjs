import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePersone, calcolaDivisione } from "../lib/dividiSpesa.js";

test("parsePersone: accetta stringa con virgole o 'e', array, pulisce spazi e doppioni", () => {
  assert.deepEqual(parsePersone("Marco, Giulia"), ["Marco", "Giulia"]);
  assert.deepEqual(parsePersone("Marco e Giulia"), ["Marco", "Giulia"]);
  assert.deepEqual(parsePersone("  Marco , giulia, MARCO ,  "), ["Marco", "giulia"]);
  assert.deepEqual(parsePersone(["Luca", "  ", "Sara", "luca"]), ["Luca", "Sara"]);
  assert.deepEqual(parsePersone(""), []);
  assert.deepEqual(parsePersone(null), []);
});

test("calcolaDivisione: divisione esatta (60 € in 3 persone)", () => {
  const r = calcolaDivisione({ totale: 60, persone: "Marco, Giulia" });
  assert.equal(r.totale, 60);
  assert.equal(r.partecipanti, 3);
  assert.equal(r.miaQuota, 20);
  assert.deepEqual(r.quote, [
    { persona: "Marco", importo: 20 },
    { persona: "Giulia", importo: 20 },
  ]);
});

test("calcolaDivisione: gestisce il resto al centesimo senza perdere un centesimo (10 € in 3)", () => {
  const r = calcolaDivisione({ totale: 10, persone: ["Marco", "Giulia"] });
  assert.equal(r.miaQuota, 3.34);
  assert.deepEqual(r.quote, [
    { persona: "Marco", importo: 3.33 },
    { persona: "Giulia", importo: 3.33 },
  ]);
  const somma = Math.round((r.miaQuota + r.quote.reduce((s, q) => s + q.importo, 0)) * 100);
  assert.equal(somma, 1000);
});

test("calcolaDivisione: pagato interamente per un amico (includiMe: false)", () => {
  const r = calcolaDivisione({ totale: 25, persone: ["Marco"], includiMe: false });
  assert.equal(r.partecipanti, 1);
  assert.equal(r.miaQuota, 0);
  assert.deepEqual(r.quote, [{ persona: "Marco", importo: 25 }]);
});

test("calcolaDivisione: casi non validi restituiscono null", () => {
  assert.equal(calcolaDivisione({ totale: 0, persone: ["Marco"] }), null);
  assert.equal(calcolaDivisione({ totale: -10, persone: ["Marco"] }), null);
  assert.equal(calcolaDivisione({ totale: 50, persone: [] }), null);
  assert.equal(calcolaDivisione({ totale: NaN, persone: ["Marco"] }), null);
  assert.equal(calcolaDivisione(null), null);
});
