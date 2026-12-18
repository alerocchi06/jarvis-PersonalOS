import { test } from "node:test";
import assert from "node:assert/strict";
import { runOpenAiAgentLoop } from "../lib/openaiAgentLoop.js";

function fakeClient(responses) {
  const calls = [];
  return {
    calls,
    chat: { completions: { async create(req) {
      calls.push(JSON.parse(JSON.stringify(req)));
      return { usage: { prompt_tokens: 50, completion_tokens: 5 }, ...responses[Math.min(calls.length - 1, responses.length - 1)] };
    } } },
  };
}
const say = (t) => ({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: t } }] });
const use = (id, name, args = "{}") => ({ choices: [{ finish_reason: "tool_calls", message: { role: "assistant", content: null, tool_calls: [{ id, type: "function", function: { name, arguments: args } }] } }] });
const collect = async (g) => { let o = ""; for await (const c of g) o += c; return o; };
const base = { model: "m", system: "sys", question: "q" };
const oggi = (run) => ({ name: "oggi", description: "d", inputSchema: { type: "object" }, run });

test("risposta diretta: un solo giro, con il prompt di sistema in testa", async () => {
  const client = fakeClient([say("Ciao")]);
  assert.equal(await collect(runOpenAiAgentLoop({ ...base, client, tools: [] })), "Ciao");
  assert.equal(client.calls[0].messages[0].role, "system");
  assert.equal(client.calls[0].tools, undefined);
});

test("strumento chiesto, eseguito con gli argomenti giusti, poi risposta", async () => {
  const client = fakeClient([use("c1", "oggi", '{"x":2}'), say("fatto")]);
  let got = null;
  const out = await collect(runOpenAiAgentLoop({ ...base, client, tools: [oggi(async (a) => { got = a; return "dati"; })] }));
  assert.equal(out, "fatto");
  assert.deepEqual(got, { x: 2 });
  const m = client.calls[1].messages;
  assert.equal(m[m.length - 1].role, "tool");
  assert.equal(m[m.length - 1].tool_call_id, "c1");
  assert.equal(m[m.length - 1].content, "dati");
  assert.equal(client.calls[0].tools[0].type, "function");
});

test("argomenti rotti o strumento sconosciuto non fanno crollare il giro", async () => {
  const client = fakeClient([use("c1", "oggi", "{non json"), use("c2", "inventato"), say("ok")]);
  const out = await collect(runOpenAiAgentLoop({ ...base, client, tools: [oggi(async () => "x")] }));
  assert.equal(out, "ok");
  assert.match(client.calls[1].messages.at(-1).content, /non validi/);
  assert.match(client.calls[2].messages.at(-1).content, /sconosciuto/);
});

test("all'ultimo passo gli strumenti sono vietati e il giro si ferma al tetto", async () => {
  const client = fakeClient([use("a", "oggi")]);
  const out = await collect(runOpenAiAgentLoop({ ...base, client, tools: [oggi(async () => "x")], maxSteps: 2 }));
  assert.equal(client.calls.length, 2);
  assert.equal(client.calls[0].tool_choice, "auto");
  assert.equal(client.calls[1].tool_choice, "none");
  assert.equal(out, "Il modello non ha restituito una risposta.");
});

test("i token si sommano", async () => {
  const client = fakeClient([use("a", "oggi"), say("fine")]);
  const usage = {};
  await collect(runOpenAiAgentLoop({ ...base, client, tools: [oggi(async () => "x")], usage }));
  assert.deepEqual([usage.steps, usage.inputTokens, usage.outputTokens], [2, 100, 10]);
});

test("gli strumenti usati si registrano anche per le AI gratuite", async () => {
  const client = fakeClient([use("a", "oggi"), say("fine")]);
  const usage = {};
  await collect(runOpenAiAgentLoop({ ...base, client, tools: [oggi(async () => "x")], usage }));
  assert.deepEqual(usage.tools, ["oggi"]);
});

test("gli eventi in diretta anche per le AI gratuite", async () => {
  const client = fakeClient([use("a", "oggi"), say("fine")]);
  const events = [];
  await collect(runOpenAiAgentLoop({ ...base, client, tools: [oggi(async () => "x")], onEvent: (e) => events.push(e) }));
  assert.deepEqual(events, [{ type: "strumenti", nomi: ["oggi"] }, { type: "strumenti_fine", nomi: ["oggi"] }]);
});

test("una scadenza già passata ferma il giro prima di chiamare il servizio", async () => {
  const client = fakeClient([say("mai")]);
  await assert.rejects(collect(runOpenAiAgentLoop({ ...base, client, tools: [], deadline: Date.now() - 1 })), /scadenza/);
  assert.equal(client.calls.length, 0);
});

test("in modalità stream trasmette i pezzi in diretta, esegue strumenti e rimuove <think>", async () => {
  const calls = [];
  const streams = [
    [
      { choices: [{ delta: { tool_calls: [{ index: 0, id: "t1", function: { name: "oggi", arguments: '{"x":' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: "1}" } }] } }] },
    ],
    [
      { choices: [{ delta: { content: "<thi" } }] },
      { choices: [{ delta: { content: "nk>ragionamento</think> Prima frase. " } }] },
      { choices: [{ delta: { content: "Seconda frase." } }] },
      { choices: [], usage: { prompt_tokens: 40, completion_tokens: 12 } },
    ],
  ];
  const client = {
    chat: {
      completions: {
        async create(req) {
          calls.push(req);
          const seq = streams[calls.length - 1];
          return (async function* () { for (const p of seq) yield p; })();
        },
      },
    },
  };
  const pezzi = [];
  const usage = {};
  for await (const c of runOpenAiAgentLoop({ ...base, client, tools: [oggi(async (a) => `ok:${a.x}`)], stream: true, usage })) {
    pezzi.push(c);
  }
  assert.equal(calls.length, 2);
  assert.equal(calls[0].stream, true);
  assert.equal(pezzi.join("").trim(), "Prima frase. Seconda frase.");
  assert.ok(pezzi.length >= 2, "deve trasmettere pezzo per pezzo");
  assert.deepEqual(usage.tools, ["oggi"]);
  assert.equal(usage.outputTokens, 12);
});
