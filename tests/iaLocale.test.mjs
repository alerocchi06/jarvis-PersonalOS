import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validaUrlIaLocale,
  localLlmConfig,
  creaCircuitoLocale,
  controllaIaLocale,
} from "../lib/iaLocale.js";
import { freeLlmChain, ordinaCatenaPerVoce } from "../lib/agents.js";

test("validaUrlIaLocale accetta localhost, LAN privata, Tailscale e HTTPS sicuri; blocca SSRF", () => {
  assert.equal(validaUrlIaLocale("http://127.0.0.1:11434"), "http://127.0.0.1:11434/v1");
  assert.equal(validaUrlIaLocale("http://localhost:11434/v1/"), "http://localhost:11434/v1");
  assert.equal(validaUrlIaLocale("http://100.88.12.5:11434"), "http://100.88.12.5:11434/v1");
  assert.equal(validaUrlIaLocale("http://192.168.1.50:1234/v1"), "http://192.168.1.50:1234/v1");
  assert.equal(validaUrlIaLocale("https://ai.casa.ts.net"), "https://ai.casa.ts.net/v1");

  // Bloccati: metadata cloud, HTTP pubblico, credenziali nell'URL, schemi strani, vuoti
  for (const bad of [
    "",
    null,
    "http://169.254.169.254/latest/meta-data",
    "https://169.254.169.254",
    "http://metadata.google.internal",
    "http://example.com:11434",
    "http://0.0.0.0:11434",
    "http://user:pass@127.0.0.1:11434",
    "ftp://127.0.0.1:11434",
    "http://127.0.0.1:11434?x=1",
  ]) {
    assert.equal(validaUrlIaLocale(bad), null, `doveva rifiutare: ${bad}`);
  }
});

test("localLlmConfig e freeLlmChain mettono il motore locale per primo solo se configurato", () => {
  assert.equal(localLlmConfig({}), null);
  assert.equal(localLlmConfig({ LOCAL_LLM_URL: "http://example.com" }), null);

  const cfg = localLlmConfig({ LOCAL_LLM_URL: "http://127.0.0.1:11434", LOCAL_LLM_MODEL: "qwen3:14b" });
  assert.equal(cfg.provider, "locale");
  assert.equal(cfg.baseURL, "http://127.0.0.1:11434/v1");
  assert.equal(cfg.model, "qwen3:14b");
  assert.equal(cfg.locale, true);

  const catena = freeLlmChain({ LOCAL_LLM_URL: "http://127.0.0.1:11434", GROQ_API_KEY: "gsk_test" });
  assert.deepEqual(catena.map((c) => c.provider), ["locale", "groq"]);
  assert.deepEqual(ordinaCatenaPerVoce(catena).map((c) => c.provider), ["locale", "groq"]);

  // Senza LOCAL_LLM_URL non cambia nulla
  const soloCloud = freeLlmChain({ GROQ_API_KEY: "gsk_test" });
  assert.deepEqual(soloCloud.map((c) => c.provider), ["groq"]);
});

test("creaCircuitoLocale salta subito il locale dopo un errore e riprova dopo il cooldown", () => {
  const c = creaCircuitoLocale({ cooldownMs: 60000 });
  const t0 = 1_700_000_000_000;
  assert.equal(c.disponibile({ now: t0 }), true);
  c.segnaErrore({ now: t0 });
  assert.equal(c.disponibile({ now: t0 + 1000 }), false);
  assert.equal(c.stato({ now: t0 + 1000 }).aperto, true);
  assert.equal(c.disponibile({ now: t0 + 60001 }), true);
  c.segnaErrore({ now: t0 + 60001 });
  c.segnaOk();
  assert.equal(c.disponibile({ now: t0 + 60002 }), true);
});

test("controllaIaLocale rileva non configurata, online con modelli e offline su errore", async () => {
  const noCfg = await controllaIaLocale({});
  assert.equal(noCfg.configurata, false);
  assert.equal(noCfg.online, false);

  const ok = await controllaIaLocale(
    { LOCAL_LLM_URL: "http://127.0.0.1:11434", LOCAL_LLM_MODEL: "gemma4:12b" },
    {
      fetchImpl: async (url) => {
        assert.equal(url, "http://127.0.0.1:11434/v1/models");
        return new Response(JSON.stringify({ data: [{ id: "gemma4:12b" }, { id: "qwen3:14b" }] }), { status: 200 });
      },
    }
  );
  assert.equal(ok.configurata, true);
  assert.equal(ok.online, true);
  assert.deepEqual(ok.modelli, ["gemma4:12b", "qwen3:14b"]);
  assert.ok(Number.isFinite(ok.latenzaMs));

  const ko = await controllaIaLocale(
    { LOCAL_LLM_URL: "http://127.0.0.1:11434" },
    { fetchImpl: async () => { throw new Error("ECONNREFUSED"); } }
  );
  assert.equal(ko.configurata, true);
  assert.equal(ko.online, false);
});
