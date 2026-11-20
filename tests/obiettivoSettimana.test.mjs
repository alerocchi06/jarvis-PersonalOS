import { test } from "node:test";
import assert from "node:assert/strict";
import { lunedi, obiettivoDa, statoSettimana, fraseObiettivo } from "../lib/obiettivoSettimana.js";

test("il lunedì della settimana", () => {
  assert.equal(lunedi("2026-11-08"), "2026-11-02");        // domenica
  assert.equal(lunedi("2026-11-02"), "2026-11-02");        // lunedì
  assert.equal(lunedi("2026-11-05"), "2026-11-02");
  assert.equal(lunedi("2026-01-01"), "2025-12-29");        // a cavallo d'anno
});

test("l'obiettivo: esplicito, dal programma, o nessuno", () => {
  assert.equal(obiettivoDa({ obiettivo: 4, lunedi: "sera" }), 4);
  assert.equal(obiettivoDa({ lunedi: "sera", mercoledi: "mattina", venerdi: "sera", martedi: "riposo" }), 3);
  assert.equal(obiettivoDa({ lunedi: "riposo" }), null);
  assert.equal(obiettivoDa({ obiettivo: 9, lunedi: "sera" }), 1);   // 9 non vale: si ricade sul programma
  assert.equal(obiettivoDa(null), null);
});

const allena = (...date) => date.map((d) => ({ date: d, workouts: [{ exercise: "Panca", sets: 3, reps: 5 }] }));

test("la settimana in corso e le settimane di fila", () => {
  // oggi giovedì 5 nov 2026; obiettivo 3. Questa settimana: lun 2 e mer 4 → 2 fatti, ne manca 1, restano ven-sab-dom + oggi.
  // Settimane scorse: 26 ott (lun-ven: 3 giorni, ok), 19 ott (2 giorni, no), 12 ott (3 giorni, ok).
  const rows = allena("2026-11-02", "2026-11-04", "2026-10-26", "2026-10-28", "2026-10-30", "2026-10-19", "2026-10-21", "2026-10-12", "2026-10-14", "2026-10-16");
  const s = statoSettimana(rows, "2026-11-05", 3);
  assert.equal(s.fatti, 2);
  assert.equal(s.mancano, 1);
  assert.equal(s.raggiunto, false);
  assert.equal(s.possibile, true);
  assert.equal(s.fila, 1);                                  // la settimana del 26 ott è ok, quella del 19 no: la serie riparte
  assert.equal(s.settimane.length, 8);
  assert.equal(s.settimane[7].corrente, true);
  assert.equal(fraseObiettivo(s), "Ne manca uno per l'obiettivo di questa settimana.");
  // se anche oggi ci si allena, l'obiettivo è raggiunto e la settimana in corso entra nella serie
  const s2 = statoSettimana([...rows, ...allena("2026-11-05")], "2026-11-05", 3);
  assert.equal(s2.raggiunto, true);
  assert.equal(s2.fila, 2);
  assert.equal(fraseObiettivo(s2), "Obiettivo della settimana raggiunto.");
});

test("quando l'obiettivo non è più raggiungibile e quando manca", () => {
  // domenica 8 nov, obiettivo 4, solo 1 giorno fatto: non ci arriva più
  const s = statoSettimana(allena("2026-11-02"), "2026-11-08", 4);
  assert.equal(s.possibile, false);
  assert.match(fraseObiettivo(s), /non ci arrivi più/);
  const senza = statoSettimana([], "2026-11-05", null);
  assert.equal(senza.mancano, null);
  assert.equal(fraseObiettivo(senza), "Imposta quanti giorni a settimana vuoi allenarti.");
});
