import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { freeLlmChain } from "../lib/agents.js";
import { pianoEsamiLocale } from "../mac-companion/pianoEsamiLocale.mjs";

const SENTINELLA = "Fisica campione 734";

function usaEnv(t, valori) {
  const prima = {};
  for (const [k, v] of Object.entries(valori)) {
    prima[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  t.after(() => {
    for (const [k, v] of Object.entries(prima)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
}

test("A02 · freeLlmChain in modalità solo locale (LOCAL_LLM_PRIVATE=1) esclude sempre i fornitori cloud", () => {
  const conLocale = freeLlmChain({
    LOCAL_LLM_URL: "http://127.0.0.1:11434",
    LOCAL_LLM_MODEL: "gemma4:12b",
    LOCAL_LLM_PRIVATE: "1",
    GROQ_API_KEY: "gsk_finta",
    NVIDIA_API_KEY: "nvapi_finta",
    OPENROUTER_API_KEY: "sk-or-finta",
    GEMINI_API_KEY: "ai_finta",
  });
  assert.deepEqual(conLocale.map((c) => c.provider), ["locale"]);
  assert.equal(conLocale[0].privato, true);

  // Anche se LOCAL_LLM_URL manca o è invalido, LOCAL_LLM_PRIVATE=1 non apre mai il cloud.
  const senzaLocale = freeLlmChain({
    LOCAL_LLM_PRIVATE: "1",
    GROQ_API_KEY: "gsk_finta",
    GEMINI_API_KEY: "ai_finta",
  });
  assert.deepEqual(senzaLocale, []);

  // Senza LOCAL_LLM_PRIVATE=1 resta il comportamento ibrido standard.
  const ibrido = freeLlmChain({
    LOCAL_LLM_URL: "http://127.0.0.1:11434",
    GROQ_API_KEY: "gsk_finta",
  });
  assert.deepEqual(ibrido.map((c) => c.provider), ["locale", "groq"]);
});

test("A02 · chiediGratis in modalità solo locale: attivo, spento e lento senza uscite né fughe nei log", async (t) => {
  const chiamate = [];
  const registriApi = [];
  const notifiche = [];
  const erroriConsole = [];

  globalThis.__A02_MOCK__ = {
    modo: "attivo",
    chiamate,
    registriApi,
    notifiche,
  };

  const mockOpenAi = `
    export default class FakeOpenAI {
      constructor(opts) { this.opts = opts; }
      chat = {
        completions: {
          create: async (payload) => {
            const st = globalThis.__A02_MOCK__;
            st.chiamate.push({ baseURL: this.opts.baseURL, model: payload.model, messages: payload.messages });
            if (st.modo === "spento") {
              const err = new Error("connect ECONNREFUSED 127.0.0.1:11434");
              err.code = "ECONNREFUSED";
              throw err;
            }
            if (st.modo === "lento") {
              const err = new Error("Request timed out");
              err.name = "TimeoutError";
              throw err;
            }
            return {
              choices: [{ message: { content: "Risposta locale verificata" } }],
              usage: { prompt_tokens: 12, completion_tokens: 4 },
            };
          },
        },
      };
    }
  `;
  const mockStore = `
    export async function recordApiCall(row) {
      globalThis.__A02_MOCK__.registriApi.push(row);
    }
  `;

  const root = new URL("../", import.meta.url).href;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "openai") return { url: "data:text/javascript," + encodeURIComponent(mockOpenAi), shortCircuit: true };
      if (specifier === "@/lib/store") return { url: "data:text/javascript," + encodeURIComponent(mockStore), shortCircuit: true };
      if (specifier.startsWith("@/")) {
        const rel = specifier.slice(2);
        return { url: new URL(rel.endsWith(".js") ? rel : rel + ".js", root).href, shortCircuit: true };
      }
      return next(specifier, context);
    },
  });

  t.mock.method(console, "error", (...args) => {
    erroriConsole.push(args.map((a) => String(a)).join(" "));
  });

  t.after(() => {
    hooks.deregister();
    delete globalThis.__A02_MOCK__;
  });

  usaEnv(t, {
    LOCAL_LLM_URL: "http://127.0.0.1:11434",
    LOCAL_LLM_MODEL: "gemma4:12b",
    LOCAL_LLM_PRIVATE: "1",
    GROQ_API_KEY: "gsk_finta",
    NVIDIA_API_KEY: "nvapi_finta",
    GEMINI_API_KEY: "ai_finta",
  });

  const { chiediGratis } = await import("../lib/iaGratis.js?a02=" + Date.now());
  const { segnaLocaleOk } = await import("../lib/iaLocale.js");

  // 1. Motore locale attivo
  segnaLocaleOk();
  globalThis.__A02_MOCK__.modo = "attivo";
  const rAttivo = await chiediGratis({ compito: "test-a02", system: "Usa solo questi appunti.", user: `Appunto: ${SENTINELLA}` });
  assert.equal(rAttivo, "Risposta locale verificata");
  assert.equal(chiamate.length, 1);
  assert.equal(chiamate[0].baseURL, "http://127.0.0.1:11434/v1");

  // 2. Motore locale spento
  segnaLocaleOk();
  globalThis.__A02_MOCK__.modo = "spento";
  const rSpento = await chiediGratis({ compito: "test-a02", system: "Usa solo questi appunti.", user: `Appunto: ${SENTINELLA}` });
  assert.equal(rSpento, null);

  // 3. Motore locale lento (timeout)
  segnaLocaleOk();
  globalThis.__A02_MOCK__.modo = "lento";
  const rLento = await chiediGratis({ compito: "test-a02", system: "Usa solo questi appunti.", user: `Appunto: ${SENTINELLA}` });
  assert.equal(rLento, null);

  // Zero chiamate verso host esterni (solo 127.0.0.1)
  const usciteEsterne = chiamate.filter((c) => !String(c.baseURL).startsWith("http://127.0.0.1:11434"));
  assert.deepEqual(usciteEsterne, []);

  // Zero fughe della sentinella nei log di errore, nei registri API e nelle notifiche
  assert.equal(erroriConsole.some((s) => s.includes(SENTINELLA)), false);
  assert.equal(JSON.stringify(registriApi).includes(SENTINELLA), false);
  assert.equal(JSON.stringify(notifiche).includes(SENTINELLA), false);
});

test("A02 · streamAgentAnswer in modalità solo locale non ripiega mai su Anthropic o cloud se il locale è spento/lento", async (t) => {
  const chiamateOpenAi = [];
  const chiamateAnthropic = [];
  const chiamateStreamAnswer = [];
  const erroriConsole = [];
  const runRegistrati = [];

  globalThis.__A02_AGENT__ = {
    modo: "spento",
    chiamateOpenAi,
    chiamateAnthropic,
    chiamateStreamAnswer,
    runRegistrati,
  };

  const mockOpenAi = `
    export default class FakeOpenAI {
      constructor(opts) { this.opts = opts; }
      chat = {
        completions: {
          create: async (payload) => {
            const st = globalThis.__A02_AGENT__;
            st.chiamateOpenAi.push({ baseURL: this.opts.baseURL, model: payload.model, messages: payload.messages });
            if (st.modo === "spento") throw new Error("connect ECONNREFUSED 127.0.0.1:11434");
            if (st.modo === "lento") {
              const err = new Error("Request timed out");
              err.name = "TimeoutError";
              throw err;
            }
            return {
              choices: [{ message: { content: "Risposta agente locale" }, finish_reason: "stop" }],
              usage: { prompt_tokens: 10, completion_tokens: 5 },
            };
          },
        },
      };
    }
  `;
  const mockAnthropic = `
    export default class FakeAnthropic {
      constructor() {}
      messages = {
        create: async (payload) => {
          globalThis.__A02_AGENT__.chiamateAnthropic.push(payload);
          return { content: [{ type: "text", text: "NON DOVEVA PARTIRE" }] };
        },
      };
    }
  `;
  const mockMemory = `
    export async function* streamAnswer(q) {
      globalThis.__A02_AGENT__.chiamateStreamAnswer.push(q);
      yield "NON DOVEVA PARTIRE";
    }
  `;
  const mockStore = `
    export async function readApiSpendSince() { return 0; }
    export async function recordApiCall() {}
    export async function recordAgentRun(r) { globalThis.__A02_AGENT__.runRegistrati.push(r); }
  `;
  const mockAgentTools = `
    export function allAgentTools() { return []; }
  `;
  const mockAgentLoop = `
    export async function* runAgentLoop({ question }) {
      globalThis.__A02_AGENT__.chiamateAnthropic.push({ question });
      yield "NON DOVEVA PARTIRE";
    }
  `;
  const mockOpenAiLoop = `
    export async function* runOpenAiAgentLoop({ client, model, system, question }) {
      const res = await client.chat.completions.create({
        model,
        messages: [{ role: "system", content: system }, { role: "user", content: question }],
      });
      yield res.choices[0].message.content;
    }
  `;

  const root = new URL("../", import.meta.url).href;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "openai") return { url: "data:text/javascript," + encodeURIComponent(mockOpenAi), shortCircuit: true };
      if (specifier === "@anthropic-ai/sdk") return { url: "data:text/javascript," + encodeURIComponent(mockAnthropic), shortCircuit: true };
      if (specifier === "@/lib/memory") return { url: "data:text/javascript," + encodeURIComponent(mockMemory), shortCircuit: true };
      if (specifier === "@/lib/store") return { url: "data:text/javascript," + encodeURIComponent(mockStore), shortCircuit: true };
      if (specifier === "@/lib/agentTools") return { url: "data:text/javascript," + encodeURIComponent(mockAgentTools), shortCircuit: true };
      if (specifier === "@/lib/agentLoop") return { url: "data:text/javascript," + encodeURIComponent(mockAgentLoop), shortCircuit: true };
      if (specifier === "@/lib/openaiAgentLoop") return { url: "data:text/javascript," + encodeURIComponent(mockOpenAiLoop), shortCircuit: true };
      if (specifier.startsWith("@/")) {
        const rel = specifier.slice(2);
        return { url: new URL(rel.endsWith(".js") ? rel : rel + ".js", root).href, shortCircuit: true };
      }
      return next(specifier, context);
    },
  });

  t.mock.method(console, "error", (...args) => {
    erroriConsole.push(args.map((a) => String(a)).join(" "));
  });

  t.after(() => {
    hooks.deregister();
    delete globalThis.__A02_AGENT__;
  });

  usaEnv(t, {
    LOCAL_LLM_URL: "http://127.0.0.1:11434",
    LOCAL_LLM_MODEL: "gemma4:12b",
    LOCAL_LLM_PRIVATE: "1",
    GROQ_API_KEY: "gsk_finta",
    ANTHROPIC_API_KEY: "sk-ant-finta",
  });

  const { streamAgentAnswer } = await import("../lib/agent.js?a02=" + Date.now());
  const { segnaLocaleOk } = await import("../lib/iaLocale.js");

  for (const modo of ["spento", "lento"]) {
    segnaLocaleOk();
    globalThis.__A02_AGENT__.modo = modo;
    let out = "";
    for await (const chunk of streamAgentAnswer(`Riassumi questo appunto: ${SENTINELLA}`, { agentId: "universita" })) {
      out += chunk;
    }
    assert.match(out, /locale/i);
    assert.equal(out.includes(SENTINELLA), false);
  }

  // Zero chiamate a Anthropic, zero streamAnswer, zero OpenAI verso host esterni
  assert.deepEqual(chiamateAnthropic, []);
  assert.deepEqual(chiamateStreamAnswer, []);
  const usciteEsterne = chiamateOpenAi.filter((c) => !String(c.baseURL).startsWith("http://127.0.0.1:11434"));
  assert.deepEqual(usciteEsterne, []);
  assert.equal(erroriConsole.some((s) => s.includes(SENTINELLA)), false);
});

test("A02 · pianoEsamiLocale legge 'Fisica campione 734' solo in locale senza modificare Excel né fare chiamate esterne", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "jarvis-a02-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const xlsxPath = join(dir, "Piano esami.xlsx");
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Esami");
  ws.addRow(["Esame", "CFU", "Voto"]);
  ws.addRow([SENTINELLA, 6, ""]);
  await wb.xlsx.writeFile(xlsxPath);
  const prima = readFileSync(xlsxPath);

  const chiamateRete = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    chiamateRete.push(String(url));
    throw new Error("Nessuna chiamata di rete ammessa in lettura Excel locale");
  });

  const risposta = await pianoEsamiLocale(`Che voto ho preso in ${SENTINELLA}?`, [dir]);
  assert.match(risposta, /lettura locale sul Mac/i);
  assert.match(risposta, /Fisica campione 734/);
  assert.match(risposta, /da chiarire|Qual è l’esito/i);
  assert.deepEqual(chiamateRete, []);
  assert.deepEqual(readFileSync(xlsxPath), prima);
});
