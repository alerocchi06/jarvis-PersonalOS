import { test } from "node:test";
import assert from "node:assert/strict";
import { cercaWebPubblica } from "../lib/cercaWebAgente.js";
import generale from "../lib/agenti/generale.js";
import pianificatore from "../lib/agenti/pianificatore.js";

test("cercaWebPubblica trova online un dato pubblico mancante (es. numero circuito da indirizzo)", async () => {
  const chiamate = [];
  const res = await cercaWebPubblica("Circuito Kart Busca Via Laghi di Avigliana numero telefono", {
    env: {},
    servizi: [{
      nome: "groq",
      async cerca(q) {
        chiamate.push(q);
        return { text: "Telefono Circuito Busca: +39 0171 946000 (fonte: kartplanet.it)", urls: ["https://kartplanet.it"], searches: 1 };
      },
    }],
  });
  assert.equal(res.ok, true);
  assert.equal(res.provider, "groq");
  assert.equal(chiamate.length, 1);
  assert.match(res.testo, /0171 946000/);
});

test("cercaWebPubblica usa il servizio di riserva se il primo fallisce", async () => {
  const ordine = [];
  const res = await cercaWebPubblica("Coldplay tour mondiale 2027", {
    env: {},
    servizi: [
      { nome: "groq", async cerca() { ordine.push("groq"); throw new Error("timeout"); } },
      { nome: "tavily", async cerca() { ordine.push("tavily"); return { text: "Nessuna data italiana annunciata.", urls: ["https://coldplay.com"], searches: 1 }; } },
    ],
  });
  assert.equal(res.ok, true);
  assert.equal(res.provider, "tavily");
  assert.deepEqual(ordine, ["groq", "tavily"]);
});

test("cercaWebPubblica blocca dati sensibili, documenti personali e modalità solo locale senza chiamare la rete", async () => {
  let chiamate = 0;
  const servizi = [{ nome: "groq", async cerca() { chiamate++; return { text: "ok", urls: [], searches: 1 }; } }];

  const r1 = await cercaWebPubblica("quanto ho speso sul conto IT60X0542811101000000123456", { env: {}, servizi });
  assert.equal(r1.ok, false);
  assert.equal(r1.bloccata, true);

  const r2 = await cercaWebPubblica("cerca nel file piano_esami.xlsx il voto", { env: {}, servizi });
  assert.equal(r2.ok, false);
  assert.equal(r2.bloccata, true);

  const r3 = await cercaWebPubblica("Circuito Busca telefono", { env: { LOCAL_LLM_PRIVATE: "1" }, servizi });
  assert.equal(r3.ok, false);
  assert.equal(r3.bloccata, true);

  const r4 = await cercaWebPubblica("a", { env: {}, servizi });
  assert.equal(r4.ok, false);
  assert.equal(r4.motivo, "query_vuota");

  assert.equal(chiamate, 0, "nessuna chiamata di rete quando bloccata o vuota");
});

test("generale ha sia incarichi che cerca_web; pianificatore ha incarichi", () => {
  assert.ok(generale.tools.includes("incarichi"));
  assert.ok(generale.tools.includes("cerca_web"));
  assert.ok(pianificatore.tools.includes("incarichi"));
});
