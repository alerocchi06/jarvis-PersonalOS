import { test } from "node:test";
import assert from "node:assert/strict";
import {
  eEventoPrioritarioJarvis,
  pulisciTitoloPrioritario,
  filtraEventiPrioritari,
  ordinaEventiConPriorita,
} from "../lib/calendarioPriorita.js";

test("eEventoPrioritarioJarvis riconosce tag Jarvis e punto esclamativo nel titolo o note", () => {
  assert.equal(eEventoPrioritarioJarvis({ title: "[Jarvis] Esame Fisica 1" }), true);
  assert.equal(eEventoPrioritarioJarvis({ title: "Jarvis: Chiamare segreteria" }), true);
  assert.equal(eEventoPrioritarioJarvis({ title: "Consegna progetto #jarvis" }), true);
  assert.equal(eEventoPrioritarioJarvis({ title: "! Scadenza tasse" }), true);
  assert.equal(eEventoPrioritarioJarvis({ title: "Dentista", notes: "Ricordamelo #jarvis" }), true);
  assert.equal(eEventoPrioritarioJarvis({ title: "Lezione Analisi 1" }), false);
  assert.equal(eEventoPrioritarioJarvis(null), false);
});

test("pulisciTitoloPrioritario rimuove il tag lasciando il titolo leggibile", () => {
  assert.equal(pulisciTitoloPrioritario("[Jarvis] Esame Fisica 1"), "Esame Fisica 1");
  assert.equal(pulisciTitoloPrioritario("Jarvis: Chiamare segreteria"), "Chiamare segreteria");
  assert.equal(pulisciTitoloPrioritario("Consegna progetto #jarvis"), "Consegna progetto");
  assert.equal(pulisciTitoloPrioritario("! Scadenza tasse"), "Scadenza tasse");
  assert.equal(pulisciTitoloPrioritario("[Jarvis]"), "[Jarvis]");
});

test("ordinaEventiConPriorita mette prima gli eventi Jarvis conservando l'ordine orario", () => {
  const ev = [
    { id: "1", title: "Lezione", start: "2026-12-20T09:00:00Z" },
    { id: "2", title: "[Jarvis] Appuntamento importante", start: "2026-12-20T15:00:00Z" },
    { id: "3", title: "Jarvis: Chiamata mattina", start: "2026-12-20T10:00:00Z" },
  ];
  const ordinati = ordinaEventiConPriorita(ev);
  assert.deepEqual(ordinati.map((e) => e.id), ["3", "2", "1"]);
  assert.deepEqual(filtraEventiPrioritari(ev).map((e) => e.id), ["2", "3"]);
});
