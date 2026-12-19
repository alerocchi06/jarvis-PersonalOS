import { test } from "node:test";
import assert from "node:assert/strict";
import { giornoPrecedente, rimuoviPastoDaLog } from "../lib/captureDestinations.js";

test("giornoPrecedente gestisce cambio mese, capodanno, anno bisestile e input non validi", () => {
  assert.equal(giornoPrecedente("2026-03-01"), "2026-02-28");
  assert.equal(giornoPrecedente("2028-03-01"), "2028-02-29");
  assert.equal(giornoPrecedente("2026-01-01"), "2025-12-31");
  assert.equal(giornoPrecedente(""), null);
  assert.equal(giornoPrecedente(null), null);
});

test("rimuoviPastoDaLog toglie il pasto da oggi o, a cavallo di mezzanotte, da ieri", () => {
  const logs = {
    "2026-12-18": { habits: {}, meals: [{ id: "m-ieri", name: "Gelato" }, { id: "m-resta", name: "Pasta" }] },
    "2026-12-19": { habits: {}, meals: [{ id: "m-oggi", name: "Caffè" }] },
  };

  // Caso normale: pasto di oggi
  const r1 = rimuoviPastoDaLog(logs, "m-oggi", "2026-12-19");
  assert.deepEqual(r1["2026-12-19"].meals, []);
  assert.equal(r1["2026-12-18"].meals.length, 2);

  // Caso mezzanotte (23:59 → 00:00): il pasto è nel giorno precedente
  const r2 = rimuoviPastoDaLog(logs, "m-ieri", "2026-12-19");
  assert.deepEqual(r2["2026-12-18"].meals.map((m) => m.id), ["m-resta"]);
  assert.equal(r2["2026-12-19"].meals.length, 1);

  // Record inesistente o input vuoti: non tocca nulla e non crea chiavi finte
  const r3 = rimuoviPastoDaLog(logs, "inesistente", "2026-12-19");
  assert.equal(r3, logs);
  assert.deepEqual(rimuoviPastoDaLog({}, "m-1", "2026-12-19"), {});
});
