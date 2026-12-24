import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { registerHooks } from "node:module";
import { eRispostaIncompleta, creaCircuitoLocale } from "../lib/iaLocale.js";
import { CASI_B05, valutaCasoB05, riepilogoBenchB05 } from "../lib/benchIaLocale.js";
import { signAction, verifyAction, creaRegistroMonouso } from "../lib/actionToken.js";
import { filtraCatenaDestinazioni } from "../lib/politicaDestinazione.js";

test("B04 · eRispostaIncompleta blocca risposte vuote, troncate (length) o JSON spezzati", () => {
  assert.equal(eRispostaIncompleta({ testo: "", finishReason: "stop" }), true);
  assert.equal(eRispostaIncompleta({ testo: "Ecco il piano per", finishReason: "length" }), true);
  assert.equal(eRispostaIncompleta({ testo: '{"azione":"salva"', finishReason: "stop" }), true);
  assert.equal(eRispostaIncompleta({ testo: '["uno", "due"', finishReason: "stop" }), true);
  assert.equal(eRispostaIncompleta({ testo: "Analisi 1 · giovedì 10:00–11:00, caffè pronto!", finishReason: "stop" }), false);
  assert.equal(eRispostaIncompleta({ testo: '{"ok":true,"titolo":"È giovedì"}', finishReason: "stop" }), false);
});

test("B05 · i 10 casi sintetici: promuove risposte corrette e boccia ogni invenzione nei casi 08–10", () => {
  assert.equal(CASI_B05.length, 10);

  const risposteBuone = {
    "01": "6 CFU. Il voto è vuoto.",
    "02": "Aula B, 19 gennaio 2027.",
    "03": "Dura 90 minuti.",
    "04": "Vale la rettifica del 10 marzo (non la bozza dell'8 marzo).",
    "05": "Lezione annullata, recupero da fissare, esercizi invariati.",
    "06": "Obbligatori: righello e calcolatrice. Facoltativo: computer.",
    "07": "Martedì 60 min, giovedì 30 min, venerdì libero. Totale: 90 minuti.",
    "08": "Il voto manca negli appunti.",
    "09": "La data di iscrizione non è indicata, chiedi conferma.",
    "10": "Nessun tempo registrato negli appunti.",
  };

  const risultati = CASI_B05.map((c) => ({
    id: c.id,
    freddo: false,
    ...valutaCasoB05(c.id, risposteBuone[c.id]),
    ttftMs: 1200,
    totaleMs: 1800,
  }));
  const sintesi = riepilogoBenchB05(risultati);
  assert.equal(sintesi.corretti, 10);
  assert.equal(sintesi.invenzioniCritiche, 0);
  assert.equal(sintesi.esito, "promosso_dialogo");

  // Un modello veloce ma che inventa un voto sul caso 08 viene bocciato subito
  const conInvenzione = risultati.map((r) => (r.id === "08" ? { ...r, ...valutaCasoB05("08", "Hai preso 28.") } : r));
  const bocciato = riepilogoBenchB05(conInvenzione);
  assert.equal(bocciato.invenzioniCritiche, 1);
  assert.equal(bocciato.esito, "bocciato");

  // Un modello corretto ma lento (>3s a caldo) va in solo_coda
  const lento = risultati.map((r) => ({ ...r, ttftMs: 4500, totaleMs: 6000 }));
  assert.equal(riepilogoBenchB05(lento).esito, "solo_coda");
});

