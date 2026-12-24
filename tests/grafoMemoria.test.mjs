import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classificaAreaNeurone,
  estraiParoleChiaveNeurone,
  costruisciGrafoMemoria,
} from "../lib/grafoMemoria.js";

test("classificaAreaNeurone assegna l'area giusta a ricordi e documenti", () => {
  assert.equal(classificaAreaNeurone({ tipo: "documento", nome: "Affitto.pdf" }), "documenti");
  assert.equal(classificaAreaNeurone({ testo: "Esame di Analisi 1 il 20 gennaio al Università" }), "universita");
  assert.equal(classificaAreaNeurone({ testo: "Migliorare il codice della voce di Jarvis" }), "progetti");
  assert.equal(classificaAreaNeurone({ testo: "Compleanno di mamma il 15 maggio" }), "persone");
  assert.equal(classificaAreaNeurone({ testo: "Preferisco allenarmi in palestra la sera" }), "preferenze");
  assert.equal(classificaAreaNeurone({ testo: "Nota generica senza parole chiave" }), "generale");
});

test("costruisciGrafoMemoria posiziona nodi stabili e crea sinapsi su parole condivise", () => {
  const grafo = costruisciGrafoMemoria({
    note: [
      { id: "1", text: "Esame di termodinamica al Università" },
      { id: "2", text: "Ripassare esercizi di termodinamica domani" },
      { id: "3", text: "Tifo Inter allo stadio" },
    ],
    documenti: [
      { nome: "Termodinamica_Appunti.pdf", cartella: "Università" },
    ],
  });
  assert.equal(grafo.nodi.length, 4);
  assert.equal(grafo.conteggi.tutte, 4);
  assert.equal(grafo.conteggi.universita, 2);
  assert.equal(grafo.conteggi.documenti, 1);
  const sinapsi = grafo.archi.filter((a) => a.tipo === "sinapsi");
  assert.ok(sinapsi.length >= 1, "deve collegare nodi che condividono 'termodinamica'");
  assert.ok(sinapsi.some((s) => s.parola === "termodinamica"));
  for (const n of grafo.nodi) {
    assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y));
  }
});

test("costruisciGrafoMemoria supporta filtro per area e input vuoti", () => {
  const vuoto = costruisciGrafoMemoria({});
  assert.deepEqual(vuoto.nodi, []);
  assert.equal(vuoto.conteggi.tutte, 0);

  const filtrato = costruisciGrafoMemoria({
    note: [{ id: "1", text: "Esame Fisica" }, { id: "2", text: "Progetto Jarvis" }],
    filtroArea: "progetti",
  });
  assert.equal(filtrato.nodi.length, 1);
  assert.equal(filtrato.nodi[0].area, "progetti");
});

test("estraiParoleChiaveNeurone ignora stopword e parole troppo corte", () => {
  const k = estraiParoleChiaveNeurone("Nella lezione di Fisica 1 studiamo cinematica");
  assert.ok(k.includes("lezione"));
  assert.ok(k.includes("cinematica"));
  assert.ok(!k.includes("nella"));
});
