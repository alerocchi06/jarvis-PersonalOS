import { test } from "node:test";
import assert from "node:assert/strict";
import { filtraToolsSicuri, toolConsentitoSicuro, testoConsentitoSicuro, pulisciRisultatoSicuro } from "../lib/mcpSicuro.js";

test("filtraToolsSicuri espone solo gli strumenti non sensibili e nasconde soldi, salute e oggi", () => {
  const tutti = [
    { name: "oggi" },
    { name: "task_aperti" },
    { name: "calendario" },
    { name: "spese" },
    { name: "patrimonio" },
    { name: "salute" },
    { name: "pasti_oggi" },
    { name: "piano_studio" },
    { name: "universita" },
    { name: "aggiungi_ripasso" },
    { name: "registra" },
  ];
  assert.deepEqual(
    filtraToolsSicuri(tutti).map((t) => t.name),
    ["task_aperti", "calendario", "piano_studio", "universita", "aggiungi_ripasso", "registra"],
  );
  assert.equal(toolConsentitoSicuro("spese"), false);
  assert.equal(toolConsentitoSicuro("patrimonio"), false);
  assert.equal(toolConsentitoSicuro("salute"), false);
  assert.equal(toolConsentitoSicuro("pasti_oggi"), false);
  assert.equal(toolConsentitoSicuro("oggi"), false);
  assert.equal(toolConsentitoSicuro("piano_studio"), true);
  assert.equal(toolConsentitoSicuro("task_aperti"), true);
});

test("testoConsentitoSicuro blocca registrazioni di soldi o salute", () => {
  assert.equal(testoConsentitoSicuro("ricordami di studiare Fisica domani"), true);
  assert.equal(testoConsentitoSicuro("domani alle 15 riunione progetto"), true);
  assert.equal(testoConsentitoSicuro("ho speso 15 euro di pizza"), false);
  assert.equal(testoConsentitoSicuro("peso 82,4 kg"), false);
  assert.equal(testoConsentitoSicuro("visita dal dentista giovedì"), false);
});

test("pulisciRisultatoSicuro oscura eventuali task o eventi con soldi o salute", () => {
  const res = {
    content: [
      {
        type: "text",
        text: JSON.stringify([
          { titolo: "Studiare Analisi 1" },
          { titolo: "Pagare affitto 600 euro" },
          { titolo: "Visita dal medico" },
        ]),
      },
    ],
  };
  const pulito = JSON.parse(pulisciRisultatoSicuro(res).content[0].text);
  assert.equal(pulito[0].titolo, "Studiare Analisi 1");
  assert.equal(pulito.some((x) => x.titolo?.includes("affitto")), false);
  assert.equal(pulito.some((x) => x.titolo?.includes("medico")), false);
});
