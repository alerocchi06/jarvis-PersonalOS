import { test } from "node:test";
import assert from "node:assert/strict";
import { senzaPensiero, modelloClaudePerAgente, MODELLO_SONNET, MODELLO_HAIKU } from "../lib/modelliClaude.js";
import { estimateCost } from "../lib/apiCost.js";

test("ogni modello riceve il modo giusto di rispondere senza ragionare (il modo sbagliato è un errore 400)", () => {
  assert.deepEqual(senzaPensiero(MODELLO_SONNET), { thinking: { type: "between_tools" } }, "Sonnet 5.5 rifiuta 'disabled'");
  assert.deepEqual(senzaPensiero(MODELLO_HAIKU), { thinking: { type: "disabled" } }, "Haiku 5.5 ragiona di serie: va spento");
  assert.deepEqual(senzaPensiero("claude-opus-5-5"), {}, "Opus 5.5 non si spegne: niente campo");
  assert.deepEqual(senzaPensiero("claude-sonnet-5"), { thinking: { type: "disabled" } });
  assert.deepEqual(senzaPensiero(undefined), { thinking: { type: "disabled" } });
});

test("modelloClaudePerAgente usa Haiku 5.5 per letture private leggere e Sonnet 5.5 per finanze/operativo/generale", () => {
  assert.equal(modelloClaudePerAgente("salute"), MODELLO_HAIKU);
  assert.equal(modelloClaudePerAgente("posta"), MODELLO_HAIKU);
  assert.equal(modelloClaudePerAgente("finanze"), MODELLO_SONNET);
  assert.equal(modelloClaudePerAgente("operativo"), MODELLO_SONNET);
  assert.equal(modelloClaudePerAgente("generale"), MODELLO_SONNET);

  const costoHaiku = estimateCost({ inputTokens: 100_000, outputTokens: 10_000, model: MODELLO_HAIKU });
  const costoSonnet = estimateCost({ inputTokens: 100_000, outputTokens: 10_000, model: MODELLO_SONNET });
  assert.equal(costoHaiku, 0.015);
  assert.equal(costoSonnet, 0.3);
});
