import { test } from "node:test";
import assert from "node:assert/strict";
import { fraseDelGiorno } from "../lib/homeFrase.js";

const ora = () => "18:30";

test("giornata piena: impegni, task, primo orario, studio, pioggia", () => {
  const f = fraseDelGiorno({ eventi: [{ title: "Dentista", start: "x" }, { title: "Cena", start: "y" }], task: 3, studio: ["Analisi: Lezione pp. 46–57", "Fisica: File 2"], pioggia: "20:00", oraImpegno: ora });
  assert.equal(f, "Oggi hai 2 impegni e 3 task. Il primo è alle 18:30. Studio: Analisi, lezione pp. 46–57, e altro. Pioverà verso le 20.");
});

test("singolari, ritardi, carte di ripasso", () => {
  assert.equal(fraseDelGiorno({ eventi: [{ start: "x" }], task: 1, ritardo: 1, oraImpegno: ora }), "Oggi hai 1 impegno e 1 task. Il primo è alle 18:30. Un task è in ritardo.");
  assert.match(fraseDelGiorno({ task: 4, ritardo: 2, carte: 5 }), /^Oggi hai 4 task\. 2 task sono in ritardo\. 5 carte da ripassare\.$/);
  assert.match(fraseDelGiorno({ task: 1, carte: 1 }), /1 carta da ripassare\.$/);
});

test("un impegno che dura tutto il giorno non ha un orario; giornata libera", () => {
  assert.equal(fraseDelGiorno({ eventi: [{ start: "x", allDay: true }], oraImpegno: ora }), "Oggi hai 1 impegno.");
  assert.equal(fraseDelGiorno({}), "Giornata libera: niente in agenda e nessun task.");
  assert.equal(fraseDelGiorno({ pioggia: "09:00" }), "Giornata libera. Pioverà verso le 9.");
});
