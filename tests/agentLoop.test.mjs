import { test } from "node:test";
import assert from "node:assert/strict";
import { runAgentLoop } from "../lib/agentLoop.js";

// Un finto modello: risponde con la prossima risposta della lista e ricorda
// cosa gli è stato chiesto.
function fakeClient(responses) {
  const calls = [];
  return {
    calls,
    messages: {
      async create(req) {
        calls.push(JSON.parse(JSON.stringify(req)));
        const r = responses[Math.min(calls.length - 1, responses.length - 1)];
        return { usage: { input_tokens: 100, output_tokens: 10 }, ...r };
      },
    },
  };
}
const say = (t) => ({ stop_reason: "end_turn", content: [{ type: "text", text: t }] });
const use = (id, name, input = {}) => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id, name, input }] });
const collect = async (gen) => { let out = ""; for await (const c of gen) out += c; return out; };
const base = { model: "m", system: "s", question: "q?" };

test("risposta diretta, senza strumenti: un solo giro", async () => {
  const client = fakeClient([say("Ciao")]);
  const out = await collect(runAgentLoop({ ...base, client, tools: [] }));
  assert.equal(out, "Ciao");
  assert.equal(client.calls.length, 1);
});

test("il modello chiede uno strumento, legge il risultato e risponde", async () => {
  const client = fakeClient([use("t1", "oggi", { x: 1 }), say("Hai 3 task")]);
  let ran = null;
  const tools = [{ name: "oggi", description: "d", inputSchema: { type: "object" }, run: async (a) => { ran = a; return { content: [{ type: "text", text: "3 task" }] }; } }];
  const out = await collect(runAgentLoop({ ...base, client, tools }));
  assert.equal(out, "Hai 3 task");
  assert.deepEqual(ran, { x: 1 });
  const second = client.calls[1].messages;
  assert.equal(second[1].role, "assistant");
  assert.equal(second[2].content[0].type, "tool_result");
  assert.equal(second[2].content[0].tool_use_id, "t1");
  assert.equal(second[2].content[0].content, "3 task");
});

test("uno strumento che scoppia diventa un errore per il modello, non per l'utente", async () => {
  const client = fakeClient([use("t1", "rotto"), say("Non ci riesco")]);
  const tools = [{ name: "rotto", description: "d", inputSchema: {}, run: async () => { throw new Error("boom"); } }];
  const out = await collect(runAgentLoop({ ...base, client, tools }));
  assert.equal(out, "Non ci riesco");
  const result = client.calls[1].messages[2].content[0];
  assert.equal(result.is_error, true);
  assert.match(result.content, /boom/);
});

test("uno strumento inventato dal modello non fa crollare il giro", async () => {
  const client = fakeClient([use("t1", "non_esiste"), say("ok")]);
  const out = await collect(runAgentLoop({ ...base, client, tools: [] }));
  assert.equal(out, "ok");
  assert.equal(client.calls[1].messages[2].content[0].is_error, true);
});

test("dopo il tetto ai passi l'ultimo giro vieta altri strumenti", async () => {
  const client = fakeClient([use("a", "oggi"), use("b", "oggi"), say("basta così")]);
  const tools = [{ name: "oggi", description: "d", inputSchema: {}, run: async () => "x" }];
  const out = await collect(runAgentLoop({ ...base, client, tools, maxSteps: 3 }));
  assert.equal(out, "basta così");
  assert.equal(client.calls.length, 3);
  assert.equal(client.calls[0].tool_choice, undefined);
  assert.deepEqual(client.calls[2].tool_choice, { type: "none" });
});

test("anche se il modello insiste con gli strumenti, il giro si ferma al tetto", async () => {
  const client = fakeClient([use("a", "oggi")]);
  const tools = [{ name: "oggi", description: "d", inputSchema: {}, run: async () => "x" }];
  const out = await collect(runAgentLoop({ ...base, client, tools, maxSteps: 2 }));
  assert.equal(client.calls.length, 2);
  assert.equal(out, "Il modello non ha restituito una risposta.");
});

