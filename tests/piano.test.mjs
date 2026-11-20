import { test } from "node:test";
import assert from "node:assert/strict";
import { validatePiano, describePiano, MAX_PASSI } from "../lib/piano.js";
import { AGENT_LIST } from "../lib/agents.js";

test("un piano ha un titolo e da 2 a 8 passi; frasi vuote o strane si scartano", () => {
  const ok = validatePiano({ titolo: "Sessione d'esami", passi: ["studiare analisi entro lunedì", { frase: "ripassare chimica entro mercoledì" }, "", 5, null] });
  assert.deepEqual(ok, { titolo: "Sessione d'esami", frasi: ["studiare analisi entro lunedì", "ripassare chimica entro mercoledì"] });
  assert.equal(validatePiano({ titolo: "x", passi: ["uno solo"] }), null);
  assert.equal(validatePiano({ titolo: "", passi: ["a", "b"] }), null);
  assert.equal(validatePiano({ titolo: "x", passi: Array.from({ length: MAX_PASSI + 1 }, (_, i) => `passo ${i}`) }), null);
  assert.equal(validatePiano(null), null);
  assert.equal(validatePiano({ titolo: "x", passi: "no" }), null);
});

test("il testo del piano elenca i passi numerati", () => {
  assert.equal(describePiano({ titolo: "Trasloco", frasi: ["scatole entro sabato", "chiamare il corriere"] }), "Piano «Trasloco» — 2 passi:\n1. scatole entro sabato\n2. chiamare il corriere");
});

test("solo l'Esecutore può proporre un piano", () => {
  const chi = AGENT_LIST.filter((a) => a.tools.includes("proponi_piano")).map((a) => a.id);
  assert.deepEqual(chi, ["operativo"]);
});