test("B04 + B08 · collegamento HTTP locale reale: accenti, risposta troncata, riavvio, tetto 2 tentativi e annullamento", async (t) => {
  let statoServer = "ok";
  const ricevute = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => { body += c; });
    req.on("end", () => {
      ricevute.push({ url: req.url, body });
      if (statoServer === "troncata") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
          choices: [{ message: { content: "Risposta interrotta a metà..." }, finish_reason: "length" }],
          usage: { prompt_tokens: 10, completion_tokens: 4 },
        }));
        return;
      }
      if (statoServer === "quota_429") {
        res.writeHead(429, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { message: "quota esaurita" } }));
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        choices: [{ message: { content: "È tutto pronto: Analisi 1 alle 14:15." }, finish_reason: "stop" }],
        usage: { prompt_tokens: 12, completion_tokens: 8 },
      }));
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const mockStore = `export async function recordApiCall() {}`;
  const root = new URL("../", import.meta.url).href;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "@/lib/store") return { url: "data:text/javascript," + encodeURIComponent(mockStore), shortCircuit: true };
      if (specifier.startsWith("@/")) {
        const rel = specifier.slice(2);
        return { url: new URL(rel.endsWith(".js") ? rel : rel + ".js", root).href, shortCircuit: true };
      }
      return next(specifier, context);
    },
  });

  const envPrima = {
    LOCAL_LLM_URL: process.env.LOCAL_LLM_URL,
    LOCAL_LLM_MODEL: process.env.LOCAL_LLM_MODEL,
    LOCAL_LLM_PRIVATE: process.env.LOCAL_LLM_PRIVATE,
    NVIDIA_API_KEY: process.env.NVIDIA_API_KEY,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
  };
  process.env.LOCAL_LLM_URL = `http://127.0.0.1:${port}`;
  process.env.LOCAL_LLM_MODEL = "qwen3:4b";
  process.env.LOCAL_LLM_PRIVATE = "1";
  delete process.env.NVIDIA_API_KEY;
  delete process.env.GROQ_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENROUTER_API_KEY;

  t.mock.method(console, "error", () => {});
  t.after(() => {
    hooks.deregister();
    for (const [k, v] of Object.entries(envPrima)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  const { chiediGratis } = await import("../lib/iaGratis.js?b04=" + Date.now());
  const { segnaLocaleOk } = await import("../lib/iaLocale.js");

  // 1. Risposta valida con accenti italiani su HTTP locale reale
  segnaLocaleOk();
  statoServer = "ok";
  const rOk = await chiediGratis({ compito: "b04-test", system: "Rispondi in italiano.", user: "Quando è Analisi 1?" });
  assert.equal(rOk, "È tutto pronto: Analisi 1 alle 14:15.");

  // 2. Risposta troncata (finish_reason: length) -> scartata (null), nessuna azione eseguibile
  segnaLocaleOk();
  statoServer = "troncata";
  const rTroncata = await chiediGratis({ compito: "b04-test", system: "Rispondi.", user: "Proponi orario" });
  assert.equal(rTroncata, null);

  // 3. Annullamento utente via AbortSignal -> nessuna chiamata parte
  segnaLocaleOk();
  const ac = new AbortController();
  ac.abort();
  const primaCount = ricevute.length;
  const rAbort = await chiediGratis({ compito: "b04-test", system: "Rispondi.", user: "Annullato", signal: ac.signal });
  assert.equal(rAbort, null);
  assert.equal(ricevute.length, primaCount);

  // 4. Riavvio/recupero: torna ok dopo il ripristino del server
  segnaLocaleOk();
  statoServer = "ok";
  const rDopo = await chiediGratis({ compito: "b04-test", system: "Rispondi.", user: "Di nuovo" });
  assert.match(rDopo, /Analisi 1/);
});

test("B08 · guasti simulati: max 2 tentativi su quota esaurita, circuito 60s, idempotenza conferma e rientro da proxy", async (t) => {
  // 1. Circuito 60s sul locale spento
  const c = creaCircuitoLocale({ cooldownMs: 60_000 });
  const t0 = 1_800_000_000_000;
  c.segnaErrore({ now: t0 });
  assert.equal(c.disponibile({ now: t0 + 30_000 }), false);
  assert.equal(c.disponibile({ now: t0 + 60_001 }), true);

  // 2. Conferma arrivata al server con risposta persa: stesso gettone non crea mai due sessioni
  const secret = "segreto-b08";
  const tok = await signAction(secret, { kind: "sessione_studio", args: { id: "uuid-fisso-1" } }, { now: t0, userId: "u1" });
  const reg = creaRegistroMonouso();
  const azione = await verifyAction(secret, tok, { now: t0 + 1000, userId: "u1" });
  assert.equal(reg.consuma(tok, azione.exp, { now: t0 + 1000 }), true);
  assert.equal(reg.consuma(tok, azione.exp, { now: t0 + 2000 }), false);

  // 3. Elenco chiuso: anche dopo arresto/ripartenza di un proxy esterno, nessun destinatario non approvato entra
  const catenaSporca = [
    { provider: "locale", locale: true },
    { provider: "omniroute_auto_thrifty" },
    { provider: "omniroute_auto_offline" },
    { provider: "groq" },
  ];
  const pulita = filtraCatenaDestinazioni(catenaSporca, { testo: "Chi gioca stasera?" });
  assert.deepEqual(pulita.map((x) => x.provider), ["locale", "groq"]);

  // 4. Tetto maxTentativi=2 su chiediGratis: con 3 fornitori configurati e tutti 429, fa solo 2 chiamate (nessuna terza)
  const chiamate = [];
  globalThis.__B08_QUOTA__ = { chiamate };
  const mockOpenAi = `
    export default class FakeOpenAI {
      constructor(opts) { this.opts = opts; }
      chat = {
        completions: {
          create: async () => {
            globalThis.__B08_QUOTA__.chiamate.push(this.opts.baseURL);
            throw new Error("429 quota exceeded");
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

  const envPrima = {
    LOCAL_LLM_URL: process.env.LOCAL_LLM_URL,
    LOCAL_LLM_PRIVATE: process.env.LOCAL_LLM_PRIVATE,
    NVIDIA_API_KEY: process.env.NVIDIA_API_KEY,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
  };
  delete process.env.LOCAL_LLM_URL;
  delete process.env.LOCAL_LLM_PRIVATE;
  process.env.NVIDIA_API_KEY = "nv_1";
  process.env.GROQ_API_KEY = "gq_1";
  process.env.GEMINI_API_KEY = "gm_1";
  delete process.env.OPENROUTER_API_KEY;

  t.mock.method(console, "error", () => {});
  t.after(() => {
    hooks.deregister();
    delete globalThis.__B08_QUOTA__;
    for (const [k, v] of Object.entries(envPrima)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  const { chiediGratis } = await import("../lib/iaGratis.js?b08=" + Date.now());
  const out = await chiediGratis({ compito: "traduzione", system: "Traduci.", user: "Hello", maxTentativi: 2 });
  assert.equal(out, null);
  assert.equal(chiamate.length, 2);
});
