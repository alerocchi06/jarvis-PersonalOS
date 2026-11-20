import test from "node:test";
import assert from "node:assert/strict";
import { giroMattutino } from "../lib/giroMattutino.js";

const soloOra = (s) => s.slice(11, 16);
test("giroMattutino: una riga per cosa, nell'ordine", () => {
  const r = giroMattutino({
    meteo: { temp: 5, label: "Nebbia", icon: "🌫️", rainHour: 15 },
    eventiOggi: [{ start: "2026-11-17T09:30:00", title: "Lezione Analisi" }, { start: "2026-11-17T14:00:00", title: "Palestra" }],
    vociStudio: [{ materia: "Analisi1", testo: "Lezione pp. 197–203", stato: "da fare" }, { materia: "Fisica1", testo: "File 05", stato: "fatto" }],
    daFare: [{ title: "Pagare la bolletta" }],
    pasto: { nome: "Colazione", testo: "yogurt e cereali", fatto: false },
    soloOra,
  });
  assert.deepEqual(r.map((x) => x.chiave), ["meteo", "impegno", "studio", "task", "pasto"]);
  assert.equal(r[0].testo, "5° nebbia, pioggia verso le 15:00");
  assert.equal(r[1].testo, "09:30 Lezione Analisi · +1");
  assert.equal(r[2].testo, "Analisi1 Lezione pp. 197–203");
});
test("giroMattutino: senza niente dice che l'agenda è libera; pasto già fatto e studio finito spariscono", () => {
  const r = giroMattutino({ eventiOggi: [], vociStudio: [{ materia: "A", testo: "x", stato: "fatto" }], pasto: { nome: "Colazione", testo: "t", fatto: true }, giorniAdEsame: 40, esame: "Fisica1" });
  assert.deepEqual(r.map((x) => x.chiave), ["impegno"]);
  assert.equal(r[0].testo, "Nessun impegno in agenda");
});
test("giroMattutino: se lo studio è finito e l'esame è vicino lo ricorda", () => {
  const r = giroMattutino({ giorniAdEsame: 3, esame: "Fisica1" });
  assert.equal(r.find((x) => x.chiave === "studio").testo, "Fisica1: esame tra 3 giorni");
});
