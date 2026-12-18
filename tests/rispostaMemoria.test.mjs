import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rispostaMemoria, chiediSuNota } from "../lib/rispostaMemoria.js";

function req(body, { origin = "https://jarvis.test", preview = "confirmed", type = "application/json" } = {}) {
  const headers = new Headers();
  if (origin) headers.set("origin", origin);
  if (preview) headers.set("x-jarvis-preview", preview);
  if (type) headers.set("content-type", type);
  return new Request("https://jarvis.test/api/memoria-locale", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

test("rispostaMemoria rifiuta invii senza conferma esplicita o da altra origine", async () => {
  const payload = { domanda: "Cosa preferisco?", fonte: "Preferenze/Studio", estratto: "Preferisco la mattina." };
  assert.equal((await rispostaMemoria(req(payload, { preview: "" }))).status, 403);
  assert.equal((await rispostaMemoria(req(payload, { origin: "https://altro.test" }))).status, 403);
  assert.equal((await rispostaMemoria(req(payload, { type: "text/plain" }))).status, 415);
});

test("rispostaMemoria valida fonte, lunghezza e blocca percorsi fuori sezione", async () => {
  for (const bad of [
    { domanda: "", fonte: "Preferenze/Studio", estratto: "ok" },
    { domanda: "ok", fonte: "../Segreti/Banca", estratto: "ok" },
    { domanda: "ok", fonte: "Preferenze/Studio", estratto: "" },
    { domanda: "ok", fonte: "Preferenze/Studio", estratto: "x".repeat(5001) },
    { domanda: "x".repeat(1201), fonte: "Preferenze/Studio", estratto: "ok" },
  ]) {
    assert.equal((await rispostaMemoria(req(bad), async () => "ok")).status, 400);
  }
});

test("rispostaMemoria restituisce risposta e fonte su estratto confermato", async () => {
  let ricevuto = null;
  const res = await rispostaMemoria(
    req({ domanda: "Dove studio?", fonte: "Preferenze/Studio", estratto: "In biblioteca la mattina." }),
    async (x) => { ricevuto = x; return "Studi in biblioteca la mattina.\n\nFonte: Preferenze/Studio"; }
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(ricevuto, { domanda: "Dove studio?", fonte: "Preferenze/Studio", estratto: "In biblioteca la mattina." });
  const json = await res.json();
  assert.equal(json.fonte, "Preferenze/Studio");
  assert.match(json.risposta, /Fonte: Preferenze\/Studio/);
});

test("chiediSuNota aggiunge sempre la fonte e usa solo Anthropic (mai AI gratuite)", async () => {
  const src = readFileSync(new URL("../lib/rispostaMemoria.js", import.meta.url), "utf8");
  assert.ok(/new Anthropic\(/.test(src) && !/chiediGratis|GROQ|OPENROUTER|GEMINI/.test(src));
  const chiamate = [];
  const fakeFactory = () => ({
    messages: {
      async create(opts) {
        chiamate.push(opts);
        return { content: [{ type: "text", text: "Preferisci il blu." }], usage: { input_tokens: 50, output_tokens: 10 } };
      },
    },
  });
  let registrato = null;
  const out = await chiediSuNota(
    { domanda: "Che colore preferisco?", fonte: "Preferenze/Colori", estratto: "Preferisco il blu." },
    { apiKey: "test-key", clientFactory: fakeFactory, record: (x) => { registrato = x; } }
  );
  assert.equal(chiamate.length, 1);
  assert.match(chiamate[0].system, /DATI/);
  assert.match(out, /Preferisci il blu\./);
  assert.match(out, /Fonte: Preferenze\/Colori/);
  assert.equal(registrato.kind, "memoria-obsidian");
});
