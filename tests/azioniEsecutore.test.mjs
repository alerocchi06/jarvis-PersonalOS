import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validaSpostaTask,
  selezionaTaskDaSpostare,
  applicaSpostaTask,
  descriviSpostaTask,
  validaSpostaGiornoStudio,
  descriviSpostaGiornoStudio,
  validaDividiSpesa,
  descriviDividiSpesa,
  descriviCopiaPastiIeri,
} from "../lib/azioniEsecutore.js";

test("validaSpostaTask accetta date valide da oggi in poi e rifiuta passato o input vuoti", () => {
  assert.ok(validaSpostaTask({ giorno: "2026-12-10", gruppo: "in-ritardo" }, "2026-12-11").errore);
  assert.ok(validaSpostaTask({ giorno: "domani", gruppo: "in-ritardo" }, "2026-12-11").errore);
  assert.ok(validaSpostaTask({ giorno: "2026-12-12" }, "2026-12-11").errore);
  assert.deepEqual(validaSpostaTask({ giorno: "2026-12-12", gruppo: "in-ritardo" }, "2026-12-11"), {
    giorno: "2026-12-12",
    gruppo: "in-ritardo",
    ids: null,
  });
  assert.deepEqual(validaSpostaTask({ giorno: "2026-12-12", ids: ["a", "a", "b"] }, "2026-12-11"), {
    giorno: "2026-12-12",
    gruppo: null,
    ids: ["a", "b"],
  });
});

test("selezionaTaskDaSpostare e applicaSpostaTask spostano i task scaduti o scelti senza toccare gli altri", () => {
  const oggi = "2026-12-11";
  const tasks = [
    { id: "t1", title: "Pagare bolletta", fascia: "oggi", tags: ["giorno:2026-12-09"], completedAt: null },
    { id: "t2", title: "Chiamare Marco", fascia: "in-ritardo", tags: [], completedAt: null },
    { id: "t3", title: "Già fatto", fascia: "in-ritardo", tags: [], completedAt: "2026-12-10T10:00:00Z" },
    { id: "t4", title: "Studiare", fascia: "oggi", tags: [], completedAt: null },
  ];
  const scaduti = selezionaTaskDaSpostare(tasks, { gruppo: "in-ritardo", oggi });
  assert.deepEqual(scaduti.map((t) => t.id), ["t1", "t2"]);

  const aggiornati = applicaSpostaTask(tasks, ["t1", "t2"], "2026-12-12", oggi);
  assert.equal(aggiornati[0].fascia, "questa-settimana");
  assert.deepEqual(aggiornati[0].tags, ["giorno:2026-12-12"]);
  assert.equal(aggiornati[1].fascia, "questa-settimana");
  assert.deepEqual(aggiornati[1].tags, ["giorno:2026-12-12"]);
  assert.equal(aggiornati[2], tasks[2]);
  assert.equal(aggiornati[3], tasks[3]);

  // spostare a oggi mette fascia "oggi"
  const aOggi = applicaSpostaTask(tasks, ["t1"], oggi, oggi);
  assert.equal(aOggi[0].fascia, "oggi");
  assert.deepEqual(aOggi[0].tags, [`giorno:${oggi}`]);

  assert.equal(descriviSpostaTask({ titoli: ["Pagare bolletta"], giorno: "2026-12-12" }), "Sposta al 2026-12-12: Pagare bolletta");
  assert.match(descriviSpostaTask({ titoli: ["A", "B", "C", "D"], giorno: "2026-12-12" }), /Sposta 4 task al 2026-12-12: A, B, C e altri 1/);
});

test("validaSpostaGiornoStudio verifica il piano a mano e descrive le voci visibili", () => {
  const plan = {
    da: "2026-12-10",
    a: "2026-12-20",
    materie: [{ nome: "Fisica", giorni: [0, 1, 2, 3, 4] }],
    manuali: {
      "2026-12-11": [{ materia: "Fisica", testo: "File 12" }],
      "2026-12-12": [{ materia: "Fisica", testo: "File 13" }],
    },
    fatti: { unita: {}, altro: [] },
  };
  const esami = { Fisica: "2026-12-18" };
  const r = validaSpostaGiornoStudio({ da: "2026-12-11", a: "2026-12-14" }, plan, esami, "2026-12-11");
  assert.equal(r.errore, undefined);
  assert.equal(r.da, "2026-12-11");
  assert.equal(r.a, "2026-12-14");
  assert.deepEqual(r.voci, ["Fisica: File 12"]);
  assert.match(descriviSpostaGiornoStudio(r), /2026-12-11 → 2026-12-14/);

  // rifiuta giorno dopo l'esame e piano automatico
  assert.ok(validaSpostaGiornoStudio({ da: "2026-12-11", a: "2026-12-18" }, plan, esami, "2026-12-11").errore);
  assert.ok(validaSpostaGiornoStudio({ da: "2026-12-11", a: "2026-12-14" }, { ...plan, manuali: null }, esami, "2026-12-11").errore);
});

test("validaDividiSpesa e descriviDividiSpesa calcolano le quote esatte", () => {
  const v = validaDividiSpesa({ descrizione: "Pizza", totale: 45, persone: ["Marco", "Luca"] });
  assert.equal(v.errore, undefined);
  assert.equal(v.divisione.miaQuota, 15);
  assert.deepEqual(v.divisione.quote, [{ persona: "Marco", importo: 15 }, { persona: "Luca", importo: 15 }]);
  const testo = descriviDividiSpesa(v);
  assert.match(testo, /Pizza/);
  assert.match(testo, /Marco 15/);
  assert.match(testo, /Luca 15/);

  assert.ok(validaDividiSpesa({ descrizione: "", totale: 20, persone: ["Marco"] }).errore);
  assert.ok(validaDividiSpesa({ descrizione: "Cena", totale: 0, persone: ["Marco"] }).errore);
  assert.ok(validaDividiSpesa({ descrizione: "Cena", totale: 20, persone: [] }).errore);
});

test("descriviCopiaPastiIeri riassume i pasti da copiare", () => {
  assert.equal(descriviCopiaPastiIeri([{ name: "Pasta" }]), "Copia 1 pasto di ieri: Pasta");
  assert.equal(
    descriviCopiaPastiIeri([{ name: "Colazione" }, { name: "Pranzo" }, { name: "Merenda" }, { name: "Cena" }]),
    "Copia 4 pasti di ieri: Colazione, Pranzo, Merenda e altri 1",
  );
});
