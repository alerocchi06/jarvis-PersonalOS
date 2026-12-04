import { test } from "node:test";
import assert from "node:assert/strict";
import { searchWithGroq, stripCitations, sourceUrls } from "../lib/groqSearch.js";

const fake = (message, usage = { prompt_tokens: 3000, completion_tokens: 300 }) => {
  const calls = [];
  return { calls, chat: { completions: { async create(req) { calls.push(req); return { choices: [{ message }], usage }; } } } };
};

test("le citazioni 【1†L11-L14】 non finiscono nel testo", () => {
  assert.equal(stripCitations("Vendita il 9 ottobre【1†L11-L14】 alle 12【2†L1-L2】."), "Vendita il 9 ottobre alle 12.");
  assert.equal(stripCitations(null), "");
});

test("la richiesta usa la ricerca integrata, obbligatoria, con ragionamento basso", async () => {
  const client = fake({ content: "ok", executed_tools: [{ type: "browser_search" }, { type: "browser_search" }] });
  const out = await searchWithGroq({ client, model: "m", system: "s", user: "u" });
  const req = client.calls[0];
  assert.deepEqual(req.tools, [{ type: "browser_search" }]);
  assert.equal(req.tool_choice, "required");
  assert.equal(req.reasoning_effort, "low");
  assert.equal(req.messages[0].role, "system");
  assert.deepEqual([out.text, out.searches, out.usage.inputTokens, out.usage.outputTokens], ["ok", 2, 3000, 300]);
});

test("risposta vuota o senza ricerche non fa crollare niente", async () => {
  const out = await searchWithGroq({ client: fake({ content: null }), model: "m", user: "u" });
  assert.deepEqual([out.text, out.searches], ["", 0]);
});

test("un errore del servizio sale a chi chiama (che ripiega su Claude)", async () => {
  const client = { chat: { completions: { create: async () => { throw new Error("429"); } } } };
  await assert.rejects(searchWithGroq({ client, model: "m", user: "u" }), /429/);
});

test("le pagine trovate si leggono dall'output della ricerca, senza doppioni né pagina di Exa", () => {
  const tools = [{ type: "browser_search", output: "L1: URL: https://exa.ai/search?q=x\nL2: URL: https://www.squadra-esempio.it/biglietti\nL3: URL: https://www.squadra-esempio.it/biglietti\nL4: URL: https://example.com/a)." }];
  assert.deepEqual(sourceUrls(tools), ["https://www.squadra-esempio.it/biglietti", "https://example.com/a"]);
  assert.deepEqual(sourceUrls(null), []);
});

test("le pagine trovate vengono aggiunte alla risposta, dette per quello che sono", async () => {
  const client = fake({ content: "Vendita lunedì.【1†L1】", executed_tools: [{ type: "browser_search", output: "URL: https://www.squadra-esempio.it/biglietti" }] });
  const out = await searchWithGroq({ client, model: "m", user: "u" });
  assert.match(out.text, /^Vendita lunedì\./);
  assert.match(out.text, /controlla tu/);
  assert.match(out.text, /- https:\/\/www\.squadra-esempio\.it\/biglietti/);
});

test("con appendSources false il testo resta puro (serve al controllo biglietti, che si aspetta un JSON)", async () => {
  const client = fake({ content: '{"a":1}', executed_tools: [{ type: "browser_search", output: "URL: https://example.com/x" }] });
  const out = await searchWithGroq({ client, model: "m", user: "u", appendSources: false });
  assert.equal(out.text, '{"a":1}');
  assert.deepEqual(out.urls, ["https://example.com/x"]);
});
