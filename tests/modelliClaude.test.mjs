import { test } from "node:test";
import assert from "node:assert/strict";
import { senzaPensiero, MODELLO_SONNET, MODELLO_HAIKU } from "../lib/modelliClaude.js";

test("ogni modello riceve il modo giusto di rispondere senza ragionare (il modo sbagliato è un errore 400)", () => {
  assert.deepEqual(senzaPensiero(MODELLO_SONNET), { thinking: { type: "between_tools" } }, "Sonnet 5.5 rifiuta 'disabled'");
  assert.deepEqual(senzaPensiero(MODELLO_HAIKU), { thinking: { type: "disabled" } }, "Haiku 5.5 ragiona di serie: va spento");
  assert.deepEqual(senzaPensiero("claude-opus-5-5"), {}, "Opus 5.5 non si spegne: niente campo");
  assert.deepEqual(senzaPensiero("claude-sonnet-5"), { thinking: { type: "disabled" } });
  assert.deepEqual(senzaPensiero(undefined), { thinking: { type: "disabled" } });
});