test("i token si sommano su tutti i giri", async () => {
  const client = fakeClient([use("t1", "oggi"), say("fine")]);
  const tools = [{ name: "oggi", description: "d", inputSchema: {}, run: async () => "x" }];
  const usage = {};
  await collect(runAgentLoop({ ...base, client, tools, usage }));
  assert.equal(usage.steps, 2);
  assert.equal(usage.inputTokens, 200);
  assert.equal(usage.outputTokens, 20);
});

test("un risultato enorme viene troncato prima di tornare al modello", async () => {
  const client = fakeClient([use("t1", "grosso"), say("ok")]);
  const tools = [{ name: "grosso", description: "d", inputSchema: {}, run: async () => "a".repeat(50000) }];
  await collect(runAgentLoop({ ...base, client, tools }));
  const sent = client.calls[1].messages[2].content[0].content;
  assert.ok(sent.length < 13000);
  assert.match(sent, /troncato/);
});

test("più strumenti nello stesso giro tornano tutti, nello stesso ordine", async () => {
  const client = fakeClient([
    { stop_reason: "tool_use", content: [{ type: "tool_use", id: "a", name: "x", input: {} }, { type: "tool_use", id: "b", name: "y", input: {} }] },
    say("ok"),
  ]);
  const tools = [
    { name: "x", description: "d", inputSchema: {}, run: async () => "X" },
    { name: "y", description: "d", inputSchema: {}, run: async () => "Y" },
  ];
  await collect(runAgentLoop({ ...base, client, tools }));
  const res = client.calls[1].messages[2].content;
  assert.deepEqual(res.map((r) => [r.tool_use_id, r.content]), [["a", "X"], ["b", "Y"]]);
});

test("gli strumenti usati si registrano, per il registro degli agenti", async () => {
  const client = fakeClient([use("a", "oggi"), use("b", "oggi"), say("fine")]);
  const tools = [{ name: "oggi", description: "d", inputSchema: {}, run: async () => "x" }];
  const usage = {};
  await collect(runAgentLoop({ ...base, client, tools, usage }));
  assert.deepEqual(usage.tools, ["oggi", "oggi"]);
});

test("gli eventi in diretta: strumenti che partono e che finiscono", async () => {
  const client = fakeClient([use("a", "oggi"), say("fine")]);
  const tools = [{ name: "oggi", description: "d", inputSchema: {}, run: async () => "x" }];
  const events = [];
  await collect(runAgentLoop({ ...base, client, tools, onEvent: (e) => events.push(e) }));
  assert.deepEqual(events, [{ type: "strumenti", nomi: ["oggi"] }, { type: "strumenti_fine", nomi: ["oggi"] }]);
});

// Istruzioni e strumenti si ripetono uguali a ogni passo: marcati per la cache, dal secondo passo costano una frazione.
test("il blocco delle istruzioni è marcato per la cache", async () => {
  const client = fakeClient([say("Ciao")]);
  await collect(runAgentLoop({ ...base, client, tools: [] }));
  assert.deepEqual(client.calls[0].system, [{ type: "text", text: "s", cache_control: { type: "ephemeral" } }]);
});

test("con client streaming trasmette la risposta finale pezzo per pezzo in diretta", async () => {
  let step = 0;
  const client = {
    messages: {
      stream() {
        const cur = step++;
        if (cur === 0) {
          return {
            async *[Symbol.asyncIterator]() {},
            async finalMessage() { return { usage: { input_tokens: 50, output_tokens: 10 }, ...use("t1", "oggi") }; },
          };
        }
        return {
          async *[Symbol.asyncIterator]() {
            yield { type: "content_block_delta", delta: { type: "text_delta", text: "Ti restano " } };
            yield { type: "content_block_delta", delta: { type: "text_delta", text: "mille calorie." } };
          },
          async finalMessage() { return { usage: { input_tokens: 80, output_tokens: 15 }, ...say("Ti restano mille calorie.") }; },
        };
      },
    },
  };
  const tools = [{ name: "oggi", description: "d", inputSchema: {}, run: async () => "1000 kcal" }];
  const pezzi = [];
  for await (const c of runAgentLoop({ ...base, client, tools })) pezzi.push(c);
  assert.deepEqual(pezzi, ["Ti restano ", "mille calorie."]);
});
