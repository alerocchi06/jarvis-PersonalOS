import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { freeLlmChain, ordinaCatenaPerVoce } from "../lib/agents.js";
import { erroreBotMac } from "../lib/mausbotPonte.js";

test("B01 · sequenza freeLlmChain e priorità vocale separata (ordinaCatenaPerVoce)", () => {
  const env = {
    LOCAL_LLM_URL: "http://127.0.0.1:11434",
    NVIDIA_API_KEY: "nv_test",
    OPENROUTER_API_KEY: "or_test",
    GROQ_API_KEY: "gq_test",
    GEMINI_API_KEY: "gm_test",
  };
  const normale = freeLlmChain(env);
  assert.deepEqual(normale.map((c) => c.provider), ["locale", "nvidia", "openrouter", "groq", "gemini"]);

  const voce = ordinaCatenaPerVoce(normale);
  assert.deepEqual(voce.map((c) => c.provider), ["locale", "groq", "gemini", "nvidia", "openrouter"]);

  const conPref = freeLlmChain({ ...env, FREE_LLM_PROVIDER: "groq" });
  assert.deepEqual(conPref.map((c) => c.provider), ["locale", "groq", "nvidia", "openrouter", "gemini"]);
});

test("B01 · simulazione guasto NVIDIA DEGRADED su chiediGratis: passa al successivo e ritorna null se falliscono tutti", async (t) => {
  const tentativi = [];
  globalThis.__B01_SIM__ = { modo: "degraded_con_riserva", tentativi };

  const mockOpenAi = `
    export default class FakeOpenAI {
      constructor(opts) { this.opts = opts; }
      chat = {
        completions: {
          create: async (payload) => {
            const st = globalThis.__B01_SIM__;
            st.tentativi.push({ baseURL: this.opts.baseURL, model: payload.model });
            if (String(this.opts.baseURL).includes("nvidia.com")) {
              throw new Error("400 DEGRADED function cannot be invoked");
            }
            if (st.modo === "tutti_giu") {
              throw new Error("503 Service Unavailable");
            }
            return {
              choices: [{ message: { content: "Risposta da riserva gratuita" } }],
              usage: { prompt_tokens: 15, completion_tokens: 6 },
            };
          },
        },
      };
    }
  `;
  const mockStore = `export async function recordApiCall() {}`;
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

  const prima = {
    LOCAL_LLM_URL: process.env.LOCAL_LLM_URL,
    LOCAL_LLM_PRIVATE: process.env.LOCAL_LLM_PRIVATE,
    NVIDIA_API_KEY: process.env.NVIDIA_API_KEY,
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    FREE_LLM_PROVIDER: process.env.FREE_LLM_PROVIDER,
  };
  delete process.env.LOCAL_LLM_URL;
  delete process.env.LOCAL_LLM_PRIVATE;
  delete process.env.OPENROUTER_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.FREE_LLM_PROVIDER;
  process.env.NVIDIA_API_KEY = "nv_finta";
  process.env.GROQ_API_KEY = "gq_finta";

  t.mock.method(console, "error", () => {});
  t.after(() => {
    hooks.deregister();
    delete globalThis.__B01_SIM__;
    for (const [k, v] of Object.entries(prima)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  const { chiediGratis } = await import("../lib/iaGratis.js?b01=" + Date.now());

  // 1. NVIDIA DEGRADED -> passa automaticamente a Groq
  const ok = await chiediGratis({ compito: "traduzione", system: "Traduci.", user: "Hello world" });
  assert.equal(ok, "Risposta da riserva gratuita");
  assert.equal(tentativi.length, 2);
  assert.match(tentativi[0].baseURL, /nvidia\.com/);
  assert.match(tentativi[1].baseURL, /groq\.com/);

  // 2. Tutti i fornitori gratuiti giù -> ritorna null pulito
  tentativi.length = 0;
  globalThis.__B01_SIM__.modo = "tutti_giu";
  const ko = await chiediGratis({ compito: "traduzione", system: "Traduci.", user: "Hello world" });
  assert.equal(ko, null);
  assert.equal(tentativi.length, 2);
});

test("B01 · simulazione guasto NVIDIA DEGRADED sul bot Mac (OpenCode): messaggio pulito senza esporre prompt", () => {
  const stdoutSimulato = JSON.stringify({
    type: "error",
    error: { data: { message: "HTTP 400 DEGRADED function cannot be invoked — estratto segreto" } },
  });
  const msg = erroreBotMac("Archimede", { ok: false, stdout: stdoutSimulato, esito: "raw stderr" });
  assert.equal(msg, "Il modello di Archimede è temporaneamente indisponibile. Riprova più tardi.");
  assert.equal(msg.includes("estratto segreto"), false);
  assert.equal(msg.includes("DEGRADED"), false);
});
