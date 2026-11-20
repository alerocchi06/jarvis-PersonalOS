import { test } from "node:test";
import assert from "node:assert/strict";
import { fraseAgenti } from "../lib/agentiFrase.js";

test("totali, più usato e fallite", () => {
  const a = [{ nome: "Corpo", domande: 30, costoUsd: 0.1, fallite: 0 }, { nome: "Soldi", domande: 12, costoUsd: 0.08, fallite: 2 }];
  assert.equal(fraseAgenti(a), "In 30 giorni hanno risposto 42 volte, costo $0,18. Il più usato è Corpo. 2 risposte non sono riuscite.");
});
test("senza risposte e con un solo agente gratis", () => {
  assert.equal(fraseAgenti([]), "Gli agenti non hanno ancora risposto a niente.");
  assert.equal(fraseAgenti([{ nome: "Solo", domande: 1, costoUsd: 0 }]), "In 30 giorni hanno risposto 1 volta, costo nulla.");
});
